"""HardBan loop worker."""
import asyncio
from datetime import datetime

import discord

from core import state
from core.ui_bridge import ui_log, ui_hardban_push, notify_rate_limit, register_task, remove_task, sync_tasks_ui


def _hardban_payload():
    gid = state.HARDBAN_STATE["guild_id"] or state.SERVER_ID_GLOBAL
    return {
        "active": bool(state.HARDBAN_STATE["active"]),
        "guild_id": str(gid or ""),
        "targets": [str(x) for x in sorted(state.HARDBAN_STATE["targets"])],
        "mode": state.HARDBAN_STATE["mode"],
        "prefix": state.HARDBAN_STATE["prefix"],
        "interval_sec": state.HARDBAN_STATE["interval_sec"],
        "ban_count": state.HARDBAN_STATE["ban_count"],
        "last_ban_at": state.HARDBAN_STATE["last_ban_at"],
    }


async def hardban_worker(gen: int):
    while state.HARDBAN_STATE["active"] and state.SESSION_GEN == gen and state.bot and state.bot.is_ready():
        gid = state.HARDBAN_STATE["guild_id"] or state.SERVER_ID_GLOBAL
        g = state.bot.get_guild(gid)
        targets = [int(u) for u in list(state.HARDBAN_STATE["targets"]) if u != state.bot.user.id]
        if g and targets:
            for uid in targets:
                if not state.HARDBAN_STATE["active"] or state.SESSION_GEN != gen:
                    break
                member = g.get_member(uid)
                if member is not None:
                    try:
                        if state.HARDBAN_STATE["mode"] == "prefix":
                            ch = next((c for c in g.text_channels if c.permissions_for(g.me).send_messages), None)
                            if ch:
                                await ch.send(f"{state.HARDBAN_STATE['prefix']} {uid}")
                        else:
                            await g.ban(discord.Object(id=uid), reason="HardBan Loop Active")
                        state.HARDBAN_STATE["ban_count"] += 1
                        state.HARDBAN_STATE["last_ban_at"] = datetime.now().strftime("%H:%M:%S")
                        ui_log(f"[HardBan] Re-ban aplicado a {uid} en {g.name} (#{state.HARDBAN_STATE['ban_count']})")
                        ui_hardban_push("hardbanSyncState", _hardban_payload())
                    except discord.HTTPException as e:
                        if e.status == 429:
                            w = getattr(e, "retry_after", 3)
                            notify_rate_limit(w)
                            await asyncio.sleep(w)
                    except Exception:
                        state.TASK_STATS["errors"] += 1
                        sync_tasks_ui()
        await asyncio.sleep(max(1.5, float(state.HARDBAN_STATE.get("interval_sec", 4.0))))
