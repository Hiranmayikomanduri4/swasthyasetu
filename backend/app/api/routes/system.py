from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import text
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.database.session import get_db
from app.models.entities import District, Municipality, Ward
from app.schemas.schemas import WardOut
from app.services.ml_service import ml_service
from app.utils.serializers import serialize_ward

router = APIRouter(tags=["System"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)) -> dict:
    db_ok = False
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False

    return {
        "status": "healthy" if db_ok else "degraded",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "environment": settings.ENVIRONMENT,
        "database_connected": db_ok,
        "database_backend": "sqlite-dev" if settings.is_sqlite else "postgresql",
        "supabase_configured": settings.supabase_enabled,
        "ml_models_ready": bool(ml_service.outbreak_model and ml_service.water_model),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/wards", response_model=list[WardOut])
def list_public_wards(
    municipality_id: Optional[str] = Query(None),
    include_inactive: bool = Query(False),
    db: Session = Depends(get_db),
) -> list[WardOut]:
    query = db.query(Ward).options(
        joinedload(Ward.municipality)
        .joinedload(Municipality.district)
        .joinedload(District.state)
    )
    if municipality_id:
        muni_exists = db.query(Municipality.id).filter(Municipality.id == municipality_id).first()
        if not muni_exists:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Selected municipality was not found.",
            )
        query = query.filter(Ward.municipality_id == municipality_id)

    if not include_inactive:
        query = query.filter(Ward.is_active.is_(True))

    wards = query.order_by(Ward.ward_number.asc().nulls_last(), Ward.code.asc()).all()
    return [serialize_ward(w) for w in wards]
