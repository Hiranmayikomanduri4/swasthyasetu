"""
SwasthyaSetu — Outbreak Risk Prediction Model Training Pipeline
===============================================================
Trains a Scikit-learn classification pipeline to predict ward-level
waterborne disease outbreak risk ('Low Risk', 'Medium Risk', 'High Risk').

IMPORTANT DISCLAIMER:
Because real historical community epidemiological records are not bundled,
this script generates a clearly labelled synthetic demonstration dataset
(sample_outbreak_data.csv) for development and testing. Replace that CSV
with verified district surveillance data and re-run this script before
production epidemiological deployment.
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
DATASET_PATH = ROOT_DIR / "ml" / "datasets" / "sample_outbreak_data.csv"
SAVED_MODELS_DIR = ROOT_DIR / "ml" / "saved_models"
MODEL_PATH = SAVED_MODELS_DIR / "outbreak_risk_model.joblib"
META_PATH = SAVED_MODELS_DIR / "outbreak_model_meta.json"

FEATURE_COLUMNS = [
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

CLASS_LABELS = ["Low Risk", "Medium Risk", "High Risk"]


def generate_sample_outbreak_dataset(n_samples: int = 720, seed: int = 42) -> pd.DataFrame:
    """Create a synthetic, clearly labelled demonstration outbreak dataset."""
    rng = np.random.default_rng(seed)

    # Generate balanced regimes so all three risk classes are well represented
    regime = rng.choice([0, 1, 2], size=n_samples, p=[0.42, 0.34, 0.24])

    waterborne_cases = np.where(
        regime == 0,
        rng.poisson(1.4, n_samples),
        np.where(regime == 1, rng.poisson(5.8, n_samples), rng.poisson(14.5, n_samples)),
    )
    diarrhoea_cases = np.where(
        regime == 0,
        rng.poisson(2.1, n_samples),
        np.where(regime == 1, rng.poisson(8.2, n_samples), rng.poisson(19.0, n_samples)),
    )
    unsafe_water_reports = np.where(
        regime == 0,
        rng.poisson(1.0, n_samples),
        np.where(regime == 1, rng.poisson(4.3, n_samples), rng.poisson(9.8, n_samples)),
    )
    sanitation_complaints = np.where(
        regime == 0,
        rng.poisson(2.5, n_samples),
        np.where(regime == 1, rng.poisson(6.5, n_samples), rng.poisson(12.2, n_samples)),
    )
    avg_turbidity = np.clip(
        np.where(
            regime == 0,
            rng.normal(1.8, 0.9, n_samples),
            np.where(regime == 1, rng.normal(5.4, 1.8, n_samples), rng.normal(11.5, 3.2, n_samples)),
        ),
        0.2,
        30.0,
    )
    avg_ph = np.clip(
        np.where(
            regime == 0,
            rng.normal(7.2, 0.35, n_samples),
            np.where(regime == 1, rng.normal(6.6, 0.65, n_samples), rng.normal(5.9, 0.9, n_samples)),
        ),
        4.5,
        9.8,
    )
    avg_tds = np.clip(
        np.where(
            regime == 0,
            rng.normal(280, 75, n_samples),
            np.where(regime == 1, rng.normal(560, 130, n_samples), rng.normal(920, 210, n_samples)),
        ),
        60,
        2000,
    )
    rainfall_mm = np.clip(
        np.where(
            regime == 0,
            rng.exponential(12, n_samples),
            np.where(regime == 1, rng.exponential(38, n_samples), rng.exponential(78, n_samples)),
        ),
        0,
        280,
    )
    avg_temp_c = np.clip(rng.normal(29.5, 4.0, n_samples), 16.0, 44.0)

    # Composite latent severity score with realistic noise for labeling
    ph_dev = np.abs(avg_ph - 7.2)
    latent = (
        waterborne_cases * 2.4
        + diarrhoea_cases * 1.5
        + unsafe_water_reports * 2.2
        + sanitation_complaints * 1.1
        + avg_turbidity * 2.1
        + ph_dev * 5.0
        + (avg_tds / 150.0) * 1.4
        + (rainfall_mm / 30.0) * 1.6
        + rng.normal(0, 4.5, n_samples)
    )

    risk_label = np.where(
        latent < 24.0,
        "Low Risk",
        np.where(latent < 52.0, "Medium Risk", "High Risk"),
    )

    df = pd.DataFrame(
        {
            "waterborne_cases": waterborne_cases.astype(float),
            "diarrhoea_cases": diarrhoea_cases.astype(float),
            "unsafe_water_reports": unsafe_water_reports.astype(float),
            "sanitation_complaints": sanitation_complaints.astype(float),
            "avg_turbidity": np.round(avg_turbidity, 2),
            "avg_ph": np.round(avg_ph, 2),
            "avg_tds": np.round(avg_tds, 1),
            "rainfall_mm": np.round(rainfall_mm, 1),
            "avg_temp_c": np.round(avg_temp_c, 1),
            "risk_label": risk_label,
            "is_demo_sample": True,
        }
    )

    # Introduce ~4% missing values in environmental columns to exercise imputation
    for col in ["avg_turbidity", "avg_ph", "avg_tds", "rainfall_mm", "avg_temp_c"]:
        mask = rng.random(n_samples) < 0.04
        df.loc[mask, col] = np.nan

    return df


def train_and_save() -> dict:
    DATASET_PATH.parent.mkdir(parents=True, exist_ok=True)
    SAVED_MODELS_DIR.mkdir(parents=True, exist_ok=True)

    if DATASET_PATH.exists():
        df = pd.read_csv(DATASET_PATH)
    else:
        df = generate_sample_outbreak_dataset()
        df.to_csv(DATASET_PATH, index=False)

    X = df[FEATURE_COLUMNS]
    y = df["risk_label"]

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
                    n_estimators=200,
                    max_depth=10,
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
        "model_name": "SwasthyaSetu Outbreak Risk Classifier",
        "model_version": "1.0.0-demo",
        "algorithm": "RandomForestClassifier (with median imputation + standard scaling)",
        "is_demo_dataset": True,
        "dataset_path": str(DATASET_PATH.relative_to(ROOT_DIR)).replace("\\", "/"),
        "dataset_rows": int(len(df)),
        "feature_columns": FEATURE_COLUMNS,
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
            "Trained on synthetic demonstration data for prototype and testing purposes. "
            "Predictions are decision-support risk indicators, not medical diagnoses."
        ),
    }

    META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"[Outbreak Model] Saved to {MODEL_PATH}")
    print(f"[Outbreak Model] Accuracy={acc:.4f}, Macro-F1={macro_f1:.4f}, CV-F1={cv_f1.mean():.4f}")
    return meta


if __name__ == "__main__":
    train_and_save()
