        return dt.strftime("%d/%m/%Y %H:%M")
    except Exception:
        return "Unknown"


def format_eta(seconds: float) -> str:
    sec = max(0, int(round(seconds)))
    if sec < 60:
        return f"{sec}s"
    mins, rem = divmod(sec, 60)
    if mins < 60:
        return f"{mins}m {rem}s"
    hrs, mins = divmod(mins, 60)
    return f"{hrs}h {mins}m"


def guardar_backup_html(ruta_archivo: str, titulo: str, mensajes: list):
    grupos_html = []
    ultimo_autor = None
    grupo_actual = []

    def cerrar_grupo():
        if not grupo_actual:
            return
        primer = grupo_actual[0]
        autor = html.escape(primer.get("author", "User"))
        hora = html.escape(primer.get("time", ""))
        avatar = html.escape(primer.get("avatar", ""))
        inicial = html.escape((primer.get("author", "U")[:1] or "U").upper())
        av_html = f'<img class="av" src="{avatar}" alt="">' if avatar else f'<div class="av av-fallback">{inicial}</div>'
        cuerpo_items = []
        for m in grupo_actual:
            texto = html.escape(m.get("content", "")).replace("\n", "<br>")
            atts = "".join(
                f'<div class="att"><a href="{html.escape(u)}" target="_blank">{html.escape(u)}</a></div>'
                for u in m.get("attachments", [])
            )
            cuerpo_items.append(f'<div class="line">{texto}{atts}</div>')
        grupos_html.append(
            f'<div class="group">{av_html}<div class="g-body">'
            f'<div class="meta"><strong>{autor}</strong> <span>{hora}</span></div>'
            f'{"".join(cuerpo_items)}</div></div>'
        )

    for m in reversed(mensajes):
        autor_actual = m.get("author", "User")
        if ultimo_autor is None or autor_actual != ultimo_autor:
            cerrar_grupo()
            ultimo_autor = autor_actual
            grupo_actual = [m]
        else:
            grupo_actual.append(m)
    cerrar_grupo()

    doc = f"""<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>{html.escape(titulo)}</title>
<style>
  body {{ background:#050506; color:#F4F4F5; font-family:Inter,system-ui,sans-serif; padding:24px; max-width:940px; margin:auto; }}
  h1 {{ font-size:18px; border-bottom:1px solid #27272A; padding-bottom:10px; margin-bottom:16px; }}
  .group {{ display:flex; gap:12px; padding:10px 8px; border-bottom:1px solid #121215; }}
  .av {{ width:38px; height:38px; border-radius:50%; object-fit:cover; flex-shrink:0; background:#18181B; }}
  .av-fallback {{ display:flex; align-items:center; justify-content:center; font-weight:700; color:#A1A1AA; font-size:14px; }}
  .g-body {{ flex:1; min-width:0; }}
  .meta {{ margin-bottom:3px; }}
  .meta strong {{ color:#FFFFFF; font-size:13.8px; }}
  .meta span {{ color:#71717A; font-size:11px; margin-left:8px; font-family:monospace; }}
  .line {{ color:#D4D4D8; font-size:13.5px; line-height:1.45; margin-top:2px; white-space:pre-wrap; word-break:break-word; }}
  .att a {{ color:#60A5FA; font-size:12px; word-break:break-all; }}
</style></head><body><h1>Backup: {html.escape(titulo)}</h1>{''.join(grupos_html)}</body></html>"""
    with open(ruta_archivo, "w", encoding="utf-8") as f:
        f.write(doc)


