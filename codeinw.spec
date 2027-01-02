# -*- mode: python ; coding: utf-8 -*-
from pathlib import Path
from PyInstaller.utils.hooks import collect_all

block_cipher = None
BASE_DIR = Path(SPECPATH)
icon_path = BASE_DIR / "icon" / "app.ico"
if not icon_path.is_file():
    raise FileNotFoundError(f"Icono no encontrado: {icon_path}")

extra_datas = []
extra_binaries = []
extra_hiddenimports = []
for package in ("numpy", "soundcard", "winsdk"):
    package_datas, package_binaries, package_hiddenimports = collect_all(package)
    extra_datas += package_datas
    extra_binaries += package_binaries
    extra_hiddenimports += package_hiddenimports

version_datas = [(".version", ".")] if (BASE_DIR / ".version").is_file() else []

a = Analysis(
    ["app.py"],
    pathex=[],
    binaries=extra_binaries,
    datas=[
        ("web", "web"),
        ("parts", "parts"),
        ("workers", "workers"),
        ("core", "core"),
        ("tools_extra.py", "."),
        ("updater.py", "."),
    ] + version_datas + extra_datas,
    hiddenimports=[
        "html", "logging", "re", "subprocess", "threading", "time",
        "urllib.request", "datetime",
        "discord", "discord.ext", "discord.ext.commands", "discord.http",
        "webview",
        "numpy", "soundcard", "winsdk",
        "workers", "workers.patcher", "workers.visualizer", "workers.spotify",
        "workers.caga_palos", "workers.dms", "workers.hardban", "workers.session",
        "workers.voice",
        "core", "core.state", "core.storage", "core.tokens", "core.ui_bridge",\n        "core.paths", "core.secure_store",
    ] + extra_hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)
pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name="codeinw",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=str(icon_path),
)
