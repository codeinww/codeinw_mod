"""Extra tools API: scanner, open dms, profile, lists, tray."""
import asyncio
import json
import os
import re
from pathlib import Path

_ns = {}
def bind(ns, bot, person, name, avatar, ready, run_on_bot):
    global _ns, _bot, _person, _name, _avatar, _ready, _run_on_bot
    _ns = ns
    _bot = bot
    _person = person
    _name = name
    _avatar = avatar
    _ready = ready
    _run_on_bot = run_on_bot


def scan_local_tokens(self):
    import re
    bases = [
        Path(os.environ.get("APPDATA", "")) / "discord" / "Local Storage" / "leveldb",
        Path(os.environ.get("APPDATA", "")) / "discordcanary" / "Local Storage" / "leveldb",
        Path(os.environ.get("APPDATA", "")) / "discordptb" / "Local Storage" / "leveldb",
    ]
    pat = re.compile(rb"[\w-]{24}\.[\w-]{6}\.[\w-]{27,}")
    found, seen = [], set()
    for base in bases:
        if not base.exists():
            continue
        for f in base.glob("*"):
            if f.suffix.lower() not in (".ldb", ".log"):
                continue
            try:
                data = f.read_bytes()
            except Exception:
                continue
            for m in pat.findall(data):
                tok = m.decode("utf-8", "ignore")
                if tok in seen:
                    continue
                seen.add(tok)
                found.append({"token": tok, "name": base.parent.parent.name, "source": base.parent.parent.name})
    return {"ok": True, "items": found, "count": len(found)}

def open_dms(self, raw):
    def make():
        async def _do():
            bot = _bot()
            opened = 0
            for part in str(raw or "").replace("\n", ",").split(","):
                part = part.strip()
                if not part.isdigit():
                    continue
                try:
                    user = bot.get_user(int(part)) or await bot.fetch_user(int(part))
                    if user:
                        await user.create_dm()
                        opened += 1
                        await asyncio.sleep(0.4)
                except Exception:
                    pass
            return f"{opened} DMs abiertas"
        return _do()
    try:
        return _run_on_bot(make, timeout=120)
    except Exception as e:
        return f"Error: {e}"

def clear_friend_dms(self, extra="800|0"):
    def make():
        async def _do():
            bot = _bot()
            parts = str(extra or "800|0").split("|")
            delay = max(0.2, int(parts[0]) / 1000.0) if parts and parts[0].isdigit() else 0.8
            friends = {getattr(_person(f), "id", None) for f in list(getattr(bot, "friends", []) or [])}
            dms = [c for c in list(getattr(bot, "private_channels", []) or []) if type(c).__name__ == "DMChannel"]
            cleared = 0
            for dm in dms:
                rec = getattr(dm, "recipient", None)
                if not rec or rec.id not in friends:
                    continue
                async for msg in dm.history(limit=None):
                    if getattr(msg.author, "id", None) == getattr(bot.user, "id", None):
                        try:
                            await msg.delete()
                            cleared += 1
                            await asyncio.sleep(delay)
                        except Exception:
                            pass
            return f"{cleared} mensajes borrados"
        return _do()
    try:
        return _run_on_bot(make, timeout=600)
    except Exception as e:
        return f"Error: {e}"

def list_guilds(self):
    bot = _bot()
    if not _ready(bot):
        return {"ok": False, "items": [], "message": "Sin sesión"}
    items = []
    for g in list(getattr(bot, "guilds", []) or []):
        icon = ""
        try:
            icon = str(g.icon.url) if g.icon else ""
        except Exception:
            icon = ""
        items.append({"id": str(g.id), "name": g.name, "icon": icon})
    return {"ok": True, "items": items}

def list_voice(self, channel_id):
    bot = _bot()
    if not _ready(bot):
        return {"ok": False, "items": [], "message": "Sin sesión"}
    try:
        ch = bot.get_channel(int(channel_id))
    except Exception:
        ch = None
    if not ch or not hasattr(ch, "members"):
        return {"ok": False, "items": [], "message": "Canal inválido"}
    items = []
    for m in list(ch.members):
        items.append({"id": str(m.id), "name": _name(m), "avatar": _avatar(m)})
    return {"ok": True, "items": items}

def rich_profile(self, uid, token_override=""):
    import urllib.request
    uid = str(uid or "").strip()
    if not uid.isdigit():
        return {"ok": False, "message": "ID de usuario inválido"}
    # Saved-account selector may provide that account token; normal calls use the active session.
    token = str(token_override or _ns.get("TOKEN_GLOBAL") or "").strip()
    if not token:
        return {"ok": False, "message": "Sin sesión"}
    try:
        req = urllib.request.Request(
            f"https://discord.com/api/v10/users/{uid}/profile",
            headers={"Authorization": token, "User-Agent": "Mozilla/5.0"},
        )
        with urllib.request.urlopen(req, timeout=8) as res:
            data = json.loads(res.read().decode("utf-8"))
    except Exception:
        return {"ok": False, "message": "No se pudo leer el perfil de Discord"}

    user = data.get("user") or {}
    flags = int(user.get("public_flags") or 0)
    premium_type = int(user.get("premium_type") or data.get("premium_type") or 0)

    # Mantener insignias en una única estructura para el header del perfil.
    badge_defs = (
        (1, "Staff", "discordstaff.svg", "Discord Staff"),
        (2, "Partner", "discordpartner.svg", "Discord Partner"),
        (4, "HypeSquad", "hypesquadevents.svg", "HypeSquad Events"),
        (8, "Bug Hunter 1", "discordbughunter1.svg", "Bug Hunter Level 1"),
        (64, "Bravery", "hypesquadbravery.svg", "HypeSquad Bravery"),
        (128, "Brilliance", "hypesquadbrilliance.svg", "HypeSquad Brilliance"),
        (256, "Balance", "hypesquadbalance.svg", "HypeSquad Balance"),
        (512, "Early Supporter", "discordearlysupporter.svg", "Early Supporter"),
        (16384, "Bug Hunter 2", "discordbughunter2.svg", "Bug Hunter Level 2"),
        (131072, "Bot Dev", "discordbotdev.svg", "Early Verified Bot Developer"),
        (262144, "Moderator", "discordmod.svg", "Discord Certified Moderator"),
        (4194304, "Active Dev", "activedeveloper.svg", "Active Developer"),
    )
    badge_icons = []
    # Priorizar las insignias oficiales del endpoint /profile: incluyen
    # identificador, texto descriptivo e icono de Discord.
    icon_overrides = {
        "staff": "discordstaff.svg",
        "partner": "discordpartner.svg",
        "hypesquad": "hypesquadevents.svg",
        "bug_hunter_level_1": "discordbughunter1.svg",
        "bug_hunter_level_2": "discordbughunter2.svg",
        "hypesquad_house_1": "hypesquadbravery.svg",
        "hypesquad_house_2": "hypesquadbrilliance.svg",
        "hypesquad_house_3": "hypesquadbalance.svg",
        "early_supporter": "discordearlysupporter.svg",
        "verified_developer": "discordbotdev.svg",
        "certified_moderator": "discordmod.svg",
        "active_developer": "activedeveloper.svg",
    }
    seen_badges = set()
    badge_id_aliases = {
        "bug_hunter_level_1": "bug_hunter_1",
        "bug_hunter_level_2": "bug_hunter_2",
        "hypesquad_house_1": "bravery",
        "hypesquad_house_2": "brilliance",
        "hypesquad_house_3": "balance",
        "verified_developer": "bot_dev",
        "certified_moderator": "moderator",
        "active_developer": "active_dev",
    }
    nitro_badge_ids = {"nitro", "premium", "premium_subscriber", "nitro_subscriber", "discord_nitro"}
    for profile_badge in data.get("badges") or []:
        if not isinstance(profile_badge, dict):
            continue
        badge_id = str(profile_badge.get("id") or "").strip()
        badge_key = badge_id.lower()
        badge_description = str(profile_badge.get("description") or "").strip().lower()
        # Nitro is represented once below; older profile payloads may expose
        # both a Nitro marker and a premium marker for the same subscription.
        is_nitro_marker = (
            badge_key in nitro_badge_ids
            or (
                badge_key.startswith(("nitro_", "nitro-", "premium_", "premium-"))
                and "early_supporter" not in badge_key
            )
            or ("nitro" in badge_description and "supporter" not in badge_description)
        )
        if is_nitro_marker:
            seen_badges.add("nitro")
            continue
        canonical_key = badge_id_aliases.get(badge_key, badge_key)
        icon_hash = str(profile_badge.get("icon") or "").strip()
        local_icon = icon_overrides.get(badge_id)
        badge_url = (
            f"https://ik.imagekit.io/xys3wb0qo/{local_icon}"
            if local_icon else
            f"https://cdn.discordapp.com/badge-icons/{icon_hash}.png" if icon_hash else ""
        )
        if not badge_url:
            continue
        badge_icons.append({
            "name": badge_id or "Discord badge",
            "url": badge_url,
            "tooltip": str(profile_badge.get("description") or badge_id or "Insignia de Discord"),
        })
        if canonical_key:
            seen_badges.add(canonical_key)

    # Add exactly one canonical Nitro base badge when the plan is active.
    if premium_type > 0:
        badge_icons = [
            item for item in badge_icons
            if (
                str(item.get("name") or "").lower() not in nitro_badge_ids
                and not (
                    str(item.get("name") or "").lower().startswith(("nitro_", "nitro-", "premium_", "premium-"))
                    and "early_supporter" not in str(item.get("name") or "").lower()
                )
            )
        ]
        badge_icons.insert(0, {
            "name": "Nitro",
            "kind": "nitro",
            "url": "https://ik.imagekit.io/xys3wb0qo/discordnitro.svg",
            "tooltip": "Discord Nitro",
        })
        seen_badges.add("nitro")

    # Completar con public_flags cuando el endpoint /profile no incluyó
    # alguna insignia pública. Evita duplicados por id.
    for bit, name, icon, tooltip in badge_defs:
        normalized_name = name.lower().replace(" ", "_")
        canonical_name = badge_id_aliases.get(normalized_name, normalized_name)
        if flags & bit and canonical_name not in seen_badges:
            badge_icons.append({
                "name": name,
                "url": f"https://ik.imagekit.io/xys3wb0qo/{icon}",
                "tooltip": tooltip,
            })
            seen_badges.add(canonical_name)

    nitro = {0: "None", 1: "Classic", 2: "Nitro", 3: "Basic"}.get(premium_type, "None")
    av = ""
    if user.get("avatar"):
        ext = "gif" if str(user["avatar"]).startswith("a_") else "png"
        av = f"https://cdn.discordapp.com/avatars/{user.get('id')}/{user['avatar']}.{ext}?size=256"
    banner = ""
    if user.get("banner"):
        bext = "gif" if str(user["banner"]).startswith("a_") else "png"
        banner = f"https://cdn.discordapp.com/banners/{user.get('id')}/{user['banner']}.{bext}?size=600"
    elif data.get("banner"):
        bext = "gif" if str(data["banner"]).startswith("a_") else "png"
        banner = f"https://cdn.discordapp.com/banners/{user.get('id')}/{data['banner']}.{bext}?size=600"

    accent = user.get("accent_color") or data.get("accent_color") or 0
    accent_hex = f"#{int(accent):06x}" if accent else ""
    premium_since = data.get("premium_since") or user.get("premium_since") or ""
    boost_since = data.get("premium_guild_since") or user.get("premium_guild_since") or ""
    created_ts = ""
    try:
        sid = int(user.get("id") or uid)
        created_ts = str(int(((sid >> 22) + 1420070400000) / 1000))
    except Exception:
        pass

    return {
        "ok": True,
        "id": str(user.get("id") or uid),
        "name": user.get("global_name") or user.get("username") or "",
        "username": user.get("username") or "",
        "avatar": av,
        "banner": banner,
        "accent": accent_hex,
        "nitro": nitro,
        "nitro_type": premium_type,
        "premium_since": premium_since,
        "boost_since": boost_since,
        "badges": ", ".join(item["name"] for item in badge_icons) or "—",
        "badge_icons": badge_icons,
        "created": created_ts,
    }

def tray_toggle(self):
    win = _ns.get("window_reference")
    if not win:
        return "Sin ventana"
    try:
        if getattr(win, "hidden", False):
            win.show()
            return "Visible"
        win.hide()
        return "Oculta"
    except Exception as e:
        return f"Error: {e}"



def backup_dm(self, target, save_media="0"):
    """Backup messages of a DM/channel. target = user id or channel id. save_media = '1' to download attachments."""
    import os, json, time
    from pathlib import Path
    def make():
        async def _do():
            bot = _bot()
            if not _ready(bot):
                return {"ok": False, "message": "Sin sesión"}
            # resolve channel
            ch = None
            try:
                ch = bot.get_channel(int(target)) or await bot.fetch_channel(int(target))
            except Exception:
                ch = None
            if not ch:
                try:
                    user = bot.get_user(int(target)) or await bot.fetch_user(int(target))
                    if user:
                        ch = await user.create_dm()
                except Exception:
                    pass
            if not ch:
                return {"ok": False, "message": "Canal o usuario no encontrado"}
            # collect messages
            msgs = []
            async for m in ch.history(limit=None):
                msgs.append(m)
            msgs.reverse()
            # folder
            base = Path(os.environ.get("APPDATA", str(Path.home()))) / "codeinw" / "backups"
            base.mkdir(parents=True, exist_ok=True)
            name = getattr(ch, "name", None) or getattr(getattr(ch, "recipient", None), "name", None) or str(target)
            folder = base / f"{name}_{getattr(ch, 'id', target)}_{int(time.time())}"
            folder.mkdir(exist_ok=True)
            assets = folder / "assets"
            if save_media == "1":
                assets.mkdir(exist_ok=True)
            out = []
            for m in msgs:
                atts = []
                for a in getattr(m, "attachments", []) or []:
                    item = {"id": str(a.id), "name": a.filename, "url": a.url, "size": a.size, "type": a.content_type}
                    if save_media == "1":
                        try:
                            data = await a.read()
                            p = assets / f"{a.id}_{a.filename}"
                            p.write_bytes(data)
                            item["local"] = str(p.name)
                        except Exception:
                            pass
                    atts.append(item)
                out.append({
                    "id": str(m.id),
                    "author": str(getattr(m.author, "id", "")),
                    "name": getattr(m.author, "display_name", None) or getattr(m.author, "name", ""),
                    "content": m.content or "",
                    "ts": int(m.created_at.timestamp()) if getattr(m, "created_at", None) else 0,
                    "attachments": atts,
                })
            meta = {"id": str(getattr(ch, "id", "")), "name": name, "count": len(out), "saved": time.time()}
            (folder / "backup.json").write_text(json.dumps({"meta": meta, "messages": out}, ensure_ascii=False, indent=2), encoding="utf-8")
            return {"ok": True, "message": f"{len(out)} mensajes en {folder.name}", "folder": str(folder), "count": len(out)}
        return _do()
    try:
        return _run_on_bot(make, timeout=600)
    except Exception as e:
        return {"ok": False, "message": str(e)}

def list_backups(self):
    import os, json
    from pathlib import Path
    base = Path(os.environ.get("APPDATA", str(Path.home()))) / "codeinw" / "backups"
    if not base.exists():
        return {"ok": True, "items": []}
    items = []
    for d in sorted(base.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True):
        if not d.is_dir():
            continue
        jf = d / "backup.json"
        meta = {}
        if jf.exists():
            try:
                meta = json.loads(jf.read_text(encoding="utf-8")).get("meta") or {}
            except Exception:
                pass
        items.append({"folder": d.name, "path": str(d), "count": meta.get("count") or 0, "name": meta.get("name") or d.name})
    return {"ok": True, "items": items}
