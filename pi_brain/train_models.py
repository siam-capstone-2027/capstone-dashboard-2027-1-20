#!/usr/bin/env python3
"""Generate simulated datasets and train stdlib screening models.

All generated rows are simulated. They are not real patient records.
Metrics use a held out simulated test split. Simulated accuracy is inflated
compared with real patient use. It is not patient proof.
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import random
import statistics
from pathlib import Path
from typing import Any

from wheelchair_brain.ml_models import FALL_FEATURES, VITALS_FEATURES, CentroidModel

SOURCE_LABEL = "simulated_clean_rebuild_v1"
LIMIT_NOTE = (
    "Accuracy is measured only on held out simulated test rows. "
    "Simulated accuracy is inflated compared with real patient use. "
    "It is not patient proof."
)


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def generate_vitals_rows(total_rows: int, rng: random.Random) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    half = total_rows // 2
    for index in range(total_rows):
        label = "normal" if index < half else "needs_attention"
        if label == "normal":
            temperature = clamp(rng.gauss(36.6, 0.35), 35.2, 37.8)
            heart_rate = clamp(rng.gauss(78, 9), 62, 98)
            spo2 = clamp(rng.gauss(97.5, 1.2), 93, 100)
        else:
            pattern = rng.choice(["fever", "low_spo2", "heart_rate", "low_temperature"])
            if pattern == "fever":
                temperature = clamp(rng.gauss(38.8, 0.45), 38.1, 40.2)
                heart_rate = clamp(rng.gauss(108, 10), 92, 132)
                spo2 = clamp(rng.gauss(95.5, 1.6), 91, 99)
            elif pattern == "low_spo2":
                temperature = clamp(rng.gauss(36.8, 0.5), 35.4, 38.0)
                heart_rate = clamp(rng.gauss(102, 12), 84, 130)
                spo2 = clamp(rng.gauss(87.5, 2.4), 80, 91.5)
            elif pattern == "heart_rate":
                temperature = clamp(rng.gauss(36.7, 0.45), 35.4, 37.9)
                if rng.random() < 0.5:
                    heart_rate = clamp(rng.gauss(50, 5), 40, 59)
                else:
                    heart_rate = clamp(rng.gauss(118, 11), 103, 142)
                spo2 = clamp(rng.gauss(96.5, 1.5), 92, 100)
            else:
                temperature = clamp(rng.gauss(34.4, 0.35), 33.5, 34.95)
                heart_rate = clamp(rng.gauss(64, 10), 48, 88)
                spo2 = clamp(rng.gauss(95.8, 1.8), 90, 100)
        rows.append(
            {
                "temperature_c": round(temperature, 2),
                "heart_rate_bpm": round(heart_rate, 1),
                "spo2_percent": round(spo2, 1),
                "label": label,
                "simulated": 1,
                "source": SOURCE_LABEL,
            }
        )
    rng.shuffle(rows)
    return rows


def generate_fall_rows(total_rows: int, rng: random.Random) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    half = total_rows // 2
    for index in range(total_rows):
        label = "normal_movement" if index < half else "fall_like"
        if label == "normal_movement":
            tilt = clamp(abs(rng.gauss(5, 3.2)), 0, 14.5)
            shake = clamp(abs(rng.gauss(7, 4.2)), 0, 19.5)
        else:
            if rng.random() < 0.18:
                # Borderline simulated rows keep the test honest.
                tilt = clamp(rng.gauss(15, 3.5), 9, 23)
                shake = clamp(rng.gauss(19, 5), 11, 30)
            else:
                tilt = clamp(rng.gauss(28, 6), 17, 45)
                shake = clamp(rng.gauss(35, 8), 21, 58)
        rows.append(
            {
                "tilt_deg": round(tilt, 2),
                "shake": round(shake, 2),
                "label": label,
                "simulated": 1,
                "source": SOURCE_LABEL,
            }
        )
    rng.shuffle(rows)
    return rows


def stratified_split(
    rows: list[dict[str, Any]],
    rng: random.Random,
    test_ratio: float = 0.2,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    by_label: dict[str, list[dict[str, Any]]] = {}
    for row in rows:
        by_label.setdefault(str(row["label"]), []).append(row)
    train: list[dict[str, Any]] = []
    test: list[dict[str, Any]] = []
    for label_rows in by_label.values():
        shuffled = list(label_rows)
        rng.shuffle(shuffled)
        test_count = max(1, int(round(len(shuffled) * test_ratio)))
        test.extend(shuffled[:test_count])
        train.extend(shuffled[test_count:])
    rng.shuffle(train)
    rng.shuffle(test)
    return train, test


def train_centroid_model(
    train_rows: list[dict[str, Any]],
    feature_names: list[str],
    labels: tuple[str, ...],
    task: str,
) -> dict[str, Any]:
    feature_mean: list[float] = []
    feature_scale: list[float] = []
    for name in feature_names:
        values = [float(row[name]) for row in train_rows]
        feature_mean.append(round(statistics.fmean(values), 6))
        scale = statistics.pstdev(values)
        feature_scale.append(round(scale if scale > 0 else 1.0, 6))
    centroids: dict[str, list[float]] = {}
    variances: dict[str, list[float]] = {}
    for label in labels:
        label_rows = [row for row in train_rows if row["label"] == label]
        centroids[label] = [
            round(statistics.fmean(float(row[name]) for row in label_rows), 6)
            for name in feature_names
        ]
        variances[label] = [
            round(max(statistics.pvariance([float(row[name]) for row in label_rows]), 1e-6), 6)
            for name in feature_names
        ]
    return {
        "model_type": "gaussian_naive_bayes",
        "task": task,
        "simulated_training_data": True,
        "source": SOURCE_LABEL,
        "feature_names": feature_names,
        "labels": list(labels),
        "feature_mean": feature_mean,
        "feature_scale": feature_scale,
        "centroids": centroids,
        "variances": variances,
        "limit_note": LIMIT_NOTE,
    }


def evaluate_model(
    model_data: dict[str, Any],
    test_rows: list[dict[str, Any]],
    labels: tuple[str, ...],
) -> dict[str, Any]:
    model = CentroidModel(model_data)
    confusion = {actual: {predicted: 0 for predicted in labels} for actual in labels}
    correct = 0
    for row in test_rows:
        predicted = model.predict(row)["label"]
        actual = str(row["label"])
        confusion[actual][predicted] += 1
        if predicted == actual:
            correct += 1
    total = len(test_rows)
    per_class: dict[str, Any] = {}
    for label in labels:
        true_positive = confusion[label][label]
        false_positive = sum(confusion[other][label] for other in labels if other != label)
        false_negative = sum(confusion[label][other] for other in labels if other != label)
        precision = true_positive / (true_positive + false_positive) if true_positive + false_positive else 0.0
        recall = true_positive / (true_positive + false_negative) if true_positive + false_negative else 0.0
        f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
        per_class[label] = {
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1": round(f1, 4),
            "support": sum(confusion[label].values()),
        }
    return {
        "accuracy": round(correct / total, 4) if total else 0.0,
        "correct": correct,
        "test_rows": total,
        "denominator": f"{correct} correct out of {total} held out simulated test rows",
        "confusion_matrix": confusion,
        "per_class": per_class,
        "simulated_test_data": True,
        "limit_note": LIMIT_NOTE,
    }


def write_csv(path: Path, rows: list[dict[str, Any]], fields: list[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def train_all(
    output_dir: Path,
    seed: int = 20261220,
    vitals_rows: int = 4000,
    fall_rows: int = 3000,
) -> dict[str, Any]:
    rng = random.Random(seed)
    data_dir = output_dir / "data"
    model_dir = output_dir / "models"

    vitals_data = generate_vitals_rows(vitals_rows, rng)
    fall_data = generate_fall_rows(fall_rows, rng)
    write_csv(
        data_dir / "simulated_vitals_dataset.csv",
        vitals_data,
        [*VITALS_FEATURES, "label", "simulated", "source"],
    )
    write_csv(
        data_dir / "simulated_fall_motion_dataset.csv",
        fall_data,
        [*FALL_FEATURES, "label", "simulated", "source"],
    )

    vitals_train, vitals_test = stratified_split(vitals_data, rng)
    fall_train, fall_test = stratified_split(fall_data, rng)

    vitals_model = train_centroid_model(
        vitals_train,
        VITALS_FEATURES,
        ("normal", "needs_attention"),
        "vitals_screening",
    )
    fall_model = train_centroid_model(
        fall_train,
        FALL_FEATURES,
        ("normal_movement", "fall_like"),
        "fall_like_motion_screening",
    )

    model_dir.mkdir(parents=True, exist_ok=True)
    (model_dir / "vitals_model.json").write_text(
        json.dumps(vitals_model, indent=2) + "\n",
        encoding="utf-8",
    )
    (model_dir / "fall_model.json").write_text(
        json.dumps(fall_model, indent=2) + "\n",
        encoding="utf-8",
    )

    metrics = {
        "simulated_data_only": True,
        "source": SOURCE_LABEL,
        "seed": seed,
        "limit_note": LIMIT_NOTE,
        "vitals": {
            "total_rows": len(vitals_data),
            "train_rows": len(vitals_train),
            **evaluate_model(vitals_model, vitals_test, ("normal", "needs_attention")),
        },
        "fall_motion": {
            "total_rows": len(fall_data),
            "train_rows": len(fall_train),
            **evaluate_model(fall_model, fall_test, ("normal_movement", "fall_like")),
        },
    }
    (model_dir / "metrics.json").write_text(
        json.dumps(metrics, indent=2) + "\n",
        encoding="utf-8",
    )
    return metrics


def main() -> int:
    parser = argparse.ArgumentParser(description="Train simulated screening models with stdlib only.")
    parser.add_argument("--output-dir", default=str(Path(__file__).resolve().parent))
    parser.add_argument("--seed", type=int, default=20261220)
    parser.add_argument("--vitals-rows", type=int, default=4000)
    parser.add_argument("--fall-rows", type=int, default=3000)
    args = parser.parse_args()

    metrics = train_all(
        Path(args.output_dir),
        seed=args.seed,
        vitals_rows=args.vitals_rows,
        fall_rows=args.fall_rows,
    )
    print("Simulated model training complete.")
    print(f"Vitals accuracy {metrics['vitals']['accuracy']:.4f} on {metrics['vitals']['denominator']}.")
    print(f"Fall motion accuracy {metrics['fall_motion']['accuracy']:.4f} on {metrics['fall_motion']['denominator']}.")
    print(LIMIT_NOTE)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
