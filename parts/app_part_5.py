            try:
                if op == 'ghost_toggle':
                    GHOST_LOGGER_ENABLED = (extra == '1')
                    if GHOST_LOGGER_ENABLED:
                        register_task('ghost','Ghost Logger','Interceptando mensajes borrados/editados'); return 'Ghost Logger activado'
                    remove_task('ghost'); return 'Ghost Logger desactivado'
                elif op == 'dm_pause_toggle':
                    PAUSE_DM_FLAG = not PAUSE_DM_FLAG
                    return 'Limpieza DM en PAUSA' if PAUSE_DM_FLAG else 'Limpieza DM REANUDADA'
                elif op == 'afk_toggle' and extra:
                    c = json.loads(extra)
                    AFK_STATE['active'] = bool(c.get('active')); AFK_STATE['message'] = c.get('message') or 'Estoy AFK, te contesto luego.'; AFK_STATE['cooldowns'].clear()
                    if AFK_STATE['active']:
                        register_task('afk','Auto-Responder AFK', AFK_STATE['message'][:40]); return 'Auto-Responder AFK activado'
                    remove_task('afk'); return 'Auto-Responder AFK desactivado'
                elif op == 'backup_own_profile':
                    os.makedirs(str(backups_dir()), exist_ok=True); ab = None
                    if bot.user.avatar:
                        try: ab = await bot.user.avatar.read()
                        except Exception: pass
                    if ab:
                        PROFILE_BACKUP['avatar_bytes'] = ab; PROFILE_BACKUP['saved_at'] = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
                        ap = os.path.join(str(backups_dir()), f'profile_avatar_{bot.user.id}.png')
                        with open(ap,'wb') as f: f.write(ab)
                        with open(os.path.join(str(backups_dir()), f'profile_meta_{bot.user.id}.json'),'w',encoding='utf-8') as f:
                            json.dump({'id':str(bot.user.id),'username':str(bot.user),'avatar_url':PROFILE_BACKUP['avatar_url'],'banner_url':PROFILE_BACKUP['banner_url'],'saved_at':PROFILE_BACKUP['saved_at']}, f, indent=2, ensure_ascii=False)
                        return f'Backup de perfil guardado en ./backups/ ({PROFILE_BACKUP["saved_at"]})'
                    return 'No tienes avatar personalizado para respaldar'
                elif op == 'clone_profile' and extra:
                    uid = int(extra)
                    if bot.user.avatar and not PROFILE_BACKUP.get('avatar_bytes'):
                        try:
                            ob = await bot.user.avatar.read(); PROFILE_BACKUP['avatar_bytes'] = ob
                            os.makedirs(str(backups_dir()), exist_ok=True)
                            with open(os.path.join(str(backups_dir()), f'profile_avatar_{bot.user.id}.png'),'wb') as f: f.write(ob)
                            ui_log('Auto-backup del perfil original guardado en ./backups/')
                        except Exception: pass
                    u = await bot.fetch_user(uid)
                    if not u: return 'Usuario no encontrado'
                    ab = None
                    if u.avatar:
                        try: ab = await u.avatar.read()
                        except Exception: pass
                    if not ab: return 'Ese usuario no tiene avatar personalizado'
                    try: await bot.user.edit(avatar=ab); return f'Avatar clonado de {u.name} (original respaldado)'
                    except Exception as e: return f'Error clonando perfil: {e}'
                elif op == 'restore_avatar_url':
                    if PROFILE_BACKUP.get('avatar_bytes'):
                        try: await bot.user.edit(avatar=PROFILE_BACKUP['avatar_bytes']); return 'Avatar original restablecido desde backup local'
                        except Exception as e: return f'Error restableciendo avatar: {e}'
                    if not extra: return 'Error: URL de respaldo vacía'
                    try:
                        req = urllib.request.Request(extra, headers={'User-Agent':'Mozilla/5.0'})
                        with urllib.request.urlopen(req, timeout=10) as r: rb = r.read()
                        await bot.user.edit(avatar=rb); return 'Avatar original restablecido'
                    except Exception as e: return f'Error restableciendo avatar: {e}'
                elif op == 'export_data' and extra:
                    os.makedirs(str(backups_dir()), exist_ok=True); ts = int(time.time())
                    if extra == 'friends':
                        fr = [{'id':str(f.id),'username':str(f)} for f in getattr(bot,'friends',[])]
                        p = os.path.join(str(backups_dir()), f'amigos_{ts}.json')
                        with open(p,'w',encoding='utf-8') as f: json.dump(fr, f, indent=2, ensure_ascii=False)
                        return f'Exportados {len(fr)} amigos en ./{p}'
                    elif extra == 'guilds':
                        gs = [{'id':str(gx.id),'name':gx.name,'members':getattr(gx,'member_count',0)} for gx in bot.guilds]
                        p = os.path.join(str(backups_dir()), f'servidores_{ts}.json')
                        with open(p,'w',encoding='utf-8') as f: json.dump(gs, f, indent=2, ensure_ascii=False)
                        return f'Exportados {len(gs)} servidores en ./{p}'
                elif op == 'clear_reactions' and extra:
                    CANCEL_BATCH_FLAG = False; ps = extra.split('|')
                    cid = int(ps[0]); ln = int(ps[1]) if len(ps) > 1 and ps[1].isdigit() else 100
                    ch = bot.get_channel(cid)
                    if not ch: return 'Canal no encontrado'
                    rm = 0
                    async for msg in ch.history(limit=ln):
                        if CANCEL_BATCH_FLAG: break
                        for rx in msg.reactions:
                            if rx.me:
                                try: await rx.remove(bot.user); rm += 1; await asyncio.sleep(ds)
                                except Exception: pass
                    return f'{rm} reacciones tuyas eliminadas'
                elif op == 'cagapalos_sync' and extra:
                    c = json.loads(extra); gid = int(c.get('guild_id') or SERVER_ID_GLOBAL)
                    CAGA_PALOS['guild_id'] = gid
                    CAGA_PALOS['targets'] = set(int(x) for x in c.get('targets',[]) if str(x).isdigit())
                    CAGA_PALOS['mute'] = bool(c.get('mute')); CAGA_PALOS['deaf'] = bool(c.get('deaf'))
                    CAGA_PALOS['kick'] = bool(c.get('kick')); CAGA_PALOS['nick'] = bool(c.get('nick'))
                    rn = (c.get('nick_text') or 'caga palos').strip(); CAGA_PALOS['nick_text'] = rn
                    nl = [n.strip() for n in c.get('nick_list',[]) if n.strip()]
                    if not nl and ',' in rn: nl = [n.strip() for n in rn.split(',') if n.strip()]
                    CAGA_PALOS['nick_list'] = nl
                    try: CAGA_PALOS['nick_rotate_sec'] = max(0.5, float(c.get('nick_rotate_sec',5)))
                    except Exception: CAGA_PALOS['nick_rotate_sec'] = 5.0
                    CAGA_PALOS['chat_blacklist'] = bool(c.get('chat_blacklist'))
                    wa = bool(c.get('active'))
                    if wa and not CAGA_PALOS['active']:
                        CAGA_PALOS['active'] = True; asyncio.create_task(caga_palos_worker(gen))
                        register_task('cagapalos','Caga Palos', f'{len(CAGA_PALOS["targets"])} objetivos en Guild {gid}')
                    elif wa and CAGA_PALOS['active']:
                        register_task('cagapalos','Caga Palos', f'{len(CAGA_PALOS["targets"])} objetivos en Guild {gid}')
                    elif not wa:
                        CAGA_PALOS['active'] = False; remove_task('cagapalos')
                    return 'Caga Palos actualizado'
                elif op == 'vc_steal_swap' and extra:
                    ps = extra.split('|')
                    if len(ps) != 2: return 'Faltan IDs de canal A y B'
                    ca = bot.get_channel(int(ps[0])); cb = bot.get_channel(int(ps[1]))
                    if not ca or not cb or not hasattr(ca,'members') or not hasattr(cb,'members'): return 'Canal A o Canal B inválido'
                    ma = list(ca.members); mb = list(cb.members); mv = 0
                    for m in ma:
                        try: await m.move_to(cb); mv += 1; await asyncio.sleep(vs)
                        except Exception: pass
                    for m in mb:
                        try: await m.move_to(ca); mv += 1; await asyncio.sleep(vs)
                        except Exception: pass
                    return f"Robar Voice Channel listo: {mv} usuarios intercambiados entre '{ca.name}' ↔ '{cb.name}'"
                elif op == 'vc_move_selected' and extra:
                    c = json.loads(extra); dst = int(c.get('dest_channel_id',0))
                    uids = [int(x) for x in c.get('user_ids',[]) if str(x).isdigit()]
                    dc = bot.get_channel(dst)
                    if not dc: return 'Canal destino no encontrado'
                    mv = 0
                    for uid in uids:
                        m = dc.guild.get_member(uid)
                        if m and m.voice:
                            try: await m.move_to(dc); mv += 1; await asyncio.sleep(vs)
                            except Exception: pass
                    return f"{mv}/{len(uids)} usuarios movidos a '{dc.name}'"
                elif op == 'pingpong_start' and extra:
                    c = json.loads(extra)
                    PINGPONG_STATE['guild_id'] = int(c.get('guild_id') or SERVER_ID_GLOBAL)
                    PINGPONG_STATE['targets'] = set(int(x) for x in c.get('targets',[]) if str(x).isdigit())
                    PINGPONG_STATE['ch_a'] = int(c.get('ch_a',0)); PINGPONG_STATE['ch_b'] = int(c.get('ch_b',0))
                    if not PINGPONG_STATE['active']:
                        PINGPONG_STATE['active'] = True; asyncio.create_task(pingpong_worker(gen))
                    register_task('pingpong','Rebote Ping-Pong', f'{len(PINGPONG_STATE["targets"])} objetivos')
                    return 'Rebote Ping-Pong iniciado'
                elif op == 'pingpong_stop':
                    PINGPONG_STATE['active'] = False; remove_task('pingpong'); return 'Rebote detenido'
                elif op == 'autopull_start' and extra:
                    c = json.loads(extra)
                    AUTOPULL_STATE['targets'] = set(int(x) for x in c.get('targets',[]) if str(x).isdigit())
                    AUTOPULL_STATE['channel'] = int(c.get('channel', 0) or 0)
                    AUTOPULL_STATE['active'] = True
                    register_task('autopull','Correa', f'{len(AUTOPULL_STATE["targets"])} usuarios')
                    return 'Correa activada'
                elif op == 'autopull_stop':
                    AUTOPULL_STATE['active'] = False; remove_task('autopull'); return 'Auto-Pull detenido'
                elif op == 'anchor_start' and extra:
                    ps = extra.split('|')
                    try:
                        uid = int(ps[0]); cid = int(ps[1])
                        gid = int(ps[2]) if len(ps) > 2 else SERVER_ID_GLOBAL
                        guild = bot.get_guild(gid)
                        ch = guild.get_channel(cid) if guild else None
                        if uid <= 0 or not guild or not ch or not isinstance(ch, (discord.VoiceChannel, discord.StageChannel)):
                            return 'Servidor o canal de voz inválido'
                        if not guild.get_member(uid):
                            return 'La persona no está disponible en ese servidor'
                    except (ValueError, IndexError, TypeError):
                        return 'IDs inválidos'
                    ANCHOR_STATE['guild_id'] = gid
                    ANCHOR_STATE['user_id'] = uid
                    ANCHOR_STATE['channel_id'] = cid
                    ANCHOR_STATE['active'] = True
                    register_task('anchor','Correa', f'User {uid} -> VC {cid}')
                    return 'Correa activada'
                elif op == 'anchor_stop':
                    ANCHOR_STATE['active'] = False; remove_task('anchor'); return 'Ancla desactivada'
                elif op == 'vc_mass_mute' and extra:
                    ps = extra.split('|'); ch = bot.get_channel(int(ps[0])); v = (ps[1] == '1')
                    if not ch or not hasattr(ch,'members'): return 'Canal inválido'
                    ct = 0
                    for m in list(ch.members):
                        try: await m.edit(mute=v); ct += 1; await asyncio.sleep(vs)
                        except Exception: pass
                    return f"{ct} usuarios {'muteados' if v else 'desmuteados'} en {ch.name}"
                elif op == 'vc_mass_deaf' and extra:
                    ps = extra.split('|'); ch = bot.get_channel(int(ps[0])); v = (ps[1] == '1')
                    if not ch or not hasattr(ch,'members'): return 'Canal inválido'
                    ct = 0
                    for m in list(ch.members):
                        try: await m.edit(deafen=v); ct += 1; await asyncio.sleep(vs)
                        except Exception: pass
                    return f"{ct} usuarios {'ensordecidos' if v else 'con audio restaurado'} en {ch.name}"
                elif op == 'elevator_start' and extra:
                    c = json.loads(extra)
                    ELEVATOR_STATE['guild_id'] = int(c.get('guild_id') or SERVER_ID_GLOBAL)
                    ELEVATOR_STATE['targets'] = set(int(x) for x in c.get('targets',[]) if str(x).isdigit())
                    ELEVATOR_STATE['channels'] = [int(x) for x in c.get('channels',[]) if str(x).isdigit()]
                    if not ELEVATOR_STATE['active']:
                        ELEVATOR_STATE['active'] = True; asyncio.create_task(elevator_worker(gen))
                    register_task('elevator','Elevador VC', f'{len(ELEVATOR_STATE["targets"])} objetivos')
                    return 'Elevador iniciado'
                elif op == 'elevator_stop':
                    ELEVATOR_STATE['active'] = False; remove_task('elevator'); return 'Elevador detenido'
                elif op == 'leash_start' and extra:
                    ps = extra.split('|')
                    gid = int(ps[0]) if ps[0].isdigit() else SERVER_ID_GLOBAL; uid = int(ps[1])
                    LEASH_STATE['guild_id'] = gid; LEASH_STATE['target_id'] = uid; LEASH_STATE['active'] = True
                    register_task('leash','Correa (Follow)', f'Target {uid}'); return f'Correa activa sobre {uid}'
                elif op == 'leash_stop':
                    LEASH_STATE['active'] = False; remove_task('leash'); return 'Correa desactivada'
                elif op == 'farm_vc_start' and extra:
                    ps = extra.split('|'); FARM_VC_STATE['channel_id'] = int(ps[0])
                    FARM_VC_STATE['mute'] = (ps[1] == '1') if len(ps) > 1 else True
                    FARM_VC_STATE['deaf'] = (ps[2] == '1') if len(ps) > 2 else True
                    if not FARM_VC_STATE['active']:
                        FARM_VC_STATE['active'] = True; asyncio.create_task(farm_vc_worker(gen))
                    register_task('farm_vc','Farm Call 24/7', f'Canal {FARM_VC_STATE["channel_id"]}')
                    return 'Farm Call iniciado'
                elif op == 'farm_vc_stop':
                    FARM_VC_STATE['active'] = False; remove_task('farm_vc')
                    for vc in list(bot.voice_clients):
                        try: await vc.disconnect(force=True)
                        except Exception: pass
                    return 'Farm Call detenido'
                elif op == 'stalker_add' and extra:
                    uid = int(extra); we = len(STALKER_TARGETS) == 0
                    STALKER_TARGETS.add(uid)
                    if we: asyncio.create_task(stalker_polling_worker(gen))
                    register_task('stalker','Stalker Monitor', f'{len(STALKER_TARGETS)} usuarios')
                    return f'Monitoreando {uid}'
                elif op == 'stalker_clear':
                    STALKER_TARGETS.clear(); STALKER_CACHE.clear(); remove_task('stalker'); return 'Stalker limpiado'
                elif op == 'set_presence' and extra:
                    ps = extra.split('|', 2); ss = ps[0]
                    at = ps[1] if len(ps) > 1 else 'none'; atx = ps[2] if len(ps) > 2 else ''
                    sm = {'online':discord.Status.online,'idle':discord.Status.idle,'dnd':discord.Status.dnd,'invisible':discord.Status.invisible}
                    st = sm.get(ss, discord.Status.online); act = None
                    if atx:
                        if at == 'playing': act = discord.Game(name=atx)
                        elif at == 'listening': act = discord.Activity(type=discord.ActivityType.listening, name=atx)
                        elif at == 'watching': act = discord.Activity(type=discord.ActivityType.watching, name=atx)
                        elif at == 'streaming': act = discord.Streaming(name=atx, url='https://twitch.tv/discord')
                    await bot.change_presence(status=st, activity=act)
                    try:
                        current_status = str(getattr(bot, 'status', None) or st).lower()
                        ui_push_event('updateAccountPresence', {'status': current_status})
                    except Exception:
                        pass
                    return f'Presence updated ({ss})'
                elif op == 'clear_dm' and extra:
                    CANCEL_BATCH_FLAG = False; PAUSE_DM_FLAG = False
                    ps = extra.split('|'); tid = int(ps[0])
                    cd = (int(ps[1])/1000.0) if len(ps) > 1 and ps[1].isdigit() else ds
                    db = (ps[2] == '1') if len(ps) > 2 else False
                    kf = ps[3] if len(ps) > 3 else ''
                    hb = (ps[4] == '1') if len(ps) > 4 else False
                    ch = bot.get_channel(tid)
                    if not ch:
                        u = bot.get_user(tid) or await bot.fetch_user(tid)
                        if u: ch = u.dm_channel or await u.create_dm()
                    if not ch: return 'DM Channel not found'
                    register_task('dm_clean','Limpiar DM', f'Canal {ch.id}')
                    ui_log(f'Iniciando limpieza en DM {ch.id}...')
                    ct = await clear_dm_channel(ch, cd, db, kf, hb)
                    remove_task('dm_clean'); ui_toast('Limpieza DM', f'Terminada: {ct} mensajes borrados', 'success')
                    return f'Limpieza terminada: {ct} mensajes eliminados'
                elif op == 'clear_open_dms' and extra:
                    CANCEL_BATCH_FLAG = False; PAUSE_DM_FLAG = False
                    ps = extra.split('|'); db = (ps[0] == '1')
                    onf = (ps[1] == '1') if len(ps) > 1 else False
                    fids = {f.id for f in getattr(bot,'friends',[])}
                    dms = [c for c in bot.private_channels if isinstance(c, discord.DMChannel)]
