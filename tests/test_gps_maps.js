const fs = require('fs');
const assert = require('assert');
const Gps = require('../js/gps-maps.js');
const root = __dirname + '/..';
const html = fs.readFileSync(root + '/index.html', 'utf8');
const auth = fs.readFileSync(root + '/js/auth.js', 'utf8');
const now = Date.parse('2026-12-21T06:00:00Z');
const good = { lat: 23.8223, lon: 90.3654, speed_mps: 0.8, heading_deg: 90,
  accuracy_m: 4, fix: true, satellites: 9, timestamp: '2026-12-21T06:00:00Z', source: 'hardware' };
assert.strictEqual(Gps.validateGps(good, now).ok, true);
assert.strictEqual(Gps.validateGps({ ...good, lat: 91 }, now).error, 'gps_latitude_out_of_range');
assert.strictEqual(Gps.validateGps({ ...good, lon: 181 }, now).error, 'gps_longitude_out_of_range');
assert.strictEqual(Gps.validateGps({ ...good, lat: 0, lon: 0 }, now).error, 'gps_null_island_rejected');
assert.strictEqual(Gps.validateGps({ ...good, fix: false }, now).error, 'gps_no_fix');
assert.strictEqual(Gps.validateGps({ ...good, timestamp: null }, now).ok, false);
assert.strictEqual(Gps.validateGps({ gps: good }, now).point.lat, good.lat);
assert.ok(Gps.haversineM(good, { lat: good.lat + 0.001, lon: good.lon }) > 100);
assert.ok(Gps.googleEmbedUrl(good, {}).includes('maps.google.com/maps?q='));
assert.ok(Gps.googleEmbedUrl(good, { googleMapsApiKey: 'TESTKEY', maps: { defaultZoom: 17 } })
  .includes('google.com/maps/embed/v1/place?key=TESTKEY'));
assert.ok(Gps.googleOpenUrl(good).includes('google.com/maps/search/?api=1&query='));
const sim = Gps.simulatedPoint({ x: 114, y: 150, heading: 0 }, 'Moving forward', 'SYSTEM NORMAL');
assert.strictEqual(sim.simulated, true);
assert.ok(sim.lon > Gps.SIM_START.lon && sim.speed_mps > 0);
for (const id of ['mapsPanel', 'googleMapFrame', 'movementCanvas', 'gpsStatus', 'gpsCoords',
                  'authDeviceId', 'overviewGps']) {
  assert.ok(html.includes(`id="${id}"`), id);
}
assert.ok(html.includes('data-view-tab="maps"'));
assert.ok(html.includes('data-map-tab="google"') && html.includes('data-map-tab="movement"'));
assert.ok(html.includes('id="loginGate"'));assert.ok(!html.includes('Simulated role preview'));
assert.ok(html.includes('<h1 data-i18n="title">Smart Wheelchair</h1>'));
assert.ok(auth.includes('system_id: deviceId()'));
assert.ok(auth.includes('needsUsername'));
assert.strictEqual(Gps.safetyKind('EMERGENCY STOP'), 'emergency');
assert.strictEqual(Gps.safetyKind('OBSTACLE STOP'), 'obstacle');
assert.strictEqual(Gps.safetyKind('FALL-LIKE MOTION'), 'fall');
assert.strictEqual(Gps.safetyKind('ESP32 FALLBACK'), 'fallback');
assert.strictEqual(Gps.safetyKind('SYSTEM NORMAL'), 'normal');
assert.strictEqual(Gps.safetyKind('TEMP HIGH'), 'attention');
assert.strictEqual(Gps.clampZoom(100), 6);
assert.strictEqual(Gps.clampZoom(0.01), 0.5);
assert.strictEqual(Gps.clampZoom(2), 2);
for (const id of ['movementFollowBtn', 'movementFitBtn', 'movementClearBtn',
                  'movementZoomInBtn', 'movementZoomOutBtn', 'movementFreshness',
                  'movementSource', 'movementSourceBadge']) {
  assert.ok(html.includes(`id="${id}"`), id);
}
assert.ok(html.includes('Drag to pan. Pinch or use + and − to zoom.'));
assert.ok(html.includes('Safety event'));
const gpsJs = fs.readFileSync(root + '/js/gps-maps.js', 'utf8');
for (const feature of ['devicePixelRatio', 'recordSafetyEvent', 'pointerdown',
                       'ensureMovementAnimation', 'clampZoom', 'setFollowMovement']) {
  assert.ok(gpsJs.includes(feature), feature);
}
console.log('gps/maps/login tests passed');
