"""codeinw entry. Loads app parts, adds in-app updater, then starts."""
from pathlib import Path
import asyncio
import json
import os
import sys
import html
import logging
import re
import subprocess
import threading
import time
import urllib.request
from datetime import datetime, timezone

# The updater launches a copy of this same one-file EXE in helper mode.
# Exit before importing Discord/webview or starting the normal application.
if len(sys.argv) > 1 and sys.argv[1] == "--codeinw-update-helper":
    import updater as _update_helper
    _helper_code = _update_helper.run_update_helper_cli(sys.argv[2] if len(sys.argv) > 2 else "")
    raise SystemExit(_helper_code)

import discord
from discord.ext import commands

_ROOT = Path(__file__).resolve().parent
# PyInstaller one-file extracts the exact release payload into _MEIPASS.
# Keep that bundled payload authoritative: the updater replaces only the EXE,
# so a leftover external "web" or "parts" folder may belong to an older build.
_BUNDLE_ROOT = Path(getattr(sys, "_MEIPASS", _ROOT))
if getattr(sys, "frozen", False):
    _exe_dir = Path(sys.executable).parent
    if (_exe_dir / "web" / "index.html").exists() or (_exe_dir / "app_part_1.py").exists():
        _ROOT = _exe_dir
os.chdir(_ROOT)
_parts_dir = _BUNDLE_ROOT / "parts"
if not _parts_dir.exists():
    _parts_dir = _ROOT / "parts"
_parts = sorted(_parts_dir.glob("app_part_*.py"))
_src = "\n".join(p.read_text(encoding="utf-8") for p in _parts)
_ns = {
    "__name__": "codeinw_app",
    "__file__": str(_ROOT / "app.py"),
    "html": html,
    "logging": logging,
    "re": re,
    "subprocess": subprocess,
    "threading": threading,
    "time": time,
    "urllib": __import__("urllib"),
    "datetime": datetime,
    "timezone": timezone,
    "discord": discord,
    "commands": commands,
}
exec(compile(_src, str(_ROOT / "app.py"), "exec"), _ns)

import updater as _updater

from core.paths import (
    app_data_dir as _app_data_dir,
    avatar_cache_dir as _user_avatar_cache_dir,
    backups_dir as _backups_dir,
    hardban_file as _hardban_file,
    migrate_legacy_directory as _migrate_legacy_directory,
    migrate_legacy_file as _migrate_legacy_file,
    scraped_dir as _scraped_dir,
    token_store_file as _token_store_file,
)
from core.secure_store import load_protected_json, read_legacy_json, save_protected_json

_TOKEN_STORE = _token_store_file()
_TOKEN_LEGACY_PATHS = [
    _app_data_dir() / "known_tokens.json",
    _ROOT / "known_tokens.json",
]
if getattr(sys, "frozen", False):
    _TOKEN_LEGACY_PATHS.append(Path(sys.executable).resolve().parent / "known_tokens.json")


def _read_tokens(path):
    # None means unreadable/corrupt; keep that legacy file untouched for recovery.
    data = read_legacy_json(path, default=None)
    return data if isinstance(data, list) else None


def _merge_tokens(*groups):
    out = []
    seen = set()
    for group in groups:
        for item in group or []:
            if not isinstance(item, dict):
                continue
            token = (item.get("token") or "").strip()
            key = token or str(item.get("id") or "")
            if not key or key in seen:
                continue
            seen.add(key)
            item = dict(item)
            item["token"] = token
            out.append(item)
    out.sort(key=lambda x: x.get("last_login") or "", reverse=True)
    return out


def load_known_tokens():
    try:
        protected = load_protected_json(_TOKEN_STORE, default=[])
        if not isinstance(protected, list):
            protected = []
    except Exception as exc:
        logging.error("No se pudo descifrar el almacén de cuentas: %s", exc)
        protected = []

    legacy_groups = []
    legacy_found = []
    for legacy_path in _TOKEN_LEGACY_PATHS:
        if legacy_path.is_file():
            legacy_data = _read_tokens(legacy_path)
            if legacy_data is None:
                logging.warning("Se conserva el archivo antiguo de cuentas porque no se pudo leer: %s", legacy_path)
                continue
            legacy_groups.append(legacy_data)
            legacy_found.append(legacy_path)

    merged = _merge_tokens(protected, *legacy_groups)
    if legacy_found:
        try:
            save_protected_json(_TOKEN_STORE, merged)
        except Exception as exc:
            # Keep the old files intact unless the DPAPI copy was written successfully.
            logging.error("No se pudo migrar el almacén antiguo de cuentas: %s", exc)
        else:
            for legacy_path in legacy_found:
                try:
                    legacy_path.unlink(missing_ok=True)
                except OSError:
                    pass
    return merged


