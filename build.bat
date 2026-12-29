@echo off
echo Building codeinw.exe ...
pip install -r requirements.txt pyinstaller --quiet
pyinstaller --noconfirm --onefile --windowed --name codeinw ^
  --add-data "web;web" ^
  --add-data "app_part_1.py;." ^
  --add-data "app_part_2.py;." ^
  --add-data "app_part_3.py;." ^
  --add-data "app_part_4.py;." ^
  --add-data "app_part_5.py;." ^
  --add-data "app_part_6.py;." ^
  --add-data "tools_extra.py;." ^
  --add-data "updater.py;." ^
  app.py
echo.
echo Listo: dist\codeinw.exe
pause
