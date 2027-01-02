"""Data-preservation helpers shared by the Windows installer and its tests."""
from pathlib import Path
import shutil


def _copy_missing_tree(source, destination):
    source = Path(source)
    destination = Path(destination)
    copied = []
    if not source.is_dir():
        return copied
    destination.mkdir(parents=True, exist_ok=True)
    for item in sorted(source.rglob("*")):
        try:
            if item.is_symlink():
                continue
            relative = item.relative_to(source)
            target = destination / relative
            if item.is_dir():
                target.mkdir(parents=True, exist_ok=True)
            elif item.is_file() and not target.exists():
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(item, target)
                copied.append(target)
        except OSError as exc:
            # Never let uninstall delete the source tree after a failed copy.
            raise OSError("No se pudo preservar %s: %s" % (item, exc)) from exc
    return copied


def preserve_legacy_install_data(install_dir, roaming_dir, local_dir):
    """Copy legacy data out of the install folder without overwriting newer data."""
    install_dir = Path(install_dir)
    roaming_dir = Path(roaming_dir)
    local_dir = Path(local_dir)
    copied = []

    file_targets = {
        "known_tokens.json": roaming_dir / "known_tokens.json",
        "hardban_targets.json": roaming_dir / "hardban_targets.json",
        "ui_prefs.json": roaming_dir / "ui_prefs.json",
        # Spotify's compatibility loader imports this exact old location and
        # encrypts the token into spotify_oauth.dpapi on the next app launch.
        "spotify_oauth.json": roaming_dir.parent / "DiscordVoiceManager" / "spotify_oauth.json",
    }
    for filename, target in file_targets.items():
        source = install_dir / filename
        try:
            if source.is_file():
                if target.exists():
                    if not target.is_file():
                        raise OSError("El destino existe y no es un archivo.")
                    continue
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(source, target)
                copied.append(target)
        except OSError as exc:
            # Abort uninstallation on any failed copy, leaving the old data
            # in place for the user to recover or retry.
            raise OSError("No se pudo preservar %s: %s" % (source, exc)) from exc

    directory_map = (
        (install_dir / "backups", roaming_dir / "backups"),
        (install_dir / "scraped", roaming_dir / "scraped"),
        (install_dir / "data" / "avatar_cache", local_dir / "avatar_cache"),
        (install_dir / "patcher_backups", local_dir / "patcher" / "backups"),
    )
    for source, destination in directory_map:
        copied.extend(_copy_missing_tree(source, destination))
    return copied


def validate_install_target(target_dir, protected_dirs):
    """Reject install locations that overlap persistent user-data directories."""
    target = Path(target_dir).expanduser().resolve()
    for protected in protected_dirs:
        data_dir = Path(protected).expanduser().resolve()
        if (
            target == data_dir
            or target.is_relative_to(data_dir)
            or data_dir.is_relative_to(target)
        ):
            raise ValueError(
                "La carpeta de instalación se cruza con un directorio de datos personales: "
                + str(data_dir)
            )
    if target == Path(target.anchor).resolve():
        raise ValueError("No se puede instalar directamente en la raíz de una unidad.")
    return target