def save_known_tokens(tokens_list):
    try:
        save_protected_json(_TOKEN_STORE, _merge_tokens(tokens_list))
    except Exception as exc:
        logging.error("No se pudieron guardar las cuentas protegidas: %s", exc)


# Bring forward old relative data before any feature reads it. The canonical
# destination is always under the current Windows user's profile, never _MEIPASS.
_legacy_roots = [_ROOT]
if getattr(sys, "frozen", False):
    _legacy_roots.append(Path(sys.executable).resolve().parent)
_legacy_roots = list(dict.fromkeys(p.resolve() for p in _legacy_roots))
_migrate_legacy_file(_hardban_file(), [root / "hardban_targets.json" for root in _legacy_roots])
_migrate_legacy_directory(_backups_dir(), [root / "backups" for root in _legacy_roots])
_migrate_legacy_directory(_scraped_dir(), [root / "scraped" for root in _legacy_roots])
_migrate_legacy_directory(
    _user_avatar_cache_dir(),
    [_app_data_dir() / "avatar_cache", *[root / "data" / "avatar_cache" for root in _legacy_roots]],
)

_ns["load_known_tokens"] = load_known_tokens
_ns["save_known_tokens"] = save_known_tokens
_ns["KNOWN_TOKENS_FILE"] = str(_TOKEN_STORE)
_ns["HARDBAN_FILE"] = str(_hardban_file())

def _bot():
    return _ns.get("bot")

def _person(obj):
    user = getattr(obj, "user", None)
    if user is not None and getattr(user, "id", None):
        return user
    return obj

def _name(user):
    for attr in ("global_name", "display_name", "name", "username"):
        val = getattr(user, attr, None)
        if val and "Relationship" not in str(val):
            return str(val)
    uid = getattr(user, "id", None)
    return str(uid) if uid else "usuario"

def _avatar_cache_dir():
    return _user_avatar_cache_dir()

def _avatar_to_data(url, uid):
    """Return cached data URL if available, otherwise CDN url (non-blocking)."""
    if not url:
        return ""
    try:
        import hashlib, base64
        key = hashlib.md5(f"{uid}:{url}".encode()).hexdigest()[:16]
        ext = "png"
        low = url.lower()
        if ".gif" in low: ext = "gif"
        elif ".webp" in low: ext = "webp"
        elif ".jpg" in low or ".jpeg" in low: ext = "jpg"
        path = _avatar_cache_dir() / f"{key}.{ext}"
        if path.is_file() and path.stat().st_size > 80:
            mime = {"png":"image/png","gif":"image/gif","webp":"image/webp","jpg":"image/jpeg"}.get(ext, "image/png")
            b64 = base64.b64encode(path.read_bytes()).decode()
            return f"data:{mime};base64,{b64}"
        # Not cached: kick off background download, return CDN now
        def _bg():
            try:
                import urllib.request
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=6) as r:
                    data = r.read()
                if len(data) > 80:
                    path.write_bytes(data)
            except Exception:
                pass
        threading.Thread(target=_bg, daemon=True).start()
    except Exception:
        pass
    return url

def _avatar(user):
    try:
        url = str(user.display_avatar.url)
        if url:
            uid = getattr(user, "id", None) or "0"
            return _avatar_to_data(url, uid)
    except Exception:
        pass
    uid = getattr(user, "id", None)
    if uid:
        fallback = f"https://cdn.discordapp.com/embed/avatars/{(int(uid) >> 22) % 6}.png"
        return _avatar_to_data(fallback, uid)
    return ""

def _ready(bot):
    try:
        return bool(bot and bot.is_ready())
    except Exception:
        return False

def _direct_list_avatar(user):
    """Return the Discord CDN URL without spawning cache-download threads."""
    try:
        url = str(user.display_avatar.url)
        return url if url.startswith("https://") else ""
    except Exception:
        return ""


def _page_window(offset=0, limit=40):
    try:
        start = max(0, int(offset))
    except (TypeError, ValueError):
        start = 0
    try:
        size = min(60, max(1, int(limit)))
    except (TypeError, ValueError):
        size = 40
    return start, size


