import json
import platform
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import sklearn
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import PredefinedSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from app.scoring import RAINFALL_CAPS_MM, WEIGHTS
from pipeline.build_daily_dataset import (
    HAZARDS,
    build_daily_rows,
    dataset_quality,
    model_features,
)


BACKEND_DIR = Path(__file__).resolve().parents[1]
PROFILE_PATH = BACKEND_DIR / "data" / "processed" / "region-profiles-2015-2025-glo30.json"
DIBI_PATH = BACKEND_DIR / "data" / "processed" / "dibi-events-2015-2025.json"
WEATHER_PATH = BACKEND_DIR / "data" / "source" / "open-meteo-era5-historical-sumut.json"
MODEL_DIR = BACKEND_DIR / "data" / "models"
DATASET_PATH = BACKEND_DIR / "data" / "processed" / "ml-daily-reported-events-dataset.json"
PUBLIC_REPORT_PATH = BACKEND_DIR.parent / "public" / "data" / "ml-daily-reported-events-evaluation.json"

FIT_END_YEAR = 2019
CALIBRATION_START_YEAR = 2020
CALIBRATION_END_YEAR = 2021
TEST_START_YEAR = 2022
TEST_END_YEAR = 2025
MODEL_VERSION = "daily-dibi-reported-event-one-day-lead-v1"
RANDOM_STATE = 42


def _read_json(path: Path) -> dict[str, Any]:
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError(f"{path.name} must contain a JSON object.")
    return value


def _classifier(model_name: str) -> Pipeline:
    if model_name == "logistic_regression":
        estimator = LogisticRegression(
            class_weight="balanced",
            max_iter=1000,
            random_state=RANDOM_STATE,
            solver="lbfgs",
        )
    elif model_name == "random_forest":
        estimator = RandomForestClassifier(
            class_weight="balanced_subsample",
            max_depth=12,
            min_samples_leaf=15,
            n_estimators=80,
            n_jobs=1,
            random_state=RANDOM_STATE,
        )
    else:
        raise ValueError(f"Unsupported model: {model_name}")
    return Pipeline([
        ("features", DictVectorizer(sparse=True, sort=True)),
        ("scale", StandardScaler(with_mean=False)),
        ("classifier", estimator),
    ])


def _metrics(
    actual: np.ndarray,
    scores: np.ndarray,
    threshold: float,
    *,
    probability: bool,
) -> dict[str, Any]:
    predicted = (scores >= threshold).astype(int)
    true_negative, false_positive, false_negative, true_positive = confusion_matrix(
        actual,
        predicted,
        labels=[0, 1],
    ).ravel()
    metrics = {
        "precision": round(float(precision_score(actual, predicted, zero_division=0)), 4),
        "recall": round(float(recall_score(actual, predicted, zero_division=0)), 4),
        "f1": round(float(f1_score(actual, predicted, zero_division=0)), 4),
        "prAuc": round(float(average_precision_score(actual, scores)), 4),
        "threshold": threshold,
        "confusionMatrix": {
            "trueNegative": int(true_negative),
            "falsePositive": int(false_positive),
            "falseNegative": int(false_negative),
            "truePositive": int(true_positive),
        },
        "testRows": int(len(actual)),
        "testPositiveRows": int(actual.sum()),
    }
    if probability:
        bins = []
        for index in range(5):
            lower = index / 5
            upper = (index + 1) / 5
            mask = (scores >= lower) & (
                scores <= upper if index == 4 else scores < upper
            )
            if mask.any():
                bins.append({
                    "lowerBound": round(lower, 2),
                    "upperBound": round(upper, 2),
                    "rows": int(mask.sum()),
                    "meanPredictedReportedRate": round(float(scores[mask].mean()), 4),
                    "observedReportedRate": round(float(actual[mask].mean()), 4),
                })
        metrics["brierScore"] = round(float(brier_score_loss(actual, scores)), 4)
        metrics["calibrationBins"] = bins
    return metrics


def _feature_importance(model: Pipeline) -> tuple[str, list[dict[str, Any]]]:
    vectorizer = model.named_steps["features"]
    estimator = model.named_steps["classifier"]
    if isinstance(estimator, RandomForestClassifier):
        importances = estimator.feature_importances_
        method = "Random Forest impurity importance; region one-hot values grouped."
    else:
        importances = np.abs(estimator.coef_[0])
        method = "Absolute standardized Logistic Regression coefficient."
    grouped: dict[str, float] = {}
    for feature, importance in zip(vectorizer.get_feature_names_out(), importances, strict=True):
        name = "region_code (one-hot)" if feature.startswith("region_code=") else feature
        grouped[name] = grouped.get(name, 0.0) + float(importance)
    ranked = sorted(grouped.items(), key=lambda item: item[1], reverse=True)
    return method, [
        {"feature": name, "importance": round(value, 6)}
        for name, value in ranked[:12]
    ]


