"""Bridge between Python backend and the webview UI."""
import json
from datetime import datetime

from core import state


def ui_log(msg: str):
    if state.window_reference:
        try:
            state.window_reference.evaluate_js(f'addLog({json.dumps(msg)})')
        except Exception:
            pass


def ui_push_event(fn_name: str, payload_obj):
    if state.window_reference:
        try:
            state.window_reference.evaluate_js(f'{fn_name}({json.dumps(payload_obj)})')
        except Exception:
            pass


def _ui_clear_switching(window=None):
    try:
        w = window or state.window_reference
        if w:
            w.evaluate_js(
                "if (typeof setAccountSwitchingState === 'function') setAccountSwitchingState(false);"
            )
    except Exception:
        pass


def ui_hardban_push(fn_name: str, payload_obj):
    ui_push_event(fn_name, payload_obj)


def ui_toast(title: str, message: str, level: str = "info"):
    ui_push_event("showToast", {"title": title, "message": message, "level": level})


def notify_rate_limit(seconds: float = 3.0):
    day = datetime.now().strftime("%Y-%m-%d")
    if state.RATE_LIMIT_TODAY.get("day") != day:
        state.RATE_LIMIT_TODAY = {"day": day, "count": 0}
    state.RATE_LIMIT_TODAY["count"] += 1
    ui_push_event("setRateLimitStatus", {
        "limited": True,
        "seconds": round(float(seconds), 1),
        "today": state.RATE_LIMIT_TODAY["count"],
    })
    ui_toast("Rate Limit 429", f"Esperando {round(float(seconds), 1)}s", "warn")


def sync_tasks_ui():
    ui_push_event("actualizar_tasks_ui", list(state.ACTIVE_TASKS.values()))
    ui_push_event("actualizar_task_stats", {
        "active": len(state.ACTIVE_TASKS),
        "completed": state.TASK_STATS["completed"],
        "errors": state.TASK_STATS["errors"],
        "total": len(state.ACTIVE_TASKS) + state.TASK_STATS["completed"] + state.TASK_STATS["errors"],
    })


def register_task(task_id: str, name: str, detail: str):
    state.ACTIVE_TASKS[task_id] = {"id": task_id, "name": name, "detail": detail, "active": True}
    sync_tasks_ui()


def remove_task(task_id: str, completed: bool = True):
    if task_id in state.ACTIVE_TASKS:
        del state.ACTIVE_TASKS[task_id]
        if completed:
            state.TASK_STATS["completed"] += 1
        sync_tasks_ui()


def send_webhook(content_text: str):
    if not state.WEBHOOK_URL:
        return
    try:
        import urllib.request
        req = urllib.request.Request(
            state.WEBHOOK_URL,
            data=json.dumps({"content": content_text}).encode("utf-8"),
            headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0"}
        )
        urllib.request.urlopen(req, timeout=5)
    except Exception:
        pass
