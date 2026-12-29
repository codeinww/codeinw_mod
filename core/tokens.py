"""Token validation and nitro helpers."""
import json
import urllib.request
from datetime import datetime, timezone

from core import state


def get_nitro_days_since(token: str) -> int:
    try:
        req = urllib.request.Request(
            "https://discord.com/api/v10/users/@me/billing/subscriptions",
            headers={
                "Authorization": token.strip(),
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
            },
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
    if use_cache and token in state._TOKEN_INFO_CACHE:
        return state._TOKEN_INFO_CACHE[token]
    try:
        req = urllib.request.Request(
            "https://discord.com/api/v10/users/@me",
            headers={
                "Authorization": token,
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
            },
        )
        with urllib.request.urlopen(req, timeout=5) as res:
            if res.status != 200:
                return {"valid": False}
            user = json.loads(res.read().decode("utf-8"))
            uid = user.get("id", "")
            av_hash = user.get("avatar")
            ext = "gif" if av_hash and str(av_hash).startswith("a_") else "png"
            avatar_url = (
                f"https://cdn.discordapp.com/avatars/{uid}/{av_hash}.{ext}?size=256"
                if av_hash else ""
            )
            bn_hash = user.get("banner")
            bn_ext = "gif" if bn_hash and str(bn_hash).startswith("a_") else "png"
            banner_url = (
                f"https://cdn.discordapp.com/banners/{uid}/{bn_hash}.{bn_ext}?size=1024"
                if bn_hash else ""
            )
            info = {
                "valid": True,
                "token": token,
                "id": uid,
                "username": user.get("username", "Unknown"),
                "global_name": user.get("global_name") or user.get("username", "Unknown"),
                "email": user.get("email") or "Hidden",
                "phone": user.get("phone") or "",
                "verified": bool(user.get("verified", False)),
                "mfa_enabled": bool(user.get("mfa_enabled", False)),
                "avatar_url": avatar_url,
                "banner_url": banner_url,
                "premium_type": user.get("premium_type", 0),
            }
            state._TOKEN_INFO_CACHE[token] = info
            return info
    except Exception:
        return {"valid": False}
