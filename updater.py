"""In-app updater for codeinw. Release builds come from GitHub Actions."""
import hashlib
import hmac
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REPO = "locksix66-alt/codeinw_mod"
API_RELEASES = f"https://api.github.com/repos/{REPO}/releases/latest"


def _is_frozen():
    return bool(getattr(sys, "frozen", False))


def _hidden_run(args, **kwargs):
    """Run a command without opening a console window on Windows."""
    if os.name == "nt":
        startup = subprocess.STARTUPINFO()
        startup.dwFlags |= subprocess.STARTF_USESHOWWINDOW
        startup.wShowWindow = 0
        kwargs["startupinfo"] = startup
        kwargs["creationflags"] = subprocess.CREATE_NO_WINDOW
    return subprocess.run(args, **kwargs)


def _data_dir():
    return Path(sys.executable).parent if _is_frozen() else ROOT


def _embedded_version():
    if hasattr(sys, "_MEIPASS"):
        try:
            path = Path(sys._MEIPASS) / ".version"
            if path.is_file():
                return path.read_text(encoding="utf-8").strip()
        except Exception:
            pass
    return ""


def _get_latest_release():
    """Return latest release tag, EXE URL and GitHub's SHA-256 digest."""
    try:
        import urllib.request

        req = urllib.request.Request(
            API_RELEASES,
            headers={"User-Agent": "codeinw", "Accept": "application/vnd.github+json"},
        )
        with urllib.request.urlopen(req, timeout=15) as response:
            release = json.loads(response.read().decode("utf-8"))

        tag = str(release.get("tag_name") or "").strip()
        if not tag:
            return None

        exe_asset = next(
            (asset for asset in (release.get("assets") or [])
             if str(asset.get("name") or "").lower() == "codeinw.exe"),
            None,
        )
        if not exe_asset:
            return {"tag": tag, "exe_url": None, "sha256": ""}

        digest = str(exe_asset.get("digest") or "")
        sha256 = digest.split(":", 1)[1].lower() if digest.lower().startswith("sha256:") else ""
        return {
            "tag": tag,
            "exe_url": exe_asset.get("browser_download_url"),
            "sha256": sha256,
        }
    except Exception:
        return None


def check():
    if _is_frozen():
        # The embedded tag is part of the EXE itself and is authoritative.
        # Older builds did not embed a tag; their previous updater could stamp
        # the newest tag into a sidecar without actually replacing the EXE.
        # Treat those unversioned binaries as update candidates even if that
        # legacy sidecar falsely claims they are current.
        local = _embedded_version()
        if not local:
            local = ""

        release = _get_latest_release()
        if not release:
            return {"update": False, "error": "no-release", "local": local or "unknown"}
        remote = release["tag"]
        return {
            "update": not local or local != remote,
            "local": local or "unknown",
            "remote": remote,
            "repo": REPO,
            "exe_url": release.get("exe_url"),
            "sha256": release.get("sha256") or "",
        }

    if not (ROOT / ".git").exists():
        return {"update": False, "reason": "no-git"}
    try:
        flags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
        fetch = _hidden_run(
            ["git", "fetch", "origin", "main"], cwd=str(ROOT),
            capture_output=True, text=True, timeout=45, creationflags=flags,
        )
        if fetch.returncode:
            return {"update": False, "error": "git fetch failed"}
        local_result = _hidden_run(
            ["git", "rev-parse", "HEAD"], cwd=str(ROOT),
            capture_output=True, text=True, timeout=15, creationflags=flags,
        )
        remote_result = _hidden_run(
            ["git", "rev-parse", "origin/main"], cwd=str(ROOT),
            capture_output=True, text=True, timeout=15, creationflags=flags,
        )
        if local_result.returncode or remote_result.returncode:
            return {"update": False, "error": "No se pudieron comparar las versiones de Git"}
        local = local_result.stdout.strip()[:7]
        remote = remote_result.stdout.strip()[:7]
        return {"update": local != remote, "local": local, "remote": remote, "repo": REPO, "mode": "git"}
    except Exception as exc:
        return {"update": False, "error": str(exc)}


