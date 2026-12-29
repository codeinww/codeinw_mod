# -*- mode: python ; coding: utf-8 -*-
import os

block_cipher = None

# Icon
icon_path = "icon/app.ico" if os.path.exists("icon/app.ico") else None

a = Analysis(
    ["app.py"],
    pathex=[],
    binaries=[],
    datas=[
        ("web", "web"),
        ("parts", "parts"),
        ("workers", "workers"),
        ("core", "core"),
        ("tools_extra.py", "."),
        ("updater.py", "."),
    ],
    hiddenimports=[
        "html", "logging", "re", "subprocess", "threading", "time",
        "urllib.request", "datetime",
        "discord", "discord.ext", "discord.ext.commands", "discord.http",
        "webview",
        "workers", "workers.patcher", "workers.visualizer", "workers.spotify",
        "workers.caga_palos", "workers.dms", "workers.hardban", "workers.session",
        "workers.voice",
        "core", "core.state", "core.storage", "core.tokens", "core.ui_bridge",
    ],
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
    icon=icon_path,
)
