"""codeinw Setup — per-user installer, updater/repair and safe uninstaller."""
import base64
import ctypes
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import threading
import tkinter as tk
from tkinter import filedialog, messagebox, ttk
from urllib.request import Request, urlopen

from installer_support import preserve_legacy_install_data, validate_install_target

REPO = "codeinww/codeinw_mod"
RELEASE_API = "https://api.github.com/repos/" + REPO + "/releases/latest"
WEBVIEW2_URL = "https://go.microsoft.com/fwlink/p/?LinkId=2124703"
USER_AGENT = "codeinw-setup/2.0"
APP_NAME = "codeinw"
APP_EXE = "codeinw.exe"
UNINSTALLER_EXE = "uninstall.exe"
INSTALL_STATE = "install.json"
UNINSTALL_KEY = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\codeinw"
START_MENU_DIR = "codeinw"
CHUNK = 512 * 1024
CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)


def roaming_root():
    return Path(os.environ.get("APPDATA", Path.home() / "AppData" / "Roaming"))


def local_root():
    return Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))


def default_install_dir():
    return local_root() / "Programs" / APP_NAME


def registered_install_dir():
    if sys.platform != "win32":
        return None
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, UNINSTALL_KEY) as key:
            value, _ = winreg.QueryValueEx(key, "InstallLocation")
        path = Path(value)
        return path if path.is_dir() else None
    except (OSError, ValueError):
        return None


def request_json(url):
    req = Request(url, headers={
        "User-Agent": USER_AGENT,
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    })
    with urlopen(req, timeout=30) as response:
        return json.loads(response.read().decode("utf-8"))


def download(url, path, expected_size=None, progress=None):
    req = Request(url, headers={"User-Agent": USER_AGENT})
    sha = hashlib.sha256()
    count = 0
    with urlopen(req, timeout=60) as response, Path(path).open("wb") as output:
        while True:
            block = response.read(CHUNK)
            if not block:
                break
            output.write(block)
            sha.update(block)
            count += len(block)
            if progress:
                progress(count, expected_size or 0)
    if expected_size and count != expected_size:
        raise RuntimeError("La descarga está incompleta.")
    return count, sha.hexdigest()


def webview2_exists():
    roots = []
    for env_name in ("PROGRAMFILES(X86)", "PROGRAMFILES", "LOCALAPPDATA"):
        base = os.environ.get(env_name)
        if base:
            roots.append(Path(base) / "Microsoft" / "EdgeWebView" / "Application")
    for root in roots:
        try:
            if any(
                version.is_dir() and (version / "msedgewebview2.exe").is_file()
                for version in root.iterdir()
            ):
                return True
        except OSError:
            continue
    return False


def install_webview2(progress=None):
    if webview2_exists():
        return
    if progress:
        progress("Preparando Microsoft WebView2 Runtime…")
    bootstrapper = Path(tempfile.gettempdir()) / "MicrosoftEdgeWebView2Setup.exe"
    try:
        size, _ = download(WEBVIEW2_URL, bootstrapper)
        if size < 500_000:
            raise RuntimeError("El instalador oficial de WebView2 parece incompleto.")
        result = subprocess.run(
            [str(bootstrapper), "/silent", "/install"],
            timeout=600,
            check=False,
            creationflags=CREATE_NO_WINDOW,
        )
        if result.returncode not in (0, 3010) and not webview2_exists():
            raise RuntimeError("No se pudo instalar WebView2 (código %s)." % result.returncode)
    finally:
        try:
            bootstrapper.unlink(missing_ok=True)
        except OSError:
            pass
    if not webview2_exists():
        raise RuntimeError(
            "WebView2 no quedó instalado. Comprueba Internet e inténtalo de nuevo."
        )


def app_is_running():
    if sys.platform != "win32":
        return False
    try:
        result = subprocess.run(
            ["tasklist", "/FI", "IMAGENAME eq codeinw.exe", "/FO", "CSV", "/NH"],
            capture_output=True,
            text=True,
            timeout=8,
            creationflags=CREATE_NO_WINDOW,
            check=False,
        )
        return "codeinw.exe" in (result.stdout or "").lower()
    except Exception:
        return False


