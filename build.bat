@echo off
cd /d "%~dp0"

echo Building codeinw.exe...

pip install -r requirements.txt pyinstaller --quiet

if not exist "icon\app.ico" (
    echo ERROR: No se encontro icon\app.ico
    pause
    exit /b 1
)

pyinstaller --clean --noconfirm codeinw.spec

if errorlevel 1 (
    echo ERROR: Fallo la compilacion.
    pause
    exit /b 1
)

echo.
echo Listo: dist\codeinw.exe
pause
