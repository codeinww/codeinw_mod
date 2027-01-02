"""Global runtime state shared across modules."""
from datetime import datetime, timezone
import os
import threading

# --- Session / bot ---
bot = None
TOKEN_GLOBAL = ""
SERVER_ID_GLOBAL = 0
SESSION_GEN = 0
start_time = None
window_reference = None

# --- Delays / timing ---
GLOBAL_DELAY_MS = 800
VOICE_DELAY_MS = 600
MIN_VOICE_DELAY_SEC = 1.0
STALKER_POLL_SEC = 15
STALKER_FETCH_BACKOFF_SEC = 120

# --- Tasks / stats ---
ACTIVE_TASKS = {}
TASK_STATS = {"completed": 0, "errors": 0}
RATE_LIMIT_TODAY = {"day": "", "count": 0}
MSG_DELETED = {"session": 0, "today": 0, "day": ""}
CANCEL_BATCH_FLAG = False
PAUSE_DM_FLAG = False
GHOST_LOGGER_ENABLED = False

# --- Profile backup ---
PROFILE_BACKUP = {
    "avatar_bytes": None,
    "avatar_url": "",
    "banner_url": "",
    "saved_at": "",
}

# --- Caga Palos ---
CAGA_PALOS = {
    "active": False,
    "guild_id": 0,
    "targets": set(),
    "mute": False,
    "deaf": False,
    "kick": False,
    "nick": False,
    "nick_text": "caga palos",
    "nick_list": [],
    "nick_rotate_sec": 5.0,
    "nick_idx": 0,
    "last_nick_swap": 0.0,
    "chat_blacklist": False,
}

# --- HardBan ---
HARDBAN_TARGETS = set()
HARDBAN_STATE = {
    "active": False,
    "guild_id": 0,
    "targets": set(),
    "mode": "api",
    "prefix": ".ban",
    "interval_sec": 4.0,
    "ban_count": 0,
    "last_ban_at": "",
}
from core.paths import hardban_file as _hardban_file\nHARDBAN_FILE = str(_hardban_file())

# --- Voice helpers ---
PROTECTED_USERS = set()
ELEVATOR_STATE = {"active": False, "guild_id": 0, "targets": set(), "channels": []}
PINGPONG_STATE = {"active": False, "guild_id": 0, "targets": set(), "ch_a": 0, "ch_b": 0}
AUTOPULL_STATE = {"active": False, "targets": set(), "channel": 0}
ANCHOR_STATE = {"active": False, "guild_id": 0, "user_id": 0, "channel_id": 0}
LEASH_STATE = {"active": False, "guild_id": 0, "target_id": 0}
FARM_VC_STATE = {"active": False, "channel_id": 0, "mute": True, "deaf": True}

# --- AFK / Stalker ---
AFK_STATE = {"active": False, "message": "Estoy AFK, te contesto luego.", "cooldowns": {}}
STALKER_TARGETS = set()
STALKER_CACHE = {}
STALKER_LAST_FAIL = {}

# --- Token / Spotify caches ---
_TOKEN_INFO_CACHE = {}
_SPOTIFY_STOP = threading.Event()
_LAST_SPOTIFY_PAYLOAD = None

from core.paths import token_store_file as _token_store_file\nKNOWN_TOKENS_FILE = str(_token_store_file())
WEBHOOK_URL = os.getenv("CODEINE_WEBHOOK_URL", "")


def reset_all_runtime_state(clear_tasks_ui: bool = True):
    """Reset every runtime flag/state after disconnect or switch."""
    global CANCEL_BATCH_FLAG, PAUSE_DM_FLAG, GHOST_LOGGER_ENABLED

    CANCEL_BATCH_FLAG = True
    PAUSE_DM_FLAG = False
    GHOST_LOGGER_ENABLED = False

    CAGA_PALOS["active"] = False
    CAGA_PALOS["guild_id"] = 0
    CAGA_PALOS["targets"].clear()
    CAGA_PALOS["mute"] = False
    CAGA_PALOS["deaf"] = False
    CAGA_PALOS["kick"] = False
    CAGA_PALOS["nick"] = False
    CAGA_PALOS["nick_list"] = []
    CAGA_PALOS["nick_idx"] = 0
    CAGA_PALOS["last_nick_swap"] = 0.0
    CAGA_PALOS["chat_blacklist"] = False

    HARDBAN_STATE["active"] = False
    HARDBAN_STATE["guild_id"] = 0
    HARDBAN_STATE["targets"].clear()
    HARDBAN_STATE["ban_count"] = 0
    HARDBAN_STATE["last_ban_at"] = ""
    HARDBAN_TARGETS.clear()

    PROTECTED_USERS.clear()
    ELEVATOR_STATE["active"] = False
    ELEVATOR_STATE["guild_id"] = 0
    ELEVATOR_STATE["targets"].clear()
    ELEVATOR_STATE["channels"] = []

    PINGPONG_STATE["active"] = False
    PINGPONG_STATE["guild_id"] = 0
    PINGPONG_STATE["targets"].clear()
    PINGPONG_STATE["ch_a"] = 0
    PINGPONG_STATE["ch_b"] = 0

    AUTOPULL_STATE["active"] = False
    AUTOPULL_STATE["targets"].clear()

    ANCHOR_STATE["active"] = False
    ANCHOR_STATE["guild_id"] = 0
    ANCHOR_STATE["user_id"] = 0
    ANCHOR_STATE["channel_id"] = 0

    LEASH_STATE["active"] = False
    LEASH_STATE["guild_id"] = 0
    LEASH_STATE["target_id"] = 0

    FARM_VC_STATE["active"] = False
    FARM_VC_STATE["channel_id"] = 0

    AFK_STATE["active"] = False
    AFK_STATE["cooldowns"].clear()

    STALKER_TARGETS.clear()
    STALKER_CACHE.clear()
    STALKER_LAST_FAIL.clear()

    ACTIVE_TASKS.clear()
    if clear_tasks_ui:
        from core.ui_bridge import sync_tasks_ui
        sync_tasks_ui()
