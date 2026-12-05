from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database.session import get_db
from app.models.entities import Ward
from app.schemas.schemas import WardOut
from app.services.ml_service import ml_service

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
def list_public_wards(db: Session = Depends(get_db)) -> list[WardOut]:
    wards = db.query(Ward).order_by(Ward.code.asc()).all()
    return [WardOut.model_validate(w) for w in wards]
