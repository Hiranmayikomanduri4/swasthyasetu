from __future__ import annotations

import logging
import threading
import time
import uuid
from pathlib import Path
from typing import Dict, Iterable, Optional, Tuple
from urllib.parse import quote, urlparse

import httpx
from fastapi import HTTPException, UploadFile, status

from app.core.config import settings

logger = logging.getLogger(__name__)

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}
MAX_IMAGE_BYTES = 8 * 1024 * 1024  # 8 MB

SIGNED_URL_TTL_SECONDS = 3600
SIGNED_URL_REFRESH_BUFFER_SECONDS = 300

_signed_url_cache: Dict[Tuple[str, str], Tuple[str, float]] = {}
_cache_lock = threading.Lock()


def clear_signed_url_cache() -> None:
    """Clear the in-memory signed URL cache (primarily for tests)."""
    with _cache_lock:
        _signed_url_cache.clear()


def _get_supabase_storage_config() -> Tuple[str, str, str]:
    supabase_url = settings.SUPABASE_URL.strip().rstrip("/")
    bucket = settings.SUPABASE_STORAGE_BUCKET.strip() or "report-images"
    service_role_key = settings.SUPABASE_SERVICE_ROLE_KEY.strip()
    return supabase_url, bucket, service_role_key


def _supabase_headers(service_role_key: str, extra: Optional[Dict[str, str]] = None) -> Dict[str, str]:
    headers = {
        "Authorization": f"Bearer {service_role_key}",
        "apikey": service_role_key,
    }
    if extra:
        headers.update(extra)
    return headers


def _normalize_storage_path(storage_path: Optional[str]) -> str:
    return (storage_path or "").strip().lstrip("/")


def _normalize_signed_url(supabase_url: str, raw_signed_url: str) -> str:
    cleaned = raw_signed_url.strip()
    if cleaned.startswith(("http://", "https://")):
        return cleaned
    if cleaned.startswith("/storage/v1/"):
        return f"{supabase_url}{cleaned}"
    if cleaned.startswith("/"):
        return f"{supabase_url}/storage/v1{cleaned}"
    return f"{supabase_url}/storage/v1/{cleaned}"


def is_local_fallback_url(url: Optional[str]) -> bool:
    """Return True when an image URL points to local /uploads/ storage rather than Supabase Storage."""
    if not url:
        return False
    if "/storage/v1/" in url:
        return False
    parsed_path = urlparse(url).path
    return parsed_path.startswith("/uploads/") or "/uploads/reports/" in parsed_path


def _get_cached_signed_url(bucket: str, clean_path: str) -> Optional[str]:
    now = time.monotonic()
    with _cache_lock:
        entry = _signed_url_cache.get((bucket, clean_path))
        if not entry:
            return None
        signed_url, expires_at = entry
        if expires_at - now > SIGNED_URL_REFRESH_BUFFER_SECONDS:
            return signed_url
        _signed_url_cache.pop((bucket, clean_path), None)
        return None


def _store_cached_signed_url(bucket: str, clean_path: str, signed_url: str, expires_in: int) -> None:
    ttl = max(0, int(expires_in))
    expires_at = time.monotonic() + ttl
    with _cache_lock:
        _signed_url_cache[(bucket, clean_path)] = (signed_url, expires_at)


async def create_signed_report_image_url(
    storage_path: str,
    expires_in: int = SIGNED_URL_TTL_SECONDS,
    client: Optional[httpx.AsyncClient] = None,
) -> Optional[str]:
    """Generate and cache a short-lived signed URL for a private Supabase Storage object."""
    if not settings.supabase_enabled:
        return None

    clean_path = _normalize_storage_path(storage_path)
    if not clean_path:
        return None

    supabase_url, bucket, service_role_key = _get_supabase_storage_config()
    cached = _get_cached_signed_url(bucket, clean_path)
    if cached:
        return cached

    sign_url = f"{supabase_url}/storage/v1/object/sign/{bucket}/{quote(clean_path, safe='/')}"
    headers = _supabase_headers(service_role_key, {"Content-Type": "application/json"})

    try:
        if client is not None:
            resp = await client.post(sign_url, json={"expiresIn": expires_in}, headers=headers)
        else:
            async with httpx.AsyncClient(timeout=10.0) as local_client:
                resp = await local_client.post(sign_url, json={"expiresIn": expires_in}, headers=headers)
    except httpx.HTTPError as exc:
        logger.warning("Failed to request Supabase signed URL for %s: %s", clean_path, exc)
        return None

    if resp.status_code not in (200, 201):
        logger.warning("Supabase signed URL request returned %s for %s", resp.status_code, clean_path)
        return None

    data = resp.json()
    raw_signed = data.get("signedURL") or data.get("signedUrl")
    if not raw_signed:
        return None

    signed_url = _normalize_signed_url(supabase_url, str(raw_signed))
    _store_cached_signed_url(bucket, clean_path, signed_url, expires_in)
    return signed_url


def _sign_single_sync(
    client: httpx.Client,
    supabase_url: str,
    bucket: str,
    service_role_key: str,
    clean_path: str,
    expires_in: int,
) -> Optional[str]:
    sign_url = f"{supabase_url}/storage/v1/object/sign/{bucket}/{quote(clean_path, safe='/')}"
    headers = _supabase_headers(service_role_key, {"Content-Type": "application/json"})
    resp = client.post(sign_url, json={"expiresIn": expires_in}, headers=headers)
    if resp.status_code not in (200, 201):
        return None
    data = resp.json()
    raw_signed = data.get("signedURL") or data.get("signedUrl")
    if not raw_signed:
        return None
    signed_url = _normalize_signed_url(supabase_url, str(raw_signed))
    _store_cached_signed_url(bucket, clean_path, signed_url, expires_in)
    return signed_url


