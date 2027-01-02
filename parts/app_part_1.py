import asyncio
from datetime import datetime, timezone
import html
import json
import logging
import os
import re
import subprocess
import sys
import threading
import time
import urllib.request
import discord
from discord.ext import commands
import webview
from core.paths import backups_dir, scraped_dir, avatar_cache_dir, hardban_file, token_store_file
from core.secure_store import load_protected_json, save_protected_json

try:
    from workers import patcher as _patcher
except Exception:
    import sys as _sys
    from pathlib import Path as _Path
    _sys.path.insert(0, str(_Path(__file__).resolve().parent))
    from workers import patcher as _patcher

try:
    from workers.visualizer import VISUALIZER as _VISUALIZER
except Exception:
    _VISUALIZER = None

try:
    from workers.spotify import SPOTIFY_WEB as _SPOTIFY_WEB
except Exception:
    _SPOTIFY_WEB = None

for logger_name in ('discord', 'discord.client', 'discord.gateway', 'discord.http', 'websockets'):
    logger = logging.getLogger(logger_name)
    logger.setLevel(logging.CRITICAL)
    logger.handlers = []
    logger.propagate = False

WEBHOOK_URL = os.getenv("CODEINE_WEBHOOK_URL", "")

bot = None
TOKEN_GLOBAL = ""
SERVER_ID_GLOBAL = 0
GLOBAL_DELAY_MS = 800
VOICE_DELAY_MS = 600
MIN_VOICE_DELAY_SEC = 1.0
STALKER_POLL_SEC = 15
STALKER_FETCH_BACKOFF_SEC = 120

ACTIVE_TASKS = {}
TASK_STATS = {"completed": 0, "errors": 0}
RATE_LIMIT_TODAY = {"day": "", "count": 0}
MSG_DELETED = {"session": 0, "today": 0, "day": ""}
CANCEL_BATCH_FLAG = False
PAUSE_DM_FLAG = False
GHOST_LOGGER_ENABLED = False
SESSION_GEN = 0

PROFILE_BACKUP = {"avatar_bytes": None, "avatar_url": "", "banner_url": "", "saved_at": ""}

CAGA_PALOS = {
    "active": False, "guild_id": 0, "targets": set(),
    "mute": False, "deaf": False, "kick": False, "nick": False,
    "nick_text": "caga palos", "nick_list": [], "nick_rotate_sec": 5.0,
    "nick_idx": 0, "last_nick_swap": 0.0, "chat_blacklist": False,
}

HARDBAN_TARGETS = set()
HARDBAN_STATE = {
    "active": False,
    "guild_id": 0,
    "targets": set(),
    "mode": "api",
    "prefix": ".ban",
    "interval_sec": 4.0,
    "ban_count": 0,
    "last_ban_at": "",
}
HARDBAN_FILE = str(hardban_file())

PROTECTED_USERS = set()
ELEVATOR_STATE = {"active": False, "guild_id": 0, "targets": set(), "channels": []}
PINGPONG_STATE = {"active": False, "guild_id": 0, "targets": set(), "ch_a": 0, "ch_b": 0}
AUTOPULL_STATE = {"active": False, "targets": set()}
ANCHOR_STATE = {"active": False, "guild_id": 0, "user_id": 0, "channel_id": 0}
LEASH_STATE = {"active": False, "guild_id": 0, "target_id": 0}
FARM_VC_STATE = {"active": False, "channel_id": 0, "mute": True, "deaf": True}
AFK_STATE = {"active": False, "message": "Estoy AFK, te contesto luego.", "cooldowns": {}}
STALKER_TARGETS = set()
STALKER_CACHE = {}
STALKER_LAST_FAIL = {}

start_time = None
window_reference = None
_TOKEN_INFO_CACHE = {}
_SPOTIFY_STOP = threading.Event()
_LAST_SPOTIFY_PAYLOAD = None

KNOWN_TOKENS_FILE = str(token_store_file())


# --- LECTOR Y CONTROL LOCAL DE SPOTIFY (WINDOWS SMTC / FALLBACK) ---
async def _query_smtc_spotify_async():
    try:
        from winsdk.windows.media.control import (
            GlobalSystemMediaTransportControlsSessionManager as MediaManager,
            GlobalSystemMediaTransportControlsSessionPlaybackStatus as PlaybackStatus,
        )
        sessions = await MediaManager.request_async()
        all_sessions = sessions.get_sessions()
        target = None
        for s in all_sessions:
            app_id = (s.source_app_user_model_id or "").lower()
            if "spotify" in app_id:
                target = s
                break
        if target is None:
            target = sessions.get_current_session()
            if target is None or "spotify" not in (target.source_app_user_model_id or "").lower():
                return {"listening": False, "playing": False, "track": "", "artist": "", "album": "", "source": "App local"}
        props = await target.try_get_media_properties_async()
        pb = target.get_playback_info()
        is_playing = bool(pb and pb.playback_status == PlaybackStatus.PLAYING)
        title = (props.title or "").strip() if props else ""
        artist = (props.artist or "").strip() if props else ""
        album = (props.album_title or "").strip() if props else ""
        return {
            "listening": bool(title or artist),
            "playing": is_playing,
            "track": title,
            "artist": artist,
            "album": album,
            "source": "Spotify PC (SMTC)",
        }
    except Exception:
        return None


