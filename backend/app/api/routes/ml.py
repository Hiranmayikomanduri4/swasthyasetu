from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.scoping import assert_ward_in_scope
from app.core.security import require_roles
from app.database.session import get_db
from app.models.entities import (
    AuthorityActivityLog,
    OutbreakPrediction,
    User,
    WaterQualityRecord,
)
from app.schemas.schemas import (
    OutbreakPredictRequest,
    OutbreakPredictResponse,
    WaterQualityPredictRequest,
    WaterQualityPredictResponse,
)
from app.services.ml_service import ml_service

router = APIRouter(prefix="/ml", tags=["AI / Machine Learning"])


@router.get("/model-status")
def get_model_status() -> dict:
    return ml_service.get_status()


@router.post("/outbreak/predict", response_model=OutbreakPredictResponse)
def predict_outbreak_risk(
    payload: OutbreakPredictRequest,
    current_user: User = Depends(require_roles("AUTHORITY", "ADMIN")),
    db: Session = Depends(get_db),
) -> OutbreakPredictResponse:
    ward = assert_ward_in_scope(db, current_user, payload.ward_id)

    result = ml_service.predict_outbreak(payload.model_dump())

    if payload.save_prediction:
        pred = OutbreakPrediction(
            municipality_id=ward.municipality_id,
            ward_id=ward.id,
            risk_level=result["risk_level"],
            risk_score=result["risk_score"],
            confidence=result["confidence"],
            model_version=result["model_version"],
            contributing_factors=result["contributing_factors"],
            recommended_actions=result["recommended_actions"],
            is_demo_prediction=result["is_demo_model"],
            predicted_at=result["predicted_at"],
        )
        db.add(pred)

        ward.current_risk_level = result["risk_level"]
        ward.current_risk_score = result["risk_score"]
        ward.last_risk_updated_at = result["predicted_at"]

        db.add(
            AuthorityActivityLog(
                municipality_id=ward.municipality_id,
                actor_id=current_user.id,
                action_type="RAN_OUTBREAK_PREDICTION",
                entity_type="ward",
                entity_id=ward.id,
                details={
                    "ward_name": ward.name,
                    "risk_level": result["risk_level"],
                    "risk_score": result["risk_score"],
                },
            )
        )
        db.commit()

    return OutbreakPredictResponse(
        ward_id=ward.id,
        ward_name=ward.name,
        risk_level=result["risk_level"],
        risk_score=result["risk_score"],
        confidence=result["confidence"],
        predicted_at=result["predicted_at"],
        contributing_factors=result["contributing_factors"],
        recommended_actions=result["recommended_actions"],
        model_version=result["model_version"],
        is_demo_model=result["is_demo_model"],
        disclaimer=result["disclaimer"],
    )


@router.post("/water-quality/predict", response_model=WaterQualityPredictResponse)
def predict_water_quality(
    payload: WaterQualityPredictRequest,
    current_user: User = Depends(require_roles("AUTHORITY", "ADMIN")),
    db: Session = Depends(get_db),
) -> WaterQualityPredictResponse:
    ward = assert_ward_in_scope(db, current_user, payload.ward_id)

    result = ml_service.predict_water_quality(payload.model_dump())
    now = datetime.now(timezone.utc)
    record_id = None

    if payload.save_record:
        record = WaterQualityRecord(
            municipality_id=ward.municipality_id,
            ward_id=ward.id,
            recorded_by=current_user.id,
            sample_location=payload.sample_location.strip(),
            ph=payload.ph,
            turbidity=payload.turbidity,
            tds=payload.tds,
            residual_chlorine=payload.residual_chlorine,
            dissolved_oxygen=payload.dissolved_oxygen,
            nitrates=payload.nitrates,
            predicted_classification=result["predicted_classification"],
            confidence=result["confidence"],
            explanation=result["explanation"],
            recommendation=result["recommendation"],
            is_lab_verified=False,
            is_demo_data=False,
            created_at=now,
        )
        db.add(record)
        db.flush()
        record_id = record.id

        db.add(
            AuthorityActivityLog(
                municipality_id=ward.municipality_id,
                actor_id=current_user.id,
                action_type="WATER_QUALITY_SCREENING",
                entity_type="water_quality_record",
                entity_id=record.id,
                details={
                    "ward_name": ward.name,
                    "sample_location": record.sample_location,
                    "classification": record.predicted_classification,
                },
            )
        )
        db.commit()

    return WaterQualityPredictResponse(
        record_id=record_id,
        ward_id=ward.id,
        ward_name=ward.name,
        sample_location=payload.sample_location.strip(),
        predicted_classification=result["predicted_classification"],
        confidence=result["confidence"],
        class_probabilities=result["class_probabilities"],
        parameters={
            "ph": payload.ph,
            "turbidity": payload.turbidity,
            "tds": payload.tds,
            "residual_chlorine": payload.residual_chlorine,
            "dissolved_oxygen": payload.dissolved_oxygen,
            "nitrates": payload.nitrates,
        },
        explanation=result["explanation"],
        recommendation=result["recommendation"],
        is_lab_verified=False,
        is_demo_model=result["is_demo_model"],
        disclaimer=result["disclaimer"],
        created_at=now,
    )