def _formula_scores(rows: list[dict[str, Any]], hazard: str) -> np.ndarray:
    weights = WEIGHTS[hazard]
    maximum_history_by_date: dict[str, float] = {}
    for row in rows:
        date_value = row["date"]
        maximum_history_by_date[date_value] = max(
            maximum_history_by_date.get(date_value, 0.0),
            row["prior_reported_event_count"],
        )

    scores = []
    for row in rows:
        maximum = maximum_history_by_date[row["date"]]
        history_score = (
            0.0
            if maximum == 0
            else 100 * np.log1p(row["prior_reported_event_count"]) / np.log1p(maximum)
        )
        rain_today = min(100.0, row["rain_previous_1d_mm"] / RAINFALL_CAPS_MM["rain_today"] * 100)
        rain_3d = min(100.0, row["rain_previous_3d_mm"] / RAINFALL_CAPS_MM["rain_3d"] * 100)
        rain_7d = min(100.0, row["rain_previous_7d_mm"] / RAINFALL_CAPS_MM["rain_7d"] * 100)
        score = (
            rain_today * weights["rain_today"]
            + rain_3d * weights["rain_3d"]
            + rain_7d * weights["rain_7d"]
            + row["susceptibility"] * weights["susceptibility"]
            + history_score * weights["history"]
        )
        scores.append(min(1.0, max(0.0, score / 100)))
    return np.asarray(scores, dtype=float)


def _evaluate_hazard(hazard: str, rows: list[dict[str, Any]]) -> dict[str, Any]:
    fit_rows = [row for row in rows if row["year"] <= FIT_END_YEAR]
    calibration_rows = [
        row for row in rows
        if CALIBRATION_START_YEAR <= row["year"] <= CALIBRATION_END_YEAR
    ]
    test_rows = [
        row for row in rows
        if TEST_START_YEAR <= row["year"] <= TEST_END_YEAR
    ]
    if not fit_rows or not calibration_rows or not test_rows:
        raise ValueError(f"Temporal split is incomplete for {hazard}.")

    y_fit = np.asarray([row["target_has_reported_event"] for row in fit_rows], dtype=int)
    y_calibration = np.asarray([
        row["target_has_reported_event"] for row in calibration_rows
    ], dtype=int)
    y_test = np.asarray([row["target_has_reported_event"] for row in test_rows], dtype=int)
    if any(len(set(labels)) != 2 for labels in (y_fit, y_calibration, y_test)):
        raise ValueError(f"Fit, calibration, and test periods must contain both labels for {hazard}.")

    x_fit = [model_features(row) for row in fit_rows]
    x_calibration = [model_features(row) for row in calibration_rows]
    x_test = [model_features(row) for row in test_rows]
    x_fit_and_calibration = x_fit + x_calibration
    y_fit_and_calibration = np.concatenate([y_fit, y_calibration])
    test_fold = np.concatenate([
        np.full(len(x_fit), -1, dtype=int),
        np.zeros(len(x_calibration), dtype=int),
    ])
    temporal_split = PredefinedSplit(test_fold)

    models: dict[str, Any] = {}
    for model_name in ("logistic_regression", "random_forest"):
        calibrated = CalibratedClassifierCV(
            estimator=_classifier(model_name),
            method="sigmoid",
            cv=temporal_split,
            ensemble=True,
        )
        calibrated.fit(x_fit_and_calibration, y_fit_and_calibration)
        probabilities = calibrated.predict_proba(x_test)[:, 1]

        importance_model = _classifier(model_name)
        importance_model.fit(x_fit, y_fit)
        importance_method, feature_importance = _feature_importance(importance_model)
        models[model_name] = {
            "modelVersion": f"{hazard}-{MODEL_VERSION}-{model_name}",
            "metrics": _metrics(y_test, probabilities, 0.5, probability=True),
            "featureImportanceMethod": importance_method,
            "featureImportance": feature_importance,
        }
        MODEL_DIR.mkdir(parents=True, exist_ok=True)
        joblib.dump(
            calibrated,
            MODEL_DIR / f"{hazard}-{MODEL_VERSION}-{model_name}.joblib",
        )

    persistence_scores = np.asarray([
        row["prior_7d_reported_event_count"] for row in test_rows
    ], dtype=float)
    persistence = _metrics(
        y_test,
        persistence_scores,
        0.5,
        probability=False,
    )
    formula_scores = _formula_scores(test_rows, hazard)
    formula = _metrics(y_test, formula_scores, 0.26, probability=False)
    return {
        "target": "at least one DIBI record for region-calendar-day; 0 means no matching export record",
        "fitPeriod": {"startYear": 2015, "endYear": FIT_END_YEAR},
        "calibrationPeriod": {
            "startYear": CALIBRATION_START_YEAR,
            "endYear": CALIBRATION_END_YEAR,
        },
        "testPeriod": {"startYear": TEST_START_YEAR, "endYear": TEST_END_YEAR},
        "fitRows": len(fit_rows),
        "fitPositiveRows": int(y_fit.sum()),
        "calibrationRows": len(calibration_rows),
        "calibrationPositiveRows": int(y_calibration.sum()),
        "testRows": len(test_rows),
        "testPositiveRows": int(y_test.sum()),
        "baseline": {
            "name": "seven-day reported-event persistence",
            "threshold": "at least one DIBI record in the previous 7 days",
            "metrics": persistence,
        },
        "formulaBaseline": {
            "name": "formula-v1 weights with observed trailing rainfall",
            "threshold": "formula-v1 Moderate band (score >= 26/100)",
            "metrics": formula,
            "limitations": [
                "Uses ERA5 historical rainfall rather than archived forecasts.",
                "Uses rainfall from days before the target, so this is a retrospective one-day-lead comparison.",
            ],
        },
        "models": models,
        "operational": False,
    }


