                    if onf: dms = [d for d in dms if d.recipient and d.recipient.id not in fids]
                    register_task('dm_bulk','Limpieza Masiva DMs', f'{len(dms)} conversaciones')
                    tot = 0
                    for idx, dm in enumerate(dms, 1):
                        if CANCEL_BATCH_FLAG: break
                        ui_log(f'[DMs Masivo {idx}/{len(dms)}] Limpiando canal {dm.id}...')
                        tot += await clear_dm_channel(dm, ds, db)
                    remove_task('dm_bulk'); return f'Total eliminados: {tot} mensajes'
                elif op == 'close_dms':
                    CANCEL_BATCH_FLAG = False
                    dms = [c for c in bot.private_channels if isinstance(c, discord.DMChannel)]
                    cl = 0
                    for dm in dms:
                        if CANCEL_BATCH_FLAG: break
                        try: await dm.close(); cl += 1; await asyncio.sleep(0.3)
                        except Exception: pass
                    return f'{cl} DMs cerradas'
                elif op == 'remove_friends':
                    CANCEL_BATCH_FLAG = False
                    cd = (int(extra)/1000.0) if extra and str(extra).isdigit() else ds
                    frs = list(getattr(bot,'friends',[])); tf = len(frs); rm = 0
                    ee = format_eta(tf * (cd + 0.25))
                    register_task('rm_friends','Remover Amigos', f'{tf} amigos • ETA ~{ee}')
                    for fr in frs:
                        if CANCEL_BATCH_FLAG: break
                        try:
                            await fr.remove_friend(); rm += 1; rem = tf - rm
                            ui_log(f'Amigo eliminado ({rm}/{tf} • ETA ~{format_eta(rem * (cd + 0.25))})')
                            await asyncio.sleep(cd)
                        except Exception: pass
                    remove_task('rm_friends'); return f'{rm} amigos eliminados'
                elif op == 'leave_guilds':
                    CANCEL_BATCH_FLAG = False
                    wl = set(x.strip() for x in (extra or '').split(',') if x.strip())
                    lf = 0
                    for guild in list(bot.guilds):
                        if CANCEL_BATCH_FLAG: break
                        if str(guild.id) in wl or guild.owner_id == bot.user.id: continue
                        try: await guild.leave(); lf += 1; await asyncio.sleep(ds)
                        except Exception: pass
                    return f'Saliste de {lf} servidores'
                elif op == 'clone_server' and extra:
                    ps = extra.split('|')
                    if len(ps) != 2: return 'Formato inválido'
                    sg = bot.get_guild(int(ps[0])); dg = bot.get_guild(int(ps[1]))
                    if not sg or not dg: return 'Servidor origen o destino no encontrado'
                    register_task('cloner','Guild Cloner', f'{sg.name} -> {dg.name}')
                    ui_log(f"Clonando '{sg.name}' -> '{dg.name}'...")
                    ib = None
                    if sg.icon:
                        try: ib = await sg.icon.read()
                        except Exception: pass
                    try: await dg.edit(name=sg.name, icon=ib)
                    except Exception: pass
                    for ch in list(dg.channels):
                        try: await ch.delete(); await asyncio.sleep(0.25)
                        except Exception: pass
                    for r in list(dg.roles):
                        if not r.is_default() and not r.managed:
                            try: await r.delete(); await asyncio.sleep(0.2)
                            except Exception: pass
                    for r in sorted(sg.roles, key=lambda x: x.position):
                        if r.is_default() or r.managed: continue
                        try:
                            await dg.create_role(name=r.name, permissions=r.permissions, colour=r.colour, hoist=r.hoist, mentionable=r.mentionable)
                            await asyncio.sleep(0.25)
                        except Exception: pass
                    cm = {}
                    for cat in sorted(sg.categories, key=lambda c: c.position):
                        try:
                            nc = await dg.create_category(name=cat.name); cm[cat.id] = nc; await asyncio.sleep(0.25)
                        except Exception: pass
                    for ch in sorted(sg.channels, key=lambda c: c.position):
                        if isinstance(ch, discord.CategoryChannel): continue
                        par = cm.get(ch.category_id)
                        try:
                            if isinstance(ch, discord.TextChannel):
                                await dg.create_text_channel(name=ch.name, category=par, topic=ch.topic, nsfw=ch.nsfw)
                            elif isinstance(ch, discord.VoiceChannel):
                                await dg.create_voice_channel(name=ch.name, category=par)
                            await asyncio.sleep(0.25)
                        except Exception: pass
                    remove_task('cloner'); return f"Clonación completa de '{sg.name}' finalizada"
                elif op == 'backup_guild_json' and g:
                    os.makedirs(str(backups_dir()), exist_ok=True)
                    data = {'name':g.name,'roles':[{'name':r.name,'color':r.colour.value,'hoist':r.hoist} for r in g.roles if not r.is_default()],'categories':[c.name for c in g.categories],'channels':[{'name':c.name,'type':'voice' if isinstance(c, discord.VoiceChannel) else 'text','category':c.category.name if c.category else None} for c in g.channels if not isinstance(c, discord.CategoryChannel)]}
                    p = os.path.join(str(backups_dir()), f'guild_{g.id}_{int(time.time())}.json')
                    with open(p,'w',encoding='utf-8') as f: json.dump(data, f, indent=2, ensure_ascii=False)
                    return f'Estructura exportada en ./{p}'
                elif op == 'scrape_icons' and g:
                    CANCEL_BATCH_FLAG = False
                    folder = os.path.join(str(scraped_dir()), f'{g.id}'); os.makedirs(folder, exist_ok=True); sv = 0
                    if g.icon:
                        try: await g.icon.save(os.path.join(folder,'server_icon.png')); sv += 1
                        except Exception: pass
                    for m in list(g.members)[:150]:
                        if CANCEL_BATCH_FLAG: break
                        if m.avatar:
                            try: await m.avatar.save(os.path.join(folder, f'{m.id}_{m.name}.png')); sv += 1
                            except Exception: pass
                    return f'{sv} iconos guardados en ./{folder}'
                elif op == 'vc_disconnect_all' and extra:
                    ch = bot.get_channel(int(extra))
                    if not ch or not hasattr(ch,'members'): return 'Canal de voz inválido'
                    ct = 0
                    for m in list(ch.members):
                        try: await m.move_to(None); ct += 1
                        except Exception: pass
                    return f'{ct} usuarios desconectados de {ch.name}'
                elif op == 'vc_move_all' and extra:
                    ps = extra.split('|')
                    if len(ps) != 2: return 'Faltan IDs de canales'
                    sc = bot.get_channel(int(ps[0])); dc = bot.get_channel(int(ps[1]))
                    if not sc or not dc: return 'Canal origen o destino no encontrado'
                    mv = 0
                    for m in list(sc.members):
                        try: await m.move_to(dc); mv += 1
                        except Exception: pass
                    return f'{mv} usuarios movidos a {dc.name}'
                elif op == 'protect_add' and extra:
                    uid = int(extra); PROTECTED_USERS.add(uid)
                    register_task('protect','Proteger User', f'{len(PROTECTED_USERS)} protegidos')
                    return f'Protección Anti-Mute/Deaf activa para {uid}'
                elif op == 'protect_clear':
                    PROTECTED_USERS.clear(); remove_task('protect'); return 'Lista de protección limpiada'
                elif op == 'ban_all' and g:
                    bt = [m.ban(reason='Mass Ban') for m in g.members if m.id != bot.user.id]
                    if bt: await asyncio.gather(*bt, return_exceptions=True)
                elif op == 'hardban' and extra:
                    uid = int(extra); HARDBAN_TARGETS.add(uid); HARDBAN_STATE['targets'].add(uid)
                    register_task('hardban','HardBan', f'{len(HARDBAN_TARGETS)} targets')
                    if g:
                        m = g.get_member(uid)
                        if m:
                            try: await m.ban(reason='HardBan Activated')
                            except Exception: pass
                elif op == 'spam' and extra:
                    CANCEL_BATCH_FLAG = False; ps = extra.split('|')
                    if len(ps) == 3:
                        cid = int(ps[0]); tx = ps[1]; n = int(ps[2])
                        ch = bot.get_channel(cid)
                        if ch and n > 0:
                            for _ in range(n):
                                if CANCEL_BATCH_FLAG: break
                                await ch.send(tx)
                elif op == 'mkch' and extra:
                    CANCEL_BATCH_FLAG = False; ps = extra.split('|')
                    if len(ps) == 2 and ps[1].isdigit() and g:
                        nm = ps[0]; am = int(ps[1]); cr = 0
                        register_task('mkch','Crear Canales', f'0/{am} ({nm})')
                        for i in range(1, am+1):
                            if CANCEL_BATCH_FLAG: break
                            try:
                                await g.create_text_channel(nm); cr += 1
                                ui_log(f'[mkch] Creado {cr}/{am}: #{nm}')
                                register_task('mkch','Crear Canales', f'{cr}/{am} ({nm})')
                                await asyncio.sleep(max(0.15, ds*0.4))
                            except discord.HTTPException as e:
                                if e.status == 429:
                                    w = getattr(e,'retry_after',2); notify_rate_limit(w); await asyncio.sleep(w)
                            except Exception: pass
                        remove_task('mkch'); return f'mkch finalizado: {cr}/{am} canales creados'
                elif op == 'del_ch' and extra:
                    ch = bot.get_channel(int(extra))
                    if not ch: return 'Canal no encontrado'
                    try: nm = ch.name; await ch.delete(); return f"Canal '{nm}' eliminado"
                    except Exception as e: return f'Error eliminando canal: {e}'
                elif op == 'nuke' and g:
                    CANCEL_BATCH_FLAG = False
                    chs = list(g.channels); tc = len(chs); dl = 0
                    ee = format_eta(tc * (ds + 0.2))
                    register_task('nuke','Guild Nuke', f'{tc} canales • ETA ~{ee}')
                    for ch in chs:
                        if CANCEL_BATCH_FLAG: break
                        try:
                            nm = ch.name
                            tg = '[VC]' if isinstance(ch, discord.VoiceChannel) else ('[Category]' if isinstance(ch, discord.CategoryChannel) else '[Text]')
                            await ch.delete(); dl += 1; rem = tc - dl
                            ui_log(f'Nuke ({dl}/{tc} • ETA ~{format_eta(rem * (ds + 0.2))}): {tg} {nm} eliminado')
                            await asyncio.sleep(ds)
                        except discord.HTTPException as e:
                            if e.status == 429:
                                w = getattr(e,'retry_after',2); notify_rate_limit(w); await asyncio.sleep(w)
                        except Exception: pass
                    remove_task('nuke'); return f'Nuke finalizado: {dl} canales eliminados'
                elif op == 'stop_task' and extra:
                    tid = extra
                    if tid == 'cagapalos': CAGA_PALOS['active'] = False
                    elif tid == 'elevator': ELEVATOR_STATE['active'] = False
                    elif tid == 'pingpong': PINGPONG_STATE['active'] = False
                    elif tid == 'autopull': AUTOPULL_STATE['active'] = False
                    elif tid == 'anchor': ANCHOR_STATE['active'] = False
                    elif tid == 'leash': LEASH_STATE['active'] = False
                    elif tid == 'farm_vc': FARM_VC_STATE['active'] = False
                    elif tid == 'afk': AFK_STATE['active'] = False
                    elif tid == 'protect': PROTECTED_USERS.clear()
                    elif tid == 'stalker': STALKER_TARGETS.clear(); STALKER_CACHE.clear()
                    elif tid == 'hardban': HARDBAN_TARGETS.clear(); HARDBAN_STATE['active'] = False; HARDBAN_STATE['targets'].clear()
                    elif tid == 'ghost': GHOST_LOGGER_ENABLED = False
                    else: CANCEL_BATCH_FLAG = True; PAUSE_DM_FLAG = False
                    remove_task(tid); return f"Task '{tid}' detenida"
                elif op == 'stop':
                    reset_all_runtime_state(clear_tasks_ui=True)
                elif op == 'exit':
                    _SPOTIFY_STOP.set()
                    try: await bot.close()
                    except Exception: pass
                    os._exit(0)
            except Exception as e:
                TASK_STATS["errors"] += 1
                sync_tasks_ui()
                return f'Error: {e}'
            return 'Executed'
        if bot and bot.loop:
            return asyncio.run_coroutine_threadsafe(wrapper(), bot.loop).result()
        return 'Bot no inicializado'


if __name__ == '__main__':
    import traceback
    print('=== codeinw START ===')
    try:
        if hasattr(sys, '_MEIPASS'):
            html_path = os.path.abspath(os.path.join(sys._MEIPASS, 'web', 'index.html'))
        else:
            candidates = [
                os.path.abspath(os.path.join('web', 'index.html')),
                os.path.abspath('index.html'),
                os.path.abspath(os.path.join(os.path.dirname(__file__), 'web', 'index.html')),
                os.path.abspath(os.path.join(os.path.dirname(__file__), 'index.html')),
            ]
            html_path = next((p for p in candidates if os.path.exists(p)), candidates[0])
        print('HTML path:', html_path, 'exists:', os.path.exists(html_path))
        api = Api()
        window_reference = webview.create_window(
            title='codeinw', url=html_path, js_api=api,
            width=1280, height=820, min_size=(1060, 700),
            resizable=True, frameless=True, easy_drag=False,
            background_color='#000000'
        )
        threading.Thread(target=spotify_local_worker, daemon=True).start()
        print('Window created. Starting webview...')
        webview.start(debug=False)
    except Exception:
        traceback.print_exc()
        input('Presiona Enter para cerrar...')