def _powershell_quote(value):
    return "'" + str(value).replace("'", "''") + "'"


def create_shortcut(link_path, target_path, working_dir, icon_path=None, arguments=""):
    """Create a .lnk using the Windows Script Host COM shortcut API."""
    powershell = shutil.which("powershell.exe") or str(
        Path(os.environ.get("WINDIR", r"C:\Windows"))
        / "System32" / "WindowsPowerShell" / "v1.0" / "powershell.exe"
    )
    script = (
        "$w = New-Object -ComObject WScript.Shell; "
        "$s = $w.CreateShortcut(%s); "
        "$s.TargetPath = %s; "
        "$s.WorkingDirectory = %s; "
        "$s.Description = 'codeinw'; "
        % (
            _powershell_quote(link_path),
            _powershell_quote(target_path),
            _powershell_quote(working_dir),
        )
    )
    if icon_path:
        script += "$s.IconLocation = %s; " % _powershell_quote(str(icon_path) + ",0")
    if arguments:
        script += "$s.Arguments = %s; " % _powershell_quote(arguments)
    script += "$s.Save()"
    encoded = base64.b64encode(script.encode("utf-16-le")).decode("ascii")
    result = subprocess.run(
        [
            powershell, "-NoProfile", "-NonInteractive",
            "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded,
        ],
        capture_output=True,
        text=True,
        timeout=20,
        creationflags=CREATE_NO_WINDOW,
        check=False,
    )
    if result.returncode != 0:
        raise RuntimeError((result.stderr or result.stdout or "No se pudo crear el acceso directo.").strip())
    return True


def create_shortcuts(install_dir, desktop_enabled):
    install_dir = Path(install_dir)
    app = install_dir / APP_EXE
    uninstaller = install_dir / UNINSTALLER_EXE
    programs = roaming_root() / "Microsoft" / "Windows" / "Start Menu" / "Programs"
    menu_dir = programs / START_MENU_DIR
    menu_dir.mkdir(parents=True, exist_ok=True)
    warnings = []
    try:
        create_shortcut(menu_dir / "codeinw.lnk", app, install_dir, app)
    except Exception as exc:
        warnings.append("No se pudo crear el acceso del menú Inicio: " + str(exc))
    if uninstaller.is_file():
        try:
            create_shortcut(
                menu_dir / "Desinstalar codeinw.lnk",
                uninstaller,
                install_dir,
                app,
                "--uninstall",
            )
        except Exception as exc:
            warnings.append("No se pudo crear el acceso de desinstalación: " + str(exc))
    desktop_link = Path(os.environ.get("USERPROFILE", str(Path.home()))) / "Desktop" / "codeinw.lnk"
    if desktop_enabled:
        try:
            desktop_link.parent.mkdir(parents=True, exist_ok=True)
            create_shortcut(desktop_link, app, install_dir, app)
        except Exception as exc:
            warnings.append("No se pudo crear el acceso del escritorio: " + str(exc))
    # An unchecked box means "do not create one", not "delete one that
    # the user already has". The uninstaller removes the app-owned link.
    return warnings


def register_install(install_dir, version):
    if sys.platform != "win32":
        return
    import winreg
    install_dir = Path(install_dir)
    uninstaller = install_dir / UNINSTALLER_EXE
    if not uninstaller.is_file():
        return
    with winreg.CreateKeyEx(
        winreg.HKEY_CURRENT_USER, UNINSTALL_KEY, 0, winreg.KEY_WRITE
    ) as key:
        values = {
            "DisplayName": ("codeinw", winreg.REG_SZ),
            "DisplayVersion": (str(version or "latest"), winreg.REG_SZ),
            "Publisher": ("codeinw", winreg.REG_SZ),
            "InstallLocation": (str(install_dir), winreg.REG_SZ),
            "DisplayIcon": (str(install_dir / APP_EXE), winreg.REG_SZ),
            "UninstallString": ('"%s" --uninstall' % uninstaller, winreg.REG_SZ),
            "QuietUninstallString": ('"%s" --uninstall' % uninstaller, winreg.REG_SZ),
            "NoModify": (1, winreg.REG_DWORD),
            "NoRepair": (1, winreg.REG_DWORD),
        }
        for name, (value, kind) in values.items():
            winreg.SetValueEx(key, name, 0, kind, value)


