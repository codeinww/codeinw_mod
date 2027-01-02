"""Canonical per-user storage paths for codeinw (never inside PyInstaller _MEIPASS)."""
from __future__ import annotations

import os
import shutil
from pathlib import Path


APP_DIR_NAME = "codeinw"


def roaming_root() -> Path:
    """Return the user's roaming-data root without consulting the process cwd."""
    value = os.environ.get("APPDATA")
    if value:
        return Path(value).expanduser()
    if os.name == "nt":
        return Path.home() / "AppData" / "Roaming"
    return Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config")).expanduser()


def local_root() -> Path:
    """Return the user's local-data root, suitable for regenerable caches."""
    value = os.environ.get("LOCALAPPDATA")
    if value:
        return Path(value).expanduser()
    if os.name == "nt":
        return Path.home() / "AppData" / "Local"
    return Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache")).expanduser()


def app_data_dir() -> Path:
    path = roaming_root() / APP_DIR_NAME
    path.mkdir(parents=True, exist_ok=True)
    return path


def local_data_dir() -> Path:
    path = local_root() / APP_DIR_NAME
    path.mkdir(parents=True, exist_ok=True)
    return path


def token_store_file() -> Path:
    return app_data_dir() / "known_tokens.dpapi"


def spotify_token_file() -> Path:
    return app_data_dir() / "spotify_oauth.dpapi"


def preferences_file() -> Path:
    return app_data_dir() / "ui_prefs.json"


def hardban_file() -> Path:
    return app_data_dir() / "hardban_targets.json"


def backups_dir() -> Path:
    path = app_data_dir() / "backups"
    path.mkdir(parents=True, exist_ok=True)
    return path


def scraped_dir() -> Path:
    path = app_data_dir() / "scraped"
    path.mkdir(parents=True, exist_ok=True)
    return path


def avatar_cache_dir() -> Path:
    path = local_data_dir() / "avatar_cache"
    path.mkdir(parents=True, exist_ok=True)
    return path


def patcher_config_dir() -> Path:
    path = app_data_dir() / "patcher"
    path.mkdir(parents=True, exist_ok=True)
    return path


def patcher_backup_dir() -> Path:
    path = local_data_dir() / "patcher" / "backups"
    path.mkdir(parents=True, exist_ok=True)
    return path


def migrate_legacy_file(target: Path, sources, *, remove_source: bool = False) -> bool:
    """Copy one legacy file into the canonical location, without overwriting user data."""
    target = Path(target)
    if target.exists():
        return False
    target.parent.mkdir(parents=True, exist_ok=True)
    for source in sources:
        source = Path(source)
        try:
            if not source.is_file() or source.resolve() == target.resolve():
                continue
            temporary = target.with_name(target.name + ".migration")
            shutil.copy2(source, temporary)
            os.replace(temporary, target)
            if remove_source:
                source.unlink(missing_ok=True)
            return True
        except OSError:
            try:
                temporary.unlink(missing_ok=True)
            except (UnboundLocalError, OSError):
                pass
    return False


def migrate_legacy_directory(target: Path, sources) -> int:
    """Copy legacy data folders without overwriting files already in user storage."""
    target = Path(target)
    copied = 0

    def copy_if_missing(source_file, target_file):
        # This migration may run at every launch while old folders are retained.
        # Keep the current destination version when a same-named file already exists.
        if Path(target_file).exists():
            return target_file
        return shutil.copy2(source_file, target_file)

    for source in sources:
        source = Path(source)
        try:
            if not source.is_dir() or source.resolve() == target.resolve():
                continue
            target.mkdir(parents=True, exist_ok=True)
            shutil.copytree(source, target, dirs_exist_ok=True, copy_function=copy_if_missing)
            copied += 1
        except OSError:
            continue
    return copied
