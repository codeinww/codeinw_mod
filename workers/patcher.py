"""Discord voice-module patcher (hellyeah package of 9 files)."""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import zipfile
from datetime import datetime
from pathlib import Path

CLIENTS = [
    {"name": "Discord Stable", "root": "Discord", "exe": "Discord.exe"},
    {"name": "Discord PTB", "root": "DiscordPTB", "exe": "DiscordPTB.exe"},
    {"name": "Discord Canary", "root": "DiscordCanary", "exe": "DiscordCanary.exe"},
]

PATCH_NAMES = (
    "discord_voice.node",
    "gpu_encoder_helper.exe",
    "index.js",
    "manifest.json",
    "mediapipe.dll",
    "openh264-2.2.0-win64.dll",
    "package.json",
    "selfie_segmentation.tflite",
    "selfie_segmentation_landscape.tflite",
)


def _base_dir() -> Path:
    import sys
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    # app.py lives in codeinw_mod/
    return Path(__file__).resolve().parent.parent


def _paths():
    from core.paths import (
        local_root,
        migrate_legacy_directory,
        patcher_backup_dir,
        patcher_config_dir,
        roaming_root,
    )
    appdata = roaming_root()
    local = local_root()
    temp = Path(os.environ.get("TEMP", str(Path.home() / "AppData/Local/Temp")))
    config = patcher_config_dir()
    migrate_legacy_directory(
        config / "hellyeah",
        [appdata / "DiscordVoiceManager" / "hellyeah"],
    )
    backup_root = patcher_backup_dir()
    migrate_legacy_directory(
        backup_root,
        [local / "DiscordVoiceManager" / "backups"],
    )
    return {
        "base": _base_dir(),
        "appdata": appdata,
        "local": local,
        "temp": temp,
        "config": config,
        "backup_root": backup_root,
    }



HELLYEAH_URL = "https://github.com/codeinww/codeinw_mod/releases/download/hellyeah/modulos.hellyeah.7z"

def download_hellyeah() -> dict:
    """Download hellyeah package if not found locally."""
    import urllib.request
    import subprocess
    p = _paths()
    dest = p["config"] / "hellyeah"
    if dest.is_dir() and any(dest.rglob("discord_voice.node")):
        return resolve_hellyeah()
    try:
        dest.mkdir(parents=True, exist_ok=True)
        archive = p["temp"] / "hellyeah.7z"
        urllib.request.urlretrieve(HELLYEAH_URL, archive)
        # Try 7z first, fallback to py7zr
        try:
            subprocess.run(["7z", "x", str(archive), f"-o{dest}", "-y"], check=True, capture_output=True)
        except FileNotFoundError:
            import py7zr
            with py7zr.SevenZipFile(archive, "r") as z:
                z.extractall(dest)
        archive.unlink(missing_ok=True)
        return resolve_hellyeah()
    except Exception as e:
        return {"root": None, "source": None, "files": 0, "valid": False, "hasNode": False, "error": str(e)}

def parse_version_key(app_dir_name: str):
    ver_part = re.sub(r"^app-", "", app_dir_name)
    parts = []
    for token in ver_part.split("."):
        try:
            parts.append(int(token))
        except ValueError:
            parts.append(-1)
    while len(parts) < 4:
        parts.append(0)
    return tuple(parts[:4])


def resolve_hellyeah() -> dict:
    p = _paths()
    candidates = [
        p["base"] / "hellyeah",
        p["temp"] / "DVM_hellyeah",
        p["config"] / "hellyeah",
        p["base"].parent / "hellyeah",
    ]
    for candidate in candidates:
        if not candidate.exists() or not candidate.is_dir():
            continue
        files = [x for x in candidate.rglob("*") if x.is_file()]
        if not files:
            continue
        nested = candidate / "discord_voice"
        if nested.is_dir():
            nested_files = [x for x in nested.rglob("*") if x.is_file()]
            if nested_files:
                return {
                    "root": str(candidate),
                    "source": str(nested),
                    "files": len(nested_files),
                    "valid": True,
                    "hasNode": any(x.name == "discord_voice.node" for x in nested_files),
                }
        return {
            "root": str(candidate),
            "source": str(candidate),
            "files": len(files),
            "valid": True,
            "hasNode": any(x.name == "discord_voice.node" for x in files),
        }
    return {"root": None, "source": None, "files": 0, "valid": False, "hasNode": False}


def get_running_discord_map() -> dict:
    running = {}
    if os.name != "nt":
        return running
    try:
        cmd = [
            "powershell", "-NoProfile", "-Command",
            "Get-Process | Where-Object { $_.Path -and $_.ProcessName -match '^Discord' } "
            "| Select-Object ProcessName,Path | ConvertTo-Json -Compress",
        ]
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        si = subprocess.STARTUPINFO()
        si.dwFlags |= subprocess.STARTF_USESHOWWINDOW
        si.wShowWindow = 0
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=5, creationflags=flags, startupinfo=si)
        if proc.returncode == 0 and proc.stdout.strip():
            data = json.loads(proc.stdout)
            items = data if isinstance(data, list) else [data]
            for item in items:
                exe_path = item.get("Path") or ""
                exe_name = Path(exe_path).name.lower()
                for c in CLIENTS:
                    if exe_name == c["exe"].lower():
                        running[c["name"]] = str(Path(exe_path).parent)
    except Exception:
        pass
    return running


