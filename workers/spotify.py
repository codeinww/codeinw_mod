"""Local Spotify reader / controller (Windows SMTC + window-title fallback)."""
import asyncio
import json
import subprocess
import sys
import time
import threading

from core import state
from core.ui_bridge import ui_push_event

async def _thumbnail_to_data_url_async(thumbnail) -> str:
    """SMTC thumbnail -> data URL (runs inside existing asyncio loop)."""
    if thumbnail is None:
        return ""
    try:
        stream = await thumbnail.open_read_async()
        size = int(stream.size)
        if size <= 0 or size > 4_000_000:
            return ""
        from winsdk.windows.storage.streams import Buffer, InputStreamOptions
        buf = Buffer(size)
        await stream.read_async(buf, size, InputStreamOptions.NONE)
        raw = bytes(buf)
        if not raw:
            return ""
        import base64
        b64 = base64.b64encode(raw).decode("ascii")
        mime = "image/png" if raw[:4] == bytes([0x89, 0x50, 0x4E, 0x47]) else "image/jpeg"
        return "data:%s;base64,%s" % (mime, b64)
    except Exception:
        return ""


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
                return {"listening": False, "playing": False, "track": "", "artist": "", "album": "", "album_art": "", "thumbnail": "", "art_url": "", "source": "App local"}
        props = await target.try_get_media_properties_async()
        pb = target.get_playback_info()
        is_playing = bool(pb and pb.playback_status == PlaybackStatus.PLAYING)
        title = (props.title or "").strip() if props else ""
        artist = (props.artist or "").strip() if props else ""
        album = (props.album_title or "").strip() if props else ""
        art_url = ""
        try:
            if props and getattr(props, "thumbnail", None) is not None:
                art_url = await _thumbnail_to_data_url_async(props.thumbnail)
        except Exception:
            art_url = ""
        position_ms = 0
        duration_ms = 0
        try:
            timeline = target.get_timeline_properties()
            if timeline:
                position_ms = int(getattr(timeline, "position", 0).total_seconds() * 1000) if getattr(timeline, "position", None) else 0
                start = getattr(timeline, "start_time", None)
                end = getattr(timeline, "end_time", None)
                if start is not None and end is not None:
                    duration_ms = int((end - start).total_seconds() * 1000)
        except Exception:
            pass
        return {
            "listening": bool(title or artist),
            "playing": is_playing,
            "track": title,
            "artist": artist,
            "album": album,
            "album_art": art_url,
            "thumbnail": art_url,
            "art_url": art_url,
            "position": position_ms,
            "duration": duration_ms,
            "source": "Spotify PC (SMTC)",
        }
    except Exception:
        return None


def _get_spotify_via_window_title():
    if sys.platform != "win32":
        return {"listening": False, "playing": False, "track": "", "artist": "", "album": "", "album_art": "", "thumbnail": "", "art_url": "", "source": "No Windows"}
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
                        "album_art": "",
                        "thumbnail": "",
                        "art_url": "",
                        "source": "Spotify PC (Ventana)",
                    }
            except Exception:
                continue
    except Exception:
        pass
    return {"listening": False, "playing": False, "track": "", "artist": "", "album": "", "album_art": "", "thumbnail": "", "art_url": "", "source": "App local"}


def get_local_spotify_state():
    try:
        api = SPOTIFY_WEB.playback()
        if api and api.get("listening"):
            return api
    except Exception:
        pass
    return _get_local_spotify_state_smtc()

def _get_local_spotify_state_smtc():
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
        "play_pause": 0xB3,
        "next": 0xB0,
        "prev": 0xB1,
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
    while not state._SPOTIFY_STOP.is_set():
        try:
            st = get_local_spotify_state()
            sig = json.dumps(st, sort_keys=True)
            if sig != state._LAST_SPOTIFY_PAYLOAD:
                state._LAST_SPOTIFY_PAYLOAD = sig
                ui_push_event("actualizar_spotify_ui", st)
        except Exception:
            pass
        time.sleep(2.5)


# --- Spotify Web API (PKCE) for album art + progress ---
import base64, hashlib, secrets, time, webbrowser, os
import urllib.request
import urllib.parse
import urllib.error
from http.server import HTTPServer, BaseHTTPRequestHandler
from pathlib import Path as _Path
from core.paths import app_data_dir, roaming_root, spotify_token_file
from core.secure_store import load_protected_json, save_protected_json

SPOTIFY_CLIENT_ID = "6b566a2181484e4a8c2d581e7bd4b5c4"
SPOTIFY_REDIRECT = "http://127.0.0.1:8765/callback"

