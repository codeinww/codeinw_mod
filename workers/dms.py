"""DM cleanup / backup helpers."""
import os
import asyncio
import re
import time
from datetime import datetime

import discord

from core import state
from core.storage import guardar_backup_html, format_eta
from core.paths import backups_dir
from core.ui_bridge import ui_log, ui_push_event, notify_rate_limit, sync_tasks_ui


async def clear_dm_channel(channel, delay_sec, do_backup, keyword_filter='', html_backup=False):
    deleted = 0
    media = 0
    bl = []
    bh = []
    td = []
    base = os.path.join(str(backups_dir()), f'dm_{channel.id}_{int(time.time())}')
    media_folder = os.path.join(base, 'media')
    if do_backup:
        os.makedirs(media_folder, exist_ok=True)
    elif html_backup:
        os.makedirs(base, exist_ok=True)

    ui_push_event('setDmProgress', {
        'active': True, 'scanning': True, 'total': 0, 'deleted': 0, 'remaining': 0, 'eta': 'calculando...'
    })
    try:
        async for msg in channel.history(limit=None):
            if state.CANCEL_BATCH_FLAG:
                break
            if do_backup or html_backup:
                ts = msg.created_at.strftime('%Y-%m-%d %H:%M:%S')
                au = []
                an = []
                for idx, att in enumerate(msg.attachments):
                    au.append(att.url)
                    if do_backup:
                        sn = re.sub(r'[^a-zA-Z0-9._-]', '_', att.filename)
                        lf = f'{msg.id}_{idx}_{sn}'
                        try:
                            await att.save(os.path.join(media_folder, lf))
                            an.append(lf)
                            media += 1
                        except Exception:
                            an.append(f'FAILED:{att.url}')
                if do_backup:
                    suf = f' [Adjuntos: {", ".join(an)}]' if an else ''
                    bl.append(f'[{ts}] {msg.author}: {msg.content}{suf}')
                if html_backup:
                    av = ''
                    try:
                        if msg.author.avatar:
                            av = str(msg.author.avatar.url)
                    except Exception:
                        pass
                    bh.append({
                        'author': str(msg.author),
                        'avatar': av,
                        'time': ts,
                        'content': msg.content or '',
                        'attachments': au,
                    })
            if msg.author.id == state.bot.user.id and msg.type in (discord.MessageType.default, discord.MessageType.reply):
                if keyword_filter and keyword_filter.lower() not in (msg.content or '').lower():
                    continue
                td.append(msg)
    except Exception as e:
        state.TASK_STATS["errors"] += 1
        sync_tasks_ui()
        ui_log(f'Error leyendo DM: {e}')

    if do_backup:
        os.makedirs(base, exist_ok=True)
        with open(os.path.join(base, 'chat.txt'), 'w', encoding='utf-8') as f:
            f.write('\n'.join(reversed(bl)))
        ui_log(f'Backup TXT guardado: {len(bl)} msgs y {media} archivos en ./{base}')
    if html_backup:
        os.makedirs(base, exist_ok=True)
        guardar_backup_html(os.path.join(base, 'chat.html'), f'DM {channel.id}', bh)
        ui_log(f'Backup HTML agrupado guardado en ./{base}/chat.html')

    total = len(td)
    if total == 0:
        ui_push_event('setDmProgress', {
            'active': False, 'scanning': False, 'total': 0, 'deleted': 0, 'remaining': 0, 'eta': '0s'
        })
        return 0

    t0 = time.time()
    for msg in td:
        if state.CANCEL_BATCH_FLAG:
            break
        while state.PAUSE_DM_FLAG and not state.CANCEL_BATCH_FLAG:
            await asyncio.sleep(0.4)
        if state.CANCEL_BATCH_FLAG:
            break
        try:
            pv = (msg.content or '[Archivo / Embed]').replace('\n', ' ')[:60]
            await msg.delete()
            deleted += 1
            rem = max(0, total - deleted)
            el = max(0.01, time.time() - t0)
            eta = format_eta(rem * (el / deleted))
            ui_push_event('setDmProgress', {
                'active': True, 'scanning': False, 'total': total,
                'deleted': deleted, 'remaining': rem, 'eta': eta,
            })
            ui_log(f'DM Borrado ({deleted}/{total} • Falta: {rem} • ETA {eta}): {pv}')
            await asyncio.sleep(delay_sec)
        except discord.HTTPException as e:
            if e.status == 429:
                w = getattr(e, 'retry_after', 3)
                notify_rate_limit(w)
                await asyncio.sleep(w)
        except Exception:
            pass

    ui_push_event('setDmProgress', {
        'active': False, 'scanning': False, 'total': total,
        'deleted': deleted, 'remaining': max(0, total - deleted), 'eta': '0s',
    })
    try:
        day = datetime.now().strftime("%Y-%m-%d")
        if state.MSG_DELETED.get("day") != day:
            state.MSG_DELETED["day"] = day
            state.MSG_DELETED["today"] = 0
        state.MSG_DELETED["session"] = state.MSG_DELETED.get("session", 0) + int(deleted or 0)
        state.MSG_DELETED["today"] = state.MSG_DELETED.get("today", 0) + int(deleted or 0)
        ui_push_event("actualizar_delete_stats", dict(state.MSG_DELETED))
    except Exception:
        pass
    return deleted


# need asyncio import at top for pause loop
