        if CANCEL_BATCH_FLAG: break
        while PAUSE_DM_FLAG and not CANCEL_BATCH_FLAG: await asyncio.sleep(0.4)
        if CANCEL_BATCH_FLAG: break
        try:
            pv = (msg.content or '[Archivo / Embed]').replace('\n',' ')[:60]
            await msg.delete(); deleted += 1
            rem = max(0, total - deleted); el = max(0.01, time.time()-t0)
            eta = format_eta(rem * (el/deleted))
            ui_push_event('setDmProgress', {'active':True,'scanning':False,'total':total,'deleted':deleted,'remaining':rem,'eta':eta})
            ui_log(f'DM Borrado ({deleted}/{total} • Falta: {rem} • ETA {eta}): {pv}')
            await asyncio.sleep(delay_sec)
        except discord.HTTPException as e:
            if e.status == 429:
                w = getattr(e,'retry_after',3); notify_rate_limit(w); await asyncio.sleep(w)
        except Exception: pass
    ui_push_event('setDmProgress', {'active':False,'scanning':False,'total':total,'deleted':deleted,'remaining':max(0,total-deleted),'eta':'0s'})
    try:
        global MSG_DELETED
        day = datetime.now().strftime("%Y-%m-%d")
        if MSG_DELETED.get("day") != day:
            MSG_DELETED["day"] = day
            MSG_DELETED["today"] = 0
        MSG_DELETED["session"] = MSG_DELETED.get("session", 0) + int(deleted or 0)
        MSG_DELETED["today"] = MSG_DELETED.get("today", 0) + int(deleted or 0)
        ui_push_event("actualizar_delete_stats", dict(MSG_DELETED))
    except Exception:
        pass
    return deleted



def _avatar_cache_dir():
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "avatar_cache")
    os.makedirs(d, exist_ok=True)
    return d

def cache_avatar_to_disk(uid: str, url: str) -> str:
    """Download avatar once; return local file:// path or original url."""
    if not url or not uid:
        return url or ""
    try:
        import hashlib, urllib.request
        ext = "png" if ".png" in url.split("?")[0] else "webp" if ".webp" in url else "jpg"
        path = os.path.join(_avatar_cache_dir(), f"{uid}.{ext}")
        if os.path.isfile(path) and os.path.getsize(path) > 100:
            return url  # CDN url; file cached on disk for offline tools
        # Prefer serving via data URL is heavy; keep CDN url but ensure file cached for offline
        try:
            urllib.request.urlretrieve(url, path)
        except Exception:
            pass
        return url
    except Exception:
        return url


