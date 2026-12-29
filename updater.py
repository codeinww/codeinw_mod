"""In-app updater for codeinw. Uses the local git clone."""
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REPO = "locksix66-alt/codeinw_mod"


def _run(args, timeout=40):
    return subprocess.run(
        args,
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        timeout=timeout,
        check=False,
    )


def _git(*args, timeout=40):
    return _run(["git", *args], timeout=timeout)


def check():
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
        return {
            "update": local != remote,
            "local": local[:7],
            "remote": remote[:7],
            "repo": REPO,
        }
    except Exception as e:
        return {"update": False, "error": str(e)}


def apply_and_restart():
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
    # prefer pythonw on Windows so no console flashes
    if os.name == "nt":
        w = exe.lower().replace("python.exe", "pythonw.exe")
        if os.path.exists(w):
            exe = w
    subprocess.Popen(
        [exe, str(ROOT / "app.py")],
        cwd=str(ROOT),
        creationflags=flags,
        close_fds=True,
    )
    os._exit(0)
