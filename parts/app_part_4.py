                    am = {}
                pt = am.get('premium_type', 0) or 0
                try:
                    nd = get_nitro_days_since(TOKEN_GLOBAL) if pt > 0 else 0
                except Exception:
                    nd = 0
                gd = []
                for g in local_bot.guilds:
                    iu = ''
                    try:
                        if g.icon: iu = str(g.icon.url)
                    except Exception: pass
                    gd.append({'id': str(g.id), 'name': g.name, 'icon_url': iu, 'member_count': getattr(g, 'member_count', 0) or 0})
                if gd and (SERVER_ID_GLOBAL == 0 or not any(g['id'] == str(SERVER_ID_GLOBAL) for g in gd)):
                    SERVER_ID_GLOBAL = int(gd[0]['id'])
                au = am.get('avatar_url', ''); bu = am.get('banner_url', '')
                if not au:
                    try:
                        if local_bot.user.avatar: au = str(local_bot.user.avatar.url)
                    except Exception: pass
                PROFILE_BACKUP['avatar_bytes'] = None
                PROFILE_BACKUP['avatar_url'] = au
                PROFILE_BACKUP['banner_url'] = bu
                PROFILE_BACKUP['saved_at'] = ''
                try:
                    upsert_known_token({
                        "token": TOKEN_GLOBAL,
                        "id": am.get("id", str(local_bot.user.id)),
                        "username": am.get("username", str(local_bot.user)),
                        "global_name": am.get("global_name") or getattr(local_bot.user, "global_name", None) or str(local_bot.user),
                        "email": am.get("email", "Hidden"),
                        "avatar_url": au,
                        "banner_url": bu,
                        "premium_type": am.get("premium_type", 0),
                        "source": "Guardada",
                        "last_login": datetime.now(timezone.utc).isoformat(),
                    })
                except Exception:
                    pass
                pm = {0: 'None', 1: 'Nitro Classic', 2: 'Nitro Boost', 3: 'Nitro Basic'}
                payload = json.dumps({
                    'username': str(local_bot.user).replace('#0', ''),
                    'display_name': (getattr(local_bot.user, 'display_name', None) or str(local_bot.user)).replace('#0', ''),
                    'user_id': str(local_bot.user.id),
                    'created_at': snowflake_to_date(str(local_bot.user.id)),
                    'email': am.get('email', 'Hidden'),
                    'phone': am.get('phone', '') or '',
                    'verified': bool(am.get('verified', False)),
                    'mfa_enabled': am.get('mfa_enabled'),
                    'premium_type': pt,
                    'nitro': pm.get(pt, 'None'),
                    'nitro_days': nd,
                    'friends_count': len(getattr(local_bot, 'friends', [])),
                    'dms_count': len(getattr(local_bot, 'private_channels', [])),
                    'avatar_url': au,
                    'banner_url': bu,
                    'status': 'ONLINE',
                    'discord_status': str(getattr(local_bot, 'status', 'unknown')).lower(),
                    'guilds': gd,
                    'selected_guild': str(SERVER_ID_GLOBAL),
                })
                try:
                    if window_reference:
                        window_reference.evaluate_js(f'actualizar_estado_ui({payload})')
                        _ui_clear_switching(window_reference)
                except Exception:
                    _ui_clear_switching()
                try:
                    uname = getattr(local_bot.user, "display_name", None) or str(local_bot.user)
                    ui_log(f"welcome · {uname}")
                except Exception:
                    ui_log("welcome")
                sync_tasks_ui()

            @local_bot.event
            async def on_message(msg):
                if SESSION_GEN != current_gen:
                    return
                if CAGA_PALOS['active'] and CAGA_PALOS['chat_blacklist'] and msg.guild and msg.guild.id == CAGA_PALOS['guild_id'] and msg.author.id in CAGA_PALOS['targets']:
                    try:
                        pv = (msg.content or '[Archivo / Embed]').replace('\n', ' ')[:40]
                        await msg.delete(); ui_log(f'[CagaPalos] {msg.author} ({msg.author.id}) -> Mensaje borrado en #{msg.channel.name}: {pv}')
                    except Exception: pass
                if AFK_STATE['active'] and msg.author.id != local_bot.user.id and not getattr(msg.author, 'bot', False):
                    isdm = isinstance(msg.channel, discord.DMChannel)
                    ismen = local_bot.user in getattr(msg, 'mentions', [])
                    if isdm or ismen:
                        now = time.time(); lt = AFK_STATE['cooldowns'].get(msg.author.id, 0)
                        if now - lt >= 30:
                            AFK_STATE['cooldowns'][msg.author.id] = now
                            try: await msg.channel.send(AFK_STATE['message']); ui_log(f'[AFK] Auto-respuesta enviada a {msg.author}')
                            except Exception: pass

            @local_bot.event
            async def on_message_delete(msg):
                if SESSION_GEN != current_gen or not GHOST_LOGGER_ENABLED: return
                if not msg.author or msg.author.id == local_bot.user.id: return
                loc = f'{msg.guild.name} #{msg.channel.name}' if msg.guild else f'DM ({msg.author})'
                ui_push_event('agregar_ghost_log', {'type': 'DELETED', 'author': str(msg.author), 'location': loc, 'content': msg.content or '[Sin texto]', 'attachments': [a.url for a in msg.attachments], 'time': datetime.now().strftime('%H:%M:%S')})

            @local_bot.event
            async def on_message_edit(b, a):
                if SESSION_GEN != current_gen or not GHOST_LOGGER_ENABLED: return
                if not b.author or b.author.id == local_bot.user.id: return
                if b.content == a.content: return
                loc = f'{b.guild.name} #{b.channel.name}' if b.guild else f'DM ({b.author})'
                ui_push_event('agregar_ghost_log', {'type': 'EDITED', 'author': str(b.author), 'location': loc, 'content': f'Antes: {b.content}\nDespués: {a.content}', 'attachments': [], 'time': datetime.now().strftime('%H:%M:%S')})

            @local_bot.event
            async def on_member_join(member):
                if SESSION_GEN != current_gen or not HARDBAN_STATE['active']: return
                target_gid = HARDBAN_STATE['guild_id'] or SERVER_ID_GLOBAL
                if member.guild.id == target_gid and (member.id in HARDBAN_TARGETS or member.id in HARDBAN_STATE['targets']):
                    try:
                        if HARDBAN_STATE['mode'] == 'prefix':
                            ch = next((c for c in member.guild.text_channels if c.permissions_for(member.guild.me).send_messages), None)
                            if ch:
                                await ch.send(f"{HARDBAN_STATE['prefix']} {member.id}")
                        else:
                            await member.ban(reason='HardBan Active')
                        HARDBAN_STATE['ban_count'] += 1
                        HARDBAN_STATE['last_ban_at'] = datetime.now().strftime('%H:%M:%S')
                        ui_log(f'[HardBan] Auto-ban en join: {member} ({member.id})')
                        ui_hardban_push('hardbanSyncState', _hardban_payload())
                    except Exception: pass

            @local_bot.event
            async def on_voice_state_update(member, before, after):
                if SESSION_GEN != current_gen: return
                if member.id in PROTECTED_USERS and after.channel is not None:
                    try:
                        if after.mute or after.deaf:
                            await member.edit(mute=False, deafen=False); ui_log(f'Protección activa: Unmuted/Undeafened {member.display_name}')
                    except Exception: pass
                if ANCHOR_STATE['active'] and member.id == ANCHOR_STATE['user_id']:
                    if after.channel and after.channel.id != ANCHOR_STATE['channel_id']:
                        ac = local_bot.get_channel(ANCHOR_STATE['channel_id'])
                        if ac:
                            try: await member.move_to(ac); ui_log(f'[Ancla] {member.display_name} devuelto a {ac.name}')
                            except Exception: pass
                if AUTOPULL_STATE['active'] and member.id in AUTOPULL_STATE['targets']:
                    target_ch = AUTOPULL_STATE.get('channel', 0)
                    if target_ch and (not after.channel or after.channel.id != target_ch):
                        ch = local_bot.get_channel(target_ch)
                        if ch:
                            try: await member.move_to(ch); ui_log(f'[Correa] {member.display_name} devuelto a {ch.name}')
                            except Exception: pass
                if LEASH_STATE['active'] and member.id == local_bot.user.id and member.guild.id == LEASH_STATE['guild_id']:
                    if after.channel and (not before.channel or before.channel.id != after.channel.id):
                        tm = member.guild.get_member(LEASH_STATE['target_id'])
                        if tm and tm.voice:
                            try: await tm.move_to(after.channel); ui_log(f'Correa: {tm.display_name} arrastrado a {after.channel.name}')
                            except Exception: pass
                if member.id in STALKER_TARGETS:
                    if not before.channel and after.channel:
                        msg = f'{member} entró a voz \'{after.channel.name}\' en {member.guild.name}'
                        ui_log(f'[Stalker] {msg}')
                        ui_push_event('stalkerAlert', {'user': str(member), 'event': f'Entró a #{after.channel.name}'})
                        ui_toast('Stalker Alert', msg, 'stalker')
                    elif before.channel and not after.channel:
                        msg = f'{member} salió de voz \'{before.channel.name}\''
                        ui_log(f'[Stalker] {msg}')
                        ui_push_event('stalkerAlert', {'user': str(member), 'event': f'Salió de #{before.channel.name}'})
                        ui_toast('Stalker Alert', msg, 'stalker')

            @local_bot.event
            async def on_presence_update(before, after):
                if SESSION_GEN != current_gen: return
                # discord.py-self exposes the aggregate account presence as Client.status.
                # Use that value for our own account instead of assuming ONLINE.
                try:
                    if local_bot.user and after.id == local_bot.user.id:
                        own_status = str(getattr(after, 'status', None) or getattr(local_bot, 'status', 'unknown')).lower()
                        ui_push_event('updateAccountPresence', {'status': own_status})
                except Exception:
                    pass
                if after.id in STALKER_TARGETS and str(before.status) != str(after.status):
                    STALKER_CACHE[after.id] = {'status': str(after.status), 'name': str(after)}
                    msg = f'{after} cambió estado: {before.status} -> {after.status}'
                    ui_log(f'[Stalker] {msg}')
                    ui_push_event('stalkerAlert', {'user': str(after), 'event': f'Estado: {before.status} → {after.status}'})
                    ui_toast('Stalker Alert', msg, 'stalker')

            try:
                                local_bot.run(TOKEN_GLOBAL, reconnect=True)
            except Exception as e:
                _ui_clear_switching()
                if SESSION_GEN == current_gen:
                    TASK_STATS["errors"] += 1
                    sync_tasks_ui()
                    ui_log(f'Gateway Error: {e}')
                    try:
                        ui_push_event('onLoginFailed', {'error': str(e)})
                    except Exception:
                        pass

        threading.Thread(target=_connect_worker, daemon=True).start()
        return 'ok'


    # --- Voice Patcher (hellyeah) ---
    def patcher_get_state(self):
        try:
            return _patcher.get_state()
        except Exception as e:
            return {"helly": {"valid": False}, "clients": [], "backupRoot": "", "error": str(e)}

    def patcher_download(self):
        try:
            return _patcher.download_hellyeah()
        except Exception as e:
            return {"valid": False, "error": str(e)}

    def patcher_open_backups(self):
        try:
            return _patcher.open_backups()
        except Exception as e:
            return {"ok": False, "message": str(e)}

    def patcher_close_client(self, client_name):
        try:
            return _patcher.close_client(str(client_name or ""))
        except Exception as e:
            return {"success": False, "message": str(e)}

    def patcher_replace_client(self, client_name):
        try:
            return _patcher.replace_client(str(client_name or ""))
        except Exception as e:
            return {"success": False, "message": str(e)}


    def spotify_like(self):
        """Best-effort like current track via media keys / SMTC (Windows)."""
        try:
            if os.name == "nt":
                # SMTC does not expose like universally; try keyboard media favorite isn't standard.
                # Use PowerShell to send Ctrl+B in Spotify window (like toggle in Spotify).
                ps = r"""
$p = Get-Process Spotify -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $p) { return "no_spotify" }
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class W {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
}
"@
[W]::SetForegroundWindow($p.MainWindowHandle)
Start-Sleep -Milliseconds 120
# Ctrl+S is save/like in some clients; Spotify desktop: Alt+Shift+B sometimes — use Ctrl+B
[W]::keybd_event(0x11, 0, 0, [UIntPtr]::Zero) # ctrl
[W]::keybd_event(0x42, 0, 0, [UIntPtr]::Zero) # B
[W]::keybd_event(0x42, 0, 2, [UIntPtr]::Zero)
[W]::keybd_event(0x11, 0, 2, [UIntPtr]::Zero)
return "ok"
"""
                r = __import__("subprocess").run(
                    ["powershell", "-NoProfile", "-Command", ps],
                    capture_output=True, text=True, timeout=8,
                    creationflags=getattr(__import__("subprocess"), "CREATE_NO_WINDOW", 0),
                )
                return {"ok": True, "message": (r.stdout or "").strip() or "like_sent"}
            return {"ok": False, "message": "Windows only"}
        except Exception as e:
            return {"ok": False, "message": str(e)}


    def spotify_disconnect(self):
        try:
            if _SPOTIFY_WEB is None:
                return {"ok": False, "message": "N/A"}
            return _SPOTIFY_WEB.disconnect()
        except Exception as e:
            return {"ok": False, "message": str(e)}

    def spotify_auth_url(self):
        try:
            if _SPOTIFY_WEB is None:
                return {"url": ""}
            return {"url": getattr(_SPOTIFY_WEB, "_last_auth_url", "") or ""}
        except Exception:
            return {"url": ""}

    def spotify_connect(self):
        try:
            if _SPOTIFY_WEB is None:
                return {"ok": False, "message": "Spotify Web no disponible"}
            return _SPOTIFY_WEB.connect()
        except Exception as e:
            return {"ok": False, "message": str(e)}


    def spotify_state(self):
        """Prefer Spotify Web API (art + progress); fall back to SMTC/local."""
        try:
            api_st = None
            if _SPOTIFY_WEB is not None:
                try:
                    api_st = _SPOTIFY_WEB.playback()
                except Exception:
                    api_st = None
            has_api_track = bool(api_st and (api_st.get("track") or api_st.get("title")))
            # Avoid a second Windows SMTC/COM query on every UI poll while the
            # Spotify API already confirms active playback. Only consult local
            # playback when the API has no current track or reports paused.
            local = {}
            if not has_api_track or not api_st.get("playing"):
                local = get_local_spotify_state() or {}
            if has_api_track:
                # normalize keys for UI
                out = {
                    "listening": True,
                    # Spotify Web API can briefly return a cached paused state while
                    # Windows SMTC already reports active playback. Do not regress
                    # the live dock/play button during that short synchronization gap.
                    "playing": bool(api_st.get("playing")) or bool(local.get("playing")),
                    "track": api_st.get("track") or api_st.get("title") or "",
                    "artist": api_st.get("artist") or "",
                    "album": api_st.get("album") or "",
                    "track_id": api_st.get("track_id") or "",
                    "album_art": api_st.get("album_art") or api_st.get("albumArt") or api_st.get("art_url") or "",
                    "thumbnail": api_st.get("album_art") or api_st.get("albumArt") or "",
                    "art_url": api_st.get("album_art") or api_st.get("albumArt") or "",
                    "position": api_st.get("position") or api_st.get("progressMs") or 0,
                    "duration": api_st.get("duration") or api_st.get("durationMs") or 0,
                    "progressMs": api_st.get("position") or api_st.get("progressMs") or 0,
                    "durationMs": api_st.get("duration") or api_st.get("durationMs") or 0,
                    "source": "Spotify API",
                }
                return out
            return local if isinstance(local, dict) else {"listening": False, "playing": False}
        except Exception as e:
            return {"listening": False, "playing": False, "error": str(e)}

    def spotify_status(self):
        try:
            if _SPOTIFY_WEB is None:
                return {"status": "N/A"}
            return {"status": getattr(_SPOTIFY_WEB, "status", "—")}
        except Exception as e:
            return {"status": str(e)}

    def visualizer_start(self):
        try:
            if _VISUALIZER: _VISUALIZER.start()
            return True
        except Exception:
            return False

    def visualizer_stop(self):
        try:
            if _VISUALIZER: _VISUALIZER.stop()
            return True
        except Exception:
            return False

    def visualizer_state(self):
        try:
            if _VISUALIZER: return _VISUALIZER.state()
            return {"levels": [0,0,0], "error": "no visualizer"}
        except Exception as e:
            return {"levels": [0,0,0], "error": str(e)}

    def ejecutar_comando_gui(self, op, extra=None):
        async def wrapper():
            global CANCEL_BATCH_FLAG, PAUSE_DM_FLAG, GHOST_LOGGER_ENABLED
            if not bot or not bot.is_ready(): return 'Bot no conectado'
            g = bot.get_guild(SERVER_ID_GLOBAL)
            ds = GLOBAL_DELAY_MS / 1000.0
            vs = VOICE_DELAY_MS / 1000.0
            gen = SESSION_GEN
