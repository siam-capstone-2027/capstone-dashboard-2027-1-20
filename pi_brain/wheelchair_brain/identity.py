"""Shared wheelchair system identity.

The same SYSTEM_ID is compiled or configured into Raspberry Pi, ESP32 and
Arduino Mega. Each board also has one unique component ID. These IDs are
identifiers, not secrets. Device passwords and tokens stay in private config.
"""

SYSTEM_ID = "WC-2027.1.20-001"
WHEELCHAIR_ID = SYSTEM_ID
PI_COMPONENT_ID = "PI-WC-2027.1.20-001"
ESP32_COMPONENT_ID = "ESP32-WC-2027.1.20-001"
MEGA_COMPONENT_ID = "MEGA-WC-2027.1.20-001"
COMPONENT_IDS = {
    "raspberry_pi": PI_COMPONENT_ID,
    "esp32": ESP32_COMPONENT_ID,
    "arduino_mega": MEGA_COMPONENT_ID,
}


def identity_headers(component_id: str = PI_COMPONENT_ID) -> dict[str, str]:
    return {
        "X-System-ID": SYSTEM_ID,
        "X-Device-ID": SYSTEM_ID,
        "X-Component-ID": component_id,
    }
