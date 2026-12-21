#pragma once
// ESP32 STOP-only fallback identity. It must never move or steer the chair.
#define SYSTEM_ID "WC-2027.1.20-001"
#define COMPONENT_ID "ESP32-WC-2027.1.20-001"
#define BACKEND_URL "http://nova-pi.local:8000"
#define LIVE_LINK_URL "ws://nova-pi.local:8765"
// Provision the device token separately. Never commit a real token.
