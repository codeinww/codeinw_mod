"""GitHub release updater. A separate copy waits for the app to exit before replacement."""
import os, sys, json, subprocess, shutil, tempfile, time, hashlib, base64
from pathlib import Path
from urllib.request import Request, urlopen
ROOT = Path(__file__).resolve().parent
REPO = "codeinww/codeinw_mod"
API_RELEASES = f"https://api.github.com/repos/{REPO}/releases/latest"
DATA = Path(os.environ.get("APPDATA", str(Path.home()))) / "codeinw"

def _log(message):
    try:
        DATA.mkdir(parents=True, exist_ok=True)
        with (DATA / "update.log").open("a", encoding="utf-8") as f:
            f.write(time.strftime("%Y-%m-%d %H:%M:%S ") + str(message) + "\n")
    except OSError:
        pass

def _version():
    paths = []
    if getattr(sys, "frozen", False):
        if hasattr(sys, "_MEIPASS"): paths.append(Path(sys._MEIPASS) / ".version")
        paths.append(Path(sys.executable).parent / ".version")
    else: paths.append(ROOT / ".version")
    for p in paths:
        try:
            v = p.read_text(encoding="utf-8").strip()
            if v: return v
        except OSError: pass
    return ""

def _release():
    req = Request(API_RELEASES, headers={"User-Agent":"codeinw", "Accept":"application/vnd.github+json"})
    with urlopen(req, timeout=20) as res: data = json.load(res)
    asset = next((a for a in data.get("assets", []) if a.get("name", "").lower() == "codeinw.exe"), None)
    return {"tag": data.get("tag_name", ""), "asset": asset}

def check():
    try:
        rel = _release()
        local = _version()
        return {"update": bool(local and rel["tag"] and local != rel["tag"] and rel["asset"]),
                "local": local or "?", "remote": rel["tag"], "repo": REPO}
    except Exception as e:
        _log("check: " + str(e))
        return {"update":False, "error":str(e)}

def _hash(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1024*1024), b""): h.update(b)
    return h.hexdigest()

def _flags():
    return (subprocess.CREATE_NO_WINDOW | subprocess.DETACHED_PROCESS) if os.name == "nt" else 0

def apply_and_restart():
    if not getattr(sys, "frozen", False):
        return {"ok":False, "message":"La actualización automática requiere el EXE."}
    try:
        rel = _release()
        asset = rel["asset"]
        if not asset: raise RuntimeError("No hay codeinw.exe en el release")
        DATA.mkdir(parents=True, exist_ok=True)
        stage = Path(tempfile.mkdtemp(prefix="update_", dir=DATA))
        new = stage / "new.exe"
        req = Request(asset["browser_download_url"], headers={"User-Agent":"codeinw"})
        with urlopen(req, timeout=120) as src, new.open("wb") as dst: shutil.copyfileobj(src, dst)
        if new.stat().st_size != int(asset["size"]) or new.stat().st_size < 5000000:
            raise RuntimeError("Descarga incompleta")
        digest = _hash(new)
        expected = asset.get("digest") or ""
        if expected.startswith("sha256:") and digest != expected[7:]: raise RuntimeError("SHA256 incorrecto")
        target = Path(sys.executable).resolve()
        helper = stage / "helper.exe"
        shutil.copy2(target, helper)
        cfg = {"pid":os.getpid(), "target":str(target), "new":str(new), "sha":digest, "tag":rel["tag"]}
        arg = base64.urlsafe_b64encode(json.dumps(cfg).encode()).decode()
        env = os.environ.copy()
        env["PYINSTALLER_RESET_ENVIRONMENT"] = "1"
        subprocess.Popen([str(helper), "--codeinw-update-helper", arg], cwd=str(stage), env=env, creationflags=_flags(), close_fds=True)
        _log("Helper iniciado; cerrando aplicación")
        # Exit the entire process, not just the bridge thread. Helper waits for the PID.
        os._exit(0)
    except Exception as e:
        _log("download/launch: " + str(e))
        return {"ok":False, "message":str(e)}

def _elevate_helper(arg):
    if os.name != "nt": return False
    import ctypes
    from ctypes import wintypes
    if ctypes.windll.shell32.IsUserAnAdmin(): return False
    shell = ctypes.WinDLL("shell32", use_last_error=True)
    shell.ShellExecuteW.argtypes = [wintypes.HWND, wintypes.LPCWSTR, wintypes.LPCWSTR, wintypes.LPCWSTR, wintypes.LPCWSTR, ctypes.c_int]
    shell.ShellExecuteW.restype = ctypes.c_void_p
    result = shell.ShellExecuteW(None, "runas", sys.executable, "--codeinw-update-helper " + arg, str(Path(sys.executable).parent), 1)
    return bool(result and result > 32)

def run_update_helper_cli(arg):
    try:
        cfg = json.loads(base64.urlsafe_b64decode(arg).decode())
        target, new = Path(cfg["target"]), Path(cfg["new"])
        if os.name == "nt":
            import ctypes
            from ctypes import wintypes
            k = ctypes.WinDLL("kernel32", use_last_error=True)
            k.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
            k.OpenProcess.restype = wintypes.HANDLE
            k.WaitForSingleObject.argtypes = [wintypes.HANDLE, wintypes.DWORD]
            k.WaitForSingleObject.restype = wintypes.DWORD
            k.CloseHandle.argtypes = [wintypes.HANDLE]
            handle = k.OpenProcess(0x100000, False, int(cfg["pid"]))
            if handle:
                try:
                    if k.WaitForSingleObject(handle, 120000) != 0: raise RuntimeError("La aplicación no cerró")
                finally: k.CloseHandle(handle)
            elif ctypes.get_last_error() != 87:
                raise RuntimeError("No se pudo comprobar el cierre del proceso")
        if _hash(new) != cfg["sha"]: raise RuntimeError("Archivo descargado inválido")
        replacement = target.with_name(target.name + ".update-new")
        backup = target.with_name(target.name + ".bak")
        shutil.copy2(new, replacement)
        if _hash(replacement) != cfg["sha"]: raise RuntimeError("Copia inválida")
        shutil.copy2(target, backup)
        for attempt in range(30):
            try:
                os.replace(replacement, target)
                break
            except PermissionError:
                if attempt == 29: raise
                time.sleep(1)
        if _hash(target) != cfg["sha"]: raise RuntimeError("Verificación final fallida")
        _log("EXE reemplazado: " + cfg["tag"])
        env = os.environ.copy()
        env["PYINSTALLER_RESET_ENVIRONMENT"] = "1"
        subprocess.Popen([str(target)], cwd=str(target.parent), env=env, creationflags=_flags(), close_fds=True)
        return 0
    except Exception as e:
        if isinstance(e, PermissionError) or getattr(e, "winerror", None) == 5:
            try:
                if _elevate_helper(arg):
                    _log("Reintento elevado iniciado")
                    return 0
            except Exception as elevation_error:
                _log("elevation: " + str(elevation_error))
        _log("helper: " + str(e))
        if os.name == "nt":
            try:
                import ctypes
                ctypes.windll.user32.MessageBoxW(None, "No se pudo actualizar. Revisa %APPDATA%\\\\codeinw\\\\update.log\\n" + str(e), "codeinw", 0x10)
            except Exception: pass
        return 1
