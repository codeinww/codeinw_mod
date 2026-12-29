@echo off
echo Building codeinw.exe ...
pip install -r requirements.txt pyinstaller --quiet
set ICON=
if exist icon\app.ico set ICON=--icon icon\app.ico
pyinstaller --noconfirm --onefile --windowed --name codeinw %ICON% ^
  --add-data "web;web" ^
  --add-data "parts;parts" ^
  --add-data "tools_extra.py;." ^
  --add-data "updater.py;." ^
  --hidden-import html ^
  --hidden-import logging ^
  --hidden-import re ^
  --hidden-import subprocess ^
  --hidden-import threading ^
  --hidden-import time ^
  --hidden-import urllib.request ^
  --hidden-import datetime ^
  --hidden-import discord ^
  --hidden-import webview ^
  app.py
echo.
echo Listo: dist\codeinw.exe
echo Pon el icono en icon\app.ico y vuelve a correr este script para que lo use.
pause
