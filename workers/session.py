"""Session helpers — connection lifecycle lives primarily in app.py Api.iniciar_sesion.
Extract event handlers here gradually if you need smaller paste units.
"""
from core import state
from core.ui_bridge import ui_log, sync_tasks_ui
from core.state import reset_all_runtime_state


def bump_session_gen() -> int:
    state.SESSION_GEN += 1
    return state.SESSION_GEN


def soft_reset():
    reset_all_runtime_state(clear_tasks_ui=True)
    ui_log("[Session] Runtime state cleared")
