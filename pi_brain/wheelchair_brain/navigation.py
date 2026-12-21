"""Navigation fusion for safe-space guidance.

Inputs are GPS position, compass heading, hall pulse distance and QR marker
correction. Dead reckoning bridges short GPS loss. Guidance stops when pose
confidence is too low.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

EARTH_RADIUS_M = 6371000.0


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def normalize_heading(deg: float) -> float:
    return deg % 360.0


def heading_error_deg(target_deg: float, current_deg: float) -> float:
    """Return signed smallest heading error in degrees."""
    return ((target_deg - current_deg + 540.0) % 360.0) - 180.0


def latlon_to_local_m(
    lat: float,
    lon: float,
    origin_lat: float,
    origin_lon: float,
) -> tuple[float, float]:
    """Convert latitude and longitude to local east and north metres."""
    lat_rad = math.radians(lat)
    origin_lat_rad = math.radians(origin_lat)
    x_m = math.radians(lon - origin_lon) * EARTH_RADIUS_M * math.cos(origin_lat_rad)
    y_m = (lat_rad - origin_lat_rad) * EARTH_RADIUS_M
    return x_m, y_m


@dataclass
class Pose:
    x_m: float = 0.0
    y_m: float = 0.0
    heading_deg: float = 0.0
    confidence: float = 0.0
    source: str = "uninitialized"
    total_distance_m: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        return {
            "x_m": round(self.x_m, 3),
            "y_m": round(self.y_m, 3),
            "heading_deg": round(normalize_heading(self.heading_deg), 2),
            "confidence": round(self.confidence, 3),
            "source": self.source,
            "total_distance_m": round(self.total_distance_m, 3),
        }


@dataclass(frozen=True)
class NavDecision:
    action: str
    linear_mps: float
    angular_radps: float
    reason: str
    distance_to_safe_m: float | None
    bearing_deg: float | None
    heading_error_deg: float | None
    confidence: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "action": self.action,
            "linear_mps": round(self.linear_mps, 4),
            "angular_radps": round(self.angular_radps, 4),
            "reason": self.reason,
            "distance_to_safe_m": None if self.distance_to_safe_m is None else round(self.distance_to_safe_m, 3),
            "bearing_deg": None if self.bearing_deg is None else round(self.bearing_deg, 2),
            "heading_error_deg": None if self.heading_error_deg is None else round(self.heading_error_deg, 2),
            "confidence": round(self.confidence, 3),
        }


class Navigator:
    """Fuse GPS, heading, hall distance and QR correction into one pose."""

    def __init__(self, config: dict[str, Any] | None = None) -> None:
        nav = (config or {}).get("navigation", {})
        self.origin_lat = nav.get("origin_lat")
        self.origin_lon = nav.get("origin_lon")
        self.safe_space = nav.get("safe_space", {})
        self.markers = nav.get("qr_markers", {})
        self.meters_per_pulse = float(nav.get("meters_per_pulse", 0.01))
        self.min_confidence = float(nav.get("min_confidence", 0.45))
        self.max_linear_mps = float(nav.get("max_linear_mps", 0.25))
        self.max_angular_radps = float(nav.get("max_angular_radps", 0.6))
        self.arrival_radius_m = float(self.safe_space.get("arrival_radius_m", 0.6))
        self.max_gps_hdop = float(nav.get("max_gps_hdop", 3.0))
        self.pose = Pose()
        self.last_hall_left: int | None = None
        self.last_hall_right: int | None = None
        self.initialized = False

    def _hall_distance_m(self, telemetry: dict[str, Any]) -> float:
        hall = telemetry.get("hall_pulses", {})
        if not isinstance(hall, dict):
            return 0.0
        try:
            left = int(hall.get("left", 0))
            right = int(hall.get("right", 0))
        except (TypeError, ValueError):
            return 0.0
        if self.last_hall_left is None or self.last_hall_right is None:
            self.last_hall_left = left
            self.last_hall_right = right
            return 0.0
        left_delta = left - self.last_hall_left
        right_delta = right - self.last_hall_right
        self.last_hall_left = left
        self.last_hall_right = right
        # Counter reset protection. A negative jump is treated as no travel.
        if left_delta < 0 or right_delta < 0:
            return 0.0
        average_pulses = (left_delta + right_delta) / 2.0
        return average_pulses * self.meters_per_pulse

    def _apply_dead_reckoning(self, distance_m: float) -> None:
        if distance_m <= 0:
            return
        heading_rad = math.radians(self.pose.heading_deg)
        self.pose.x_m += distance_m * math.sin(heading_rad)
        self.pose.y_m += distance_m * math.cos(heading_rad)
        self.pose.total_distance_m += distance_m
        # Confidence fades slowly while GPS correction is absent.
        self.pose.confidence = clamp(self.pose.confidence - distance_m * 0.03, 0.0, 1.0)
        if self.pose.source not in {"qr_marker", "gps"}:
            self.pose.source = "dead_reckoning"

    def _apply_gps(self, telemetry: dict[str, Any]) -> bool:
        gps = telemetry.get("gps", {})
        if not isinstance(gps, dict) or not gps.get("valid"):
            return False
        try:
            lat = float(gps["lat"])
            lon = float(gps["lon"])
            hdop = float(gps.get("hdop", 1.0))
        except (KeyError, TypeError, ValueError):
            return False
        if hdop > self.max_gps_hdop:
            return False
        if self.origin_lat is None or self.origin_lon is None:
            self.origin_lat = lat
            self.origin_lon = lon
        gps_x, gps_y = latlon_to_local_m(lat, lon, float(self.origin_lat), float(self.origin_lon))
        gps_confidence = clamp(1.0 - (hdop - 0.5) * 0.18, 0.55, 0.95)
        if not self.initialized:
            self.pose.x_m = gps_x
            self.pose.y_m = gps_y
            self.initialized = True
            alpha = 1.0
        else:
            # Better GPS quality receives more weight in the blend.
            alpha = clamp(gps_confidence * 0.65, 0.25, 0.75)
            self.pose.x_m = (1.0 - alpha) * self.pose.x_m + alpha * gps_x
            self.pose.y_m = (1.0 - alpha) * self.pose.y_m + alpha * gps_y
        self.pose.confidence = max(self.pose.confidence, gps_confidence)
        self.pose.source = "gps"
        return True

    def _apply_qr_marker(self, qr_marker: dict[str, Any] | None) -> bool:
        if not qr_marker:
            return False
        marker_id = str(qr_marker.get("id", ""))
        known = self.markers.get(marker_id, {}) if marker_id else {}
        try:
            x_m = float(qr_marker.get("x_m", known.get("x_m")))
            y_m = float(qr_marker.get("y_m", known.get("y_m")))
        except (TypeError, ValueError):
            return False
        self.pose.x_m = x_m
        self.pose.y_m = y_m
        heading = qr_marker.get("heading_deg", known.get("heading_deg"))
        if heading is not None:
            try:
                self.pose.heading_deg = normalize_heading(float(heading))
            except (TypeError, ValueError):
                pass
        self.pose.confidence = 0.98
        self.pose.source = "qr_marker"
        self.initialized = True
        return True

    def update(
        self,
        telemetry: dict[str, Any],
        qr_marker: dict[str, Any] | None = None,
    ) -> Pose:
        try:
            self.pose.heading_deg = normalize_heading(float(telemetry.get("heading_deg", self.pose.heading_deg)))
        except (TypeError, ValueError):
            pass

        distance_m = self._hall_distance_m(telemetry)
        if self.initialized:
            self._apply_dead_reckoning(distance_m)

        gps_applied = self._apply_gps(telemetry)
        qr_applied = self._apply_qr_marker(qr_marker)

        if not gps_applied and not qr_applied and self.initialized:
            # Small decay per telemetry step during GPS loss.
            self.pose.confidence = clamp(self.pose.confidence - 0.015, 0.0, 1.0)
            if distance_m > 0:
                self.pose.source = "dead_reckoning"
        return self.pose

    def safe_space_xy(self) -> tuple[float, float] | None:
        safe = self.safe_space
        if safe.get("x_m") is not None and safe.get("y_m") is not None:
            return float(safe["x_m"]), float(safe["y_m"])
        if safe.get("lat") is not None and safe.get("lon") is not None:
            if self.origin_lat is None or self.origin_lon is None:
                return None
            return latlon_to_local_m(
                float(safe["lat"]),
                float(safe["lon"]),
                float(self.origin_lat),
                float(self.origin_lon),
            )
        return None

    def guidance(self, movement_allowed: bool = True) -> NavDecision:
        target = self.safe_space_xy()
        if not movement_allowed:
            return NavDecision("stop", 0.0, 0.0, "safety_veto", None, None, None, self.pose.confidence)
        if target is None:
            return NavDecision("stop", 0.0, 0.0, "safe_space_not_configured", None, None, None, self.pose.confidence)
        if not self.initialized or self.pose.confidence < self.min_confidence:
            return NavDecision("stop", 0.0, 0.0, "low_position_confidence", None, None, None, self.pose.confidence)

        dx = target[0] - self.pose.x_m
        dy = target[1] - self.pose.y_m
        distance = math.hypot(dx, dy)
        bearing = normalize_heading(math.degrees(math.atan2(dx, dy)))
        error = heading_error_deg(bearing, self.pose.heading_deg)

        if distance <= self.arrival_radius_m:
            return NavDecision("arrived", 0.0, 0.0, "safe_space_reached", distance, bearing, error, self.pose.confidence)

        angular = clamp(math.radians(error) * 1.4, -self.max_angular_radps, self.max_angular_radps)
        abs_error = abs(error)
        if abs_error <= 20.0:
            linear = self.max_linear_mps
        elif abs_error <= 60.0:
            linear = self.max_linear_mps * 0.5
        else:
            linear = 0.0
        # Slow down near the safe space.
        if distance < 1.5:
            linear = min(linear, 0.12)
        return NavDecision("go", linear, angular, "go_to_safe_space", distance, bearing, error, self.pose.confidence)
