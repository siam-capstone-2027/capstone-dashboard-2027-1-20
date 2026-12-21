"""Stdlib ML inference for vitals screening and fall-like motion screening.

Models are nearest centroid classifiers stored as JSON. Output labels stay
inside the approved screening labels. Simulated training data stays labelled.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

VITALS_FEATURES = ["temperature_c", "heart_rate_bpm", "spo2_percent"]
FALL_FEATURES = ["tilt_deg", "shake"]
VITALS_LABELS = ("normal", "needs_attention")
FALL_LABELS = ("normal_movement", "fall_like")

DEFAULT_VITALS_MODEL: dict[str, Any] = {
    "model_type": "nearest_centroid",
    "task": "vitals_screening",
    "simulated_training_data": True,
    "feature_names": VITALS_FEATURES,
    "labels": list(VITALS_LABELS),
    "feature_mean": [36.6, 80.0, 96.5],
    "feature_scale": [0.7, 14.0, 3.0],
    "centroids": {
        "normal": [36.6, 78.0, 97.5],
        "needs_attention": [38.4, 112.0, 88.0],
    },
}

DEFAULT_FALL_MODEL: dict[str, Any] = {
    "model_type": "nearest_centroid",
    "task": "fall_like_motion_screening",
    "simulated_training_data": True,
    "feature_names": FALL_FEATURES,
    "labels": list(FALL_LABELS),
    "feature_mean": [10.0, 14.0],
    "feature_scale": [8.0, 10.0],
    "centroids": {
        "normal_movement": [5.0, 7.0],
        "fall_like": [27.0, 34.0],
    },
}


class CentroidModel:
    """Small stdlib classifier stored as JSON.

    Trained models use Gaussian naive Bayes parameters. Default fallback
    models use nearest centroid parameters. Both paths stay stdlib only.
    """

    def __init__(self, model_data: dict[str, Any]) -> None:
        self.data = model_data
        self.feature_names = list(model_data["feature_names"])
        self.labels = tuple(model_data["labels"])
        self.feature_mean = [float(value) for value in model_data["feature_mean"]]
        self.feature_scale = [float(value) or 1.0 for value in model_data["feature_scale"]]
        self.centroids = {
            label: [float(value) for value in values]
            for label, values in model_data["centroids"].items()
        }
        raw_variances = model_data.get("variances", {})
        self.variances = {
            label: [max(float(value), 1e-6) for value in values]
            for label, values in raw_variances.items()
        }

    @classmethod
    def from_file(cls, path: str | Path) -> "CentroidModel":
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        return cls(data)

    def _features(self, values: dict[str, Any]) -> list[float]:
        features: list[float] = []
        for index, name in enumerate(self.feature_names):
            try:
                features.append(float(values.get(name, self.feature_mean[index])))
            except (TypeError, ValueError):
                features.append(self.feature_mean[index])
        return features

    def _predict_gaussian(self, features: list[float]) -> dict[str, Any]:
        log_scores: dict[str, float] = {}
        for label, centroid in self.centroids.items():
            variances = self.variances.get(label, [1.0] * len(features))
            score = 0.0
            for index, value in enumerate(features):
                variance = variances[index]
                diff = value - centroid[index]
                score += -0.5 * (math.log(2.0 * math.pi * variance) + (diff * diff) / variance)
            log_scores[label] = score
        label = max(log_scores, key=log_scores.get)
        max_score = log_scores[label]
        weights = {key: math.exp(value - max_score) for key, value in log_scores.items()}
        confidence = weights[label] / sum(weights.values())
        return {
            "label": label,
            "confidence": round(confidence, 4),
            "log_scores": {key: round(value, 4) for key, value in log_scores.items()},
            "simulated_training_data": bool(self.data.get("simulated_training_data", True)),
        }

    def predict(self, values: dict[str, Any]) -> dict[str, Any]:
        features = self._features(values)
        if self.variances:
            return self._predict_gaussian(features)
        distances: dict[str, float] = {}
        for label, centroid in self.centroids.items():
            total = 0.0
            for index, value in enumerate(features):
                scale = self.feature_scale[index] or 1.0
                diff = (value - centroid[index]) / scale
                total += diff * diff
            distances[label] = math.sqrt(total)
        label = min(distances, key=distances.get)
        ordered = sorted(distances.values())
        margin = ordered[1] - ordered[0] if len(ordered) > 1 else ordered[0]
        confidence = 1.0 / (1.0 + math.exp(-margin))
        return {
            "label": label,
            "confidence": round(confidence, 4),
            "distances": {key: round(value, 4) for key, value in distances.items()},
            "simulated_training_data": bool(self.data.get("simulated_training_data", True)),
        }


class ScreeningModels:
    """Vitals model plus fall-like motion model with safe label limits."""

    def __init__(
        self,
        vitals_model: CentroidModel | None = None,
        fall_model: CentroidModel | None = None,
    ) -> None:
        self.vitals_model = vitals_model or CentroidModel(DEFAULT_VITALS_MODEL)
        self.fall_model = fall_model or CentroidModel(DEFAULT_FALL_MODEL)

    @classmethod
    def from_model_dir(cls, model_dir: str | Path | None) -> "ScreeningModels":
        if model_dir is None:
            return cls()
        directory = Path(model_dir)
        vitals_path = directory / "vitals_model.json"
        fall_path = directory / "fall_model.json"
        vitals = CentroidModel.from_file(vitals_path) if vitals_path.exists() else None
        fall = CentroidModel.from_file(fall_path) if fall_path.exists() else None
        return cls(vitals, fall)

    def predict_vitals(self, telemetry: dict[str, Any]) -> dict[str, Any]:
        result = self.vitals_model.predict(telemetry)
        if result["label"] not in VITALS_LABELS:
            result["label"] = "needs_attention"
        return result

    def predict_fall(self, telemetry: dict[str, Any]) -> dict[str, Any]:
        result = self.fall_model.predict(telemetry)
        if result["label"] not in FALL_LABELS:
            result["label"] = "fall_like"
        return result

    def predict_all(self, telemetry: dict[str, Any]) -> dict[str, Any]:
        return {
            "vitals": self.predict_vitals(telemetry),
            "fall_motion": self.predict_fall(telemetry),
        }
