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


def _ps_b64(value):
    """Encode arbitrary Windows paths safely for inclusion in PowerShell."""
    return base64.b64encode(str(value).encode("utf-16le")).decode("ascii")


def _schedule_windows_replace(current, new_exe, backup, version_file, version, expected_sha256):
    """Start a detached PowerShell helper; it waits until this process exits, then replaces the EXE."""
    if os.name != "nt":
        raise RuntimeError("La sustitución automática del EXE requiere Windows")

    powershell = shutil.which("powershell.exe") or shutil.which("powershell")
    if not powershell:
        raise RuntimeError("No se encontró Windows PowerShell; descarga el EXE manualmente")

    pid = os.getpid()
    log_file = _update_log_path()
    script_path = new_exe.parent / "apply_codeinw_update.ps1"

    script = r"""
$ErrorActionPreference = 'Stop'
function Decode-Path([string]$encoded) {
    [System.Text.Encoding]::Unicode.GetString([System.Convert]::FromBase64String($encoded))
}
$target = Decode-Path '__TARGET__'
$newFile = Decode-Path '__NEW__'
$backup = Decode-Path '__BACKUP__'
$versionFile = Decode-Path '__VERSION_FILE__'
$logFile = Decode-Path '__LOG_FILE__'
$version = '__VERSION__'
$expectedHash = '__SHA256__'
$oldPid = __PID__

function Write-UpdateLog([string]$message) {
    $stamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
    Add-Content -LiteralPath $logFile -Value "[$stamp] $message" -Encoding UTF8
}
function Show-UpdateError([string]$message) {
    try {
        Add-Type -AssemblyName System.Windows.Forms -ErrorAction Stop
        $details = $message + [Environment]::NewLine + [Environment]::NewLine + "Registro: $logFile"
        [System.Windows.Forms.MessageBox]::Show(
            $details,
            'codeinw · Actualizador',
            [System.Windows.Forms.MessageBoxButtons]::OK,
            [System.Windows.Forms.MessageBoxIcon]::Error
        ) | Out-Null
    } catch {}
}

try {
    Write-UpdateLog "Helper iniciado. PID anterior=$oldPid"
    $deadline = (Get-Date).AddSeconds(90)
    while ((Get-Process -Id $oldPid -ErrorAction SilentlyContinue) -and (Get-Date) -lt $deadline) {
        Start-Sleep -Milliseconds 350
    }
    if (Get-Process -Id $oldPid -ErrorAction SilentlyContinue) {
        throw "La aplicación anterior (PID $oldPid) no terminó en 90 segundos."
    }
    Write-UpdateLog "Proceso anterior cerrado. Preparando reemplazo."

    if (!(Test-Path -LiteralPath $target -PathType Leaf)) { throw "No existe el EXE original: $target" }
    if (!(Test-Path -LiteralPath $newFile -PathType Leaf)) { throw "No existe el EXE descargado: $newFile" }

    if (Test-Path -LiteralPath $backup) {
        Remove-Item -LiteralPath $backup -Force
    }
    Move-Item -LiteralPath $target -Destination $backup -Force
    try {
        Move-Item -LiteralPath $newFile -Destination $target -Force
        if (!(Test-Path -LiteralPath $target -PathType Leaf)) { throw "El nuevo EXE no apareció en la carpeta de instalación." }

        if ($expectedHash) {
            $actualHash = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant()
            if ($actualHash -ne $expectedHash) { throw "El SHA-256 no coincide después del reemplazo." }
        }

        try { Set-Content -LiteralPath $versionFile -Value $version -Encoding ASCII -NoNewline } catch {
            Write-UpdateLog "Aviso: no se pudo escribir el marcador externo de versión: $($_.Exception.Message)"
        }

        $workingDirectory = Split-Path -Parent $target
        $newProcess = Start-Process -FilePath $target -WorkingDirectory $workingDirectory -PassThru
        Write-UpdateLog "Reemplazo correcto. Nueva versión=$version; PID nuevo=$($newProcess.Id); backup=$backup"
        try { Remove-Item -LiteralPath $PSCommandPath -Force -ErrorAction SilentlyContinue } catch {}
        exit 0
    } catch {
        $replaceError = $_.Exception.Message
        Write-UpdateLog "Falló el reemplazo o el inicio: $replaceError"
        if (Test-Path -LiteralPath $target) {
            Remove-Item -LiteralPath $target -Force -ErrorAction SilentlyContinue
        }
        if (Test-Path -LiteralPath $backup) {
            Move-Item -LiteralPath $backup -Destination $target -Force -ErrorAction SilentlyContinue
            Write-UpdateLog "Se restauró la copia anterior."
        }
        throw $replaceError
    }
} catch {
    $message = $_.Exception.Message
    try { Write-UpdateLog "ERROR: $message" } catch {}
    Show-UpdateError "No se pudo completar la actualización: $message"
    exit 1
}
"""
    replacements = {
        "__TARGET__": _ps_b64(current),
        "__NEW__": _ps_b64(new_exe),
        "__BACKUP__": _ps_b64(backup),
        "__VERSION_FILE__": _ps_b64(version_file),
        "__LOG_FILE__": _ps_b64(log_file),
        "__VERSION__": version,
        "__SHA256__": expected_sha256 or "",
        "__PID__": str(pid),
    }
    for key, value in replacements.items():
        script = script.replace(key, value)

    # Windows PowerShell 5 reliably reads UTF-8 scripts when they carry a BOM.
    script_path.write_text(script, encoding="utf-8-sig")
    try:
        with open(log_file, "a", encoding="utf-8") as log:
            log.write(f"\nUpdater requested: {version}; pid={pid}; target={current}\n")
    except Exception:
        pass

    flags = subprocess.CREATE_NO_WINDOW | subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP
    process = subprocess.Popen(
        [
            powershell, "-NoLogo", "-NoProfile", "-NonInteractive",
            "-ExecutionPolicy", "Bypass", "-File", str(script_path),
        ],
        cwd=str(new_exe.parent),
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        creationflags=flags,
        close_fds=True,
    )
    time.sleep(0.35)
    if process.poll() is not None:
        raise RuntimeError(
            f"El proceso auxiliar de actualización terminó inmediatamente (código {process.returncode}). "
            f"Revisa el registro: {log_file}"
        )
    return str(log_file)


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
            _schedule_windows_replace(
                current, new_exe, backup, version_file,
                release["tag"], release.get("sha256") or "",
            )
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