def _get_spotify_via_window_title():
    if sys.platform != "win32":
        return {"listening": False, "playing": False, "track": "", "artist": "", "album": "", "source": "No Windows"}
    try:
        import ctypes
        from ctypes import wintypes

        user32 = ctypes.windll.user32
        titles = []

        EnumWindowsProc = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

        def callback(hwnd, lParam):
            if user32.IsWindowVisible(hwnd):
                length = user32.GetWindowTextLengthW(hwnd)
                if length > 0:
                    buf = ctypes.create_unicode_buffer(length + 1)
                    user32.GetWindowTextW(hwnd, buf, length + 1)
                    txt = buf.value.strip()
                    if " - " in txt:
                        cls_buf = ctypes.create_unicode_buffer(256)
                        user32.GetClassNameW(hwnd, cls_buf, 256)
                        if cls_buf.value == "Chrome_WidgetWin_1" or "spotify" in txt.lower():
                            # Filtrar solo si el proceso es Spotify.exe
                            pid = wintypes.DWORD()
                            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
                            titles.append((pid.value, txt))
            return True

        user32.EnumWindows(EnumWindowsProc(callback), 0)
        for pid, txt in titles:
            if txt in ("Spotify", "Spotify Free", "Spotify Premium"):
                continue
            try:
                out = subprocess.check_output(
                    ["tasklist", "/FI", f"PID eq {pid}", "/FO", "CSV", "/NH"],
                    creationflags=0x08000000,
                    timeout=1.5,
                ).decode("utf-8", errors="ignore").lower()
                if "spotify.exe" in out:
                    parts = txt.split(" - ", 1)
                    return {
                        "listening": True,
                        "playing": True,
                        "track": parts[1].strip() if len(parts) > 1 else txt,
                        "artist": parts[0].strip() if len(parts) > 1 else "",
                        "album": "",
                        "source": "Spotify PC (Ventana)",
                    }
            except Exception:
                continue
    except Exception:
        pass
    return {"listening": False, "playing": False, "track": "", "artist": "", "album": "", "source": "App local"}


def get_local_spotify_state():
    if sys.platform == "win32":
        try:
            loop = asyncio.new_event_loop()
            res = loop.run_until_complete(_query_smtc_spotify_async())
            loop.close()
            if res is not None:
                return res
        except Exception:
            pass
    return _get_spotify_via_window_title()


def _send_media_key_win32(action: str) -> bool:
    if sys.platform != "win32":
        return False
    vk_map = {
        "play_pause": 0xB3,  # VK_MEDIA_PLAY_PAUSE
        "next": 0xB0,        # VK_MEDIA_NEXT_TRACK
        "prev": 0xB1,        # VK_MEDIA_PREV_TRACK
    }
    vk = vk_map.get(action)
    if not vk:
        return False
    try:
        import ctypes
        ctypes.windll.user32.keybd_event(vk, 0, 0, 0)
        ctypes.windll.user32.keybd_event(vk, 0, 2, 0)
        return True
    except Exception:
        return False


async def _control_smtc_spotify_async(action: str):
    try:
        from winsdk.windows.media.control import (
            GlobalSystemMediaTransportControlsSessionManager as MediaManager,
        )
        sessions = await MediaManager.request_async()
        target = None
        for s in sessions.get_sessions():
            if "spotify" in (s.source_app_user_model_id or "").lower():
                target = s
                break
        if target is None:
            return False
        if action == "play_pause":
            await target.try_toggle_play_pause_async()
            return True
        elif action == "next":
            await target.try_skip_next_async()
            return True
        elif action == "prev":
            await target.try_skip_previous_async()
            return True
    except Exception:
        return False
    return False


def control_local_spotify(action: str):
    ok = False
    if sys.platform == "win32":
        try:
            loop = asyncio.new_event_loop()
            ok = loop.run_until_complete(_control_smtc_spotify_async(action))
            loop.close()
        except Exception:
            ok = False
        if not ok:
            ok = _send_media_key_win32(action)
    time.sleep(0.25)
    st = get_local_spotify_state()
    ui_push_event("actualizar_spotify_ui", st)
    return {"ok": ok, "state": st}


