"""In-app updater for codeinw. Downloads are verified before a detached helper replaces the EXE."""
import base64
import hashlib
import hmac
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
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
    return Path(sys.executable).resolve().parent if _is_frozen() else ROOT


def _embedded_version():
    """The version bundled inside this exact executable is authoritative."""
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

        request = urllib.request.Request(
            API_RELEASES,
            headers={"User-Agent": "codeinw-updater/2", "Accept": "application/vnd.github+json"},
        )
        with urllib.request.urlopen(request, timeout=20) as response:
            release = json.loads(response.read().decode("utf-8"))

        tag = str(release.get("tag_name") or "").strip()
        if not tag:
            return None

        asset = next(
            (item for item in (release.get("assets") or [])
             if str(item.get("name") or "").lower() == "codeinw.exe"),
            None,
        )
        if not asset:
            return {"tag": tag, "exe_url": None, "sha256": ""}

        digest = str(asset.get("digest") or "").strip().lower()
        sha256 = digest.split(":", 1)[1] if digest.startswith("sha256:") else ""
        return {
            "tag": tag,
            "exe_url": asset.get("browser_download_url"),
            "sha256": sha256,
            "asset_size": int(asset.get("size") or 0),
        }
    except Exception as exc:
        return {"error": str(exc)}


def check():
    if _is_frozen():
        local = _embedded_version()
        release = _get_latest_release()
        if not release or release.get("error"):
            return {
                "update": False,
                "error": (release or {}).get("error") or "No se pudo consultar GitHub Releases",
                "local": local or "unknown",
            }
        remote = release["tag"]
        return {
            "update": not local or local != remote,
            "local": local or "unknown",
            "remote": remote,
            "repo": REPO,
            "exe_url": release.get("exe_url"),
            "sha256": release.get("sha256") or "",
            "asset_size": release.get("asset_size") or 0,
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
            return {"update": False, "error": (fetch.stderr or fetch.stdout or "git fetch failed").strip()}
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
    """Download to a unique temporary path and verify both size and digest."""
    import urllib.request

    url = str(release.get("exe_url") or "").strip()
    if not url.startswith("https://"):
        raise RuntimeError("GitHub no proporcionó una URL HTTPS válida para codeinw.exe")

    request = urllib.request.Request(
        url,
        headers={"User-Agent": "codeinw-updater/2", "Accept": "application/octet-stream"},
    )
    with urllib.request.urlopen(request, timeout=180) as response, open(destination, "wb") as output:
        shutil.copyfileobj(response, output)

    if not destination.is_file():
        raise RuntimeError("La descarga no creó el archivo codeinw.exe")

    actual_size = destination.stat().st_size
    expected_size = int(release.get("asset_size") or 0)
    if actual_size < 5_000_000:
        raise RuntimeError(f"El EXE descargado está incompleto ({actual_size:,} bytes)")
    if expected_size and actual_size != expected_size:
        raise RuntimeError(
            f"El tamaño descargado no coincide: {actual_size:,} de {expected_size:,} bytes"
        )

    expected_hash = (release.get("sha256") or "").strip().lower()
    if expected_hash:
        digest = hashlib.sha256()
        with open(destination, "rb") as source:
            for chunk in iter(lambda: source.read(1024 * 1024), b""):
                digest.update(chunk)
        actual_hash = digest.hexdigest().lower()
        if not hmac.compare_digest(actual_hash, expected_hash):
            raise RuntimeError("La verificación SHA-256 del EXE descargado no coincide")


def _update_log_path():
    base = Path(os.environ.get("APPDATA") or (Path.home() / "AppData" / "Roaming"))
    folder = base / "codeinw"
    try:
        folder.mkdir(parents=True, exist_ok=True)
        return folder / "update.log"
    except Exception:
        return Path(tempfile.gettempdir()) / "codeinw-update.log"


def _helper_log_path():
    base = Path(os.environ.get("APPDATA") or (Path.home() / "AppData" / "Roaming"))
    folder = base / "codeinw"
    folder.mkdir(parents=True, exist_ok=True)
    return folder / "update.log"


def _write_update_log(path, message):
    try:
        with open(path, "a", encoding="utf-8") as log:
            log.write(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {message}\n")
    except Exception:
        pass


def _sha256_file(path):
    digest = hashlib.sha256()
    with open(path, "rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest().lower()


def _launch_self_helper(current, staged_exe, backup, version_file, version, sha256, staging_dir):
    """Copy this one-file EXE as a small independent updater and launch it in helper mode."""
    if os.name != "nt":
        raise RuntimeError("La actualización automática del EXE requiere Windows")

    base = Path(os.environ.get("APPDATA") or (Path.home() / "AppData" / "Roaming"))
    helper_dir = base / "codeinw"
    helper_dir.mkdir(parents=True, exist_ok=True)
    helper_exe = helper_dir / ("codeinw_update_helper_" + str(os.getpid()) + ".exe")
    helper_tmp = helper_dir / ("codeinw_update_helper_" + str(os.getpid()) + ".tmp")

    # Remove helpers left by earlier completed updates when Windows has released them.
    for stale in helper_dir.glob("codeinw_update_helper_*.exe"):
        if stale != helper_exe:
            try:
                stale.unlink()
            except OSError:
                pass

    shutil.copy2(current, helper_tmp)
    if helper_tmp.stat().st_size < 5_000_000:
        raise RuntimeError("No se pudo preparar el auxiliar independiente de actualización")
    os.replace(helper_tmp, helper_exe)

    log_file = _helper_log_path()
    config = {
        "pid": os.getpid(),
        "target": str(current),
        "staged_exe": str(staged_exe),
        "backup": str(backup),
        "version_file": str(version_file),
        "version": str(version),
        "sha256": str(sha256 or "").lower(),
        "staging_dir": str(staging_dir),
        "log_file": str(log_file),
    }
    encoded = base64.urlsafe_b64encode(
        json.dumps(config, separators=(",", ":"), ensure_ascii=True).encode("utf-8")
    ).decode("ascii")

    flags = (
        subprocess.CREATE_NO_WINDOW
        | subprocess.DETACHED_PROCESS
        | subprocess.CREATE_NEW_PROCESS_GROUP
    )
    _write_update_log(
        log_file,
        f"Solicitando auxiliar autocontenido; version={version}; pid={os.getpid()}; target={current}",
    )
    process = subprocess.Popen(
        [str(helper_exe), "--codeinw-update-helper", encoded],
        cwd=str(helper_dir),
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        creationflags=flags,
        close_fds=True,
    )
    time.sleep(0.8)
    if process.poll() is not None:
        raise RuntimeError(
            f"El auxiliar de actualización terminó al iniciar (código {process.returncode}). "
            f"Registro: {log_file}"
        )
    return str(log_file)


def _wait_for_windows_process(pid, timeout=120):
    """Wait on the exact process handle instead of polling tasklist output."""
    import ctypes

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    synchronize = 0x00100000
    wait_object_0 = 0x00000000
    wait_timeout = 0x00000102
    kernel32.OpenProcess.argtypes = [ctypes.c_uint32, ctypes.c_int, ctypes.c_uint32]
    kernel32.OpenProcess.restype = ctypes.c_void_p
    kernel32.WaitForSingleObject.argtypes = [ctypes.c_void_p, ctypes.c_uint32]
    kernel32.WaitForSingleObject.restype = ctypes.c_uint32
    kernel32.CloseHandle.argtypes = [ctypes.c_void_p]
    kernel32.CloseHandle.restype = ctypes.c_int

    handle = kernel32.OpenProcess(synchronize, False, int(pid))
    if not handle:
        error = ctypes.get_last_error()
        # ERROR_INVALID_PARAMETER means the process no longer exists.
        if error == 87:
            return
        raise OSError(error, f"No se pudo abrir el proceso anterior PID {pid}")

    try:
        result = kernel32.WaitForSingleObject(handle, int(max(1, timeout) * 1000))
        if result == wait_object_0:
            return
        if result == wait_timeout:
            raise TimeoutError(f"La aplicación anterior (PID {pid}) sigue abierta.")
        raise OSError(ctypes.get_last_error(), "WaitForSingleObject no pudo esperar al proceso anterior")
    finally:
        kernel32.CloseHandle(handle)


def _show_update_error(message):
    try:
        import ctypes
        ctypes.windll.user32.MessageBoxW(
            None,
            str(message),
            "codeinw · Actualizador",
            0x10 | 0x1000,
        )
    except Exception:
        pass


def _relaunch_helper_elevated(encoded_config, log_file):
    """Retry the helper with UAC when the install folder requires administrator rights."""
    if os.name != "nt":
        return False
    try:
        import ctypes
        if ctypes.windll.shell32.IsUserAnAdmin():
            return False
        params = subprocess.list2cmdline([
            "--codeinw-update-helper",
            str(encoded_config),
        ])
        result = ctypes.windll.shell32.ShellExecuteW(
            None,
            "runas",
            sys.executable,
            params,
            str(Path(sys.executable).parent),
            1,
        )
        if int(result) > 32:
            _write_update_log(log_file, "Permisos insuficientes; se inició el auxiliar elevado mediante UAC.")
            return True
        _write_update_log(log_file, f"UAC no inició el auxiliar (ShellExecute={int(result)}).")
    except Exception as exc:
        _write_update_log(log_file, f"No se pudo solicitar elevación UAC: {exc}")
    return False


def run_update_helper_cli(encoded_config):
    """Entry point used by a copied Codeinw EXE running in updater-helper mode."""
    config = {}
    log_file = None
    target = None
    backup = None
    try:
        config = json.loads(
            base64.urlsafe_b64decode(str(encoded_config).encode("ascii")).decode("utf-8")
        )
        target = Path(config["target"])
        staged = Path(config["staged_exe"])
        backup = Path(config["backup"])
        version_file = Path(config["version_file"])
        staging_dir = Path(config["staging_dir"])
        version = str(config["version"])
        expected = str(config.get("sha256") or "").lower()
        log_file = Path(config["log_file"])

        _write_update_log(log_file, "Auxiliar autocontenido iniciado.")
        _wait_for_windows_process(int(config["pid"]), timeout=120)
        _write_update_log(log_file, "Proceso anterior cerrado; validando descarga.")

        if not target.is_file():
            raise FileNotFoundError(f"No existe el EXE instalado: {target}")
        if not staged.is_file():
            raise FileNotFoundError(f"No existe el EXE descargado: {staged}")
        if staged.stat().st_size < 5_000_000:
            raise RuntimeError("El archivo descargado no parece un ejecutable válido")
        if expected and not hmac.compare_digest(_sha256_file(staged), expected):
            raise RuntimeError("El SHA-256 de la descarga no coincide con GitHub")

        # Copy the staged payload into the installation volume before the atomic swap.
        replacement = target.with_name(target.name + ".update-new")
        backup_tmp = backup.with_name(backup.name + ".new")
        backup_created = False
        try:
            if replacement.exists():
                replacement.unlink()
            shutil.copy2(staged, replacement)
            if replacement.stat().st_size != staged.stat().st_size:
                raise RuntimeError("La copia temporal al directorio de instalación quedó incompleta")
            if expected and not hmac.compare_digest(_sha256_file(replacement), expected):
                raise RuntimeError("El SHA-256 de la copia temporal no coincide")

            # Build a fresh backup atomically; never restore an old/stale .bak.
            if backup_tmp.exists():
                backup_tmp.unlink()
            shutil.copy2(target, backup_tmp)
            os.replace(backup_tmp, backup)
            backup_created = True
            os.replace(replacement, target)
            if expected and not hmac.compare_digest(_sha256_file(target), expected):
                raise RuntimeError("El EXE instalado no pasó la verificación SHA-256")

            try:
                version_file.parent.mkdir(parents=True, exist_ok=True)
                version_file.write_text(version, encoding="ascii")
            except Exception as exc:
                _write_update_log(log_file, f"Aviso: no se pudo escribir .version externo: {exc}")

            flags = (
                subprocess.CREATE_NO_WINDOW
                | subprocess.DETACHED_PROCESS
                | subprocess.CREATE_NEW_PROCESS_GROUP
            )
            process = subprocess.Popen(
                [str(target)],
                cwd=str(target.parent),
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=flags,
                close_fds=True,
            )
            _write_update_log(
                log_file,
                f"Actualización completada; version={version}; nuevo_pid={process.pid}; backup={backup}",
            )
        except Exception:
            # If final swap happened but startup/verification failed, restore old EXE.
            if backup_created and backup.exists():
                restore = target.with_name(target.name + ".restore")
                try:
                    shutil.copy2(backup, restore)
                    os.replace(restore, target)
                    _write_update_log(log_file, "Se restauró el ejecutable anterior desde .bak.")
                except Exception as restore_error:
                    _write_update_log(log_file, f"ERROR al restaurar la copia .bak: {restore_error}")
            raise
        finally:
            try:
                if replacement.exists():
                    replacement.unlink()
            except Exception:
                pass
            try:
                if backup_tmp.exists():
                    backup_tmp.unlink()
            except Exception:
                pass

        shutil.rmtree(staging_dir, ignore_errors=True)
        return 0
    except Exception as exc:
        diagnostic_log = log_file or _helper_log_path()
        winerror = getattr(exc, "winerror", None)
        access_denied = isinstance(exc, PermissionError) or winerror in (5, 1314)
        if access_denied and _relaunch_helper_elevated(encoded_config, diagnostic_log):
            return 0
        message = f"No se pudo completar la actualización: {exc}"
        _write_update_log(diagnostic_log, "ERROR: " + message)
        _show_update_error(message + "\n\nRegistro: " + str(diagnostic_log))
        try:
            if config.get("staging_dir"):
                shutil.rmtree(config["staging_dir"], ignore_errors=True)
        except Exception:
            pass
        return 1


def apply_and_restart():
    if _is_frozen():
        release = _get_latest_release()
        if not release or release.get("error"):
            return {"ok": False, "message": "No se pudo consultar GitHub: " + str((release or {}).get("error") or "sin respuesta")}
        if not release.get("exe_url"):
            return {"ok": False, "message": "El último Release no contiene codeinw.exe."}
        if not release.get("tag"):
            return {"ok": False, "message": "El Release no tiene una versión válida."}

        local = _embedded_version()
        if local and local == release["tag"]:
            return {"ok": False, "message": f"Ya tienes instalada la versión {local}."}

        temp_dir = Path(tempfile.mkdtemp(prefix="codeinw-update-"))
        new_exe = temp_dir / "codeinw_new.exe"
        try:
            _download_release_exe(release, new_exe)
            current = Path(sys.executable).resolve()
            backup = current.with_suffix(current.suffix + ".bak")
            version_file = current.parent / ".version"
            log_path = _launch_self_helper(
                current, new_exe, backup, version_file,
                release["tag"], release.get("sha256") or "", temp_dir,
            )
            _write_update_log(log_path, "Auxiliar de actualización lanzado correctamente.")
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
