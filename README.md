# codeinw_mod — aplicación y distribución

## Distribución para usuarios

Cada Release publicará dos ejecutables:

- **codeinw.exe**: aplicación final. No necesita Python ni el repositorio.
- **codeinwsetup.exe**: instalador que descarga la última versión de codeinw.exe, comprueba el tamaño y el SHA-256 cuando GitHub proporciona el digest, y la instala en la carpeta elegida.

El instalador comprueba Microsoft Edge WebView2 Runtime. Si falta, descarga e inicia el bootstrapper oficial de Microsoft en modo silencioso. No requiere Python ni herramientas de desarrollo. Se necesita Internet durante la instalación.

Ubicación predeterminada: %LOCALAPPDATA%\Programs\codeinw\codeinw.exe

El instalador no copia sesiones, tokens ni preferencias del equipo donde se compiló. Los datos de usuario quedan separados del ejecutable.

## Compilación local para desarrolladores

Ejecuta build.bat desde Windows para generar:

- dist\codeinw.exe
- dist\codeinwsetup.exe

La compilación requiere Python y las dependencias del proyecto. Los usuarios finales deben descargar codeinwsetup.exe desde Releases, no compilar el repositorio.

## Spotify

La integración local de Windows (SMTC) puede leer título, artista, álbum, miniatura y datos de reproducción cuando Spotify Desktop expone esos metadatos al sistema. La integración OAuth de Spotify Web API es opcional y aporta información/control adicional; cada usuario autoriza su propia cuenta en su PC. El Client ID es un identificador público de aplicación, no un token de sesión ni un Client Secret.

## Almacenamiento y seguridad local

Los datos de usuario se guardan fuera de la carpeta de instalación y de la extracción temporal de PyInstaller:

- `%APPDATA%\\codeinw`: preferencias, lista de cuentas protegida, OAuth de Spotify protegido, HardBan, backups, exportaciones y archivos extraídos.
- `%LOCALAPPDATA%\\codeinw`: caché de avatares y backups del módulo de patcher.

Los tokens de Discord y los tokens OAuth de Spotify se cifran con **Windows DPAPI en ámbito del usuario actual**. La aplicación migra las antiguas ubicaciones `DiscordVoiceManager` y los JSON de cuentas: primero escribe y verifica el nuevo archivo cifrado y solo después elimina el archivo antiguo. Las preferencias y los backups existentes se copian a la ubicación nueva sin reemplazar archivos ya existentes.

DPAPI protege los secretos del perfil de Windows que los creó. No se deben copiar los archivos `.dpapi` a otro usuario o PC esperando que puedan descifrarse; en una instalación nueva cada persona inicia sesión y autoriza su propia cuenta de Spotify.

## Pruebas automáticas

GitHub Actions valida los fragmentos de aplicación, compila los módulos Python y scripts JavaScript, ejecuta `python -m unittest discover -s tests -v` en Windows (incluidas las pruebas DPAPI) y construye los dos ejecutables.

## Estructura

La aplicación usa app.py, core/, workers/, parts/ y los recursos de web/. GitHub Actions valida módulos Python y JavaScript, compila ambos ejecutables y los adjunta a una Release.