def spotify_local_worker():
    global _LAST_SPOTIFY_PAYLOAD
    while not _SPOTIFY_STOP.is_set():
        try:
            st = get_local_spotify_state() or {}
            # Prefer Web API when connected (covers + accurate progress)
            if _SPOTIFY_WEB is not None:
                try:
                    api_st = _SPOTIFY_WEB.playback()
                    if api_st and (api_st.get("track") or api_st.get("title")):
                        # If the Web API cache says "paused" but Windows SMTC
                        # reports Spotify actively playing, keep the live local state.
                        api_playing = bool(api_st.get("playing"))
                        local_playing = bool(st.get("playing"))
                        if api_playing or not local_playing:
                            st = {
                                "listening": True,
                                "playing": api_playing,
                                "track": api_st.get("track") or api_st.get("title") or "",
                                "artist": api_st.get("artist") or "",
                                "album": api_st.get("album") or "",
                                "track_id": api_st.get("track_id") or "",
                                "album_art": api_st.get("album_art") or api_st.get("albumArt") or api_st.get("art_url") or "",
                                "thumbnail": api_st.get("album_art") or api_st.get("albumArt") or "",
                                "art_url": api_st.get("album_art") or api_st.get("albumArt") or "",
                                "position": api_st.get("position") or api_st.get("progressMs") or 0,
                                "duration": api_st.get("duration") or api_st.get("durationMs") or 0,
                                "source": "Spotify API",
                            }
                except Exception:
                    pass
            sig = json.dumps(st, sort_keys=True, default=str)
            if sig != _LAST_SPOTIFY_PAYLOAD:
                _LAST_SPOTIFY_PAYLOAD = sig
                ui_push_event("actualizar_spotify_ui", st)
        except Exception:
            pass
        time.sleep(1.2)


def reset_all_runtime_state(clear_tasks_ui: bool = True):
    global CANCEL_BATCH_FLAG, PAUSE_DM_FLAG, GHOST_LOGGER_ENABLED
    CANCEL_BATCH_FLAG = True
    PAUSE_DM_FLAG = False
    GHOST_LOGGER_ENABLED = False

    CAGA_PALOS["active"] = False
    CAGA_PALOS["guild_id"] = 0
    CAGA_PALOS["targets"].clear()
    CAGA_PALOS["mute"] = False
    CAGA_PALOS["deaf"] = False
    CAGA_PALOS["kick"] = False
    CAGA_PALOS["nick"] = False
    CAGA_PALOS["nick_list"] = []
    CAGA_PALOS["nick_idx"] = 0
    CAGA_PALOS["last_nick_swap"] = 0.0
    CAGA_PALOS["chat_blacklist"] = False

    HARDBAN_STATE["active"] = False
    HARDBAN_STATE["guild_id"] = 0
    HARDBAN_STATE["targets"].clear()
    HARDBAN_STATE["ban_count"] = 0
    HARDBAN_STATE["last_ban_at"] = ""
    HARDBAN_TARGETS.clear()

    PROTECTED_USERS.clear()
    ELEVATOR_STATE["active"] = False
    ELEVATOR_STATE["guild_id"] = 0
    ELEVATOR_STATE["targets"].clear()
    ELEVATOR_STATE["channels"] = []

    PINGPONG_STATE["active"] = False
    PINGPONG_STATE["guild_id"] = 0
    PINGPONG_STATE["targets"].clear()
    PINGPONG_STATE["ch_a"] = 0
    PINGPONG_STATE["ch_b"] = 0

    AUTOPULL_STATE["active"] = False
    AUTOPULL_STATE["targets"].clear()

    ANCHOR_STATE["active"] = False
    ANCHOR_STATE["guild_id"] = 0
    ANCHOR_STATE["user_id"] = 0
    ANCHOR_STATE["channel_id"] = 0

    LEASH_STATE["active"] = False
    LEASH_STATE["guild_id"] = 0
    LEASH_STATE["target_id"] = 0

    FARM_VC_STATE["active"] = False
    FARM_VC_STATE["channel_id"] = 0

    AFK_STATE["active"] = False
    AFK_STATE["cooldowns"].clear()

    STALKER_TARGETS.clear()
    STALKER_CACHE.clear()
    STALKER_LAST_FAIL.clear()

    ACTIVE_TASKS.clear()
    if clear_tasks_ui:
        sync_tasks_ui()


def load_known_tokens():
    try:
        data = load_protected_json(token_store_file(), default=[])
        return data if isinstance(data, list) else []
    except Exception:
        return []


def save_known_tokens(tokens_list):
    try:
        save_protected_json(token_store_file(), tokens_list if isinstance(tokens_list, list) else [])
    except Exception:
        pass