def list_open_dms(self, offset=0, limit=40):
    bot = _bot()
    if not _ready(bot):
        return {"ok": False, "items": [], "message": "Sin sesión", "count": 0, "offset": 0, "limit": 40, "has_more": False}
    offset, limit = _page_window(offset, limit)
    channels = [
        ch for ch in list(getattr(bot, "private_channels", []) or [])
        if type(ch).__name__ in ("DMChannel", "GroupChannel")
    ]
    total = len(channels)
    page = channels[offset:offset + limit]
    items = []
    for channel in page:
        if type(channel).__name__ == "DMChannel":
            user = _person(getattr(channel, "recipient", None))
            items.append({
                "id": str(getattr(channel, "id", "")),
                "name": _name(user) if user else "DM",
                "avatar": _direct_list_avatar(user) if user else "",
                "kind": "dm",
            })
        else:
            items.append({
                "id": str(getattr(channel, "id", "")),
                "name": getattr(channel, "name", None) or "Grupo",
                "avatar": "",
                "kind": "group",
            })
    return {
        "ok": True, "items": items, "count": total, "total": total,
        "offset": offset, "limit": limit, "has_more": offset + len(items) < total,
    }


def list_friends(self, offset=0, limit=40):
    bot = _bot()
    if not _ready(bot):
        return {"ok": False, "items": [], "message": "Sin sesión", "count": 0, "offset": 0, "limit": 40, "has_more": False}
    offset, limit = _page_window(offset, limit)
    friends = list(getattr(bot, "friends", []) or [])
    total = len(friends)
    items = []
    for relation in friends[offset:offset + limit]:
        user = _person(relation)
        user_id = getattr(user, "id", None) or getattr(relation, "id", "")
        items.append({
            "id": str(user_id),
            "name": _name(user),
            "avatar": _direct_list_avatar(user),
        })
    return {
        "ok": True, "items": items, "count": total, "total": total,
        "offset": offset, "limit": limit, "has_more": offset + len(items) < total,
    }


def _run_on_bot(coro_factory, timeout=25):
    bot = _bot()
    if not bot or not getattr(bot, "loop", None):
        return "Sin sesión"
    fut = asyncio.run_coroutine_threadsafe(coro_factory(), bot.loop)
    return fut.result(timeout=timeout)

def close_one_dm(self, channel_id):
    def make():
        async def _do():
            bot = _bot()
            for ch in list(getattr(bot, "private_channels", []) or []):
                if str(getattr(ch, "id", "")) == str(channel_id):
                    await ch.close()
                    return "DM cerrada"
            return "No encontrada"
        return _do()
    try:
        return _run_on_bot(make)
    except Exception as e:
        return f"Error: {e}"

def close_all_dms(self, delay_ms=300):
    def make():
        async def _do():
            bot = _bot()
            try:
                delay = max(0, int(delay_ms)) / 1000.0
            except Exception:
                delay = 0.3
            closed = 0
            for ch in list(getattr(bot, "private_channels", []) or []):
                if type(ch).__name__ not in ("DMChannel", "GroupChannel"):
                    continue
                try:
                    await ch.close()
                    closed += 1
                    if delay:
                        await asyncio.sleep(delay)
                except Exception:
                    pass
            return f"{closed} DMs cerradas"
        return _do()
    try:
        return _run_on_bot(make, timeout=300)
    except Exception as e:
        return f"Error: {e}"

def remove_one_friend(self, user_id):
    def make():
        async def _do():
            bot = _bot()
            for rel in list(getattr(bot, "friends", []) or []):
                user = _person(rel)
                rid = str(getattr(user, "id", "") or getattr(rel, "id", ""))
                if rid == str(user_id):
                    await rel.remove_friend()
                    return "Amigo eliminado"
            return "No encontrado"
        return _do()
    try:
        return _run_on_bot(make)
    except Exception as e:
        return f"Error: {e}"


_Api = _ns["Api"]
_Api.check_update = lambda self: _updater.check()
_Api.apply_update = lambda self: _updater.apply_and_restart()

def get_me(self):
    bot = _bot()
    if not bot or not getattr(bot, "user", None):
        return {}
    u = bot.user
    return {"id": str(u.id), "name": getattr(u, "name", "") or getattr(u, "global_name", "")}


def get_version(self):
    frozen = getattr(sys, "frozen", False)
    candidates = []
    if frozen:
        if hasattr(sys, "_MEIPASS"):
            candidates.append(Path(sys._MEIPASS) / ".version")
        candidates.append(Path(sys.executable).parent / ".version")
    candidates.append(Path(os.environ.get("APPDATA", Path.home() / "AppData/Roaming")) / "codeinw" / ".version")
    local = ""
    for ver_file in candidates:
        try:
            if ver_file.is_file():
                local = ver_file.read_text(encoding="utf-8").strip()
                if local:
                    break
        except Exception:
            continue
    return {"version": local or "dev", "frozen": frozen}

