"""codeinw entry. Loads app parts, adds in-app updater, then starts."""
from pathlib import Path

_ROOT = Path(__file__).resolve().parent
_parts = sorted(_ROOT.glob("app_part_*.py"))
_src = "\n".join(p.read_text(encoding="utf-8") for p in _parts)
_ns = {"__name__": "codeinw_app", "__file__": str(_ROOT / "app.py")}
exec(compile(_src, str(_ROOT / "app.py"), "exec"), _ns)

import updater as _updater

_Api = _ns["Api"]
_Api.check_update = lambda self: _updater.check()
_Api.apply_update = lambda self: _updater.apply_and_restart()

if __name__ == "__main__":
    import os
    import sys
    import threading
    import traceback

    webview = _ns["webview"]
    print("=== codeinw START ===")
    try:
        if hasattr(sys, "_MEIPASS"):
            html_path = os.path.abspath(os.path.join(sys._MEIPASS, "web", "index.html"))
        else:
            candidates = [
                os.path.abspath(os.path.join("web", "index.html")),
                os.path.abspath("index.html"),
                str(_ROOT / "web" / "index.html"),
                str(_ROOT / "index.html"),
            ]
            html_path = next((p for p in candidates if os.path.exists(p)), candidates[0])
        print("HTML path:", html_path, "exists:", os.path.exists(html_path))
        api = _Api()
        window = webview.create_window(
            title="codeinw",
            url=html_path,
            js_api=api,
            width=1280,
            height=820,
            min_size=(1060, 700),
            resizable=True,
            frameless=True,
            easy_drag=False,
            background_color="#000000",
        )
        _ns["window_reference"] = window

        def _boot():
            try:
                js = (_ROOT / "web" / "js" / "updater.js").read_text(encoding="utf-8")
                window.evaluate_js(js)
            except Exception:
                traceback.print_exc()

        worker = _ns.get("spotify_local_worker")
        if worker:
            threading.Thread(target=worker, daemon=True).start()
        print("Window created. Starting webview...")
        webview.start(_boot, debug=False)
    except Exception:
        traceback.print_exc()
        input("Presiona Enter para cerrar...")
