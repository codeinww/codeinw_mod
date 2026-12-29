"""In-app updater for codeinw. Works with git clone or frozen EXE."""
import os
import subprocess
import sys
import shutil
import zipfile
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REPO = "locksix66-alt/codeinw_mod"
ZIP_URL = f"https://github.com/{REPO}/archive/refs/heads/main.zip"

def _is_frozen():
    return getattr(sys, "frozen", False)

def _data_dir():
    """Where the app reads its files from. For EXE, next to the executable."""
    if _is_frozen():
        return Path(sys.executable).parent
    return ROOT

def _run(args, timeout=40):
    return subprocess.run(args, cwd=str(_data_dir()), capture_output=True, text=True, timeout=timeout, check=False)

def _git(*args, timeout=40):
    return _run(["git", *args], timeout=timeout)

def check():
    if _is_frozen():
        # For EXE, we always offer update (user can pull latest zip)
        return {"update": True, "local": "exe", "remote": "latest", "repo": REPO, "mode": "zip"}
    if not (ROOT / ".git").exists():
        return {"update": False, "reason": "no-git"}
    try:
        fetch = _git("fetch", "origin", "main", timeout=45)
        if fetch.returncode != 0:
            return {"update": False, "error": (fetch.stderr or fetch.stdout or "git fetch failed").strip()}
        local = _git("rev-parse", "HEAD").stdout.strip()
        remote = _git("rev-parse", "origin/main").stdout.strip()
        if not local or not remote:
            return {"update": False, "error": "no rev"}
        return {"update": local != remote, "local": local[:7], "remote": remote[:7], "repo": REPO, "mode": "git"}
    except Exception as e:
        return {"update": False, "error": str(e)}

def apply_and_restart():
    data = _data_dir()
    if _is_frozen():
        # Download zip and extract next to EXE
        try:
            import urllib.request
            tmp = Path(tempfile.mkdtemp())
            zpath = tmp / "codeinw.zip"
            urllib.request.urlretrieve(ZIP_URL, zpath)
            with zipfile.ZipFile(zpath) as z:
                z.extractall(tmp)
            # The zip extracts to codeinw_mod-main/
            src = next(tmp.glob("codeinw_mod-*"), None)
            if not src:
                return {"ok": False, "message": "Zip inválido"}
            # Copy key files next to EXE
            for name in ("app.py", "tools_extra.py", "updater.py", "requirements.txt"):
                p = src / name
                if p.exists():
                    shutil.copy2(p, data / name)
            # Copy parts/
            parts_src = src / "parts"
            parts_dst = data / "parts"
            if parts_src.exists():
                if parts_dst.exists():
                    shutil.rmtree(parts_dst)
                shutil.copytree(parts_src, parts_dst)
            # Copy web/
            web_src = src / "web"
            web_dst = data / "web"
            if web_src.exists():
                if web_dst.exists():
                    shutil.rmtree(web_dst)
                shutil.copytree(web_src, web_dst)
            shutil.rmtree(tmp, ignore_errors=True)
        except Exception as e:
            return {"ok": False, "message": f"Update failed: {e}"}
        # Restart EXE
        flags = subprocess.CREATE_NO_WINDOW | subprocess.DETACHED_PROCESS if os.name == "nt" else 0
        subprocess.Popen([sys.executable], cwd=str(data), creationflags=flags, close_fds=True)
        os._exit(0)
        return {"ok": True, "message": "Actualizado. Reiniciando..."}
    # Normal git mode
    if not (ROOT / ".git").exists():
        return {"ok": False, "message": "No es un clon de git"}
    try:
        pull = _git("pull", "--ff-only", "origin", "main", timeout=120)
        if pull.returncode != 0:
            return {"ok": False, "message": (pull.stderr or pull.stdout or "git pull failed").strip()}
    except Exception as e:
        return {"ok": False, "message": str(e)}
    flags = 0
    if os.name == "nt":
        flags = subprocess.CREATE_NO_WINDOW | subprocess.DETACHED_PROCESS
    exe = sys.executable
    if os.name == "nt":
        w = exe.lower().replace("python.exe", "pythonw.exe")
        if os.path.exists(w):
            exe = w
    subprocess.Popen([exe, str(ROOT / "app.py")], cwd=str(ROOT), creationflags=flags, close_fds=True)
    os._exit(0)
