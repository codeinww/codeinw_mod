@echo off
echo Building codeinw.exe ...
pip install -r requirements.txt pyinstaller --quiet
if exist icon\app.ico (
    echo Icono encontrado: icon\app.ico
) else (
    echo AVISO: no hay icon\app.ico
)
pyinstaller --noconfirm codeinw.spec
echo.
echo Listo: dist\codeinw.exe
pause