def _spotify_config_dir():
    return app_data_dir()


class SpotifyWeb:
    def __init__(self):
        self.path = spotify_token_file()
        self.lock = threading.RLock()
        self.token = {}
        self.status = "Desconectado"
        self.connecting = False
        self.cached = None
        self.next_poll = 0
        legacy_path = roaming_root() / "DiscordVoiceManager" / "spotify_oauth.json"
        try:
            loaded = load_protected_json(self.path, default={}, legacy_paths=[legacy_path])
            self.token = loaded if isinstance(loaded, dict) else {}
        except Exception:
            # A failed DPAPI decrypt must never overwrite the original protected file.
            self.token = {}

    def request(self, url, data=None, token=None):
        headers = {"User-Agent": "codeinw/1.0"}
        if token:
            headers["Authorization"] = "Bearer " + token
        body = urllib.parse.urlencode(data).encode() if data is not None else None
        with urllib.request.urlopen(urllib.request.Request(url, data=body, headers=headers), timeout=10) as r:
            raw = r.read()
            return json.loads(raw) if raw else None

    def save(self, data):
        self.token.update(data)
        self.token["expires_at"] = time.time() + int(data.get("expires_in", 3600)) - 60
        save_protected_json(self.path, self.token)

    def connect(self):
        with self.lock:
            if self.connecting:
                return {"ok": False, "message": "Conexión en curso"}
            self.connecting = True
            self.status = "Esperando autorización"
        threading.Thread(target=self._authorize, daemon=True).start()
        return {"ok": True, "message": "Autoriza Spotify en el navegador"}

    def _authorize(self):
        server = None
        try:
            verifier = secrets.token_urlsafe(64)
            challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
            state = secrets.token_urlsafe(32)
            result = {}

            class Callback(BaseHTTPRequestHandler):
                def log_message(self, *a):
                    pass
                def do_GET(self):
                    u = urllib.parse.urlparse(self.path)
                    q = urllib.parse.parse_qs(u.query)
                    if u.path != "/callback":
                        self.send_error(404)
                        return
                    result.update({k: v[0] for k, v in q.items() if v})
                    self.send_response(200)
                    self.send_header("Content-Type", "text/html; charset=utf-8")
                    self.end_headers()
                    self.wfile.write(
                        b"<html><body style='background:#000;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh'>"
                        b"<div><h2>Spotify conectado</h2><p>Puedes cerrar esta ventana.</p></div></body></html>"
                    )

            class ReuseHTTPServer(HTTPServer):
                allow_reuse_address = True

            server = ReuseHTTPServer(("127.0.0.1", 8765), Callback)
            server.timeout = 1.0
            params = {
                "client_id": SPOTIFY_CLIENT_ID,
                "response_type": "code",
                "redirect_uri": SPOTIFY_REDIRECT,
                "scope": "user-read-currently-playing user-read-playback-state user-modify-playback-state user-library-modify user-library-read",
                "state": state,
                "code_challenge_method": "S256",
                "code_challenge": challenge,
            }
            auth_url = "https://accounts.spotify.com/authorize?" + urllib.parse.urlencode(params)
            self._last_auth_url = auth_url
            try:
                webbrowser.open(auth_url)
            except Exception:
                pass
            deadline = time.monotonic() + 180
            while not result and time.monotonic() < deadline:
                try:
                    server.handle_request()
                except Exception:
                    pass
            if result.get("error"):
                raise RuntimeError(result.get("error_description") or result.get("error"))
            if not result.get("code"):
                raise RuntimeError("Autorizacion cancelada o agotada (3 min)")
            # state check soft
            if result.get("state") and result.get("state") != state:
                raise RuntimeError("State mismatch")
            data = self.request(
                "https://accounts.spotify.com/api/token",
                {
                    "grant_type": "authorization_code",
                    "code": result["code"],
                    "redirect_uri": SPOTIFY_REDIRECT,
                    "client_id": SPOTIFY_CLIENT_ID,
                    "code_verifier": verifier,
                },
            )
            if not data or not data.get("access_token"):
                raise RuntimeError("Token response vacia")
            with self.lock:
                self.token = {}
                self.save(data)
                self.next_poll = 0
                self.status = "Conectado"
        except Exception as exc:
            with self.lock:
                self.status = "Error: " + str(exc)
        finally:
            if server:
                try:
                    server.server_close()
                except Exception:
                    pass
            with self.lock:
                self.connecting = False

    def playback(self):
        with self.lock:
            if not self.token.get("refresh_token"):
                return self.cached  # keep last known if not connected yet
            if time.monotonic() < self.next_poll:
                return self.cached
            self.next_poll = time.monotonic() + 2.5
            try:
                if time.time() >= self.token.get("expires_at", 0):
                    self.save(self.request(
                        "https://accounts.spotify.com/api/token",
                        {"grant_type": "refresh_token", "refresh_token": self.token["refresh_token"],
                         "client_id": SPOTIFY_CLIENT_ID},
                    ))
                d = self.request(
                    "https://api.spotify.com/v1/me/player/currently-playing?additional_types=track,episode",
                    token=self.token["access_token"],
                )
                # 204 / empty = nothing playing — keep last art briefly
                if not d or not d.get("item"):
                    self.status = "Conectado"
                    if self.cached:
                        self.cached = dict(self.cached)
                        self.cached["playing"] = False
                    return self.cached
                item = d["item"]
                album = item.get("album") or item.get("show") or {}
                images = album.get("images") or item.get("images") or []
                # prefer largest image
                art = ""
                if images:
                    sorted_imgs = sorted(images, key=lambda im: im.get("width") or 0, reverse=True)
                    art = sorted_imgs[0].get("url", "") if sorted_imgs else ""
                artists = ", ".join(a.get("name", "") for a in item.get("artists", [])) or (item.get("show") or {}).get("name", "Spotify")
                track_id = item.get("id") or ""
                album_id = album.get("id") or ""
                self.cached = {
                    "listening": True,
                    "playing": bool(d.get("is_playing")),
                    "track": item.get("name", "Spotify"),
                    "title": item.get("name", "Spotify"),
                    "artist": artists,
                    "album": album.get("name", ""),
                    "track_id": track_id,
                    "trackId": track_id,
                    "album_id": album_id,
                    "albumId": album_id,
                    "album_art": art,
                    "albumArt": art,
                    "thumbnail": art,
                    "art_url": art,
                    "position": d.get("progress_ms") or 0,
                    "duration": item.get("duration_ms") or 0,
                    "progressMs": d.get("progress_ms") or 0,
                    "durationMs": item.get("duration_ms") or 0,
                    "source": "Spotify API",
                }
                self.status = "Conectado"
                return self.cached
            except Exception as exc:
                msg = str(exc)
                # 401/429 or network: DO NOT wipe last good state (covers)
                if "401" in msg:
                    self.status = "Token expirado"
                elif "429" in msg:
                    self.status = "Rate limit"
                    self.next_poll = time.monotonic() + 8
                else:
                    self.status = "Error API: " + msg
                return self.cached  # preserve last track/art

    def api_control(self, action: str):
        """play/pause/next/prev via Web API when token available."""
        with self.lock:
            if not self.token.get("access_token"):
                return {"ok": False, "message": "Sin token"}
            try:
                if time.time() >= self.token.get("expires_at", 0):
                    self.save(self.request(
                        "https://accounts.spotify.com/api/token",
                        {"grant_type": "refresh_token", "refresh_token": self.token["refresh_token"],
                         "client_id": SPOTIFY_CLIENT_ID},
                    ))
                token = self.token["access_token"]
                endpoints = {
                    "play": ("https://api.spotify.com/v1/me/player/play", "PUT"),
                    "pause": ("https://api.spotify.com/v1/me/player/pause", "PUT"),
                    "next": ("https://api.spotify.com/v1/me/player/next", "POST"),
                    "prev": ("https://api.spotify.com/v1/me/player/previous", "POST"),
                    "toggle": None,
                }
                act = action
                if act == "toggle":
                    cur = self.cached or {}
                    act = "pause" if cur.get("playing") else "play"
                url_method = endpoints.get(act)
                if not url_method:
                    return {"ok": False, "message": "accion invalida"}
                url, method = url_method
                req = urllib.request.Request(
                    url, data=b"" if method != "GET" else None, method=method,
                    headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"},
                )
                try:
                    with urllib.request.urlopen(req, timeout=8) as r:
                        r.read()
                except urllib.error.HTTPError as e:
                    if e.code not in (200, 201, 202, 204):
                        return {"ok": False, "message": f"HTTP {e.code}"}
                self.next_poll = 0
                return {"ok": True, "message": act}
            except Exception as exc:
                return {"ok": False, "message": str(exc)}

    def disconnect(self):
        with self.lock:
            self.token = {}
            self.cached = None
            self.status = "Desconectado"
            try:
                if self.path.exists():
                    self.path.unlink()
            except Exception:
                pass
        return {"ok": True, "message": "Desconectado"}

    def auth_url(self):
        return getattr(self, "_last_auth_url", "")


SPOTIFY_WEB = SpotifyWeb()
