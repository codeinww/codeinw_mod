@echo off
setlocal enabledelayedexpansion
echo Building codeinw.exe ...
pip install -r requirements.txt pyinstaller --quiet

set ICONARG=
if exist "icon\app.ico" (
    echo Usando icono: icon\app.ico
    set ICONARG=--icon=icon\app.ico
) else (
    echo Sin icono
)

pyinstaller --noconfirm --onefile --windowed --name codeinw !ICONARG! --add-data "web;web" --add-data "parts;parts" --add-data "tools_extra.py;." --add-data "updater.py;." --hidden-import html --hidden-import logging --hidden-import re --hidden-import subprocess --hidden-import threading --hidden-import time --hidden-import urllib.request --hidden-import datetime --hidden-import discord --hidden-import discord.ext --hidden-import discord.ext.commands --hidden-import discord.http --hidden-import webview --collect-all discord app.py

echo.
echo Listo: dist\codeinw.exe
pause