def run() -> dict[str, Any]:
    profile = _read_json(PROFILE_PATH)
    dibi = _read_json(DIBI_PATH)
    weather = _read_json(WEATHER_PATH)
    quality_by_hazard = {}
    evaluation_by_hazard = {}
    for hazard in HAZARDS:
        rows = build_daily_rows(hazard, profile, dibi, weather)
        quality_by_hazard[hazard] = dataset_quality(rows)
        evaluation_by_hazard[hazard] = _evaluate_hazard(hazard, rows)
        del rows
    dataset = {
        "schemaVersion": 1,
        "experimentVersion": MODEL_VERSION,
        "rowGranularity": "region-calendar-day",
        "targetDefinition": (
            "1 means at least one distinct DIBI record on that region/date; "
            "0 means no matching record in the supplied export, not verified absence."
        ),
        "sources": {
            "events": dibi.get("sourceUrl"),
            "weather": weather.get("sourceUrl"),
            "weatherModel": weather.get("model"),
        },
        "quality": quality_by_hazard,
    }
    evaluation = {
        "schemaVersion": 1,
        "experimentVersion": MODEL_VERSION,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "pythonVersion": platform.python_version(),
        "scikitLearnVersion": sklearn.__version__,
        "sources": [
            {
                "name": "BNPB/DIBI",
                "url": dibi.get("sourceUrl"),
                "license": dibi.get("license"),
                "attribution": dibi.get("license", {}).get("attribution"),
            },
            {
                "name": "Open-Meteo Historical Weather API (ERA5 reanalysis)",
                "url": weather.get("sourceUrl"),
                "license": weather.get("license"),
                "model": weather.get("model"),
                "timezone": weather.get("timezone"),
                "attribution": weather.get("license", {}).get("attribution"),
            },
        ],
        "rowGranularity": dataset["rowGranularity"],
        "targetDefinition": dataset["targetDefinition"],
        "featureNames": [
            "region_code",
            "rain_previous_1d_mm",
            "rain_previous_3d_mm",
            "rain_previous_7d_mm",
            "hazard-specific DEM susceptibility",
            "prior DIBI record counts (7/30/365 days)",
            "day-of-year seasonality",
        ],
        "datasetQuality": dataset["quality"],
        "limitations": [
            "The target is a reported DIBI record, not independently verified occurrence or absence.",
            "Event timestamps do not declare a timezone; the source calendar date is matched to ERA5 daily values in Asia/Jakarta.",
            "ERA5 is 0.25-degree reanalysis, not a local rain gauge or observation at the incident site.",
            "One representative coordinate per kabupaten/kota cannot capture local rainfall or terrain variation.",
            "A no-record day is a weak negative label and may include unreported disasters.",
            "Metrics and calibration describe DIBI reporting patterns only, not probabilities of an actual flood or landslide.",
            "Models are research comparisons and are not eligible to populate operational mlScore.",
        ],
        "temporalEvaluation": {
            "fit": f"2015–{FIT_END_YEAR}",
            "calibration": f"{CALIBRATION_START_YEAR}–{CALIBRATION_END_YEAR}",
            "test": f"{TEST_START_YEAR}–{TEST_END_YEAR} (through source end date)",
            "probabilityThreshold": 0.5,
            "modelCalibration": "Sigmoid calibration on the held-out 2020–2021 period.",
        },
        "hazards": {
            hazard: evaluation_by_hazard[hazard]
            for hazard in HAZARDS
        },
        "operational": False,
    }

    DATASET_PATH.parent.mkdir(parents=True, exist_ok=True)
    DATASET_PATH.write_text(
        json.dumps(dataset, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    PUBLIC_REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    PUBLIC_REPORT_PATH.write_text(
        json.dumps(evaluation, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(json.dumps({
        "datasetPath": str(DATASET_PATH),
        "evaluationReportPath": str(PUBLIC_REPORT_PATH),
        "modelArtifactsPath": str(MODEL_DIR),
        "rowGranularity": dataset["rowGranularity"],
        "quality": dataset["quality"],
        "operational": False,
    }, ensure_ascii=False))
    return evaluation


if __name__ == "__main__":
    run()
