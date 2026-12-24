import json
import platform
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import sklearn
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from pipeline.build_ml_dataset import FEATURE_NAMES, HAZARDS, build_annual_dataset


BACKEND_DIR = Path(__file__).resolve().parents[1]
PROFILE_PATH = BACKEND_DIR / "data" / "processed" / "region-profiles-2015-2025-glo30.json"
DATASET_PATH = BACKEND_DIR / "data" / "processed" / "ml-annual-reported-events-dataset.json"
MODEL_DIR = BACKEND_DIR / "data" / "models"
PUBLIC_REPORT_PATH = BACKEND_DIR.parent / "public" / "data" / "ml-annual-reported-events-evaluation.json"
PUBLIC_COMPARISON_PATH = BACKEND_DIR.parent / "public" / "data" / "ml-annual-comparison-scores.json"
TRAIN_END_YEAR = 2022
TEST_START_YEAR = 2023
RANDOM_STATE = 42


def _read_profile() -> dict[str, Any]:
    profile = json.loads(PROFILE_PATH.read_text(encoding="utf-8"))
    if not isinstance(profile.get("regions"), list):
        raise ValueError("Processed profile does not contain a regions list.")
    return profile


def _classifier(model_name: str) -> Pipeline:
    if model_name == "logistic_regression":
        estimator = LogisticRegression(
            class_weight="balanced",
            max_iter=1000,
            random_state=RANDOM_STATE,
            solver="newton-cg",
        )
    elif model_name == "random_forest":
        estimator = RandomForestClassifier(
            class_weight="balanced_subsample",
            min_samples_leaf=5,
            n_estimators=300,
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
    y_true: np.ndarray,
    probabilities: np.ndarray,
    predictions: np.ndarray | None = None,
) -> dict[str, Any]:
    if predictions is None:
        predictions = (probabilities >= 0.5).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, predictions, labels=[0, 1]).ravel()
    return {
        "precision": round(float(precision_score(y_true, predictions, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, predictions, zero_division=0)), 4),
        "f1": round(float(f1_score(y_true, predictions, zero_division=0)), 4),
        "prAuc": round(float(average_precision_score(y_true, probabilities)), 4),
        "threshold": 0.5,
        "confusionMatrix": {
            "trueNegative": int(tn),
            "falsePositive": int(fp),
            "falseNegative": int(fn),
            "truePositive": int(tp),
        },
        "testRows": int(len(y_true)),
        "testPositiveRows": int(y_true.sum()),
    }


def _feature_importance(model: Pipeline) -> tuple[str, list[dict[str, Any]]]:
    vectorizer = model.named_steps["features"]
    feature_names = vectorizer.get_feature_names_out()
    estimator = model.named_steps["classifier"]
    if isinstance(estimator, RandomForestClassifier):
        raw_importances = estimator.feature_importances_
        method = "Random Forest impurity importance; region one-hot values grouped."
    else:
        raw_importances = np.abs(estimator.coef_[0])
        method = "Absolute standardized Logistic Regression coefficient."
    grouped: dict[str, float] = {}
    for feature, importance in zip(feature_names, raw_importances, strict=True):
        output_name = "region_code (one-hot)" if feature.startswith("region_code=") else feature
        grouped[output_name] = grouped.get(output_name, 0.0) + float(importance)
    ranked = sorted(grouped.items(), key=lambda item: item[1], reverse=True)
    return [
        {
            "feature": feature,
            "importance": round(float(importance), 5),
        }
        for feature, importance in ranked[:10]
    ], method


