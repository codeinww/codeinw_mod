"""Caga Palos voice harassment worker."""
import asyncio
import time

import discord

from core import state
from core.ui_bridge import ui_log


async def _sleep_voice():
    await asyncio.sleep(max(state.MIN_VOICE_DELAY_SEC, state.VOICE_DELAY_MS / 1000.0))


async def caga_palos_worker(gen: int):
    while state.CAGA_PALOS["active"] and state.SESSION_GEN == gen and state.bot and state.bot.is_ready():
        g = state.bot.get_guild(state.CAGA_PALOS["guild_id"])
        now_ts = time.time()
        if g and state.CAGA_PALOS["targets"]:
            desired_nick = state.CAGA_PALOS["nick_text"]
            if state.CAGA_PALOS["nick"] and state.CAGA_PALOS["nick_list"]:
                if now_ts - state.CAGA_PALOS["last_nick_swap"] >= max(0.5, float(state.CAGA_PALOS["nick_rotate_sec"])):
                    state.CAGA_PALOS["nick_idx"] = (state.CAGA_PALOS["nick_idx"] + 1) % len(state.CAGA_PALOS["nick_list"])
                    state.CAGA_PALOS["last_nick_swap"] = now_ts
                desired_nick = state.CAGA_PALOS["nick_list"][state.CAGA_PALOS["nick_idx"] % len(state.CAGA_PALOS["nick_list"])]
            for uid in list(state.CAGA_PALOS["targets"]):
                m = g.get_member(uid)
                if not m:
                    continue
                try:
                    if m.voice:
                        if state.CAGA_PALOS["kick"]:
                            await m.move_to(None)
                            ui_log(f"[CagaPalos] {m.display_name} ({m.id}) -> Expulsado del VC")
                        else:
                            edits = {}
                            if state.CAGA_PALOS["mute"] and not m.voice.mute:
                                edits["mute"] = True
                            if state.CAGA_PALOS["deaf"] and not m.voice.deaf:
                                edits["deafen"] = True
                            if edits:
                                await m.edit(**edits)
                                if "mute" in edits:
                                    ui_log(f"[CagaPalos] {m.display_name} ({m.id}) -> Muteado")
                                if "deafen" in edits:
                                    ui_log(f"[CagaPalos] {m.display_name} ({m.id}) -> Ensordecido")
                    if state.CAGA_PALOS["nick"] and desired_nick and m.display_name != desired_nick:
                        old_nick = m.display_name
                        await m.edit(nick=desired_nick)
                        ui_log(f"[CagaPalos] {old_nick} ({m.id}) -> Apodo cambiado a '{desired_nick}'")
                except discord.HTTPException as e:
                    if e.status == 429:
                        await asyncio.sleep(getattr(e, "retry_after", 3))
                except Exception:
                    pass
        await _sleep_voice()