def get_signed_report_image_urls(
    storage_paths: Iterable[str],
    expires_in: int = SIGNED_URL_TTL_SECONDS,
) -> Dict[str, str]:
    """
    Resolve short-lived signed URLs for one or more private Supabase Storage objects.
    Uses the in-memory TTL cache and Supabase batch signing endpoint when available.
    """
    if not settings.supabase_enabled:
        return {}

    supabase_url, bucket, service_role_key = _get_supabase_storage_config()
    resolved: Dict[str, str] = {}
    missing_paths: list[str] = []
    seen: set[str] = set()

    for raw_path in storage_paths:
        clean_path = _normalize_storage_path(raw_path)
        if not clean_path or clean_path in seen:
            continue
        seen.add(clean_path)
        cached = _get_cached_signed_url(bucket, clean_path)
        if cached:
            resolved[clean_path] = cached
        else:
            missing_paths.append(clean_path)

    if not missing_paths:
        return resolved

    headers = _supabase_headers(service_role_key, {"Content-Type": "application/json"})
    batch_url = f"{supabase_url}/storage/v1/object/sign/{bucket}"

    try:
        with httpx.Client(timeout=10.0) as client:
            resp = client.post(
                batch_url,
                json={"expiresIn": expires_in, "paths": missing_paths},
                headers=headers,
            )
            if resp.status_code in (200, 201):
                payload = resp.json()
                if isinstance(payload, list):
                    for idx, item in enumerate(payload):
                        if not isinstance(item, dict) or item.get("error"):
                            continue
                        raw_signed = item.get("signedURL") or item.get("signedUrl")
                        if not raw_signed:
                            continue
                        item_path = _normalize_storage_path(item.get("path"))
                        if not item_path and idx < len(missing_paths):
                            item_path = missing_paths[idx]
                        if not item_path:
                            continue
                        signed_url = _normalize_signed_url(supabase_url, str(raw_signed))
                        _store_cached_signed_url(bucket, item_path, signed_url, expires_in)
                        resolved[item_path] = signed_url

            # Fallback to single-object signing for any paths not resolved by batch response
            for clean_path in missing_paths:
                if clean_path not in resolved:
                    signed_url = _sign_single_sync(
                        client, supabase_url, bucket, service_role_key, clean_path, expires_in
                    )
                    if signed_url:
                        resolved[clean_path] = signed_url
    except httpx.HTTPError as exc:
        logger.warning("Failed to sign Supabase Storage URLs: %s", exc)

    return resolved


def resolve_report_image_url(
    storage_path: Optional[str],
    stored_url: str,
    signed_map: Optional[Dict[str, str]] = None,
) -> str:
    """
    Return the client-facing URL for a report image.
    Preserves local /uploads/ URLs and generates/uses Supabase signed URLs for private objects.
    """
    if not settings.supabase_enabled or is_local_fallback_url(stored_url):
        return stored_url

    clean_path = _normalize_storage_path(storage_path)
    if not clean_path:
        return stored_url

    if signed_map is not None and clean_path in signed_map:
        return signed_map[clean_path]

    resolved = get_signed_report_image_urls([clean_path])
    return resolved.get(clean_path, stored_url)


async def save_report_image(file: UploadFile, report_code: str, base_url: str) -> Tuple[str, str, int]:
    """
    Validate and store an uploaded report photograph.
    Uses private Supabase Storage (returning a signed URL) when configured;
    otherwise saves to local uploads/ directory.
    Returns (storage_path, image_url, file_size).
    """
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image format. Please upload JPEG, PNG, or WEBP photographs.",
        )

    data = await file.read()
    file_size = len(data)
    if file_size == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded image file is empty.")
    if file_size > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image exceeds the 8 MB maximum file size.",
        )

    ext = ALLOWED_IMAGE_TYPES[content_type]
    filename = f"{report_code}_{uuid.uuid4().hex[:10]}{ext}"
    storage_path = f"reports/{filename}"

    if settings.supabase_enabled:
        supabase_url, bucket, service_role_key = _get_supabase_storage_config()
        upload_url = f"{supabase_url}/storage/v1/object/{bucket}/{storage_path}"
        headers = _supabase_headers(
            service_role_key,
            {
                "Content-Type": content_type,
                "x-upsert": "true",
            },
        )
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(upload_url, content=data, headers=headers)
                if resp.status_code in (200, 201):
                    signed_url = await create_signed_report_image_url(storage_path, client=client)
                    if signed_url:
                        return storage_path, signed_url, file_size
                    # Private bucket fallback reference if immediate signing failed;
                    # serializers will re-attempt signing on subsequent reads.
                    authenticated_url = f"{supabase_url}/storage/v1/object/authenticated/{bucket}/{storage_path}"
                    return storage_path, authenticated_url, file_size
        except httpx.HTTPError as exc:
            logger.warning("Supabase Storage upload failed, falling back to local filesystem: %s", exc)

    # Local filesystem fallback (dev mode or when Supabase Storage bucket is not yet created)
    upload_root = Path(settings.UPLOAD_DIR) / "reports"
    upload_root.mkdir(parents=True, exist_ok=True)
    target_path = upload_root / filename
    target_path.write_bytes(data)

    clean_base = base_url.rstrip("/")
    public_url = f"{clean_base}/uploads/reports/{filename}"
    return storage_path, public_url, file_size
