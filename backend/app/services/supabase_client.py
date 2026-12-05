from __future__ import annotations

from typing import Optional

import httpx

from app.core.config import settings


async def register_supabase_user(email: str, password: str, full_name: str, role: str = "CITIZEN") -> Optional[str]:
    """
    Optionally mirror user creation in Supabase Auth Admin API when Supabase credentials are configured.
    Returns Supabase user UUID if created/resolved, or None in local-only mode.
    """
    if not settings.supabase_enabled:
        return None

    url = f"{settings.SUPABASE_URL.rstrip('/')}/auth/v1/admin/users"
    headers = {
        "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
        "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
        "Content-Type": "application/json",
    }
    payload = {
        "email": email,
        "password": password,
        "email_confirm": True,
        "user_metadata": {"full_name": full_name, "role": role},
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, json=payload, headers=headers)
            if resp.status_code in (200, 201):
                return resp.json().get("id")
    except Exception:
        return None
    return None