def _evaluate_hazard(hazard: str, rows: list[dict[str, Any]]) -> dict[str, Any]:
    train_rows = [row for row in rows if row["year"] <= TRAIN_END_YEAR]
    test_rows = [row for row in rows if row["year"] >= TEST_START_YEAR]
    if not train_rows or not test_rows:
        raise ValueError(f"Temporal split is empty for {hazard}.")

    x_train = [{key: row[key] for key in FEATURE_NAMES} for row in train_rows]
    y_train = np.asarray([row["target_has_reported_event"] for row in train_rows], dtype=int)
    x_test = [{key: row[key] for key in FEATURE_NAMES} for row in test_rows]
    y_test = np.asarray([row["target_has_reported_event"] for row in test_rows], dtype=int)
    if len(set(y_train)) != 2 or len(set(y_test)) != 2:
        raise ValueError(f"Temporal split must contain both labels for {hazard}.")

    models: dict[str, Any] = {}
    for model_name in ("logistic_regression", "random_forest"):
        model = _classifier(model_name)
        model.fit(x_train, y_train)
        probabilities = model.predict_proba(x_test)[:, 1]
        importance, importance_method = _feature_importance(model)
        models[model_name] = {
            "modelVersion": f"{hazard}-{model_name}-annual-dibi-v1",
            "metrics": _metrics(y_test, probabilities),
            "featureImportance": importance,
            "featureImportanceMethod": importance_method,
        }
        MODEL_DIR.mkdir(parents=True, exist_ok=True)
        model_path = MODEL_DIR / f"{hazard}-{model_name}-annual-dibi-v1.joblib"
        joblib.dump(model, model_path)

    persistence_predictions = np.asarray([
        int(row["prior_3y_reported_event_count"] > 0)
        for row in test_rows
    ])
    persistence_scores = np.asarray([
        float(row["prior_3y_reported_event_count"])
        for row in test_rows
    ])
    baseline = _metrics(y_test, persistence_scores, persistence_predictions)
    baseline["threshold"] = "prior reported event count in previous 3 years > 0"

    return {
        "target": "any DIBI event reported for region-calendar-year",
        "trainPeriod": {"startYear": 2015, "endYear": TRAIN_END_YEAR},
        "testPeriod": {"startYear": TEST_START_YEAR, "endYear": 2025},
        "trainingRows": len(train_rows),
        "trainingPositiveRows": int(y_train.sum()),
        "testRows": len(test_rows),
        "testPositiveRows": int(y_test.sum()),
        "classWeighting": {
            "logisticRegression": "balanced",
            "randomForest": "balanced_subsample",
        },
        "baseline": {
            "name": "three-year reported-event persistence",
            "metrics": baseline,
        },
        "models": models,
        "operational": False,
        "formulaBaseline": {
            "status": "not-comparable",
            "reason": (
                "Historical rainfall inputs for the DIBI years are unavailable; "
                "the forecast formula cannot be reconstructed at annual granularity."
            ),
        },
    }


def _build_annual_comparison_scores(
    profile: dict[str, Any],
    dataset: dict[str, Any],
    generated_at: str,
) -> dict[str, Any]:
    records = []
    for hazard in HAZARDS:
        rows = dataset["hazards"][hazard]
        x_train = [{key: row[key] for key in FEATURE_NAMES} for row in rows]
        y_train = np.asarray([row["target_has_reported_event"] for row in rows], dtype=int)
        if len(set(y_train)) != 2:
            raise ValueError(f"Full annual dataset must contain both labels for {hazard}.")

        models = {}
        for model_name in ("logistic_regression", "random_forest"):
            model = _classifier(model_name)
            model.fit(x_train, y_train)
            models[model_name] = model

        for region in sorted(profile["regions"], key=lambda item: item["code"]):
            annual = region["dibiHistory"][hazard]["annual"]
            counts = {
                year: float(annual.get(str(year), {}).get("reportedEventCount", 0))
                for year in range(2015, 2026)
            }
            features = {
                "region_code": region["code"],
                "year": 2026,
                "flood_susceptibility": float(region["floodSusceptibility"]),
                "landslide_susceptibility": float(region["landslideSusceptibility"]),
                "prior_reported_event_count": round(sum(counts.values()), 4),
                "prior_3y_reported_event_count": round(
                    sum(counts[year] for year in range(2023, 2026)),
                    4,
                ),
                "prior_reported_year_count": sum(count > 0 for count in counts.values()),
            }
            scores = {
                model_name: round(float(model.predict_proba([
                    {key: features[key] for key in FEATURE_NAMES}
                ])[0][1]) * 100, 2)
                for model_name, model in models.items()
            }
            records.append({
                "regionCode": region["code"],
                "regionName": region["name"],
                "hazardType": hazard,
                "targetCalendarYear": 2026,
                "available": True,
                "unavailableReason": None,
                "scores": scores,
            })

    return {
        "schemaVersion": 1,
        "generatedAt": generated_at,
        "experimentVersion": "annual-dibi-reported-event-v1",
        "target": "Persentase probabilitas model untuk catatan DIBI tahunan, bukan skor risiko harian.",
        "targetCalendarYear": 2026,
        "trainingPeriod": {"startYear": 2015, "endYear": 2025},
        "labelLimitations": [
            "Nilai 0 berarti tidak ada record pada ekspor DIBI, bukan bukti tidak ada kejadian.",
            "Prediksi tahunan ini bukan prakiraan harian atau probabilitas kejadian bencana.",
        ],
        "records": records,
    }