def upsert_known_token(info):
    tokens = load_known_tokens()
    tk = (info.get("token") or "").strip()
    if not tk:
        return
    info = dict(info)
    info["token"] = tk
    for i, t in enumerate(tokens):
        if (t.get("token") or "").strip() == tk or (info.get("id") and t.get("id") == info.get("id")):
            merged = dict(t)
            merged.update({k: v for k, v in info.items() if v not in (None, "")})
            tokens[i] = merged
            save_known_tokens(tokens)
            return
    tokens.append(info)
    save_known_tokens(tokens)


def remove_known_token(token_str):
    tk = (token_str or "").strip()
    if not tk:
        return []
    tokens = [t for t in load_known_tokens() if (t.get("token") or "").strip() != tk]
    save_known_tokens(tokens)
    return tokens


def load_hardban_targets():
    try:
        if os.path.exists(HARDBAN_FILE):
            with open(HARDBAN_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, list):
                return [str(x).strip() for x in data if str(x).strip().isdigit()]
    except Exception:
        pass
    return []


def save_hardban_targets(ids):
    clean = []
    seen = set()
    for x in ids or []:
        s = str(x).strip()
        if s.isdigit() and s not in seen:
            seen.add(s)
            clean.append(s)
    try:
        with open(HARDBAN_FILE, "w", encoding="utf-8") as f:
            json.dump(clean, f, indent=2, ensure_ascii=False)
    except Exception:
        pass
    return clean


def _hardban_payload():
    gid = HARDBAN_STATE["guild_id"] or SERVER_ID_GLOBAL
    return {
        "active": bool(HARDBAN_STATE["active"]),
        "guild_id": str(gid or ""),
        "targets": [str(x) for x in sorted(HARDBAN_STATE["targets"])],
        "mode": HARDBAN_STATE["mode"],
        "prefix": HARDBAN_STATE["prefix"],
        "interval_sec": HARDBAN_STATE["interval_sec"],
        "ban_count": HARDBAN_STATE["ban_count"],
        "last_ban_at": HARDBAN_STATE["last_ban_at"],
    }


def ui_log(msg: str):
    if window_reference:
        try:
            window_reference.evaluate_js(f'addLog({json.dumps(msg)})')
        except Exception:
            pass


def ui_push_event(fn_name: str, payload_obj):
    if window_reference:
        try:
            window_reference.evaluate_js(f'{fn_name}({json.dumps(payload_obj)})')
        except Exception:
            pass


def _ui_clear_switching(window=None):
    try:
        w = window or window_reference
        if w:
            w.evaluate_js(
                "if (typeof setAccountSwitchingState === 'function') setAccountSwitchingState(false);"
            )
    except Exception:
        pass


def ui_hardban_push(fn_name: str, payload_obj):
    ui_push_event(fn_name, payload_obj)


def ui_toast(title: str, message: str, level: str = "info"):
    ui_push_event("showToast", {"title": title, "message": message, "level": level})


def notify_rate_limit(seconds: float = 3.0):
    global RATE_LIMIT_TODAY
    day = datetime.now().strftime("%Y-%m-%d")
    if RATE_LIMIT_TODAY.get("day") != day:
        RATE_LIMIT_TODAY = {"day": day, "count": 0}
    RATE_LIMIT_TODAY["count"] += 1
    ui_push_event("setRateLimitStatus", {"limited": True, "seconds": round(float(seconds), 1), "today": RATE_LIMIT_TODAY["count"]})
    ui_toast("Rate Limit 429", f"Esperando {round(float(seconds), 1)}s", "warn")


def sync_tasks_ui():
    ui_push_event("actualizar_tasks_ui", list(ACTIVE_TASKS.values()))
    ui_push_event("actualizar_task_stats", {
        "active": len(ACTIVE_TASKS),
        "completed": TASK_STATS["completed"],
        "errors": TASK_STATS["errors"],
        "total": len(ACTIVE_TASKS) + TASK_STATS["completed"] + TASK_STATS["errors"],
    })


def register_task(task_id: str, name: str, detail: str):
    ACTIVE_TASKS[task_id] = {"id": task_id, "name": name, "detail": detail, "active": True}
    sync_tasks_ui()


def remove_task(task_id: str, completed: bool = True):
    if task_id in ACTIVE_TASKS:
        del ACTIVE_TASKS[task_id]
        if completed:
            TASK_STATS["completed"] += 1
        sync_tasks_ui()


def send_webhook(content_text: str):
    if not WEBHOOK_URL:
        return
    try:
        req = urllib.request.Request(
            WEBHOOK_URL,
            data=json.dumps({"content": content_text}).encode("utf-8"),
            headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0"}
        )
        urllib.request.urlopen(req, timeout=5)
    except Exception:
        pass


def snowflake_to_date(snowflake_id: str) -> str:
    try:
        ms = (int(snowflake_id) >> 22) + 1420070400000
        dt = datetime.fromtimestamp(ms / 1000.0, tz=timezone.utc)