def unregister_install():
    if sys.platform != "win32":
        return
    try:
        import winreg
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, UNINSTALL_KEY)
    except OSError:
        pass


def installed_desktop_shortcut_owned(install_dir):
    try:
        state_path = Path(install_dir) / INSTALL_STATE
        state = json.loads(state_path.read_text(encoding="utf-8"))
        return bool(state.get("desktop_shortcut"))
    except (OSError, ValueError, TypeError):
        return False


def remove_shortcuts(desktop_owned=False):
    programs = roaming_root() / "Microsoft" / "Windows" / "Start Menu" / "Programs"
    menu_dir = programs / START_MENU_DIR
    desktop_link = Path(os.environ.get("USERPROFILE", str(Path.home()))) / "Desktop" / "codeinw.lnk"
    try:
        shutil.rmtree(menu_dir, ignore_errors=True)
    except OSError:
        pass
    if desktop_owned:
        try:
            desktop_link.unlink(missing_ok=True)
        except OSError:
            pass


def write_install_state(install_dir, version, release_url, desktop_enabled):
    path = Path(install_dir) / INSTALL_STATE
    previous_desktop_owned = False
    try:
        previous = json.loads(path.read_text(encoding="utf-8"))
        previous_desktop_owned = bool(previous.get("desktop_shortcut"))
    except (OSError, ValueError, TypeError):
        pass
    payload = {
        "product": APP_NAME,
        "version": str(version or "latest"),
        "release_url": str(release_url or ""),
        "installed_at": __import__("datetime").datetime.now().astimezone().isoformat(timespec="seconds"),
        # Keep ownership when updating without recreating the optional shortcut.
        "desktop_shortcut": bool(desktop_enabled or previous_desktop_owned),
    }
    temp = path.with_suffix(".json.tmp")
    temp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(temp, path)


def install_uninstaller(install_dir):
    if not getattr(sys, "frozen", False):
        return False
    source = Path(sys.executable).resolve()
    if source.name.lower() == UNINSTALLER_EXE:
        source = source
    target = Path(install_dir) / UNINSTALLER_EXE
    fd, temp_name = tempfile.mkstemp(prefix=".uninstall-", suffix=".exe", dir=str(install_dir))
    os.close(fd)
    temp = Path(temp_name)
    try:
        shutil.copy2(source, temp)
        with temp.open("rb") as stream:
            if stream.read(2) != b"MZ":
                raise RuntimeError("La copia del desinstalador no es válida.")
        os.replace(temp, target)
    finally:
        try:
            temp.unlink(missing_ok=True)
        except OSError:
            pass
    return True


def schedule_delete(path):
    if sys.platform != "win32":
        return False
    try:
        move_file = ctypes.WinDLL("kernel32", use_last_error=True).MoveFileExW
        move_file.argtypes = (ctypes.c_wchar_p, ctypes.c_wchar_p, ctypes.c_uint32)
        move_file.restype = ctypes.c_bool
        return bool(move_file(os.fspath(path), None, 0x4))
    except Exception:
        return False


