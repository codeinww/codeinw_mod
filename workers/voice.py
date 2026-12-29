"""Voice-related background workers: elevator, pingpong, farm VC, stalker."""
import asyncio
import time

import discord

from core import state
from core.ui_bridge import ui_log, ui_push_event, ui_toast


async def _sleep_voice():
    await asyncio.sleep(max(state.MIN_VOICE_DELAY_SEC, state.VOICE_DELAY_MS / 1000.0))


async def elevator_worker(gen: int):
    idx = 0
    while state.ELEVATOR_STATE["active"] and state.SESSION_GEN == gen and state.bot and state.bot.is_ready():
        g = state.bot.get_guild(state.ELEVATOR_STATE["guild_id"])
        ch_ids = state.ELEVATOR_STATE["channels"]
        if g and ch_ids and state.ELEVATOR_STATE["targets"]:
            target_ch = g.get_channel(ch_ids[idx % len(ch_ids)])
            idx += 1
            if target_ch:
                for uid in list(state.ELEVATOR_STATE["targets"]):
                    m = g.get_member(uid)
                    if m and m.voice and m.voice.channel and m.voice.channel.id != target_ch.id:
                        try:
                            await m.move_to(target_ch)
                        except discord.HTTPException as e:
                            if e.status == 429:
                                await asyncio.sleep(getattr(e, "retry_after", 3))
                        except Exception:
                            pass
        await _sleep_voice()


async def pingpong_worker(gen: int):
    flip = False
    while state.PINGPONG_STATE["active"] and state.SESSION_GEN == gen and state.bot and state.bot.is_ready():
        g = state.bot.get_guild(state.PINGPONG_STATE["guild_id"])
        ch_id = state.PINGPONG_STATE["ch_a"] if not flip else state.PINGPONG_STATE["ch_b"]
        flip = not flip
        if g and ch_id and state.PINGPONG_STATE["targets"]:
            target_ch = g.get_channel(ch_id)
            if target_ch:
                for uid in list(state.PINGPONG_STATE["targets"]):
                    m = g.get_member(uid)
                    if m and m.voice and m.voice.channel and m.voice.channel.id != target_ch.id:
                        try:
                            await m.move_to(target_ch)
                        except discord.HTTPException as e:
                            if e.status == 429:
                                await asyncio.sleep(getattr(e, "retry_after", 3))
                        except Exception:
                            pass
        await _sleep_voice()


async def farm_vc_worker(gen: int):
    while state.FARM_VC_STATE["active"] and state.SESSION_GEN == gen and state.bot and state.bot.is_ready():
        cid = state.FARM_VC_STATE["channel_id"]
        ch = state.bot.get_channel(cid)
        if ch and hasattr(ch, "connect"):
            try:
                vc = ch.guild.voice_client
                if not vc or not vc.is_connected():
                    await ch.connect(self_mute=state.FARM_VC_STATE["mute"], self_deaf=state.FARM_VC_STATE["deaf"])
                elif vc.channel.id != cid:
                    await vc.move_to(ch)
            except Exception:
                pass
        await asyncio.sleep(6)


async def stalker_polling_worker(gen: int):
    while state.STALKER_TARGETS and state.SESSION_GEN == gen and state.bot and state.bot.is_ready():
        now = time.time()
        for uid in list(state.STALKER_TARGETS):
            found_status, found_name = None, None
            for g in state.bot.guilds:
                m = g.get_member(uid)
                if m:
                    found_status, found_name = str(m.status), str(m)
                    break
            if not found_name:
                u = state.bot.get_user(uid)
                if not u:
                    last_fail = state.STALKER_LAST_FAIL.get(uid, 0)
                    if now - last_fail < state.STALKER_FETCH_BACKOFF_SEC:
                        continue
                    try:
                        u = await state.bot.fetch_user(uid)
                        state.STALKER_LAST_FAIL.pop(uid, None)
                    except Exception:
                        state.STALKER_LAST_FAIL[uid] = now
                        u = None
                if u:
                    found_name = str(u)
                    found_status = found_status or "unknown/offline"
            if found_name:
                prev = state.STALKER_CACHE.get(uid)
                if not prev:
                    state.STALKER_CACHE[uid] = {"status": found_status, "name": found_name}
                    ui_log(f"[Stalker] Baseline {found_name}: estado={found_status}")
                else:
                    if prev["status"] != found_status:
                        msg = f"{found_name}: {prev['status']} -> {found_status}"
                        ui_log(f"[Stalker] {msg}")
                        ui_push_event("stalkerAlert", {"user": found_name, "event": f"Estado: {prev['status']} → {found_status}"})
                        ui_toast("Stalker Alert", msg, "stalker")
                        prev["status"] = found_status
                    if prev["name"] != found_name:
                        msg = f"{prev['name']} cambió usuario a {found_name}"
                        ui_log(f"[Stalker] {msg}")
                        ui_push_event("stalkerAlert", {"user": found_name, "event": f"Nuevo usuario: {found_name}"})
                        ui_toast("Stalker Alert", msg, "stalker")
                        prev["name"] = found_name
        await asyncio.sleep(state.STALKER_POLL_SEC)