def _download_release_exe(release, destination):
    import urllib.request

    request = urllib.request.Request(
        release["exe_url"],
        headers={"User-Agent": "codeinw-updater"},
    )
    with urllib.request.urlopen(request, timeout=90) as response, open(destination, "wb") as output:
        shutil.copyfileobj(response, output)

    if not destination.is_file() or destination.stat().st_size < 5_000_000:
        raise RuntimeError("El archivo descargado está incompleto o no parece un EXE válido")

    expected = (release.get("sha256") or "").strip().lower()
    if expected:
        digest = hashlib.sha256(destination.read_bytes()).hexdigest().lower()
        if not hmac.compare_digest(digest, expected):
            raise RuntimeError("La verificación SHA-256 del EXE no coincide")


def _schedule_windows_replace(current, new_exe, backup, version_file, version):
    """Replace a running Windows EXE only after its process has exited."""
    if os.name != "nt":
        raise RuntimeError("La sustitución automática del EXE solo está disponible en Windows")
    pid = os.getpid()
    script_path = new_exe.parent / "apply_codeinw_update.cmd"
    script = f"""@echo off
setlocal DisableDelayedExpansion
set "TARGET={current}"
set "NEW={new_exe}"
set "BACKUP={backup}"
set "VERSION={version_file}"
:wait_old
tasklist /FI "PID eq {pid}" /FO CSV /NH | findstr /C:"{pid}" >nul
if not errorlevel 1 (
  timeout /t 1 /nobreak >nul
  goto wait_old
)
if exist "%BACKUP%" del /f /q "%BACKUP%" >nul 2>&1
move /y "%TARGET%" "%BACKUP%" >nul
if errorlevel 1 goto failed
move /y "%NEW%" "%TARGET%" >nul
if errorlevel 1 (
  move /y "%BACKUP%" "%TARGET%" >nul
  goto failed
)
> "%VERSION%" echo {version}
start "" "%TARGET%"
del /f /q "%BACKUP%" >nul 2>&1
del /f /q "%~f0" >nul 2>&1
exit /b 0
:failed
echo No se pudo reemplazar codeinw.exe. Se conserva la copia de seguridad.
exit /b 1
"""
    script_path.write_text(script, encoding="utf-8")
    flags = subprocess.CREATE_NO_WINDOW | subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP
    subprocess.Popen(["cmd.exe", "/c", str(script_path)], cwd=str(new_exe.parent), creationflags=flags, close_fds=True)


def apply_and_restart():
    if _is_frozen():
        release = _get_latest_release()
        if not release or not release.get("exe_url"):
            return {"ok": False, "message": "No hay codeinw.exe en el último Release."}
        if not release.get("tag"):
            return {"ok": False, "message": "El Release no tiene una versión válida."}

        temp_dir = Path(tempfile.mkdtemp(prefix="codeinw-update-"))
        new_exe = temp_dir / "codeinw_new.exe"
        try:
            _download_release_exe(release, new_exe)
            current = Path(sys.executable).resolve()
            backup = current.with_suffix(current.suffix + ".bak")
            version_file = current.parent / ".version"
            _schedule_windows_replace(current, new_exe, backup, version_file, release["tag"])
            os._exit(0)
        except Exception as exc:
            shutil.rmtree(temp_dir, ignore_errors=True)
            return {"ok": False, "message": f"No se pudo preparar la actualización: {exc}"}

    if not (ROOT / ".git").exists():
        return {"ok": False, "message": "No es un clon de Git"}
    flags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
    try:
        pull = _hidden_run(
            ["git", "pull", "--ff-only", "origin", "main"],
            cwd=str(ROOT), capture_output=True, text=True, timeout=120,
            creationflags=flags,
        )
        if pull.returncode:
            detail = (pull.stderr or pull.stdout or "").strip()
            return {"ok": False, "message": detail or "git pull failed"}
    except Exception as exc:
        return {"ok": False, "message": str(exc)}

    restart_flags = subprocess.CREATE_NO_WINDOW | subprocess.DETACHED_PROCESS if os.name == "nt" else 0
    python_exe = sys.executable
    if os.name == "nt":
        candidate = str(Path(python_exe).with_name("pythonw.exe"))
        if Path(candidate).is_file():
            python_exe = candidate
    subprocess.Popen(
        [python_exe, str(ROOT / "app.py")],
        cwd=str(ROOT), creationflags=restart_flags, close_fds=True,
    )
    os._exit(0)