def run_uninstall_worker(install_dir, result_file):
    install_dir = Path(install_dir).resolve()
    result_file = Path(result_file)
    result = {"ok": False, "message": "No se pudo completar la desinstalación."}
    try:
        install_dir = validate_install_target(
            install_dir,
            [roaming_root() / APP_NAME, local_root() / APP_NAME],
        )
        if app_is_running():
            raise RuntimeError("Cierra codeinw antes de desinstalar.")
        # Older releases sometimes kept user files beside the EXE. Copy them
        # into the stable profile folders before removing the installation.
        preserve_legacy_install_data(
            install_dir,
            roaming_root() / APP_NAME,
            local_root() / APP_NAME,
        )
        desktop_owned = installed_desktop_shortcut_owned(install_dir)
        try:
            shutil.rmtree(install_dir)
            remove_shortcuts(desktop_owned)
            unregister_install()
            result = {
                "ok": True,
                "message": "codeinw se desinstaló. Tus sesiones, preferencias y backups se conservaron.",
            }
        except OSError:
            scheduled = 0
            if install_dir.exists():
                for item in sorted(install_dir.rglob("*"), key=lambda p: len(p.parts), reverse=True):
                    if schedule_delete(item):
                        scheduled += 1
                if schedule_delete(install_dir):
                    scheduled += 1
            if scheduled:
                remove_shortcuts(desktop_owned)
                unregister_install()
                result = {
                    "ok": True,
                    "message": "La desinstalación quedó programada para completarse al reiniciar. Tus datos se conservaron.",
                }
            else:
                raise
    except Exception as exc:
        result = {"ok": False, "message": "Error al desinstalar: " + str(exc)}
    try:
        result_file.parent.mkdir(parents=True, exist_ok=True)
        result_file.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
    except OSError:
        pass
    # The worker runs from %TEMP%, so it can remove the original install folder.
    # Its own executable is locked until process exit and is deleted at reboot.
    try:
        schedule_delete(Path(sys.executable).resolve())
    except Exception:
        pass
    return 0 if result["ok"] else 1