def get_nitro_days_since(token: str) -> int:
    try:
        req = urllib.request.Request(
            "https://discord.com/api/v10/users/@me/billing/subscriptions",
            headers={"Authorization": token.strip(),
                     "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}
        )
        with urllib.request.urlopen(req, timeout=5) as res:
            if res.status != 200:
                return 0
            subs = json.loads(res.read().decode("utf-8"))
            if isinstance(subs, list) and subs:
                created_str = subs[0].get("created_at") or subs[0].get("current_period_start")
                if created_str:
                    dt = datetime.fromisoformat(created_str.replace("Z", "+00:00"))
                    return max(0, (datetime.now(timezone.utc) - dt).days)
    except Exception:
        pass
    return 0


def validate_discovered_token(token: str, use_cache: bool = True):
    token = token.strip()
    if use_cache and token in _TOKEN_INFO_CACHE:
        return _TOKEN_INFO_CACHE[token]
    try:
        req = urllib.request.Request(
            "https://discord.com/api/v10/users/@me",
            headers={"Authorization": token,
                     "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}
        )
        with urllib.request.urlopen(req, timeout=5) as res:
            if res.status != 200:
                return {"valid": False}
            user = json.loads(res.read().decode("utf-8"))
            uid = user.get("id", "")
            av_hash = user.get("avatar")
            ext = "gif" if av_hash and str(av_hash).startswith("a_") else "png"
            avatar_url = (f"https://cdn.discordapp.com/avatars/{uid}/{av_hash}.{ext}?size=256"
                          if av_hash else "")
            bn_hash = user.get("banner")
            bn_ext = "gif" if bn_hash and str(bn_hash).startswith("a_") else "png"
            banner_url = (f"https://cdn.discordapp.com/banners/{uid}/{bn_hash}.{bn_ext}?size=1024"
                          if bn_hash else "")
            info = {
                "valid": True, "token": token, "id": uid,
                "username": user.get("username", "Unknown"),
                "global_name": user.get("global_name") or user.get("username", "Unknown"),
                "email": user.get("email") or "Hidden",
                "phone": user.get("phone") or "",
                "verified": bool(user.get("verified", False)),
                "mfa_enabled": bool(user.get("mfa_enabled", False)),
                "avatar_url": avatar_url, "banner_url": banner_url,
                "premium_type": user.get("premium_type", 0),
            }
            _TOKEN_INFO_CACHE[token] = info
            return info
    except Exception:
        return {"valid": False}


async def _sleep_voice():
    await asyncio.sleep(max(MIN_VOICE_DELAY_SEC, VOICE_DELAY_MS / 1000.0))


async def hardban_worker(gen: int):
    while HARDBAN_STATE["active"] and SESSION_GEN == gen and bot and bot.is_ready():
        gid = HARDBAN_STATE["guild_id"] or SERVER_ID_GLOBAL
        g = bot.get_guild(gid)
        targets = [int(u) for u in list(HARDBAN_STATE["targets"]) if u != bot.user.id]
        if g and targets:
            for uid in targets:
                if not HARDBAN_STATE["active"] or SESSION_GEN != gen:
                    break
                member = g.get_member(uid)
                if member is not None:
                    try:
                        if HARDBAN_STATE["mode"] == "prefix":
                            ch = next((c for c in g.text_channels if c.permissions_for(g.me).send_messages), None)
                            if ch:
                                await ch.send(f"{HARDBAN_STATE['prefix']} {uid}")
                        else:
                            await g.ban(discord.Object(id=uid), reason="HardBan Loop Active")
                        HARDBAN_STATE["ban_count"] += 1
                        HARDBAN_STATE["last_ban_at"] = datetime.now().strftime("%H:%M:%S")
                        ui_log(f"[HardBan] Re-ban aplicado a {uid} en {g.name} (#{HARDBAN_STATE['ban_count']})")
                        ui_hardban_push("hardbanSyncState", _hardban_payload())
                    except discord.HTTPException as e:
                        if e.status == 429:
                            w = getattr(e, "retry_after", 3)
                            notify_rate_limit(w)
                            await asyncio.sleep(w)
                    except Exception:
                        TASK_STATS["errors"] += 1
                        sync_tasks_ui()
        await asyncio.sleep(max(1.5, float(HARDBAN_STATE.get("interval_sec", 4.0))))


async def caga_palos_worker(gen: int):
    while CAGA_PALOS["active"] and SESSION_GEN == gen and bot and bot.is_ready():
        g = bot.get_guild(CAGA_PALOS["guild_id"])
        now_ts = time.time()
        if g and CAGA_PALOS["targets"]:
            desired_nick = CAGA_PALOS["nick_text"]
            if CAGA_PALOS["nick"] and CAGA_PALOS["nick_list"]:
                if now_ts - CAGA_PALOS["last_nick_swap"] >= max(0.5, float(CAGA_PALOS["nick_rotate_sec"])):
                    CAGA_PALOS["nick_idx"] = (CAGA_PALOS["nick_idx"] + 1) % len(CAGA_PALOS["nick_list"])
                    CAGA_PALOS["last_nick_swap"] = now_ts
                desired_nick = CAGA_PALOS["nick_list"][CAGA_PALOS["nick_idx"] % len(CAGA_PALOS["nick_list"])]
            for uid in list(CAGA_PALOS["targets"]):
                m = g.get_member(uid)
                if not m:
                    continue
                try:
                    if m.voice:
                        if CAGA_PALOS["kick"]:
                            await m.move_to(None)
                            ui_log(f"[CagaPalos] {m.display_name} ({m.id}) -> Expulsado del VC")
                        else:
                            edits = {}
                            if CAGA_PALOS["mute"] and not m.voice.mute:
                                edits["mute"] = True
                            if CAGA_PALOS["deaf"] and not m.voice.deaf:
                                edits["deafen"] = True
                            if edits:
                                await m.edit(**edits)
                                if "mute" in edits:
                                    ui_log(f"[CagaPalos] {m.display_name} ({m.id}) -> Muteado")
                                if "deafen" in edits:
                                    ui_log(f"[CagaPalos] {m.display_name} ({m.id}) -> Ensordecido")
                    if CAGA_PALOS["nick"] and desired_nick and m.display_name != desired_nick:
                        old_nick = m.display_name
                        await m.edit(nick=desired_nick)
                        ui_log(f"[CagaPalos] {old_nick} ({m.id}) -> Apodo cambiado a '{desired_nick}'")
                except discord.HTTPException as e:
                    if e.status == 429:
                        await asyncio.sleep(getattr(e, "retry_after", 3))
                except Exception:
                    pass
        await _sleep_voice()


async def elevator_worker(gen: int):
    idx = 0
    while ELEVATOR_STATE["active"] and SESSION_GEN == gen and bot and bot.is_ready():
        g = bot.get_guild(ELEVATOR_STATE["guild_id"])
        ch_ids = ELEVATOR_STATE["channels"]
        if g and ch_ids and ELEVATOR_STATE["targets"]:
            target_ch = g.get_channel(ch_ids[idx % len(ch_ids)])
            idx += 1
            if target_ch:
                for uid in list(ELEVATOR_STATE["targets"]):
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
    while PINGPONG_STATE["active"] and SESSION_GEN == gen and bot and bot.is_ready():
        g = bot.get_guild(PINGPONG_STATE["guild_id"])
        ch_id = PINGPONG_STATE["ch_a"] if not flip else PINGPONG_STATE["ch_b"]
        flip = not flip
        if g and ch_id and PINGPONG_STATE["targets"]:
            target_ch = g.get_channel(ch_id)
            if target_ch:
                for uid in list(PINGPONG_STATE["targets"]):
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
    while FARM_VC_STATE["active"] and SESSION_GEN == gen and bot and bot.is_ready():
        cid = FARM_VC_STATE["channel_id"]
        ch = bot.get_channel(cid)
        if ch and hasattr(ch, "connect"):
            try:
                vc = ch.guild.voice_client
                if not vc or not vc.is_connected():
                    await ch.connect(self_mute=FARM_VC_STATE["mute"], self_deaf=FARM_VC_STATE["deaf"])
                elif vc.channel.id != cid:
                    await vc.move_to(ch)
            except Exception:
                pass
        await asyncio.sleep(6)


async def stalker_polling_worker(gen: int):
    while STALKER_TARGETS and SESSION_GEN == gen and bot and bot.is_ready():
        now = time.time()
        for uid in list(STALKER_TARGETS):
            found_status, found_name = None, None
            for g in bot.guilds:
                m = g.get_member(uid)
                if m:
                    found_status, found_name = str(m.status), str(m)
                    break
            if not found_name:
                u = bot.get_user(uid)
                if not u:
                    last_fail = STALKER_LAST_FAIL.get(uid, 0)
                    if now - last_fail < STALKER_FETCH_BACKOFF_SEC:
                        continue
                    try:
                        u = await bot.fetch_user(uid)
                        STALKER_LAST_FAIL.pop(uid, None)
                    except Exception:
                        STALKER_LAST_FAIL[uid] = now
                        u = None
                if u:
                    found_name = str(u)
                    found_status = found_status or "unknown/offline"
            if found_name:
                prev = STALKER_CACHE.get(uid)
                if not prev:
                    STALKER_CACHE[uid] = {"status": found_status, "name": found_name}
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
        await asyncio.sleep(STALKER_POLL_SEC)


async def clear_dm_channel(channel, delay_sec, do_backup, keyword_filter='', html_backup=False):
    global CANCEL_BATCH_FLAG, PAUSE_DM_FLAG
    deleted = 0; media = 0; bl = []; bh = []; td = []
    base = os.path.join(str(backups_dir()), f'dm_{channel.id}_{int(time.time())}')
    media_folder = os.path.join(base, 'media')
    if do_backup: os.makedirs(media_folder, exist_ok=True)
    elif html_backup: os.makedirs(base, exist_ok=True)

    ui_push_event('setDmProgress', {'active':True,'scanning':True,'total':0,'deleted':0,'remaining':0,'eta':'calculando...'})
    try:
        async for msg in channel.history(limit=None):
            if CANCEL_BATCH_FLAG: break
            if do_backup or html_backup:
                ts = msg.created_at.strftime('%Y-%m-%d %H:%M:%S')
                au = []; an = []
                for idx, att in enumerate(msg.attachments):
                    au.append(att.url)
                    if do_backup:
                        sn = re.sub(r'[^a-zA-Z0-9._-]', '_', att.filename)
                        lf = f'{msg.id}_{idx}_{sn}'
                        try:
                            await att.save(os.path.join(media_folder, lf)); an.append(lf); media += 1
                        except Exception: an.append(f'FAILED:{att.url}')
                if do_backup:
                    suf = f' [Adjuntos: {", ".join(an)}]' if an else ''
                    bl.append(f'[{ts}] {msg.author}: {msg.content}{suf}')
                if html_backup:
                    av = ''
                    try:
                        if msg.author.avatar: av = str(msg.author.avatar.url)
                    except Exception: pass
                    bh.append({'author':str(msg.author),'avatar':av,'time':ts,'content':msg.content or '','attachments':au})
            if msg.author.id == bot.user.id and msg.type in (discord.MessageType.default, discord.MessageType.reply):
                if keyword_filter and keyword_filter.lower() not in (msg.content or '').lower(): continue
                td.append(msg)
    except Exception as e:
        TASK_STATS["errors"] += 1
        sync_tasks_ui()
        ui_log(f'Error leyendo DM: {e}')

    if do_backup:
        os.makedirs(base, exist_ok=True)
        with open(os.path.join(base,'chat.txt'),'w',encoding='utf-8') as f: f.write('\n'.join(reversed(bl)))
        ui_log(f'Backup TXT guardado: {len(bl)} msgs y {media} archivos en ./{base}')
    if html_backup:
        os.makedirs(base, exist_ok=True)
        guardar_backup_html(os.path.join(base,'chat.html'), f'DM {channel.id}', bh)
        ui_log(f'Backup HTML agrupado guardado en ./{base}/chat.html')

    total = len(td)
    if total == 0:
        ui_push_event('setDmProgress', {'active':False,'scanning':False,'total':0,'deleted':0,'remaining':0,'eta':'0s'})
        return 0
    t0 = time.time()
    for msg in td:
