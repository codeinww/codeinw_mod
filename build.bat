@echo off
setlocal
cd /d "%~dp0"

echo ==========================================
echo          codeinw - Local Build
echo ==========================================
echo.

where python >nul 2>nul
if errorlevel 1 (
    echo ERROR: Python no esta instalado o no esta en PATH.
    pause
    exit /b 1
)

if not exist "icon\app.ico" (
    echo ERROR: No se encontro icon\app.ico
    pause
    exit /b 1
)

echo [1/4] Instalando dependencias...
python -m pip install --upgrade pip
if errorlevel 1 goto :error
python -m pip install -r requirements.txt pyinstaller
if errorlevel 1 goto :error

echo.
echo [2/4] Validando el codigo...
python validate_bundle.py
if errorlevel 1 goto :error
python -m unittest discover -s tests -v
if errorlevel 1 goto :error
python -m compileall -q app.py core workers tools_extra.py updater.py validate_bundle.py setup.py installer_support.py tests
if errorlevel 1 goto :error

echo.
echo [3/4] Generando codeinw.exe...
python -m PyInstaller --clean --noconfirm codeinw.spec
if errorlevel 1 goto :error
if not exist "dist\codeinw.exe" goto :error

echo.
echo [4/4] Generando codeinwsetup.exe...
python -m PyInstaller --clean --noconfirm --onefile --windowed --name codeinwsetup --icon "icon\app.ico" setup.py
if errorlevel 1 goto :error
if not exist "dist\codeinwsetup.exe" goto :error

echo.
echo BUILD COMPLETADA
echo dist\codeinw.exe
echo dist\codeinwsetup.exe
pause
exit /b 0

:error
echo ERROR: La compilacion o validacion fallo.
pause
exit /b 1