class Setup(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("codeinw · Instalador")
        self.geometry("720x510")
        self.minsize(680, 480)
        self.resizable(False, False)
        self.configure(bg="#050505")
        self.option_add("*Font", ("Segoe UI", 9))

        registered = registered_install_dir()
        default = registered or default_install_dir()
        self.folder = tk.StringVar(value=str(default))
        self.status = tk.StringVar(value="Instala o repara codeinw en este equipo.")
        self.launch_after = tk.BooleanVar(value=True)
        self.desktop_shortcut = tk.BooleanVar(value=False)
        self.busy = False
        self.exe_path = None
        self.installed = (default / APP_EXE).is_file()
        self.current_version = "Instalación detectada" if self.installed else "Instalación nueva"

        self._build_ui()
        self._refresh_mode()
        self.protocol("WM_DELETE_WINDOW", self._on_close)

    def _build_ui(self):
        background = "#050505"
        surface = "#0d0d0d"
        muted = "#858585"
        white = "#f4f4f4"

        header = tk.Frame(self, bg=background, padx=34, pady=26)
        header.pack(fill="x")
        brand = tk.Frame(header, bg=background)
        brand.pack(side="left", fill="y")
        tk.Label(
            brand, text="codeinw", bg=background, fg=white,
            font=("Segoe UI", 25, "bold"),
        ).pack(anchor="w")
        tk.Label(
            brand, text="DESKTOP · WINDOWS", bg=background, fg="#777777",
            font=("Segoe UI", 8, "bold"),
        ).pack(anchor="w", pady=(2, 0))
        badge = tk.Label(
            header, text="SECURE SETUP", bg="#151515", fg="#bdbdbd",
            font=("Segoe UI", 8, "bold"), padx=12, pady=7,
        )
        badge.pack(side="right", anchor="center")

        content = tk.Frame(self, bg=background, padx=34)
        content.pack(fill="both", expand=True)
        tk.Label(
            content, text="Todo listo para instalar", bg=background, fg=white,
            font=("Segoe UI", 16, "bold"),
        ).pack(anchor="w")
        tk.Label(
            content,
            text="Una instalación por usuario, actualizaciones verificadas y tus datos siempre separados de la aplicación.",
            bg=background, fg=muted, justify="left", wraplength=630,
            font=("Segoe UI", 9),
        ).pack(anchor="w", pady=(5, 20))

        location_card = tk.Frame(
            content, bg=surface, highlightbackground="#202020",
            highlightthickness=1, padx=16, pady=14,
        )
        location_card.pack(fill="x")
        tk.Label(
            location_card, text="UBICACIÓN DE INSTALACIÓN", bg=surface, fg="#777777",
            font=("Segoe UI", 8, "bold"),
        ).pack(anchor="w")
        path_row = tk.Frame(location_card, bg=surface)
        path_row.pack(fill="x", pady=(9, 0))
        self.entry = tk.Entry(
            path_row, textvariable=self.folder, bg="#151515", fg=white,
            insertbackground=white, relief="flat", borderwidth=0,
            font=("Segoe UI", 9), highlightthickness=1,
            highlightbackground="#242424", highlightcolor="#686868",
        )
        self.entry.pack(side="left", fill="x", expand=True, ipady=11, padx=(0, 9))
        self.browse_btn = tk.Button(
            path_row, text="Examinar", command=self.browse,
            bg="#1b1b1b", fg="#eeeeee", activebackground="#252525",
            activeforeground="white", relief="flat", padx=16, pady=9,
            cursor="hand2",
        )
        self.browse_btn.pack(side="right")

        options = tk.Frame(content, bg=background)
        options.pack(fill="x", pady=(17, 14))
        self._make_check(
            options, "Crear acceso directo en el escritorio",
            self.desktop_shortcut,
        ).pack(anchor="w", pady=3)
        self._make_check(
            options, "Abrir codeinw al terminar",
            self.launch_after,
        ).pack(anchor="w", pady=3)

        style = ttk.Style(self)
        try:
            style.theme_use("clam")
        except tk.TclError:
            pass
        style.configure(
            "Code.Horizontal.TProgressbar",
            troughcolor="#161616", background="#d9d9d9",
            bordercolor="#161616", lightcolor="#d9d9d9", darkcolor="#d9d9d9",
        )
        self.progress = ttk.Progressbar(
            content, maximum=100, mode="determinate",
            style="Code.Horizontal.TProgressbar",
        )
        self.progress.pack(fill="x", pady=(8, 10))
        tk.Label(
            content, textvariable=self.status, bg=background, fg="#aaaaaa",
            font=("Segoe UI", 9), anchor="w", wraplength=640,
        ).pack(fill="x")

        footer = tk.Frame(self, bg=background, padx=34, pady=22)
        footer.pack(fill="x", side="bottom")
        tk.Frame(footer, bg="#1b1b1b", height=1).pack(fill="x", pady=(0, 16))
        self.open_btn = tk.Button(
            footer, text="Abrir carpeta", command=self.open_folder,
            bg="#151515", fg="#cecece", activebackground="#202020",
            activeforeground="white", relief="flat", padx=16, pady=11,
            state="disabled", cursor="hand2",
        )
        self.open_btn.pack(side="left")
        self.install_btn = tk.Button(
            footer, text="Instalar codeinw", command=self.install,
            bg="#ededed", fg="#080808", activebackground="#ffffff",
            activeforeground="#000000", relief="flat",
            font=("Segoe UI", 10, "bold"), padx=22, pady=11,
            cursor="hand2",
        )
        self.install_btn.pack(side="right")

    @staticmethod
    def _make_check(parent, text, variable):
        return tk.Checkbutton(
            parent, text=text, variable=variable, bg="#050505", fg="#bdbdbd",
            activebackground="#050505", activeforeground="#ffffff",
            selectcolor="#151515", font=("Segoe UI", 9), cursor="hand2",
        )

    def _refresh_mode(self):
        if self.installed:
            self.install_btn.configure(text="Actualizar / reparar")
        else:
            self.install_btn.configure(text="Instalar codeinw")

    def _on_close(self):
        if self.busy:
            messagebox.showwarning(
                "Instalación en curso",
                "No cierres el instalador mientras verifica o copia los archivos.",
            )
            return
        self.destroy()

    def browse(self):
        chosen = filedialog.askdirectory(initialdir=self.folder.get())
        if chosen:
            self.folder.set(chosen)

    def ui(self, func, *args, **kwargs):
        # Tkinter's after() forwards positional arguments only. Keep keyword
        # arguments inside the scheduled callback for progressbar.configure().
        callback_args = tuple(args)
        callback_kwargs = dict(kwargs)
        self.after(
            0,
            lambda: func(*callback_args, **callback_kwargs),
        )

    def install(self):
        if self.busy:
            return
        if sys.platform != "win32":
            messagebox.showerror("codeinw", "Este instalador es exclusivo para Windows.")
            return
        if app_is_running():
            messagebox.showwarning(
                "Cierra codeinw",
                "La aplicación está abierta. Ciérrala antes de instalar o actualizar para evitar archivos bloqueados.",
            )
            return
        raw_path = self.folder.get().strip().strip('"')
        if not raw_path:
            messagebox.showerror("codeinw", "Selecciona una carpeta de instalación.")
            return
        try:
            target_dir = validate_install_target(
                Path(raw_path).expanduser(),
                [roaming_root() / APP_NAME, local_root() / APP_NAME],
            )
        except (OSError, ValueError) as exc:
            messagebox.showerror("Ubicación no válida", str(exc))
            return
        desktop_enabled = bool(self.desktop_shortcut.get())

        self.busy = True
        self.install_btn.configure(state="disabled", text="Preparando…")
        self.entry.configure(state="disabled")
        self.browse_btn.configure(state="disabled")
        self.progress.configure(value=0)
        threading.Thread(
            target=self.worker, args=(target_dir, desktop_enabled), daemon=True
        ).start()

    def worker(self, target_dir, desktop_enabled):
        temp_app = None
        backup_app = None
        try:
            target_dir.mkdir(parents=True, exist_ok=True)
            backup_app = target_dir / ".codeinw.previous.exe"
            final_path = target_dir / APP_EXE
            if backup_app.exists() and not final_path.exists():
                os.replace(backup_app, final_path)

            install_webview2(lambda msg: self.ui(self.status.set, msg))
            self.ui(self.status.set, "Consultando la versión publicada…")
            release = request_json(RELEASE_API)
            if release.get("draft") or release.get("prerelease"):
                raise RuntimeError("La versión publicada no es una Release estable.")
            asset = next(
                (
                    item for item in release.get("assets", [])
                    if str(item.get("name", "")).lower() == APP_EXE
                ),
                None,
            )
            if not asset or not asset.get("browser_download_url"):
                raise RuntimeError("La última Release no contiene codeinw.exe.")
            expected_size = int(asset.get("size") or 0)
            expected_digest = str(asset.get("digest") or "")
            if expected_size < 5_000_000:
                raise RuntimeError("El tamaño del ejecutable publicado no es válido.")
            if not expected_digest.lower().startswith("sha256:"):
                raise RuntimeError("GitHub no proporcionó una huella SHA-256 verificable para esta Release.")

            fd, temp_name = tempfile.mkstemp(
                prefix=".codeinw-", suffix=".download", dir=str(target_dir)
            )
            os.close(fd)
            temp_app = Path(temp_name)
            self.ui(self.status.set, "Descargando codeinw.exe…")

            def report(current, total):
                if total:
                    self.ui(self.progress.configure, value=min(90, current * 90 / total))

            count, digest = download(
                asset["browser_download_url"], temp_app, expected_size, report
            )
            with temp_app.open("rb") as stream:
                header = stream.read(2)
            if count < 5_000_000 or header != b"MZ":
                raise RuntimeError("El archivo descargado no es un ejecutable válido.")
            if digest.lower() != expected_digest[7:].lower():
                raise RuntimeError("La verificación SHA-256 no coincide. No se instaló el archivo.")

            self.ui(self.status.set, "Verificación correcta · instalando la aplicación…")
            if final_path.exists():
                os.replace(final_path, backup_app)
            try:
                os.replace(temp_app, final_path)
                temp_app = None
            except Exception:
                if backup_app.exists() and not final_path.exists():
                    os.replace(backup_app, final_path)
                raise
            try:
                backup_app.unlink(missing_ok=True)
            except OSError:
                pass

            self.ui(self.progress.configure, value=94)
            warnings = []
            try:
                has_uninstaller = install_uninstaller(target_dir)
            except Exception as exc:
                has_uninstaller = False
                warnings.append("No se pudo actualizar el desinstalador: " + str(exc))
            if has_uninstaller:
                warnings.extend(create_shortcuts(target_dir, desktop_enabled))
                try:
                    register_install(target_dir, release.get("tag_name") or "latest")
                except Exception as exc:
                    warnings.append("No se pudo registrar la desinstalación en Windows: " + str(exc))
            elif not getattr(sys, "frozen", False):
                warnings.append("Ejecutaste el instalador desde Python; el desinstalador se añadirá al usar el instalador EXE.")
            try:
                write_install_state(
                    target_dir,
                    release.get("tag_name") or "latest",
                    release.get("html_url") or "",
                    desktop_enabled,
                )
            except Exception as exc:
                warnings.append("No se pudo guardar el registro local de instalación: " + str(exc))
            self.exe_path = final_path
            self.ui(self.complete, release.get("tag_name") or "última versión", warnings)
        except Exception as exc:
            if backup_app and backup_app.exists():
                final_path = target_dir / APP_EXE
                if not final_path.exists():
                    try:
                        os.replace(backup_app, final_path)
                    except OSError:
                        pass
            self.ui(self.failed, str(exc))
        finally:
            if temp_app:
                try:
                    temp_app.unlink(missing_ok=True)
                except OSError:
                    pass

    def complete(self, version, warnings):
        self.busy = False
        self.installed = True
        self.progress.configure(value=100)
        self.status.set("Instalación completada · " + str(version))
        self.install_btn.configure(state="normal", text="Abrir codeinw", command=self.launch)
        self.open_btn.configure(state="normal")
        self.entry.configure(state="normal")
        self.browse_btn.configure(state="normal")
        if warnings:
            messagebox.showwarning(
                "Instalación completada con avisos",
                "codeinw quedó instalado, pero hubo detalles secundarios:\n\n• " + "\n• ".join(warnings),
            )
        if self.launch_after.get():
            self.launch()

    def failed(self, error):
        self.busy = False
        self.progress.configure(value=0)
        self.status.set("No se pudo completar la instalación.")
        self.install_btn.configure(state="normal", text="Reintentar", command=self.install)
        self.entry.configure(state="normal")
        self.browse_btn.configure(state="normal")
        messagebox.showerror("No se pudo instalar codeinw", error)

    def launch(self):
        path = self.exe_path or (Path(self.folder.get()) / APP_EXE)
        if not path.is_file():
            messagebox.showerror("codeinw", "No se encontró codeinw.exe.")
            return
        try:
            subprocess.Popen([str(path)], cwd=str(path.parent))
        except Exception as exc:
            messagebox.showerror("codeinw", str(exc))

    def open_folder(self):
        folder = Path(self.folder.get())
        if folder.is_dir():
            try:
                os.startfile(str(folder))
            except OSError as exc:
                messagebox.showerror("codeinw", str(exc))


class Uninstaller(tk.Tk):
    def __init__(self, target_dir=None):
        super().__init__()
        self.title("codeinw · Desinstalador")
        self.geometry("500x310")
        self.resizable(False, False)
        self.configure(bg="#050505")
        self.target_dir = Path(target_dir).resolve() if target_dir else Path(sys.executable).resolve().parent
        self.worker = None
        self.result_file = None

        body = tk.Frame(self, bg="#050505", padx=30, pady=28)
        body.pack(fill="both", expand=True)
        tk.Label(
            body, text="codeinw", bg="#050505", fg="#f4f4f4",
            font=("Segoe UI", 23, "bold"),
        ).pack(anchor="w")
        tk.Label(
            body, text="DESINSTALACIÓN", bg="#050505", fg="#888888",
            font=("Segoe UI", 8, "bold"),
        ).pack(anchor="w", pady=(0, 20))
        tk.Label(
            body, text="¿Quieres quitar codeinw de este equipo?",
            bg="#050505", fg="#eeeeee", font=("Segoe UI", 13, "bold"),
        ).pack(anchor="w")
        tk.Label(
            body,
            text="Se eliminarán los archivos de la aplicación y sus accesos directos. Tus cuentas, sesiones, preferencias y backups se conservarán.",
            bg="#050505", fg="#999999", font=("Segoe UI", 9),
            justify="left", wraplength=430,
        ).pack(anchor="w", pady=(8, 17))
        self.status = tk.StringVar(value=str(self.target_dir))
        tk.Label(
            body, textvariable=self.status, bg="#050505", fg="#777777",
            font=("Segoe UI", 8), wraplength=430, anchor="w",
        ).pack(fill="x")
        footer = tk.Frame(body, bg="#050505")
        footer.pack(fill="x", side="bottom", pady=(20, 0))
        tk.Button(
            footer, text="Cancelar", command=self.destroy,
            bg="#171717", fg="#dddddd", activebackground="#242424",
            activeforeground="white", relief="flat", padx=17, pady=10,
        ).pack(side="left")
        self.remove_btn = tk.Button(
            footer, text="Desinstalar", command=self.remove,
            bg="#eeeeee", fg="#080808", activebackground="#ffffff",
            activeforeground="#000000", relief="flat",
            font=("Segoe UI", 9, "bold"), padx=18, pady=10,
        )
        self.remove_btn.pack(side="right")

    def remove(self):
        if app_is_running():
            messagebox.showwarning(
                "Cierra codeinw",
                "Cierra codeinw antes de desinstalar para que Windows pueda retirar sus archivos.",
            )
            return
        if not self.target_dir.is_dir():
            messagebox.showerror("codeinw", "No se encontró la carpeta de instalación.")
            return
        temp_dir = Path(tempfile.gettempdir()) / "codeinw-uninstall"
        temp_dir.mkdir(parents=True, exist_ok=True)
        worker_exe = temp_dir / ("worker-%s.exe" % os.getpid())
        self.result_file = temp_dir / ("result-%s.json" % os.getpid())
        try:
            shutil.copy2(Path(sys.executable).resolve(), worker_exe)
            self.worker = subprocess.Popen(
                [
                    str(worker_exe),
                    "--uninstall-worker",
                    str(self.target_dir),
                    str(self.result_file),
                ],
                cwd=str(temp_dir),
                creationflags=CREATE_NO_WINDOW,
            )
        except Exception as exc:
            messagebox.showerror("codeinw", "No se pudo iniciar el desinstalador:\n" + str(exc))
            return
        self.remove_btn.configure(state="disabled", text="Desinstalando…")
        self.status.set("Conservando tus datos y retirando los archivos de la aplicación…")
        self.after(400, self._poll_worker)

    def _poll_worker(self):
        if self.worker is None or self.worker.poll() is None:
            self.after(350, self._poll_worker)
            return
        try:
            result = json.loads(self.result_file.read_text(encoding="utf-8"))
        except Exception:
            result = {"ok": False, "message": "El desinstalador terminó sin generar un resultado verificable."}
        if result.get("ok"):
            messagebox.showinfo("codeinw", result.get("message", "Desinstalación completada."))
            self.destroy()
        else:
            self.remove_btn.configure(state="normal", text="Reintentar")
            self.status.set(result.get("message", "No se pudo desinstalar."))


def main():
    if sys.platform != "win32":
        root = tk.Tk()
        root.withdraw()
        messagebox.showerror("codeinw", "Este instalador es exclusivo para Windows.")
        return 1
    if len(sys.argv) >= 2 and sys.argv[1] == "--uninstall-worker":
        if len(sys.argv) < 4:
            return 2
        return run_uninstall_worker(sys.argv[2], sys.argv[3])
    if len(sys.argv) >= 2 and sys.argv[1] == "--uninstall":
        # The installed uninstall.exe cannot delete its own containing folder
        # while Windows has its image mapped. Relaunch the UI from %TEMP% and
        # let that copy spawn the actual removal worker.
        if getattr(sys, "frozen", False):
            temp_dir = Path(tempfile.gettempdir()) / "codeinw-uninstall"
            temp_dir.mkdir(parents=True, exist_ok=True)
            ui_copy = temp_dir / ("uninstaller-ui-%s.exe" % os.getpid())
            try:
                shutil.copy2(Path(sys.executable).resolve(), ui_copy)
                subprocess.Popen(
                    [str(ui_copy), "--uninstall-ui", str(Path(sys.executable).resolve().parent)],
                    cwd=str(temp_dir),
                    creationflags=CREATE_NO_WINDOW,
                )
                return 0
            except Exception as exc:
                root = tk.Tk()
                root.withdraw()
                messagebox.showerror("codeinw", "No se pudo iniciar el desinstalador:\n" + str(exc))
                return 1
        Uninstaller().mainloop()
    elif len(sys.argv) >= 2 and sys.argv[1] == "--uninstall-ui":
        target = sys.argv[2] if len(sys.argv) >= 3 else None
        Uninstaller(target).mainloop()
    else:
        Setup().mainloop()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
