"""codeinw Setup: download and install the latest verified Windows release."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import tkinter as tk
from tkinter import filedialog, messagebox, ttk
from urllib.request import Request, urlopen

REPO = "codeinww/codeinw_mod"
RELEASE_API = "https://api.github.com/repos/" + REPO + "/releases/latest"
WEBVIEW2_URL = "https://go.microsoft.com/fwlink/p/?LinkId=2124703"
USER_AGENT = "codeinw-setup/1.0"
CHUNK = 512 * 1024


def request_json(url):
    req = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/vnd.github+json"})
    with urlopen(req, timeout=30) as response:
        return json.loads(response.read().decode("utf-8"))


def download(url, path, expected_size=None, progress=None):
    req = Request(url, headers={"User-Agent": USER_AGENT})
    sha = hashlib.sha256()
    count = 0
    with urlopen(req, timeout=60) as response, path.open("wb") as output:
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
            for version in root.iterdir():
                if version.is_dir() and (version / "msedgewebview2.exe").is_file():
                    return True
        except OSError:
            pass
    return False


class Setup(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("codeinw Setup")
        self.geometry("550x330")
        self.resizable(False, False)
        self.configure(bg="#050505")
        local = os.environ.get("LOCALAPPDATA", str(Path.home() / "AppData" / "Local"))
        self.folder = tk.StringVar(value=str(Path(local) / "Programs" / "codeinw"))
        self.status = tk.StringVar(value="Instala la versión más reciente de codeinw.")
        self.launch_after = tk.BooleanVar(value=True)
        self.busy = False
        self.exe_path = None

        body = tk.Frame(self, bg="#050505", padx=28, pady=24)
        body.pack(fill="both", expand=True)
        tk.Label(body, text="codeinw", bg="#050505", fg="#f5f5f5",
                 font=("Segoe UI", 25, "bold")).pack(anchor="w")
        tk.Label(body, text="INSTALADOR", bg="#050505", fg="#858585",
                 font=("Segoe UI", 8, "bold")).pack(anchor="w", pady=(0, 22))
        tk.Label(body, text="Carpeta de instalación", bg="#050505", fg="#dddddd",
                 font=("Segoe UI", 9)).pack(anchor="w")
        row = tk.Frame(body, bg="#050505")
        row.pack(fill="x", pady=(7, 14))
        self.entry = tk.Entry(row, textvariable=self.folder, bg="#111111", fg="#eeeeee",
                              insertbackground="white", relief="flat", font=("Segoe UI", 9))
        self.entry.pack(side="left", fill="x", expand=True, ipady=9, padx=(0, 8))
        self.browse_btn = tk.Button(row, text="Examinar", command=self.browse,
                                    bg="#1a1a1a", fg="white", relief="flat", padx=12, pady=8)
        self.browse_btn.pack(side="right")
        self.check = tk.Checkbutton(body, text="Abrir codeinw al terminar",
                                    variable=self.launch_after, bg="#050505", fg="#c7c7c7",
                                    activebackground="#050505", activeforeground="white",
                                    selectcolor="#111111", font=("Segoe UI", 9))
        self.check.pack(anchor="w", pady=(0, 15))
        style = ttk.Style(self)
        try:
            style.theme_use("clam")
        except tk.TclError:
            pass
        style.configure("Code.Horizontal.TProgressbar", troughcolor="#171717",
                        background="#d7d7d7", bordercolor="#171717")
        self.progress = ttk.Progressbar(body, maximum=100, style="Code.Horizontal.TProgressbar")
        self.progress.pack(fill="x", pady=(0, 9))
        tk.Label(body, textvariable=self.status, bg="#050505", fg="#999999",
                 font=("Segoe UI", 9), anchor="w", wraplength=490).pack(fill="x")
        footer = tk.Frame(body, bg="#050505")
        footer.pack(fill="x", side="bottom")
        self.install_btn = tk.Button(footer, text="Instalar codeinw", command=self.install,
                                     bg="#eeeeee", fg="#080808", relief="flat",
                                     font=("Segoe UI", 10, "bold"), padx=18, pady=10)
        self.install_btn.pack(side="right")
        self.open_btn = tk.Button(footer, text="Abrir carpeta", command=self.open_folder,
                                  bg="#191919", fg="#dddddd", relief="flat",
                                  padx=12, pady=10, state="disabled")
        self.open_btn.pack(side="left")

    def browse(self):
        chosen = filedialog.askdirectory(initialdir=self.folder.get())
        if chosen:
            self.folder.set(chosen)

    def ui(self, func, *args):
        self.after(0, func, *args)

    def install(self):
        if self.busy:
            return
        if sys.platform != "win32":
            messagebox.showerror("codeinw", "Este instalador es exclusivo para Windows.")
            return
        target_dir = Path(self.folder.get().strip().strip('"')).expanduser()
        if not str(target_dir):
            messagebox.showerror("codeinw", "Selecciona una carpeta.")
            return
        self.busy = True
        self.install_btn.configure(state="disabled", text="Instalando…")
        self.entry.configure(state="disabled")
        self.browse_btn.configure(state="disabled")
        self.check.configure(state="disabled")
        self.progress.configure(value=0)
        threading.Thread(target=self.worker, args=(target_dir,), daemon=True).start()

    def worker(self, target_dir):
        temp_app = None
        try:
            target_dir.mkdir(parents=True, exist_ok=True)
            if not webview2_exists():
                self.ui(self.status.set, "Instalando el motor WebView2 de Microsoft…")
                bootstrapper = Path(tempfile.gettempdir()) / "MicrosoftEdgeWebView2Setup.exe"
                try:
                    size, _ = download(WEBVIEW2_URL, bootstrapper)
                    if size < 500_000:
                        raise RuntimeError("El instalador de WebView2 parece incompleto.")
                    result = subprocess.run([str(bootstrapper), "/silent", "/install"],
                                            timeout=600, check=False,
                                            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
                    if result.returncode not in (0, 3010) and not webview2_exists():
                        raise RuntimeError("No se pudo instalar WebView2 (código %s)." % result.returncode)
                finally:
                    try:
                        bootstrapper.unlink(missing_ok=True)
                    except OSError:
                        pass
                if not webview2_exists():
                    raise RuntimeError("WebView2 no quedó instalado. Comprueba Internet e inténtalo de nuevo.")

            self.ui(self.status.set, "Consultando la última versión en GitHub…")
            release = request_json(RELEASE_API)
            asset = next((a for a in release.get("assets", [])
                          if str(a.get("name", "")).lower() == "codeinw.exe"), None)
            if not asset or not asset.get("browser_download_url"):
                raise RuntimeError("La última Release no contiene codeinw.exe.")
            expected = int(asset.get("size") or 0)
            if expected < 5_000_000:
                raise RuntimeError("El tamaño del EXE publicado no es válido.")

            fd, name = tempfile.mkstemp(prefix=".codeinw-", suffix=".download", dir=str(target_dir))
            os.close(fd)
            temp_app = Path(name)
            self.ui(self.status.set, "Descargando codeinw.exe…")

            def progress(current, total):
                if total:
                    self.ui(self.progress.configure, value=min(100, current * 100 / total))

            count, digest = download(asset["browser_download_url"], temp_app, expected, progress)
            with temp_app.open("rb") as f:
                header = f.read(2)
            if count < 5_000_000 or header != b"MZ":
                raise RuntimeError("El archivo descargado no es un EXE válido.")
            expected_digest = str(asset.get("digest") or "")
            if expected_digest.startswith("sha256:") and digest.lower() != expected_digest[7:].lower():
                raise RuntimeError("La verificación SHA-256 de GitHub no coincide.")

            final_path = target_dir / "codeinw.exe"
            self.ui(self.status.set, "Verificación correcta. Guardando codeinw.exe…")
            try:
                os.replace(temp_app, final_path)
                temp_app = None
            except PermissionError:
                raise RuntimeError("Cierra codeinw si está abierto y vuelve a instalar.")
            self.exe_path = final_path
            self.ui(self.complete, str(release.get("tag_name") or "última versión"))
        except Exception as exc:
            self.ui(self.failed, str(exc))
        finally:
            if temp_app:
                try:
                    temp_app.unlink(missing_ok=True)
                except OSError:
                    pass

    def complete(self, version):
        self.busy = False
        self.progress.configure(value=100)
        self.status.set("Listo · " + version + " · codeinw.exe quedó instalado.")
        self.install_btn.configure(state="normal", text="Abrir codeinw", command=self.launch)
        self.open_btn.configure(state="normal")
        self.entry.configure(state="normal")
        self.browse_btn.configure(state="normal")
        self.check.configure(state="normal")
        if self.launch_after.get():
            self.launch()

    def failed(self, error):
        self.busy = False
        self.progress.configure(value=0)
        self.status.set("No se pudo completar la instalación.")
        self.install_btn.configure(state="normal", text="Reintentar", command=self.install)
        self.entry.configure(state="normal")
        self.browse_btn.configure(state="normal")
        self.check.configure(state="normal")
        messagebox.showerror("No se pudo instalar codeinw", error)

    def launch(self):
        path = self.exe_path or (Path(self.folder.get()) / "codeinw.exe")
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
            os.startfile(str(folder))


if __name__ == "__main__":
    Setup().mainloop()