def get_latest_app_dir(root_path: Path, exe_name: str):
    if not root_path.is_dir():
        return None
    app_dirs = [d for d in root_path.iterdir() if d.is_dir() and d.name.startswith("app-")]
    if not app_dirs:
        return None
    app_dirs.sort(key=lambda d: parse_version_key(d.name), reverse=True)
    for d in app_dirs:
        if (d / exe_name).is_file():
            return d
    return None


def get_voice_module(app_dir: Path):
    modules_dir = app_dir / "modules"
    if not modules_dir.is_dir():
        return None
    for vp in modules_dir.iterdir():
        if vp.is_dir() and vp.name.startswith("discord_voice-"):
            voice_dir = vp / "discord_voice"
            if voice_dir.is_dir():
                node_file = voice_dir / "discord_voice.node"
                return {
                    "voiceDir": str(voice_dir),
                    "nodeFile": str(node_file),
                    "nodeExists": node_file.is_file(),
                    "moduleName": vp.name,
                }
    return None


def file_hash(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def patch_status(voice_dir: Path, source_dir: Path) -> dict:
    matched = 0
    details = []
    for name in PATCH_NAMES:
        src, dst = source_dir / name, voice_dir / name
        try:
            if not src.is_file() or not dst.is_file() or src.is_symlink() or dst.is_symlink():
                details.append({"name": name, "match": False, "date": "—"})
                continue
            same = file_hash(src) == file_hash(dst)
            matched += int(same)
            details.append({
                "name": name,
                "match": same,
                "date": datetime.fromtimestamp(dst.stat().st_mtime).isoformat(timespec="seconds"),
            })
        except OSError:
            details.append({"name": name, "match": False, "date": "—"})
    return {
        "matched": matched,
        "total": len(PATCH_NAMES),
        "files": details,
        "patched": matched == len(PATCH_NAMES),
    }


def detect_clients() -> list:
    p = _paths()
    running_map = get_running_discord_map()
    package = resolve_hellyeah()
    results = []
    for c in CLIENTS:
        entry = {
            "clientName": c["name"],
            "installed": False,
            "appDir": None,
            "version": "—",
            "voiceDir": None,
            "voicePath": "—",
            "isRunning": False,
            "status": "No instalado",
            "statusTone": "muted",
            "canReplace": False,
            "patch": None,
        }
        app_dir = None
        if c["name"] in running_map:
            entry["isRunning"] = True
            entry["installed"] = True
            app_dir = Path(running_map[c["name"]])
        else:
            root = p["local"] / c["root"]
            latest = get_latest_app_dir(root, c["exe"])
            if latest:
                entry["installed"] = True
                app_dir = latest

        if app_dir:
            entry["appDir"] = str(app_dir)
            entry["version"] = app_dir.name
            voice = get_voice_module(app_dir)
            if voice:
                entry["voiceDir"] = voice["voiceDir"]
                entry["voicePath"] = voice["voiceDir"]
                if voice["nodeExists"]:
                    if entry["isRunning"]:
                        entry["status"] = "En ejecución"
                        entry["statusTone"] = "warn"
                    else:
                        entry["status"] = "Listo"
                        entry["statusTone"] = "ready"
                        entry["canReplace"] = True
                else:
                    entry["status"] = "Sin .node"
                    entry["statusTone"] = "warn"
            else:
                entry["status"] = "Sin módulo"
                entry["statusTone"] = "warn"

        if entry["voiceDir"] and package["valid"]:
            info = patch_status(Path(entry["voiceDir"]), Path(package["source"]))
            entry["patch"] = info
            if info["patched"]:
                entry["status"] = "Patcheado"
                entry["statusTone"] = "patched"
            elif info["matched"]:
                entry["status"] = "No patcheado"
                entry["statusTone"] = "unpatched"
        if entry["patch"] and not entry["patch"]["patched"]:
            entry["status"] = "No patcheado"
            entry["statusTone"] = "unpatched"
        results.append(entry)
    return results


def get_state() -> dict:
    p = _paths()
    helly = resolve_hellyeah()
    if not helly.get("valid"):
        helly = download_hellyeah()
    return {
        "helly": helly,
        "clients": detect_clients(),
        "backupRoot": str(p["backup_root"]),
    }


def open_backups() -> dict:
    p = _paths()
    p["backup_root"].mkdir(parents=True, exist_ok=True)
    try:
        if os.name == "nt":
            os.startfile(str(p["backup_root"]))
        return {"ok": True}
    except Exception as exc:
        return {"ok": False, "message": str(exc)}


def close_client(client_name: str) -> dict:
    client = next((c for c in CLIENTS if c["name"] == client_name), None)
    if not client or os.name != "nt":
        return {"success": False, "message": "Cliente inválido o sistema no Windows."}
    exe = client["exe"]
    # 1) taskkill by image name (most reliable)
    try:
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        r1 = subprocess.run(
            ["taskkill", "/IM", exe, "/F", "/T"],
            capture_output=True, text=True, timeout=12, creationflags=flags,
        )
        out = (r1.stdout or "") + (r1.stderr or "")
        # 128 = process not found; treat as already closed success
        if r1.returncode in (0, 128) or "not found" in out.lower() or "no se encontr" in out.lower():
            # also try path-based kill for leftover helpers
            try:
                paths = _paths()
                root = str((paths["local"] / client["root"]).resolve())
                ps = (
                    f"$root = '{root.replace(chr(39), chr(39)+chr(39))}';"
                    "Get-Process -ErrorAction SilentlyContinue | Where-Object {"
                    "  try { $_.Path -and $_.Path.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) }"
                    "  catch { $false }"
                    "} | Stop-Process -Force -ErrorAction SilentlyContinue"
                )
                si2 = subprocess.STARTUPINFO()
                si2.dwFlags |= subprocess.STARTF_USESHOWWINDOW
                si2.wShowWindow = 0
                subprocess.run(
                    ["powershell", "-NoProfile", "-NonInteractive", "-Command", ps],
                    capture_output=True, text=True, timeout=10, creationflags=flags, startupinfo=si2,
                )
            except Exception:
                pass
            if r1.returncode == 0:
                return {"success": True, "message": f"{client_name} cerrado."}
            return {"success": True, "message": f"{client_name}: no había proceso activo (o ya cerrado)."}
        return {"success": False, "message": out.strip() or f"No se pudo cerrar {exe} (code {r1.returncode})."}
    except Exception as exc:
        return {"success": False, "message": str(exc)}



def replace_client(client_name: str) -> dict:
    helly = resolve_hellyeah()
    if not helly["valid"]:
        return {"success": False, "message": "No se encontró hellyeah."}
    client = next((c for c in detect_clients() if c["clientName"] == client_name), None)
    if not client or not client["voiceDir"]:
        return {"success": False, "message": "Sin módulo de voz."}
    if client["isRunning"]:
        return {"success": False, "message": "Cierra el cliente primero."}

    p = _paths()
    src, dst = Path(helly["source"]), Path(client["voiceDir"])
    if not all((src / n).is_file() for n in PATCH_NAMES):
        return {"success": False, "message": "Faltan archivos del paquete de 9."}

    backup = p["backup_root"] / client_name.replace(" ", "_") / client["version"]
    archive = backup / "originales.zip"
    manifest = backup / "manifest.json"
    touched = []
    try:
        if any((dst / n).is_dir() or (dst / n).is_symlink() for n in PATCH_NAMES):
            raise OSError("Destino no válido.")
        backup.mkdir(parents=True, exist_ok=True)
        if not archive.exists():
            if patch_status(dst, src)["matched"]:
                raise OSError(
                    "Hay archivos que ya coinciden con el paquete y no existe respaldo original. "
                    "No se creará un respaldo falso."
                )
            existing = [n for n in PATCH_NAMES if (dst / n).is_file()]
            temp = backup / "originales.tmp"
            with zipfile.ZipFile(temp, "w", zipfile.ZIP_DEFLATED) as z:
                for n in existing:
                    z.write(dst / n, n)
            manifest.write_text(json.dumps(existing), encoding="utf-8")
            temp.replace(archive)
        if not manifest.is_file():
            raise OSError("Respaldo incompleto; operación cancelada.")
        existing = json.loads(manifest.read_text(encoding="utf-8"))
        if not isinstance(existing, list) or any(n not in PATCH_NAMES for n in existing):
            raise OSError("Manifiesto de respaldo inválido.")
        with zipfile.ZipFile(archive) as z:
            if set(z.namelist()) != set(existing) or z.testzip() is not None:
                raise OSError("Respaldo inválido.")
            if not all((src / n).is_file() for n in PATCH_NAMES):
                raise OSError("Paquete incompleto.")
            try:
                for n in PATCH_NAMES:
                    touched.append(n)
                    shutil.copy2(src / n, dst / n)
                    if (
                        hashlib.sha256((src / n).read_bytes()).digest()
                        != hashlib.sha256((dst / n).read_bytes()).digest()
                    ):
                        raise OSError("Verificación fallida: " + n)
            except Exception:
                for n in touched:
                    if n in existing:
                        (dst / n).write_bytes(z.read(n))
                    elif (dst / n).exists():
                        (dst / n).unlink()
                raise
        return {"success": True, "message": "Listo: 9 archivos. Los demás se conservaron."}
    except Exception as exc:
        return {"success": False, "message": "Error de reemplazo: " + str(exc)}
