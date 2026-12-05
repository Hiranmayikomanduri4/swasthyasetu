"""
SwasthyaSetu — Water Quality Classification Model Training Pipeline
===================================================================
Trains a Scikit-learn classification pipeline to screen water quality samples
into 'Safe', 'Needs Further Testing', or 'Unsafe'.

IMPORTANT DISCLAIMER:
This script uses a clearly labelled synthetic demonstration dataset
(sample_water_quality_data.csv). Software predictions are intended for rapid
screening and triage only and must NOT be presented as certified laboratory
water-quality testing or statutory compliance results.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ROOT_DIR = Path(__file__).resolve().parents[2]
DATASET_PATH = ROOT_DIR / "ml" / "datasets" / "sample_water_quality_data.csv"
SAVED_MODELS_DIR = ROOT_DIR / "ml" / "saved_models"
MODEL_PATH = SAVED_MODELS_DIR / "water_quality_model.joblib"
META_PATH = SAVED_MODELS_DIR / "water_quality_model_meta.json"

FEATURE_COLUMNS = [
    "ph",
    "turbidity",
    "tds",
    "residual_chlorine",
    "dissolved_oxygen",
    "nitrates",
]

CLASS_LABELS = ["Safe", "Needs Further Testing", "Unsafe"]


def generate_sample_water_dataset(n_samples: int = 840, seed: int = 108) -> pd.DataFrame:
    """Create a synthetic, clearly labelled demonstration water-quality dataset."""
    rng = np.random.default_rng(seed)

    # 3 regimes: Safe, Borderline / Needs Further Testing, Unsafe
    regime = rng.choice([0, 1, 2], size=n_samples, p=[0.40, 0.30, 0.30])

    ph = np.clip(
        np.where(
            regime == 0,
            rng.normal(7.25, 0.35, n_samples),
            np.where(regime == 1, rng.normal(6.5, 0.75, n_samples), rng.normal(5.4, 1.35, n_samples)),
        ),
        3.5,
        10.8,
    )
    turbidity = np.clip(
        np.where(
            regime == 0,
            rng.normal(1.1, 0.65, n_samples),
            np.where(regime == 1, rng.normal(4.8, 1.7, n_samples), rng.normal(13.5, 5.0, n_samples)),
        ),
        0.1,
        40.0,
    )
    tds = np.clip(
        np.where(
            regime == 0,
            rng.normal(240, 80, n_samples),
            np.where(regime == 1, rng.normal(580, 140, n_samples), rng.normal(1180, 310, n_samples)),
        ),
        40,
        2600,
    )
    residual_chlorine = np.clip(
        np.where(
            regime == 0,
            rng.normal(0.42, 0.14, n_samples),
            np.where(regime == 1, rng.normal(0.14, 0.08, n_samples), rng.normal(0.03, 0.04, n_samples)),
        ),
        0.0,
        2.5,
    )
    dissolved_oxygen = np.clip(
        np.where(
            regime == 0,
            rng.normal(7.4, 0.8, n_samples),
            np.where(regime == 1, rng.normal(5.3, 0.9, n_samples), rng.normal(3.4, 1.1, n_samples)),
        ),
        0.8,
        12.0,
    )
    nitrates = np.clip(
        np.where(
            regime == 0,
            rng.normal(8.0, 4.5, n_samples),
            np.where(regime == 1, rng.normal(28.0, 10.0, n_samples), rng.normal(58.0, 18.0, n_samples)),
        ),
        0.2,
        130.0,
    )

    # Derive realistic screening classes with mild noise
    ph_dev = np.abs(ph - 7.2)
    concern_score = (
        ph_dev * 12.0
        + turbidity * 3.8
        + (tds / 100.0) * 2.2
        + np.maximum(0.2 - residual_chlorine, 0) * 30.0
        + np.maximum(5.5 - dissolved_oxygen, 0) * 5.0
        + (nitrates / 10.0) * 3.0
        + rng.normal(0, 3.0, n_samples)
    )

    classification = np.where(
        concern_score < 22.0,
        "Safe",
        np.where(concern_score < 46.0, "Needs Further Testing", "Unsafe"),
    )

    df = pd.DataFrame(
        {
            "ph": np.round(ph, 2),
            "turbidity": np.round(turbidity, 2),
            "tds": np.round(tds, 1),
            "residual_chlorine": np.round(residual_chlorine, 2),
            "dissolved_oxygen": np.round(dissolved_oxygen, 2),
            "nitrates": np.round(nitrates, 1),
            "classification": classification,
            "is_demo_sample": True,
        }
    )

    # Simulate ~12% missing optional parameters so the model handles pH/turbidity/TDS-only inputs
    for col in ["residual_chlorine", "dissolved_oxygen", "nitrates"]:
        mask = rng.random(n_samples) < 0.12
        df.loc[mask, col] = np.nan

    return df


def train_and_save() -> dict:
    DATASET_PATH.parent.mkdir(parents=True, exist_ok=True)
    SAVED_MODELS_DIR.mkdir(parents=True, exist_ok=True)

    if DATASET_PATH.exists():
        df = pd.read_csv(DATASET_PATH)
    else:
        df = generate_sample_water_dataset()
        df.to_csv(DATASET_PATH, index=False)

    X = df[FEATURE_COLUMNS]
    y = df["classification"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
            (
                "classifier",
                RandomForestClassifier(
                    n_estimators=220,
                    max_depth=11,
                    min_samples_split=4,
                    class_weight="balanced",
                    random_state=42,
                ),
            ),
        ]
    )

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    cv_f1 = cross_val_score(pipeline, X_train, y_train, cv=cv, scoring="f1_macro")

    pipeline.fit(X_train, y_train)
    y_pred = pipeline.predict(X_test)

    acc = float(accuracy_score(y_test, y_pred))
    macro_f1 = float(f1_score(y_test, y_pred, average="macro"))
    report = classification_report(y_test, y_pred, output_dict=True)
    cm = confusion_matrix(y_test, y_pred, labels=CLASS_LABELS).tolist()

    importances = pipeline.named_steps["classifier"].feature_importances_
    feature_importance = {
        col: round(float(imp), 4)
        for col, imp in sorted(zip(FEATURE_COLUMNS, importances), key=lambda x: x[1], reverse=True)
    }

    joblib.dump(pipeline, MODEL_PATH)

    meta = {
        "model_name": "SwasthyaSetu Water Quality Screening Classifier",
        "model_version": "1.0.0-demo",
        "algorithm": "RandomForestClassifier (with median imputation + standard scaling)",
        "is_demo_dataset": True,
        "dataset_path": str(DATASET_PATH.relative_to(ROOT_DIR)).replace("\\", "/"),
        "dataset_rows": int(len(df)),
        "feature_columns": FEATURE_COLUMNS,
        "required_features": ["ph", "turbidity", "tds"],
        "optional_features": ["residual_chlorine", "dissolved_oxygen", "nitrates"],
        "class_labels": CLASS_LABELS,
        "metrics": {
            "test_accuracy": round(acc, 4),
            "test_macro_f1": round(macro_f1, 4),
            "cv_5fold_macro_f1_mean": round(float(cv_f1.mean()), 4),
            "cv_5fold_macro_f1_std": round(float(cv_f1.std()), 4),
            "confusion_matrix_labels": CLASS_LABELS,
            "confusion_matrix": cm,
            "classification_report": report,
        },
        "feature_importance": feature_importance,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "disclaimer": (
            "Trained on synthetic demonstration data. Output is an ML screening prediction, "
            "not a certified laboratory water-quality report or sensor measurement."
        ),
    }

    META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"[Water Quality Model] Saved to {MODEL_PATH}")
    print(f"[Water Quality Model] Accuracy={acc:.4f}, Macro-F1={macro_f1:.4f}, CV-F1={cv_f1.mean():.4f}")
    return meta


if __name__ == "__main__":
    train_and_save()
