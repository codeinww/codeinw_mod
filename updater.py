"""In-app updater for codeinw. EXE updates via GitHub Releases."""
import os
import subprocess
import sys
import shutil
import tempfile
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REPO = "locksix66-alt/codeinw_mod"
API_RELEASES = f"https://api.github.com/repos/{REPO}/releases/latest"

def _is_frozen():
    return getattr(sys, "frozen", False)

def _hidden_run(args, **kwargs):
    """Run a command with no visible window on Windows."""
    if os.name == "nt":
        si = subprocess.STARTUPINFO()
        si.dwFlags |= subprocess.STARTF_USESHOWWINDOW
        si.wShowWindow = 0
        kwargs["startupinfo"] = si
        kwargs["creationflags"] = subprocess.CREATE_NO_WINDOW
    return subprocess.run(args, **kwargs)

def _data_dir():
    if _is_frozen():
        return Path(sys.executable).parent
    return ROOT

def _get_latest_release():
    """Return {tag, exe_url, sha} or None."""
    try:
        import urllib.request
        req = urllib.request.Request(
            API_RELEASES,
            headers={"User-Agent": "codeinw", "Accept": "application/vnd.github.v3+json"},
        )
        with urllib.request.urlopen(req, timeout=10) as r:
            data = json.loads(r.read().decode())
        tag = data.get("tag_name") or ""
        assets = data.get("assets") or []
        exe_url = None
        for a in assets:
            if a.get("name", "").lower().endswith(".exe"):
                exe_url = a.get("browser_download_url")
                break
        return {"tag": tag, "exe_url": exe_url} if tag else None
    except Exception:
        return None

def check():
    if _is_frozen():
        ver_file = _data_dir() / ".version"
        local = ""
        if ver_file.exists():
            try:
                local = ver_file.read_text(encoding="utf-8").strip()
            except Exception:
                local = ""
        rel = _get_latest_release()
        if not rel:
            return {"update": False, "error": "no-release", "local": local or "?"}
        remote = rel["tag"]
        if not local:
            try:
                ver_file.write_text(remote, encoding="utf-8")
            except Exception:
                pass
            return {"update": False, "local": remote, "remote": remote, "repo": REPO}
        return {
            "update": local != remote,
            "local": local,
            "remote": remote,
            "repo": REPO,
            "exe_url": rel.get("exe_url"),
        }
    # Source mode: git
    if not (ROOT / ".git").exists():
        return {"update": False, "reason": "no-git"}
    try:
        flags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
        fetch = _hidden_run(["git", "fetch", "origin", "main"], cwd=str(ROOT), capture_output=True, text=True, timeout=45, creationflags=flags)
        if fetch.returncode != 0:
            return {"update": False, "error": "git fetch failed"}
        local = _hidden_run(["git", "rev-parse", "HEAD"], cwd=str(ROOT), capture_output=True, text=True, creationflags=flags).stdout.strip()[:7]
        remote = _hidden_run(["git", "rev-parse", "origin/main"], cwd=str(ROOT), capture_output=True, text=True, creationflags=flags).stdout.strip()[:7]
        return {"update": local != remote, "local": local, "remote": remote, "repo": REPO, "mode": "git"}
    except Exception as e:
        return {"update": False, "error": str(e)}

def apply_and_restart():
    data = _data_dir()
    if _is_frozen():
        rel = _get_latest_release()
        if not rel or not rel.get("exe_url"):
            return {"ok": False, "message": "No hay EXE en el último Release. Espera a que Actions termine."}
        try:
            import urllib.request
            current = Path(sys.executable)
            tmp_dir = Path(tempfile.mkdtemp())
            new_exe = tmp_dir / "codeinw_new.exe"
            urllib.request.urlretrieve(rel["exe_url"], new_exe)
            # Save version
            try:
                (data / ".version").write_text(rel["tag"], encoding="utf-8")
            except Exception:
                pass
            # Windows: use a bat that waits for us to exit, then replaces
            if os.name == "nt":
                bat = tmp_dir / "update.bat"
                bat.write_text(
                    f'@echo off\n'
                    f'timeout /t 2 /nobreak >nul\n'
                    f'move /y "{new_exe}" "{current}"\n'
                    f'start "" "{current}"\n'
                    f'del "%~f0"\n',
                    encoding="utf-8",
                )
                subprocess.Popen(
                    ["cmd", "/c", str(bat)],
                    cwd=str(tmp_dir),
                    creationflags=subprocess.CREATE_NO_WINDOW | subprocess.DETACHED_PROCESS,
                    close_fds=True,
                )
            else:
                shutil.move(str(new_exe), str(current))
                subprocess.Popen([str(current)], cwd=str(data), close_fds=True)
            os._exit(0)
        except Exception as e:
            return {"ok": False, "message": f"No se pudo actualizar: {e}"}
        return {"ok": True}
    # Git mode
    if not (ROOT / ".git").exists():
        return {"ok": False, "message": "No es un clon de git"}
    try:
        pull = _hidden_run(["git", "pull", "--ff-only", "origin", "main"], cwd=str(ROOT), capture_output=True, text=True, timeout=120, creationflags=flags)
        if pull.returncode != 0:
            return {"ok": False, "message": "git pull failed"}
    except Exception as e:
        return {"ok": False, "message": str(e)}
    flags = subprocess.CREATE_NO_WINDOW | subprocess.DETACHED_PROCESS if os.name == "nt" else 0
    exe = sys.executable
    if os.name == "nt":
        w = exe.lower().replace("python.exe", "pythonw.exe")
        if os.path.exists(w):
            exe = w
    subprocess.Popen([exe, str(ROOT / "app.py")], cwd=str(ROOT), creationflags=flags, close_fds=True)
    os._exit(0)