class Api:
    def win_minimize(self):
        if window_reference: window_reference.minimize()
    def win_toggle_maximize(self):
        if window_reference: window_reference.toggle_fullscreen()
    def win_close(self):
        _SPOTIFY_STOP.set()
        try:
            if bot and bot.loop: asyncio.run_coroutine_threadsafe(bot.close(), bot.loop)
        except Exception: pass
        os._exit(0)

    def _prefs_path(self):
        from pathlib import Path
        base = Path(os.environ.get("APPDATA", Path.home() / "AppData/Roaming")) / "DiscordVoiceManager"
        base.mkdir(parents=True, exist_ok=True)
        return base / "ui_prefs.json"

    def load_preferences(self):
        try:
            path = self._prefs_path()
            if not path.is_file():
                return {}
            data = json.loads(path.read_text(encoding="utf-8"))
            return data if isinstance(data, dict) else {}
        except Exception:
            return {}

    def save_preferences(self, data):
        try:
            if not isinstance(data, dict):
                return {"ok": False}
            path = self._prefs_path()
            current = {}
            if path.is_file():
                try:
                    current = json.loads(path.read_text(encoding="utf-8"))
                except Exception:
                    current = {}
            if not isinstance(current, dict):
                current = {}
            current.update({k: data[k] for k in data})
            tmp = path.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(current, ensure_ascii=False), encoding="utf-8")
            tmp.replace(path)
            return {"ok": True}
        except Exception as exc:
            return {"ok": False, "message": str(exc)}

    def spotify_get_local(self):
        return get_local_spotify_state()
    def spotify_control(self, action):
        # Prefer Web API when connected, else SMTC/media keys
        try:
            if _SPOTIFY_WEB is not None and getattr(_SPOTIFY_WEB, "token", {}).get("access_token"):
                r = _SPOTIFY_WEB.api_control(action)
                if r and r.get("ok"):
                    import time as _t
                    _t.sleep(0.2)
                    st = self.spotify_state()
                    ui_push_event("actualizar_spotify_ui", st)
                    return {"ok": True, "state": st, "message": r.get("message")}
        except Exception:
            pass
        try:
            ok = False
            if os.name == "nt":
                try:
                    loop = asyncio.new_event_loop()
                    ok = loop.run_until_complete(_control_smtc_spotify_async(action))
                    loop.close()
                except Exception:
                    ok = False
                if not ok:
                    ok = _send_media_key_win32(action)
            time.sleep(0.25)
            st = get_local_spotify_state()
            ui_push_event("actualizar_spotify_ui", st)
            return {"ok": ok, "state": st}
        except Exception as e:
            return {"ok": False, "message": str(e)}


    def hardban_get_state(self):
        return _hardban_payload()
    def hardban_save_list(self, ids):
        saved = save_hardban_targets(ids)
        return {"ok": True, "targets": saved}
    def hardban_load_list(self):
        return {"ok": True, "targets": load_hardban_targets()}
    def hardban_sync(self, payload_json):
        data = json.loads(payload_json or "{}")
        gid_raw = str(data.get("guild_id") or SERVER_ID_GLOBAL or "").strip()
        gid = int(gid_raw) if gid_raw.isdigit() else SERVER_ID_GLOBAL
        targets = {int(x) for x in (data.get("targets") or []) if str(x).strip().isdigit()}
        HARDBAN_STATE["guild_id"] = gid
        HARDBAN_STATE["targets"] = targets
        HARDBAN_TARGETS.clear()
        HARDBAN_TARGETS.update(targets)
        HARDBAN_STATE["mode"] = "prefix" if data.get("mode") == "prefix" else "api"
        HARDBAN_STATE["prefix"] = (data.get("prefix") or ".ban").strip()
        try:
            HARDBAN_STATE["interval_sec"] = max(1.5, float(data.get("interval_sec", 4.0)))
        except Exception:
            HARDBAN_STATE["interval_sec"] = 4.0

        want_active = bool(data.get("active"))
        if want_active:
            HARDBAN_STATE["active"] = True
            register_task("hardban", "HardBan Loop", f"{len(targets)} targets • {HARDBAN_STATE['mode'].upper()}")
            if bot and bot.is_ready():
                gen = SESSION_GEN
                async def _kickoff():
                    g = bot.get_guild(gid)
                    if g:
                        for uid in targets:
                            if uid == bot.user.id:
                                continue
                            try:
                                if HARDBAN_STATE["mode"] == "prefix":
                                    ch = next((c for c in g.text_channels if c.permissions_for(g.me).send_messages), None)
                                    if ch:
                                        await ch.send(f"{HARDBAN_STATE['prefix']} {uid}")
                                else:
                                    await g.ban(discord.Object(id=uid), reason="HardBan Activated")
                                HARDBAN_STATE["ban_count"] += 1
                                HARDBAN_STATE["last_ban_at"] = datetime.now().strftime("%H:%M:%S")
                            except Exception:
                                pass
                    asyncio.create_task(hardban_worker(gen))
                    ui_hardban_push("hardbanSyncState", _hardban_payload())
                asyncio.run_coroutine_threadsafe(_kickoff(), bot.loop)
        else:
            HARDBAN_STATE["active"] = False
            remove_task("hardban", completed=True)
            ui_hardban_push("hardbanSyncState", _hardban_payload())
        return _hardban_payload()
    def abrir_carpeta_backups(self):
        path = os.path.abspath('backups'); os.makedirs(path, exist_ok=True)
        try:
            if sys.platform == 'win32': os.startfile(path)
            elif sys.platform == 'darwin': subprocess.Popen(['open', path])
            else: subprocess.Popen(['xdg-open', path])
            return 'ok'
        except Exception as e: return f'Error: {e}'
    def obtener_ruta_backups(self):
        path = os.path.abspath('backups'); os.makedirs(path, exist_ok=True)
        return path
    def listar_cuentas_guardadas(self):
        known = load_known_tokens()
        result = []
        for t in known:
            item = dict(t)
            item["from_cache"] = True
            item["source"] = item.get("source", "Guardada")
            result.append(item)
        return result
    def eliminar_cuenta_guardada(self, token_str):
        updated = remove_known_token(token_str)
        return {"ok": True, "count": len(updated)}
    def verificar_tokens_lote(self, raw_text):
        tokens = [t.strip() for t in re.split(r'[\r\n,;\s]+', raw_text or '') if len(t.strip()) > 30]
        seen = set(); res = []
        pm = {0:'None',1:'Classic',2:'Boost',3:'Basic'}
        for tk in tokens:
            if tk in seen: continue
            seen.add(tk); info = validate_discovered_token(tk)
            if info.get('valid'):
                res.append({'valid':True,'token_preview':f'{tk[:12]}...{tk[-6:]}','username':info.get('username'),'id':info.get('id'),'nitro':pm.get(info.get('premium_type',0),'None'),'mfa':info.get('mfa_enabled',False),'verified':info.get('verified',False)})
            else:
                res.append({'valid':False,'token_preview':f'{tk[:12]}...{tk[-6:]}'})
        return res
    def seleccionar_servidor(self, sid):
        global SERVER_ID_GLOBAL
        try: SERVER_ID_GLOBAL = int(sid); return 'ok'
        except Exception: return 'error'
    def configurar_delay(self, d):
        global GLOBAL_DELAY_MS
        try: GLOBAL_DELAY_MS = max(100, int(d)); return 'ok'
        except Exception: return 'error'
    def configurar_delay_voz(self, d):
        global VOICE_DELAY_MS
        try: VOICE_DELAY_MS = max(200, int(d)); return 'ok'
        except Exception: return 'error'
    def obtener_info_usuario(self, uid):
        if not bot or not bot.is_ready() or not str(uid).isdigit(): return {'found': False}
        uid = int(uid)
        async def f():
            u = bot.get_user(uid)
            if not u:
                g = bot.get_guild(SERVER_ID_GLOBAL)
                if g: u = g.get_member(uid)
            if not u:
                try: u = await bot.fetch_user(uid)
                except Exception: return {'found': False}
            av = ''
            try:
                if u.avatar: av = str(u.avatar.url)
                elif hasattr(u,'default_avatar'): av = str(u.default_avatar.url)
            except Exception: pass
            if av:
                try:
                    cache_avatar_to_disk(str(u.id), av)
                except Exception:
                    pass
            return {'found':True,'id':str(u.id),'username':str(u),'display_name':getattr(u,'display_name',str(u)),'avatar_url':av}
        try: return asyncio.run_coroutine_threadsafe(f(), bot.loop).result(timeout=3)
        except Exception: return {'found': False}
    def inspeccionar_usuario(self, uid):
        if not bot or not bot.is_ready() or not str(uid).isdigit(): return {'found':False,'error':'Bot desconectado o ID inválido'}
        uid = int(uid)
        async def f():
            try: u = await bot.fetch_user(uid)
            except Exception: u = bot.get_user(uid)
            if not u: return {'found':False,'error':'Usuario no encontrado'}
            av = str(u.avatar.url) if getattr(u,'avatar',None) else (str(u.default_avatar.url) if hasattr(u,'default_avatar') else '')
            bn = str(u.banner.url) if getattr(u,'banner',None) else ''
            mg = [g.name for g in bot.guilds if g.get_member(uid)]
            fl = []
            try:
                for n,v in u.public_flags:
                    if v: fl.append(n.replace('_',' ').title())
            except Exception: pass
            return {'found':True,'id':str(u.id),'username':str(u),'global_name':getattr(u,'global_name',None) or str(u),'created_at':snowflake_to_date(str(u.id)),'avatar_url':av,'banner_url':bn,'bot':bool(getattr(u,'bot',False)),'badges':fl,'mutual_guilds':mg}
        try: return asyncio.run_coroutine_threadsafe(f(), bot.loop).result(timeout=5)
        except Exception as e: return {'found':False,'error':str(e)}
    def listar_miembros_vc(self, cid):
        if not bot or not bot.is_ready() or not str(cid).isdigit(): return {'ok':False,'error':'Bot no conectado o ID inválido','members':[]}
        ch = bot.get_channel(int(cid))
        if not ch or not hasattr(ch,'members'): return {'ok':False,'error':'Canal de voz no encontrado','members':[]}
        ml = []
        for m in ch.members:
            av = ''
            try:
                if m.avatar: av = str(m.avatar.url)
                elif hasattr(m,'default_avatar'): av = str(m.default_avatar.url)
            except Exception: pass
            ml.append({'id':str(m.id),'name':m.display_name,'username':str(m),'avatar_url':av})
        return {'ok':True,'channel_name':ch.name,'members':ml}
    def listar_canales_voz(self, gid=''):
        if not bot or not bot.is_ready(): return []
        gid = int(gid) if str(gid).isdigit() else SERVER_ID_GLOBAL
        g = bot.get_guild(gid)
        if not g: return []
        res = []
        for vc in g.voice_channels:
            ml = []
            for m in vc.members:
                av = ''
                try:
                    if m.avatar: av = str(m.avatar.url)
                    elif hasattr(m,'default_avatar'): av = str(m.default_avatar.url)
                except Exception: pass
                ml.append({'id':str(m.id),'name':m.display_name,'username':str(m),'avatar_url':av,'mute':bool(m.voice.mute or m.voice.self_mute),'deaf':bool(m.voice.deaf or m.voice.self_deaf),'stream':bool(m.voice.self_stream)})
            res.append({'id':str(vc.id),'name':vc.name,'members':ml})
        return res
    def desconectar_sesion(self):
        global bot, TOKEN_GLOBAL, SESSION_GEN
        SESSION_GEN += 1
        reset_all_runtime_state(clear_tasks_ui=True)
        ui_hardban_push("hardbanSyncState", _hardban_payload())
        old_bot = bot
        bot = None
        TOKEN_GLOBAL = ''
        if old_bot:
            try:
                for vc in list(getattr(old_bot, "voice_clients", [])):
                    try:
                        if old_bot.loop and not old_bot.is_closed():
                            asyncio.run_coroutine_threadsafe(vc.disconnect(force=True), old_bot.loop)
                    except Exception:
                        pass
                if old_bot.loop and not old_bot.is_closed():
                    asyncio.run_coroutine_threadsafe(old_bot.close(), old_bot.loop)
            except Exception:
                pass
        return 'ok'
    def iniciar_sesion(self, token, server_id=''):
        global TOKEN_GLOBAL, SERVER_ID_GLOBAL, bot, start_time, SESSION_GEN
        clean_token = (token or '').strip()
        if not clean_token:
            _ui_clear_switching()
            return 'Token inválido'

        had_prev_session = bool(bot or TOKEN_GLOBAL)
        SESSION_GEN += 1
        current_gen = SESSION_GEN
        reset_all_runtime_state(clear_tasks_ui=True)
        ui_push_event("resetSessionUiState", {"switching": had_prev_session})
        ui_hardban_push("hardbanSyncState", _hardban_payload())

        old_bot = bot
        bot = None
        if old_bot:
            try:
                for vc in list(getattr(old_bot, "voice_clients", [])):
                    try:
                        if old_bot.loop and not old_bot.is_closed():
                            asyncio.run_coroutine_threadsafe(vc.disconnect(force=True), old_bot.loop)
                    except Exception:
                        pass
                if old_bot.loop and not old_bot.is_closed():
                    asyncio.run_coroutine_threadsafe(old_bot.close(), old_bot.loop)
            except Exception:
                pass

        TOKEN_GLOBAL = clean_token
        SERVER_ID_GLOBAL = int(server_id) if (server_id and str(server_id).isdigit()) else 0

        def _connect_worker():
            global bot, start_time
            if had_prev_session:
                ui_toast("Switch", "10s…", "warn")
                for remaining in range(10, 0, -1):
                    if SESSION_GEN != current_gen:
                        return
                    ui_push_event("switchCountdown", {"seconds": remaining})
                    time.sleep(1)
                if SESSION_GEN != current_gen:
                    return
                ui_push_event("switchCountdown", {"seconds": 0})

            try:
                asyncio.get_running_loop()
            except RuntimeError:
                asyncio.set_event_loop(asyncio.new_event_loop())

            local_bot = commands.Bot(command_prefix='.', self_bot=True)
            bot = local_bot

            @local_bot.event
            async def on_ready():
                global start_time, SERVER_ID_GLOBAL
                if SESSION_GEN != current_gen:
                    return
                start_time = time.time()
                try:
                    am = validate_discovered_token(TOKEN_GLOBAL, use_cache=False) or {}
                except Exception as _ve:
