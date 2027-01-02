"""Persistence: known tokens, hardban targets, HTML backups."""
import json
import os
import html
from datetime import datetime, timezone

from pathlib import Path

from core.paths import hardban_file, migrate_legacy_file, roaming_root, token_store_file
from core.secure_store import load_protected_json, save_protected_json

KNOWN_TOKENS_FILE = token_store_file()
HARDBAN_FILE = hardban_file()


def load_known_tokens():
    legacy_paths = [
        roaming_root() / "codeinw" / "known_tokens.json",
        Path.cwd() / "known_tokens.json",
    ]
    try:
        data = load_protected_json(KNOWN_TOKENS_FILE, default=[], legacy_paths=legacy_paths)
        return data if isinstance(data, list) else []
    except Exception:
        return []


def save_known_tokens(tokens_list):
    try:
        save_protected_json(
            KNOWN_TOKENS_FILE,
            tokens_list if isinstance(tokens_list, list) else [],
        )
    except Exception:
        pass


def upsert_known_token(info):
    tokens = load_known_tokens()
    tk = (info.get("token") or "").strip()
    if not tk:
        return
    info = dict(info)
    info["token"] = tk
    for i, t in enumerate(tokens):
        if (t.get("token") or "").strip() == tk or (info.get("id") and t.get("id") == info.get("id")):
            merged = dict(t)
            merged.update({k: v for k, v in info.items() if v not in (None, "")})
            tokens[i] = merged
            save_known_tokens(tokens)
            return
    tokens.append(info)
    save_known_tokens(tokens)


def remove_known_token(token_str):
    tk = (token_str or "").strip()
    if not tk:
        return []
    tokens = [t for t in load_known_tokens() if (t.get("token") or "").strip() != tk]
    save_known_tokens(tokens)
    return tokens


def load_hardban_targets():
    migrate_legacy_file(HARDBAN_FILE, [Path.cwd() / "hardban_targets.json"])
    try:
        if HARDBAN_FILE.is_file():
            data = json.loads(HARDBAN_FILE.read_text(encoding="utf-8"))
            if isinstance(data, list):
                return [str(x).strip() for x in data if str(x).strip().isdigit()]
    except Exception:
        pass
    return []


def save_hardban_targets(ids):
    clean = []
    seen = set()
    for x in ids or []:
        s = str(x).strip()
        if s.isdigit() and s not in seen:
            seen.add(s)
            clean.append(s)
    try:
        HARDBAN_FILE.parent.mkdir(parents=True, exist_ok=True)
        temporary = HARDBAN_FILE.with_name(HARDBAN_FILE.name + ".tmp")
        temporary.write_text(json.dumps(clean, indent=2), encoding="utf-8")
        os.replace(temporary, HARDBAN_FILE)
    except Exception:
        pass
    return clean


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


def snowflake_to_date(snowflake_id: str) -> str:
    try:
        ms = (int(snowflake_id) >> 22) + 1420070400000
        dt = datetime.fromtimestamp(ms / 1000.0, tz=timezone.utc)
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
