from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import joblib
import numpy as np
import pandas as pd

from app.core.config import ROOT_DIR, settings

OUTBREAK_FEATURES = [
    "waterborne_cases",
    "diarrhoea_cases",
    "unsafe_water_reports",
    "sanitation_complaints",
    "avg_turbidity",
    "avg_ph",
    "avg_tds",
    "rainfall_mm",
    "avg_temp_c",
]

WATER_FEATURES = [
    "ph",
    "turbidity",
    "tds",
    "residual_chlorine",
    "dissolved_oxygen",
    "nitrates",
]


class MLService:
    """Loads Scikit-learn models and serves outbreak risk & water-quality predictions."""

    def __init__(self) -> None:
        self.model_dir = Path(settings.MODEL_PATH).resolve()
        self.outbreak_model = None
        self.outbreak_meta: Dict[str, Any] = {}
        self.water_model = None
        self.water_meta: Dict[str, Any] = {}
        self.load_models()

    def _ensure_trained(self) -> None:
        training_dir = ROOT_DIR / "ml" / "training"
        if str(training_dir) not in sys.path:
            sys.path.insert(0, str(training_dir))

        outbreak_file = self.model_dir / "outbreak_risk_model.joblib"
        water_file = self.model_dir / "water_quality_model.joblib"

        if not outbreak_file.exists():
            import train_outbreak_model  # type: ignore

            train_outbreak_model.train_and_save()

        if not water_file.exists():
            import train_water_quality_model  # type: ignore

            train_water_quality_model.train_and_save()

    def load_models(self) -> None:
        self.model_dir.mkdir(parents=True, exist_ok=True)
        self._ensure_trained()

        outbreak_file = self.model_dir / "outbreak_risk_model.joblib"
        outbreak_meta_file = self.model_dir / "outbreak_model_meta.json"
        water_file = self.model_dir / "water_quality_model.joblib"
        water_meta_file = self.model_dir / "water_quality_model_meta.json"

        try:
            self.outbreak_model = joblib.load(outbreak_file)
        except Exception:
            training_dir = ROOT_DIR / "ml" / "training"
            if str(training_dir) not in sys.path:
                sys.path.insert(0, str(training_dir))
            import train_outbreak_model  # type: ignore

            train_outbreak_model.train_and_save()
            self.outbreak_model = joblib.load(outbreak_file)

        if outbreak_meta_file.exists():
            self.outbreak_meta = json.loads(outbreak_meta_file.read_text(encoding="utf-8"))

        try:
            self.water_model = joblib.load(water_file)
        except Exception:
            training_dir = ROOT_DIR / "ml" / "training"
            if str(training_dir) not in sys.path:
                sys.path.insert(0, str(training_dir))
            import train_water_quality_model  # type: ignore

            train_water_quality_model.train_and_save()
            self.water_model = joblib.load(water_file)

        if water_meta_file.exists():
            self.water_meta = json.loads(water_meta_file.read_text(encoding="utf-8"))

    def get_status(self) -> Dict[str, Any]:
        return {
            "outbreak_model_loaded": self.outbreak_model is not None,
            "water_quality_model_loaded": self.water_model is not None,
            "outbreak_model": self.outbreak_meta,
            "water_quality_model": self.water_meta,
            "disclaimer": (
                "Both models are trained on clearly labelled synthetic demonstration datasets "
                "and provide statistical decision support, not medical diagnoses or certified lab testing."
            ),
        }

    def predict_outbreak(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        row = {
            "waterborne_cases": float(payload.get("waterborne_cases", 0) or 0),
            "diarrhoea_cases": float(payload.get("diarrhoea_cases", 0) or 0),
            "unsafe_water_reports": float(payload.get("unsafe_water_reports", 0) or 0),
            "sanitation_complaints": float(payload.get("sanitation_complaints", 0) or 0),
            "avg_turbidity": float(payload["avg_turbidity"]) if payload.get("avg_turbidity") is not None else np.nan,
            "avg_ph": float(payload["avg_ph"]) if payload.get("avg_ph") is not None else np.nan,
            "avg_tds": float(payload["avg_tds"]) if payload.get("avg_tds") is not None else np.nan,
            "rainfall_mm": float(payload["rainfall_mm"]) if payload.get("rainfall_mm") is not None else np.nan,
            "avg_temp_c": float(payload["avg_temp_c"]) if payload.get("avg_temp_c") is not None else np.nan,
        }
        df = pd.DataFrame([row], columns=OUTBREAK_FEATURES)

        pred_label: str = str(self.outbreak_model.predict(df)[0])
        proba = self.outbreak_model.predict_proba(df)[0]
        classes = list(self.outbreak_model.classes_)
        prob_map = {str(cls): float(p) for cls, p in zip(classes, proba)}

        confidence = float(max(proba))
        # Calibrated 0-100 risk score weighted by class probabilities
        risk_score = round(
            prob_map.get("Low Risk", 0.0) * 18.0
            + prob_map.get("Medium Risk", 0.0) * 55.0
            + prob_map.get("High Risk", 0.0) * 92.0,
            2,
        )

        # Normalize to short UI risk level ('Low', 'Medium', 'High') while also exposing full label
        short_level = pred_label.replace(" Risk", "")

        factors: List[str] = []
        if row["waterborne_cases"] >= 6:
            factors.append(f"Elevated reported waterborne illness cases ({int(row['waterborne_cases'])})")
        if row["diarrhoea_cases"] >= 8:
            factors.append(f"Increased diarrhoea case count ({int(row['diarrhoea_cases'])})")
        if row["unsafe_water_reports"] >= 4:
            factors.append(f"Multiple citizen unsafe-water reports ({int(row['unsafe_water_reports'])})")
        if row["sanitation_complaints"] >= 6:
            factors.append(f"High sanitation & drainage complaint volume ({int(row['sanitation_complaints'])})")
        if not np.isnan(row["avg_turbidity"]) and row["avg_turbidity"] >= 5.0:
            factors.append(f"Elevated sample turbidity ({row['avg_turbidity']:.1f} NTU)")
        if not np.isnan(row["avg_ph"]) and (row["avg_ph"] < 6.5 or row["avg_ph"] > 8.5):
            factors.append(f"pH outside neutral range ({row['avg_ph']:.2f})")
        if not np.isnan(row["avg_tds"]) and row["avg_tds"] >= 600:
            factors.append(f"Elevated Total Dissolved Solids ({row['avg_tds']:.0f} mg/L)")
        if not np.isnan(row["rainfall_mm"]) and row["rainfall_mm"] >= 45:
            factors.append(f"Heavy recent rainfall increasing runoff risk ({row['rainfall_mm']:.1f} mm)")

        if not factors:
            factors.append("All monitored sanitation, water, and symptom indicators are within low-risk baseline ranges")

        if short_level == "High":
            actions = [
                "Issue immediate boil-water and safe-storage advisory for the ward",
                "Dispatch rapid chlorination and field water-testing team to affected water points",
                "Deploy mobile ORS/medical screening camp and inspect open drainage blockages",
            ]
        elif short_level == "Medium":
            actions = [
                "Schedule targeted inspection of reported water points and open drains within 48 hours",
                "Distribute preventive hygiene guidance and chlorine tablets to vulnerable households",
                "Increase water-quality sampling frequency across the ward",
            ]
        else:
            actions = [
                "Continue routine weekly sanitation inspections and community awareness drives",
                "Maintain regular chlorination schedule and monitor incoming citizen reports",
            ]

        return {
            "risk_level": short_level,
            "risk_label": pred_label,
            "risk_score": risk_score,
            "confidence": round(confidence, 4),
            "contributing_factors": factors,
            "recommended_actions": actions,
            "model_version": self.outbreak_meta.get("model_version", "1.0.0-demo"),
            "is_demo_model": bool(self.outbreak_meta.get("is_demo_dataset", True)),
            "predicted_at": datetime.now(timezone.utc),
            "disclaimer": self.outbreak_meta.get(
                "disclaimer",
                "Demonstration ML risk estimate based on sample training data; not a medical diagnosis.",
            ),
        }

    def predict_water_quality(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        row = {
            "ph": float(payload["ph"]),
            "turbidity": float(payload["turbidity"]),
            "tds": float(payload["tds"]),
            "residual_chlorine": (
                float(payload["residual_chlorine"]) if payload.get("residual_chlorine") is not None else np.nan
            ),
            "dissolved_oxygen": (
                float(payload["dissolved_oxygen"]) if payload.get("dissolved_oxygen") is not None else np.nan
            ),
            "nitrates": float(payload["nitrates"]) if payload.get("nitrates") is not None else np.nan,
        }
        df = pd.DataFrame([row], columns=WATER_FEATURES)

        pred_class = str(self.water_model.predict(df)[0])
        proba = self.water_model.predict_proba(df)[0]
        classes = list(self.water_model.classes_)
        class_probs = {str(cls): round(float(p), 4) for cls, p in zip(classes, proba)}
        confidence = round(float(max(proba)), 4)

        notes: List[str] = []
        if row["ph"] < 6.5 or row["ph"] > 8.5:
            notes.append(f"pH ({row['ph']:.2f}) deviates from neutral drinking-water range")
        else:
            notes.append(f"pH ({row['ph']:.2f}) is near neutral")

        if row["turbidity"] >= 5.0:
            notes.append(f"turbidity ({row['turbidity']:.1f} NTU) indicates noticeable suspended particles")
        elif row["turbidity"] >= 2.0:
            notes.append(f"turbidity ({row['turbidity']:.1f} NTU) is moderately elevated")
        else:
            notes.append(f"turbidity ({row['turbidity']:.1f} NTU) is low")

        if row["tds"] >= 900:
            notes.append(f"TDS ({row['tds']:.0f} mg/L) is high")
        elif row["tds"] >= 500:
            notes.append(f"TDS ({row['tds']:.0f} mg/L) is moderately elevated")
        else:
            notes.append(f"TDS ({row['tds']:.0f} mg/L) is within low dissolved-solids range")

        if not np.isnan(row["residual_chlorine"]) and row["residual_chlorine"] < 0.2:
            notes.append(f"residual chlorine ({row['residual_chlorine']:.2f} mg/L) is low for disinfection protection")
        if not np.isnan(row["nitrates"]) and row["nitrates"] >= 45:
            notes.append(f"nitrates ({row['nitrates']:.1f} mg/L) are elevated")

        explanation = (
            f"ML screening classified this sample as '{pred_class}' ({confidence * 100:.1f}% model confidence). "
            f"Key observed values: " + "; ".join(notes) + "."
        )

        if pred_class == "Unsafe":
            recommendation = (
                "Restrict direct drinking use immediately, advise residents to boil or use alternate safe sources, "
                "and submit a physical sample to a certified public health laboratory for microbiological (E. coli/coliform) confirmation."
            )
        elif pred_class == "Needs Further Testing":
            recommendation = (
                "Schedule confirmatory field/laboratory testing (including bacteriological testing and chlorine check) "
                "before clearing this water point for routine consumption."
            )
        else:
            recommendation = (
                "Screening parameters align with low-concern patterns in the training data. Continue periodic chlorination checks "
                "and routine laboratory verification as per local public-health schedules."
            )

        return {
            "predicted_classification": pred_class,
            "confidence": confidence,
            "class_probabilities": class_probs,
            "explanation": explanation,
            "recommendation": recommendation,
            "is_demo_model": bool(self.water_meta.get("is_demo_dataset", True)),
            "disclaimer": self.water_meta.get(
                "disclaimer",
                "Software ML screening prediction based on entered parameters; not a certified lab report or live sensor reading.",
            ),
        }


ml_service = MLService()