def run() -> dict[str, Any]:
    profile = _read_profile()
    dataset = build_annual_dataset(profile)
    DATASET_PATH.parent.mkdir(parents=True, exist_ok=True)
    DATASET_PATH.write_text(
        json.dumps(dataset, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    evaluation = {
        "schemaVersion": 1,
        "experimentVersion": "annual-dibi-reported-event-v1",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "pythonVersion": platform.python_version(),
        "scikitLearnVersion": sklearn.__version__,
        "source": "BNPB/DIBI 2015–2025 aggregated by region and calendar year",
        "sourceMetadata": {
            "url": "https://dibi.bnpb.go.id/",
            "license": "Open Data Commons Attribution License (ODC-By) v1.0",
            "licenseUrl": "https://opendatacommons.org/licenses/by/1-0/",
            "attribution": (
                "Badan Nasional Penanggulangan Bencana (BNPB), Data dan Informasi "
                "Bencana Indonesia (DIBI); filtered export 2015–2025."
            ),
        },
        "rowGranularity": dataset["rowGranularity"],
        "labelDefinition": dataset["targetDefinition"],
        "featureNames": list(FEATURE_NAMES),
        "datasetQuality": dataset["quality"],
        "limitations": [
            "Targets indicate reported DIBI records, not verified absence or occurrence.",
            "Historical rainfall features are unavailable and therefore excluded.",
            "Annual results do not estimate daily or 1–3 day forecast risk.",
            "Only 33 regions and 11 years are available; reporting coverage changes over time.",
            "DIBI history before 2015 is unavailable for prior-history features.",
            "No model from this experiment is eligible to populate operational mlScore.",
        ],
        "hazards": {
            hazard: _evaluate_hazard(hazard, dataset["hazards"][hazard])
            for hazard in HAZARDS
        },
    }
    PUBLIC_REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    PUBLIC_REPORT_PATH.write_text(
        json.dumps(evaluation, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    comparison = _build_annual_comparison_scores(profile, dataset, evaluation["generatedAt"])
    PUBLIC_COMPARISON_PATH.write_text(
        json.dumps(comparison, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(json.dumps({
        "datasetPath": str(DATASET_PATH),
        "evaluationReportPath": str(PUBLIC_REPORT_PATH),
        "comparisonScoresPath": str(PUBLIC_COMPARISON_PATH),
        "modelArtifactsPath": str(MODEL_DIR),
        "regions": 33,
        "comparisonScores": len(comparison["records"]),
        "rowsPerHazard": 33 * 11,
        "trainYears": [2015, TRAIN_END_YEAR],
        "testYears": [TEST_START_YEAR, 2025],
        "operational": False,
    }, ensure_ascii=False))
    return evaluation


if __name__ == "__main__":
    run()