_Api.get_version = get_version
_Api.get_me = get_me
_Api.list_open_dms = list_open_dms
_Api.list_friends = list_friends
_Api.close_one_dm = close_one_dm
_Api.close_all_dms = close_all_dms
_Api.remove_one_friend = remove_one_friend
import tools_extra
tools_extra.bind(_ns, _bot, _person, _name, _avatar, _ready, _run_on_bot)
_Api.scan_local_tokens = tools_extra.scan_local_tokens
_Api.open_dms = tools_extra.open_dms
_Api.clear_friend_dms = tools_extra.clear_friend_dms
_Api.list_guilds = tools_extra.list_guilds
_Api.list_voice = tools_extra.list_voice
_Api.rich_profile = tools_extra.rich_profile
_Api.tray_toggle = tools_extra.tray_toggle
_Api.backup_dm = tools_extra.backup_dm
_Api.list_backups = tools_extra.list_backups

def _listar_cuentas_guardadas(self):
    try:
        known = load_known_tokens() or []
    except Exception:
        known = []
    out = []
    for t in known:
        if not isinstance(t, dict):
            continue
        item = dict(t)
        item["from_cache"] = True
        item["source"] = item.get("source") or "Guardada"
        # ensure UI has a display name
        item["username"] = item.get("username") or item.get("global_name") or item.get("name") or (item.get("id") or "cuenta")
        item["global_name"] = item.get("global_name") or item.get("username") or item.get("name") or ""
        out.append(item)
    return out
_Api.listar_cuentas_guardadas = _listar_cuentas_guardadas


if __name__ == "__main__":
    import os
    import sys
    import threading
    import traceback

    webview = _ns["webview"]
    print("=== codeinw START ===")
    try:
        if hasattr(sys, "_MEIPASS"):
            # Prefer the web assets bundled in the current EXE. External sidecar
            # folders are used only as a fallback when the bundle lacks the file.
            bundled_html = _BUNDLE_ROOT / "web" / "index.html"
            ext_html = Path(sys.executable).parent / "web" / "index.html"
            if bundled_html.is_file():
                html_path = str(bundled_html)
            elif ext_html.is_file():
                html_path = str(ext_html)
            else:
                raise FileNotFoundError("No se encontró web/index.html dentro del EXE ni junto a él")
        else:
            candidates = [
                os.path.abspath(os.path.join("web", "index.html")),
                os.path.abspath("index.html"),
                str(_ROOT / "web" / "index.html"),
                str(_ROOT / "index.html"),
            ]
            html_path = next((p for p in candidates if os.path.exists(p)), candidates[0])
        print("HTML path:", html_path, "exists:", os.path.exists(html_path))
        api = _Api()
        icon_file = None
        for p in [os.path.join(os.path.dirname(sys.executable), "icon", "app.ico"),
                  os.path.join(_ROOT, "icon", "app.ico"),
                  "icon/app.ico"]:
            if os.path.exists(p):
                icon_file = p
                break
        window = webview.create_window(
            title="codeinw",
            url=html_path,
            js_api=api,
            width=1280,
            height=820,
            min_size=(1060, 700),
            resizable=True,
            frameless=True,
            easy_drag=False,
            background_color="#000000",
        )
        _ns["window_reference"] = window

        def _boot():
            try:
                for name in ("updater.js", "visualizer.js"):
                    # Load helper scripts from this EXE's bundled web folder first.
                    # An old external folder must never mask the release payload.
                    js_path = _BUNDLE_ROOT / "web" / "js" / name
                    if not js_path.is_file():
                        js_path = _ROOT / "web" / "js" / name
                    js = js_path.read_text(encoding="utf-8")
                    window.evaluate_js(js)
                # force account list refresh after UI is ready
                window.evaluate_js("""
                    setTimeout(function(){
                        if (typeof refreshSavedAccounts === 'function') {
                            refreshSavedAccounts('splashTokenList');
                            refreshSavedAccounts('popoverTokenList');
                        }
                        // apply saved visualizer preference
                        try {
                            var on = localStorage.getItem('codeinw_music_on');
                            if (typeof toggleMusicViz === 'function' && on !== null) {
                                toggleMusicViz(on !== '0');
                            }
                            if (typeof syncMusicUi === 'function') syncMusicUi();
                        } catch(e){}
                    }, 600);
                """)
            except Exception:
                traceback.print_exc()
            finally:
                # The page and its Spotify UI handler are now available. Starting
                # the worker earlier can lose its first event and leave the dock blank.
                worker = _ns.get("spotify_local_worker")
                if worker and not _ns.get("_spotify_worker_started", False):
                    _ns["_spotify_worker_started"] = True
                    threading.Thread(target=worker, daemon=True, name="codeinw-spotify").start()

        print("Window created. Starting webview...")
        webview.start(_boot, debug=False)
    except Exception:
        traceback.print_exc()
        input("Presiona Enter para cerrar...")
