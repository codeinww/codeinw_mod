@echo off
echo Building codeinw.exe ...
pip install -r requirements.txt pyinstaller --quiet

if exist icon\app.ico (
    echo Usando icono: icon\app.ico
    pyinstaller --noconfirm --onefile --windowed --name codeinw --icon=icon\app.ico ^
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
) else (
    echo Sin icono, usando default
    pyinstaller --noconfirm --onefile --windowed --name codeinw ^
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
)
echo.
echo Listo: dist\codeinw.exe
pause
