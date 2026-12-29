"""In-app updater for codeinw. Works with git clone or frozen EXE."""
import os
import subprocess
import sys
import shutil
import zipfile
import tempfile
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REPO = "locksix66-alt/codeinw_mod"
ZIP_URL = f"https://github.com/{REPO}/archive/refs/heads/main.zip"
API_COMMITS = f"https://api.github.com/repos/{REPO}/commits/main"

def _is_frozen():
    return getattr(sys, "frozen", False)

def _data_dir():
    if _is_frozen():
        return Path(sys.executable).parent
    return ROOT

def _run(args, timeout=40):
    return subprocess.run(args, cwd=str(_data_dir()), capture_output=True, text=True, timeout=timeout, check=False)

def _git(*args, timeout=40):
    return _run(["git", *args], timeout=timeout)

def _get_remote_sha():
    """Return short SHA of origin/main, or None on any error."""
    try:
        import urllib.request
        req = urllib.request.Request(
            API_COMMITS,
            headers={"User-Agent": "codeinw", "Accept": "application/vnd.github.v3+json"},
        )
        with urllib.request.urlopen(req, timeout=8) as r:
            data = json.loads(r.read().decode())
            return (data.get("sha") or "")[:7] or None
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
        remote = _get_remote_sha()
        # No connection or private repo: do not show update
        if not remote:
            return {"update": False, "error": "no-remote", "local": local or "?", "repo": REPO}
        # First run: save and stay quiet
        if not local:
            try:
                ver_file.write_text(remote, encoding="utf-8")
            except Exception:
                pass
            return {"update": False, "local": remote, "remote": remote, "repo": REPO, "mode": "zip"}
        return {
            "update": local != remote,
            "local": local,
            "remote": remote,
            "repo": REPO,
            "mode": "zip",
        }
    # Source / git mode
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
        remote = _get_remote_sha()
        try:
            import urllib.request
            tmp = Path(tempfile.mkdtemp())
            zpath = tmp / "codeinw.zip"
            urllib.request.urlretrieve(ZIP_URL, zpath)
            with zipfile.ZipFile(zpath) as z:
                z.extractall(tmp)
            src = next(tmp.glob("codeinw_mod-*"), None)
            if not src:
                return {"ok": False, "message": "Zip inválido"}
            for name in ("app.py", "tools_extra.py", "updater.py", "requirements.txt"):
                p = src / name
                if p.exists():
                    shutil.copy2(p, data / name)
            for folder in ("parts", "web", "workers", "core"):
                s = src / folder
                d = data / folder
                if s.exists():
                    if d.exists():
                        shutil.rmtree(d)
                    shutil.copytree(s, d)
            shutil.rmtree(tmp, ignore_errors=True)
        except Exception as e:
            return {"ok": False, "message": f"No se pudo descargar: {e}"}
        # Save version BEFORE exiting
        if remote:
            try:
                (data / ".version").write_text(remote, encoding="utf-8")
            except Exception:
                pass
        flags = subprocess.CREATE_NO_WINDOW | subprocess.DETACHED_PROCESS if os.name == "nt" else 0
        subprocess.Popen([sys.executable], cwd=str(data), creationflags=flags, close_fds=True)
        os._exit(0)
        return {"ok": True, "message": "Actualizado"}
    # Git mode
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
