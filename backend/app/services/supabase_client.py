from __future__ import annotations

import logging
from typing import Optional

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

_ADMIN_USERS_PER_PAGE = 100


def _extract_valid_user_id(payload: object) -> Optional[str]:
    if not isinstance(payload, dict):
        return None
    user_id = payload.get("id")
    if isinstance(user_id, str) and user_id.strip():
        return user_id.strip()
    return None


def _has_next_page_link(link_header: Optional[str]) -> Optional[bool]:
    """Return True/False if Link header indicates rel='next', or None if absent."""
    if not link_header:
        return None
    return 'rel="next"' in link_header or "rel='next'" in link_header


async def _find_supabase_user_id_by_email(
    client: httpx.AsyncClient,
    base_url: str,
    headers: dict[str, str],
    email: str,
) -> Optional[str]:
    target = email.strip().lower()
    if not target:
        return None

    list_url = f"{base_url}/auth/v1/admin/users"
    page = 1
    while True:
        resp = await client.get(
            list_url,
            params={"page": page, "per_page": _ADMIN_USERS_PER_PAGE},
            headers=headers,
        )
        if resp.status_code != 200:
            logger.warning("Supabase Auth Admin user lookup failed with status %s", resp.status_code)
            return None

        try:
            data = resp.json()
        except ValueError:
            logger.warning("Supabase Auth Admin user lookup returned invalid JSON")
            return None

        if isinstance(data, dict):
            users = data.get("users")
        elif isinstance(data, list):
            users = data
        else:
            return None

        if not isinstance(users, list) or not users:
            return None

        for user in users:
            if not isinstance(user, dict):
                continue
            raw_email = user.get("email")
            if isinstance(raw_email, str) and raw_email.strip().lower() == target:
                return _extract_valid_user_id(user)

        has_next = _has_next_page_link(resp.headers.get("link"))
        if has_next is False or len(users) < _ADMIN_USERS_PER_PAGE:
            return None
        page += 1


async def register_supabase_user(email: str, password: str, full_name: str, role: str = "CITIZEN") -> Optional[str]:
    """
    Optionally mirror user creation in Supabase Auth Admin API when Supabase credentials are configured.
    Returns Supabase user UUID if created or resolved for an exact-match email, or None in local-only mode.
    """
    if not settings.supabase_enabled:
        return None

    base_url = settings.SUPABASE_URL.strip().rstrip("/")
    url = f"{base_url}/auth/v1/admin/users"
    headers = {
        "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
        "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
        "Content-Type": "application/json",
    }
    normalized_email = email.strip().lower()
    payload = {
        "email": normalized_email,
        "password": password,
        "email_confirm": True,
        "user_metadata": {"full_name": full_name, "role": role},
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, json=payload, headers=headers)
            if resp.status_code in (200, 201):
                try:
                    return _extract_valid_user_id(resp.json())
                except ValueError:
                    logger.warning("Supabase Auth user creation returned invalid JSON")
                    return None
            if resp.status_code in (400, 409, 422):
                return await _find_supabase_user_id_by_email(client, base_url, headers, normalized_email)
            logger.warning("Supabase Auth user mirroring returned unexpected status %s", resp.status_code)
    except httpx.HTTPError as exc:
        logger.warning("Supabase Auth user mirroring request error: %s", type(exc).__name__)
        return None
    except Exception as exc:
        logger.warning("Supabase Auth user mirroring unexpected error: %s", type(exc).__name__)
        return None
    return None
