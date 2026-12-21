/* GPS + Google Maps + wheelchair movement view.
   Live Link telemetry is the low-latency path. The Google iframe is
   throttled so map reloads never block vitals or safety updates.
   No fix is invented: hardware mode shows no position until a valid
   GPS packet arrives. Simulation uses a clearly labelled route. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.NovaGps = api;
  if (root && root.document) api.initBrowser();
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  var SIM_START = { lat: 23.8223, lon: 90.3654 }; // Dhaka area, simulated only

  function num(v) { var n = Number(v); return Number.isFinite(n) ? n : null; }
  function validateGps(raw, nowMs) {
    if (!raw || typeof raw !== 'object') return { ok: false, error: 'gps_missing' };
    var g = raw.gps && typeof raw.gps === 'object' ? raw.gps : raw;
    var lat = num(g.lat != null ? g.lat : g.latitude);
    var lon = num(g.lon != null ? g.lon : (g.lng != null ? g.lng : g.longitude));
    if (lat === null || lon === null) return { ok: false, error: 'gps_coordinates_missing' };
    if (lat < -90 || lat > 90) return { ok: false, error: 'gps_latitude_out_of_range' };
    if (lon < -180 || lon > 180) return { ok: false, error: 'gps_longitude_out_of_range' };
    if (lat === 0 && lon === 0) return { ok: false, error: 'gps_null_island_rejected' };
    var fix = g.fix == null ? true : !(g.fix === false || g.fix === 0 || /^(0|false|no|none)$/i.test(String(g.fix)));
    if (!fix) return { ok: false, error: 'gps_no_fix' };
    var speed = num(g.speed_mps != null ? g.speed_mps : g.speed);
    if (speed !== null && (speed < 0 || speed > 30)) return { ok: false, error: 'gps_speed_out_of_range' };
    var heading = num(g.heading_deg != null ? g.heading_deg : g.heading);
    if (heading !== null && (heading < 0 || heading >= 360)) return { ok: false, error: 'gps_heading_out_of_range' };
    var accuracy = num(g.accuracy_m != null ? g.accuracy_m : g.accuracy);
    if (accuracy !== null && (accuracy <= 0 || accuracy > 1000)) return { ok: false, error: 'gps_accuracy_out_of_range' };
    var satellites = g.satellites == null ? null : Number(g.satellites);
    if (satellites !== null && (!Number.isInteger(satellites) || satellites < 0 || satellites > 64)) {
      return { ok: false, error: 'gps_satellites_invalid' };
    }
    var stampRaw = g.timestamp != null ? g.timestamp : (g.recorded_at != null ? g.recorded_at : g.time);
    var stamp = typeof stampRaw === 'number' ? (stampRaw > 1e12 ? stampRaw : stampRaw * 1000) : Date.parse(stampRaw);
    if (!Number.isFinite(stamp)) return { ok: false, error: 'gps_timestamp_missing_or_invalid' };
    var now = nowMs || Date.now();
    if (stamp - now > 300000) return { ok: false, error: 'gps_timestamp_in_future' };
    var source = String(g.source || raw.source || 'hardware').toLowerCase();
    return { ok: true, point: {
      lat: lat, lon: lon, speed_mps: speed, heading_deg: heading,
      accuracy_m: accuracy, fix: true, satellites: satellites,
      timestamp: new Date(stamp).toISOString(), age_seconds: Math.max(0, (now - stamp) / 1000),
      stale: now - stamp > 30000, source: source,
      simulated: /simulation|proteus/.test(source)
    } };
  }
  function haversineM(a, b) {
    var rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    var h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }
  function googleEmbedUrl(point, config) {
    config = config || {};
    var zoom = (config.maps && config.maps.defaultZoom) || 17;
    var q = point.lat.toFixed(6) + ',' + point.lon.toFixed(6);
    if (config.googleMapsApiKey) {
      return 'https://www.google.com/maps/embed/v1/place?key=' + encodeURIComponent(config.googleMapsApiKey) +
        '&q=' + encodeURIComponent(q) + '&zoom=' + zoom;
    }
    // Keyless fallback: standard Google Maps embed, no API key needed.
    return 'https://maps.google.com/maps?q=' + encodeURIComponent(q) + '&t=&z=' + zoom + '&ie=UTF8&iwloc=&output=embed';
  }
  function googleOpenUrl(point) {
    return 'https://www.google.com/maps/search/?api=1&query=' +
      encodeURIComponent(point.lat.toFixed(6) + ',' + point.lon.toFixed(6));
  }
  function simulatedPoint(chair, motion, decision) {
    // 1 simulation pixel = 0.5 m on the labelled simulated route.
    var eastM = (chair.x - 90) * 0.5, northM = (150 - chair.y) * 0.5;
    var moving = /^Moving|^Turning/.test(motion || '');
    var blocked = decision && decision !== 'SYSTEM NORMAL';
    return {
      lat: SIM_START.lat + northM / 111320,
      lon: SIM_START.lon + eastM / (111320 * Math.cos(SIM_START.lat * Math.PI / 180)),
      speed_mps: moving && !blocked ? 0.8 : 0,
      heading_deg: ((chair.heading % 360) + 360) % 360,
      accuracy_m: 3, fix: true, satellites: 9,
      timestamp: new Date().toISOString(), source: 'simulation', simulated: true
    };
  }

  /* ---------------- browser ---------------- */
  var state = { point: null, trail: [], events: [], decision: 'SYSTEM NORMAL', motion: 'Stationary',
                obstacle: false, view: 'google', lastEmbedAt: 0, lastEmbedPoint: null, raf: 0, follow: true,
                followMovement: true, zoom: 1, pan: { x: 0, y: 0 }, display: null, anim: 0,
                viewport: null, feedbackUntil: 0, mapTimer: 0, mapLoaded: false };
  function el(id) { return root.document.getElementById(id); }
  function config() { return root.NovaConfig ? root.NovaConfig.get() : {}; }
  function bn() { return root.dashboardContext && root.dashboardContext.lang === 'bn'; }
  function routeDistanceM() {
    var total = 0;
    for (var i = 1; i < state.trail.length; i++) total += haversineM(state.trail[i - 1], state.trail[i]);
    return total;
  }
  function distanceText(m) {
    if (!state.trail.length) return '—';
    return m >= 1000 ? (m / 1000).toFixed(2) + ' km' : m.toFixed(0) + ' m';
  }
  function setText(id, value) { var n = el(id); if (n) n.textContent = value; }

  function accept(raw, forceSimulated) {
    var checked = validateGps(raw);
    if (!checked.ok) { renderStatus(checked.error); return false; }
    var point = checked.point;
    if (forceSimulated) point.simulated = true;
    var last = state.trail[state.trail.length - 1];
    state.point = point;
    if (!last || haversineM(last, point) >= 0.5) {
      state.trail.push(point);
      if (state.trail.length > 500) state.trail.shift();
    } else if (last) {
      state.trail[state.trail.length - 1] = point;
    }
    recordSafetyEvent();
    scheduleRender();
    return true;
  }
  function scheduleRender() {
    if (state.raf) return;
    state.raf = root.requestAnimationFrame(function () {
      state.raf = 0; if ((root.location.hash || '').includes('movement')) setMapView('movement');
      renderStatus(); drawMovement(); maybeEmbed();
    });
  }
  function fmt(v, digits, unit) { return v == null ? '—' : Number(v).toFixed(digits) + (unit || ''); }
  function renderStatus(error) {
    var p = state.point;
    var status = el('gpsStatus'); if (!status) return;
    if (!p) {
      status.textContent = 'No GPS fix received yet.';
      el('gpsDetail').textContent = error
        ? 'Last GPS packet rejected: ' + error.replace(/_/g, ' ') + '.'
        : 'Hardware GPS appears here only after a valid fix packet. Nothing is guessed.';
      ['gpsCoords','gpsSpeed','gpsHeading','gpsAccuracy','gpsSatellites','gpsUpdated'].forEach(function (id) { el(id).textContent = '—'; });
      el('gpsOpenMaps').hidden = true;
      if (el('overviewGps')) el('overviewGps').textContent = 'No GPS fix received yet.';
      setText('mapOverlayTitle', 'Live position');
      setText('mapOverlayDetail', 'No GPS fix received yet.');
      setText('movementOverlayDetail', 'No GPS fix received yet.');
      setText('mapRouteDistance', '—'); setText('movementRouteDistance', '—');
      setText('mapRoutePoints', '0'); setText('mapFreshness', '—'); setText('mapSource', '—');
      setText('movementSafety', state.decision); setText('movementSpeed', '—'); setText('movementHeading', '—');
      setText('movementFreshness', '—'); setText('movementSource', '—');
      setText('movementSourceBadge', 'Waiting for position');
      if (el('googleMapEmpty')) el('googleMapEmpty').hidden = false;
      if (el('googleMapFrame')) el('googleMapFrame').hidden = true;
      if (el('mapLoading')) el('mapLoading').hidden = true;
      if (el('mapError')) el('mapError').hidden = true;
      return;
    }
    var age = Math.max(0, (Date.now() - Date.parse(p.timestamp)) / 1000);
    var staleAfter = (config().gps && config().gps.staleAfterSeconds) || 30;
    var stale = age > staleAfter;
    status.textContent = (p.simulated ? 'Simulated GPS route' : 'GPS fix received') + (stale ? ' · Stale' : ' · Live');
    status.className = 'gps-status ' + (stale ? 'stale' : 'live');
    el('gpsDetail').textContent = p.simulated
      ? 'Simulated position for testing. Not the real wheelchair location.'
      : 'Position from the wheelchair GPS through backend / Live Link.';
    el('gpsCoords').textContent = p.lat.toFixed(6) + ', ' + p.lon.toFixed(6);
    el('gpsSpeed').textContent = fmt(p.speed_mps == null ? null : p.speed_mps * 3.6, 1, ' km/h');
    el('gpsHeading').textContent = fmt(p.heading_deg, 0, '°');
    el('gpsAccuracy').textContent = p.accuracy_m == null ? '—' : '±' + fmt(p.accuracy_m, 0, ' m');
    el('gpsSatellites').textContent = p.satellites == null ? '—' : String(p.satellites);
    el('gpsUpdated').textContent = new Date(p.timestamp).toLocaleTimeString() + ' (' + (age < 1.5 ? 'just now' : age.toFixed(0) + ' seconds ago') + ')';
    if (el('overviewGps')) el('overviewGps').textContent =
      (p.simulated ? 'Simulated route · ' : 'GPS · ') + p.lat.toFixed(5) + ', ' + p.lon.toFixed(5) +
      (p.speed_mps == null ? '' : ' · ' + (p.speed_mps * 3.6).toFixed(1) + ' km/h') + (stale ? ' · Stale' : '');
    var open = el('gpsOpenMaps');
    open.href = googleOpenUrl(p); open.hidden = false;
    var detail = p.lat.toFixed(6) + ', ' + p.lon.toFixed(6) +
      (p.speed_mps == null ? '' : ' · ' + (p.speed_mps * 3.6).toFixed(1) + ' km/h') +
      (p.heading_deg == null ? '' : ' · ' + p.heading_deg.toFixed(0) + '°') +
      (stale ? ' · Stale' : ' · Live');
    setText('mapOverlayTitle', p.simulated ? 'Simulated route' : 'Live position');
    setText('mapOverlayDetail', detail);
    if (Date.now() > state.feedbackUntil) {
      setText('movementOverlayDetail', state.motion + ' · ' + detail);
    }
    setText('mapRouteDistance', distanceText(routeDistanceM()));
    setText('movementRouteDistance', distanceText(routeDistanceM()));
    setText('mapRoutePoints', String(state.trail.length));
    setText('mapFreshness', age < 1.5 ? 'just now' : age.toFixed(0) + ' seconds ago');
    setText('mapSource', p.simulated ? 'Simulated route' : 'Hardware GPS');
    setText('movementSafety', state.decision);
    setText('movementSpeed', fmt(p.speed_mps == null ? null : p.speed_mps * 3.6, 1, ' km/h'));
    setText('movementHeading', fmt(p.heading_deg, 0, '°'));
    setText('movementFreshness', age < 1.5 ? 'just now' : age.toFixed(0) + ' seconds ago');
    setText('movementSource', p.simulated ? 'Simulated route' : 'Hardware GPS');
    setText('movementSourceBadge', p.simulated ? 'Simulated position' : 'Hardware position');
  }
  function maybeEmbed(force) {
    var frame = el('googleMapFrame'); if (!frame || !state.point) return;
    if (state.view !== 'google') return;
    var cfg = config(), maps = cfg.maps || {};
    var now = Date.now();
    var moved = state.lastEmbedPoint ? haversineM(state.lastEmbedPoint, state.point) : Infinity;
    if (!force && now - state.lastEmbedAt < (maps.embedMinIntervalMs || 4000) && moved < (maps.embedMinMoveM || 15)) return;
    if (!force && !state.follow) return;
    if (!force && state.lastEmbedPoint && moved < 2) return;
    state.lastEmbedAt = now; state.lastEmbedPoint = state.point; state.mapLoaded = false;
    if (el('mapLoading')) el('mapLoading').hidden = false;
    if (el('mapError')) el('mapError').hidden = true;
    clearTimeout(state.mapTimer);
    state.mapTimer = setTimeout(function () {
      if (!state.mapLoaded && el('mapLoading')) el('mapLoading').hidden = true;
      if (!state.mapLoaded && el('mapError')) el('mapError').hidden = false;
    }, 12000);
    frame.src = googleEmbedUrl(state.point, cfg);
    el('googleMapEmpty').hidden = true; frame.hidden = false;
  }
  function safetyKind(decision) {
    var d = String(decision || '').toUpperCase();
    if (d.indexOf('EMERGENCY') > -1) return 'emergency';
    if (d.indexOf('FALLBACK') > -1) return 'fallback';
    if (d.indexOf('FALL') > -1) return 'fall';
    if (d.indexOf('OBSTACLE') > -1) return 'obstacle';
    if (d === 'SYSTEM NORMAL') return 'normal';
    return 'attention';
  }
  function clampZoom(z) { return Math.max(0.5, Math.min(6, Number(z) || 1)); }
  function recordSafetyEvent() {
    var kind = safetyKind(state.decision);
    if (!state.point || kind === 'normal' || kind === 'attention') return;
    var last = state.events[state.events.length - 1];
    if (last && last.kind === kind && haversineM(last, state.point) < 3) return;
    state.events.push({ kind: kind, lat: state.point.lat, lon: state.point.lon,
                        timestamp: state.point.timestamp });
    if (state.events.length > 24) state.events.shift();
  }
  function movementFeedback(message) {
    state.feedbackUntil = Date.now() + 2400;
    setText('movementOverlayDetail', message);
  }
  function setFollowMovement(on, feedback) {
    state.followMovement = !!on;
    var btn = el('movementFollowBtn');
    if (btn) {
      btn.setAttribute('aria-pressed', state.followMovement ? 'true' : 'false');
      btn.classList.toggle('active', state.followMovement);
    }
    if (feedback) movementFeedback(state.followMovement
      ? 'Following wheelchair' : 'Follow paused. Dragging moved the view.');
  }
  function reducedMotion() {
    return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  function snapDisplay() {
    if (!state.point) { state.display = null; return; }
    state.display = { lat: state.point.lat, lon: state.point.lon,
                      heading: state.point.heading_deg || 0 };
  }
  function stepDisplay(dtMs) {
    if (!state.point) return;
    if (!state.display || reducedMotion()) { snapDisplay(); return; }
    var k = 1 - Math.exp(-Math.max(1, dtMs) / 150);
    state.display.lat += (state.point.lat - state.display.lat) * k;
    state.display.lon += (state.point.lon - state.display.lon) * k;
    var target = state.point.heading_deg == null ? state.display.heading : state.point.heading_deg;
    var diff = ((target - state.display.heading + 540) % 360) - 180;
    state.display.heading = (state.display.heading + diff * k + 360) % 360;
  }
  function ensureMovementAnimation() {
    if (state.anim || reducedMotion() || state.view !== 'movement') return;
    var last = performance.now();
    var tick = function (now) {
      state.anim = 0;
      if (state.view !== 'movement' || root.document.hidden) return;
      stepDisplay(now - last); last = now;
      drawMovement(now);
      state.anim = root.requestAnimationFrame(tick);
    };
    state.anim = root.requestAnimationFrame(tick);
  }
  function zoomMovement(factor) {
    state.zoom = clampZoom(state.zoom * factor);
    movementFeedback('Zoom ' + Math.round(state.zoom * 100) + '%');
    drawMovement();
  }
  function fitMovement() {
    state.zoom = 1; state.pan = { x: 0, y: 0 };
    setFollowMovement(false);
    movementFeedback(state.trail.length ? 'Trail fitted to view' : 'No GPS fix received yet.');
    drawMovement();
  }
  function drawMovement(nowMs) {
    var canvas = el('movementCanvas'); if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;
    var w = rect.width, h = rect.height;
    var dpr = Math.min(root.devicePixelRatio || 1, 2.5);
    var bw = Math.round(w * dpr), bh = Math.round(h * dpr);
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var styles = getComputedStyle(root.document.body);
    var v = function (name) { return styles.getPropertyValue(name).trim(); };
    var ink = v('--text'), muted = v('--muted'), line = v('--line'),
        accent = v('--accent'), accentSoft = v('--accent-soft'),
        surface = v('--surface'), surface2 = v('--surface-2'),
        canvasBg = v('--canvas-bg'), champagne = v('--highlight'),
        success = v('--success'), warn = v('--warn'), danger = v('--danger'),
        shadowInk = v('--shadow-ink');
    var shadow = function (pct) { return 'color-mix(in srgb, ' + shadowInk + ' ' + pct + '%, transparent)'; };
    var font = styles.fontFamily || 'system-ui, sans-serif';
    var loc = function (x) { return root.NovaI18n ? root.NovaI18n.localize(x) : x; };
    var kind = safetyKind(state.decision);
    var safetyColor = kind === 'emergency' || kind === 'fall' ? danger
      : kind === 'obstacle' || kind === 'fallback' || kind === 'attention' ? warn : success;
    if (!state.display && state.point) snapDisplay();
    if (reducedMotion()) snapDisplay();

    /* Projection: local metres around the trail start. */
    var ref = state.trail[0] || state.point || SIM_START;
    var cosRef = Math.cos(ref.lat * Math.PI / 180);
    function project(p) {
      return { x: (p.lon - ref.lon) * 111320 * cosRef, y: (p.lat - ref.lat) * 111320 };
    }
    var trailM = state.trail.map(project);
    var eventM = state.events.map(function (e) { var m = project(e); m.kind = e.kind; return m; });
    var displayM = state.display ? project(state.display) : null;

    var padL = 46, padR = 78, padT = 96, padB = 52;
    var viewCx = (padL + (w - padR)) / 2, viewCy = (padT + (h - padB)) / 2;
    var bounds = null;
    trailM.concat(eventM).forEach(function (m) {
      if (!bounds) bounds = { minX: m.x, maxX: m.x, minY: m.y, maxY: m.y };
      bounds.minX = Math.min(bounds.minX, m.x); bounds.maxX = Math.max(bounds.maxX, m.x);
      bounds.minY = Math.min(bounds.minY, m.y); bounds.maxY = Math.max(bounds.maxY, m.y);
    });
    var scale, centre;
    if (bounds) {
      var acc = state.point && state.point.accuracy_m ? state.point.accuracy_m : 0;
      var spanX = Math.max(38, bounds.maxX - bounds.minX + acc * 1.4 + 12);
      var spanY = Math.max(30, bounds.maxY - bounds.minY + acc * 1.4 + 12);
      var fitScale = Math.min((w - padL - padR) / spanX, (h - padT - padB) / spanY);
      var followScale = Math.min((w - padL - padR) / 80, fitScale * 1.55);
      scale = (state.followMovement ? Math.max(fitScale, followScale) : fitScale) * state.zoom;
      centre = state.followMovement && displayM
        ? { x: displayM.x, y: displayM.y }
        : { x: (bounds.minX + bounds.maxX) / 2 + state.pan.x,
            y: (bounds.minY + bounds.maxY) / 2 + state.pan.y };
    } else {
      scale = Math.min(w, h) / 46 * state.zoom;
      centre = { x: state.pan.x, y: state.pan.y };
    }
    state.viewport = { scale: scale, cx: centre.x, cy: centre.y, w: w, h: h };
    function xy(m) { return [viewCx + (m.x - centre.x) * scale, viewCy - (m.y - centre.y) * scale]; }

    /* Stage */
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, surface2); bg.addColorStop(1, canvasBg);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    if (displayM) {
      var glowXY = xy(displayM);
      var glow = ctx.createRadialGradient(glowXY[0], glowXY[1], 0, glowXY[0], glowXY[1], Math.min(w, h) * 0.28);
      glow.addColorStop(0, accentSoft); glow.addColorStop(1, 'transparent');
      ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h); ctx.restore();
    }
    /* Metre grid, aligned to world coordinates. */
    var gridChoices = [1, 2, 5, 10, 20, 50, 100, 200];
    var gridM = gridChoices[gridChoices.length - 1];
    for (var gi = 0; gi < gridChoices.length; gi++) {
      if (gridChoices[gi] * scale >= 52) { gridM = gridChoices[gi]; break; }
    }
    var worldLeft = centre.x - viewCx / scale, worldRight = centre.x + (w - viewCx) / scale;
    var worldBottom = centre.y - (h - viewCy) / scale, worldTop = centre.y + viewCy / scale;
    ctx.lineWidth = 1;
    for (var gx = Math.ceil(worldLeft / gridM) * gridM; gx <= worldRight; gx += gridM) {
      var sx = viewCx + (gx - centre.x) * scale;
      ctx.strokeStyle = line; ctx.globalAlpha = Math.round(gx / gridM) % 5 === 0 ? 0.85 : 0.45;
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, h); ctx.stroke();
    }
    for (var gy = Math.ceil(worldBottom / gridM) * gridM; gy <= worldTop; gy += gridM) {
      var sy = viewCy - (gy - centre.y) * scale;
      ctx.strokeStyle = line; ctx.globalAlpha = Math.round(gy / gridM) % 5 === 0 ? 0.85 : 0.45;
      ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(w, sy); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    function pill(x, y, text, strong) {
      ctx.font = (strong ? '700 ' : '650 ') + '11px ' + font;
      var tw = ctx.measureText(text).width, pw = tw + 18, ph = 23;
      var px = Math.max(8, Math.min(w - pw - 8, x - pw / 2));
      var py = Math.max(8, Math.min(h - ph - 8, y - ph / 2));
      ctx.save();
      ctx.shadowColor = shadow(14); ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
      ctx.globalAlpha = 0.96; ctx.fillStyle = surface;
      ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 999); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = line; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 999); ctx.stroke();
      ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, px + pw / 2, py + ph / 2 + 0.5);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      return { x: px, y: py, w: pw, h: ph };
    }
    function compass() {
      var cx = w - 36, cy = 156, r = 24;
      ctx.save();
      ctx.shadowColor = shadow(13); ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
      ctx.globalAlpha = 0.96; ctx.fillStyle = surface;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = line; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = champagne;
      ctx.beginPath(); ctx.moveTo(cx, cy - 17); ctx.lineTo(cx + 5, cy + 2); ctx.lineTo(cx - 5, cy + 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = muted;
      ctx.beginPath(); ctx.moveTo(cx, cy + 15); ctx.lineTo(cx + 4, cy + 2); ctx.lineTo(cx - 4, cy + 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = ink; ctx.font = '800 10px ' + font; ctx.textAlign = 'center';
      ctx.fillText(loc('N'), cx, cy - 30);
      ctx.textAlign = 'left';
    }
    function scaleBar() {
      var choices = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500];
      var barM = choices[0];
      choices.forEach(function (m) {
        if (Math.abs(m * scale - 104) < Math.abs(barM * scale - 104)) barM = m;
      });
      var barW = Math.max(34, Math.min(180, barM * scale));
      var x = 14, y = h - 30;
      ctx.save();
      ctx.globalAlpha = 0.94; ctx.fillStyle = surface;
      ctx.beginPath(); ctx.roundRect(x - 6, y - 20, barW + 52, 34, 10); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = line; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(x - 6, y - 20, barW + 52, 34, 10); ctx.stroke();
      ctx.fillStyle = ink; ctx.fillRect(x, y, barW / 2, 4);
      ctx.fillStyle = muted; ctx.fillRect(x + barW / 2, y, barW / 2, 4);
      ctx.fillStyle = ink; ctx.font = '700 11px ' + font;
      ctx.fillText(loc(barM + ' m'), x + barW + 7, y + 4);
      ctx.fillStyle = muted; ctx.font = '600 9.5px ' + font;
      ctx.fillText(loc(gridM + ' m grid'), x, y - 7);
    }

    if (!trailM.length || !displayM) {
      var ex = w / 2, ey = h / 2 + 18;
      ctx.save();
      ctx.strokeStyle = accent; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 7]);
      ctx.beginPath(); ctx.arc(ex, ey - 34, 34, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.9; ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(ex, ey - 34, 5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = ink; ctx.font = '700 15px ' + font; ctx.textAlign = 'center';
      ctx.fillText(loc('No position yet. The route will appear here.'), ex, ey + 22);
      ctx.fillStyle = muted; ctx.font = '600 12px ' + font;
      ctx.fillText(loc('Waiting for a valid GPS fix…'), ex, ey + 44);
      ctx.textAlign = 'left';
      compass(); scaleBar();
      return;
    }

    var screenPts = trailM.map(xy);
    var curXY = xy(displayM);
    var headingDeg = state.display.heading || 0;
    var headingRad = headingDeg * Math.PI / 180;

    /* Accuracy area */
    if (state.point.accuracy_m) {
      var accR = Math.max(15, Math.min(Math.min(w, h) * 0.46, state.point.accuracy_m * scale));
      ctx.save();
      ctx.globalAlpha = 0.10; ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(curXY[0], curXY[1], accR, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.65; ctx.strokeStyle = accent; ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 6]);
      ctx.beginPath(); ctx.arc(curXY[0], curXY[1], accR, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    /* Heading cone */
    var dirAngle = headingRad - Math.PI / 2;
    var cone = ctx.createRadialGradient(curXY[0], curXY[1], 8, curXY[0], curXY[1], 82);
    cone.addColorStop(0, 'color-mix(in srgb, ' + accent + ' 20%, transparent)');
    cone.addColorStop(1, 'color-mix(in srgb, ' + accent + ' 0%, transparent)');
    ctx.save(); ctx.fillStyle = cone;
    ctx.beginPath(); ctx.moveTo(curXY[0], curXY[1]);
    ctx.arc(curXY[0], curXY[1], 82, dirAngle - 0.42, dirAngle + 0.42);
    ctx.closePath(); ctx.fill(); ctx.restore();

    /* Route: casing, fading segments, direction chevrons. */
    if (screenPts.length > 1) {
      ctx.save();
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.globalAlpha = 0.92; ctx.strokeStyle = surface; ctx.lineWidth = 10;
      ctx.beginPath();
      screenPts.forEach(function (q, i) { if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); });
      ctx.stroke();
      var routeGrad = ctx.createLinearGradient(
        screenPts[0][0], screenPts[0][1], curXY[0], curXY[1]);
      routeGrad.addColorStop(0, 'color-mix(in srgb, ' + accent + ' 30%, transparent)');
      routeGrad.addColorStop(0.55, 'color-mix(in srgb, ' + accent + ' 68%, transparent)');
      routeGrad.addColorStop(1, accent);
      ctx.strokeStyle = routeGrad; ctx.lineWidth = 5.2;
      ctx.beginPath();
      screenPts.forEach(function (q, i) { if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); });
      ctx.stroke();
      ctx.globalAlpha = 1;
      var travelled = 0, nextChevron = 78;
      for (var ci = 1; ci < screenPts.length; ci++) {
        var a = screenPts[ci - 1], b = screenPts[ci];
        var segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
        while (segLen > 0 && travelled + segLen >= nextChevron) {
          var t = (nextChevron - travelled) / segLen;
          var px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t;
          var ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
          if (Math.hypot(px - curXY[0], py - curXY[1]) > 42) {
            ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
            ctx.strokeStyle = surface; ctx.lineWidth = 5.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            ctx.beginPath(); ctx.moveTo(-4, -6); ctx.lineTo(4, 0); ctx.lineTo(-4, 6); ctx.stroke();
            ctx.strokeStyle = accent; ctx.lineWidth = 2.6;
            ctx.beginPath(); ctx.moveTo(-4, -6); ctx.lineTo(4, 0); ctx.lineTo(-4, 6); ctx.stroke();
            ctx.restore();
          }
          nextChevron += Math.max(84, w / 9);
        }
        travelled += segLen;
      }
      ctx.restore();
    }

    /* Safety event markers */
    var eventLabels = { obstacle: 'Obstacle event', emergency: 'Emergency stop event',
                        fall: 'Fall-like event', fallback: 'Fallback event' };
    var labelledAt = [];
    var latestEventNearCurrent = false;
    eventM.forEach(function (m, idx) {
      var q = xy(m);
      var nearCur = Math.hypot(q[0] - curXY[0], q[1] - curXY[1]) < 54;
      if (nearCur) {
        if (idx === eventM.length - 1) latestEventNearCurrent = true;
        var off = [q[0] - 50, q[1] - 8];
        ctx.save();
        ctx.strokeStyle = warn; ctx.globalAlpha = 0.75; ctx.lineWidth = 1.6;
        ctx.setLineDash([3, 4]);
        ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(off[0], off[1]); ctx.stroke();
        ctx.restore();
        q = off;
      }
      var color = m.kind === 'emergency' || m.kind === 'fall' ? danger : warn;
      ctx.save();
      ctx.shadowColor = shadow(18); ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
      ctx.fillStyle = surface; ctx.strokeStyle = color; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(q[0], q[1], 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = color; ctx.font = '900 14px ' + font;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(m.kind === 'fall' ? '↘' : '!', q[0], q[1] + 0.5);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      var nearCurrent = nearCur;
      var nearLabel = labelledAt.some(function (p) { return Math.hypot(p[0] - q[0], p[1] - q[1]) < 92; });
      if ((idx === eventM.length - 1 || state.zoom > 1.35) && !nearLabel) {
        pill(q[0], Math.max(128, q[1] - 30), loc(eventLabels[m.kind] || 'Safety event'));
        labelledAt.push(q);
      }
    });

    /* Start */
    var startXY = screenPts[0];
    ctx.save();
    ctx.shadowColor = shadow(16); ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
    ctx.fillStyle = surface; ctx.strokeStyle = champagne; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(startXY[0], startXY[1], 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = champagne;
    ctx.beginPath(); ctx.arc(startXY[0], startXY[1], 3.2, 0, Math.PI * 2); ctx.fill();
    if (startXY[0] > 34 && startXY[0] < w - 34 && startXY[1] > 104 &&
        Math.hypot(startXY[0] - curXY[0], startXY[1] - curXY[1]) > 58) {
      pill(startXY[0], startXY[1] - 26, loc('START'), true);
    }

    /* Pulse and safety ring */
    var now = nowMs || performance.now();
    if (!reducedMotion()) {
      var phase = (now % 1800) / 1800;
      ctx.save();
      ctx.globalAlpha = 0.34 * (1 - phase);
      ctx.strokeStyle = safetyColor; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(curXY[0], curXY[1], 27 + phase * 24, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.strokeStyle = safetyColor; ctx.lineWidth = 3;
    if (kind === 'attention') ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.arc(curXY[0], curXY[1], 26, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    /* Wheelchair marker, front toward heading. */
    ctx.save();
    ctx.translate(curXY[0], curXY[1]);
    ctx.fillStyle = shadow(16);
    ctx.beginPath(); ctx.ellipse(0, 15, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(headingRad);
    ctx.strokeStyle = ink; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(-14, 6, 9, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(14, 6, 9, Math.PI * 1.5, Math.PI * 0.5); ctx.stroke();
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-6, -15); ctx.lineTo(-8, -21); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, -15); ctx.lineTo(8, -21); ctx.stroke();
    ctx.shadowColor = shadow(22); ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.roundRect(-12, -17, 24, 34, 9); ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.fillStyle = surface;
    ctx.beginPath(); ctx.roundRect(-7.5, -5, 15, 14, 5); ctx.fill();
    ctx.fillStyle = champagne;
    ctx.beginPath(); ctx.roundRect(-8, 11, 16, 5, 2.5); ctx.fill();
    ctx.fillStyle = surface;
    ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(6, -7); ctx.lineTo(-6, -7); ctx.closePath(); ctx.fill();
    ctx.restore();

    var labelX = curXY[0] + (curXY[0] > w - 150 ? -62 : 62);
    var labelY = latestEventNearCurrent ? curXY[1] + 50 : Math.max(128, curXY[1] - 34);
    pill(labelX, labelY, loc(state.motion), true);
    compass(); scaleBar();
  }
  function setMapView(view) {
    state.view = view === 'movement' ? 'movement' : 'google';
    root.document.querySelectorAll('[data-map-tab]').forEach(function (tab) {
      var active = tab.getAttribute('data-map-tab') === state.view;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      tab.tabIndex = active ? 0 : -1;
    });
    el('googleMapView').hidden = state.view !== 'google';
    el('movementMapView').hidden = state.view !== 'movement';
    if (state.view === 'google') maybeEmbed(true); else { drawMovement(); ensureMovementAnimation(); }
  }
  var pollTimer = 0;
  function pollBackend() {
    var account = root.novaAuth && root.novaAuth.account();
    var ctx = root.dashboardContext || {};
    if (!account || ctx.source === 'Browser simulation') return;
    var token = root.novaAuth.token();
    fetch((config().backendUrl || '') + '/api/gps/latest', { headers: { Authorization: 'Bearer ' + token } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) { if (data && data.latest) accept(data.latest); })
      .catch(function () { /* Live Link remains primary; polling is fallback. */ });
  }
  function initBrowser() {
    var start = function () {
      if (!el('gpsStatus')) return;
      root.document.querySelectorAll('[data-map-tab]').forEach(function (tab, index, tabs) {
        tab.addEventListener('click', function () { setMapView(tab.getAttribute('data-map-tab')); });
        tab.addEventListener('keydown', function (event) {
          if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
          event.preventDefault();
          var next = tabs[(index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
          setMapView(next.getAttribute('data-map-tab')); next.focus();
        });
      });
      var frame = el('googleMapFrame');
      if (frame) frame.addEventListener('load', function () {
        state.mapLoaded = true; clearTimeout(state.mapTimer);
        if (el('mapLoading')) el('mapLoading').hidden = true;
        if (el('mapError')) el('mapError').hidden = true;
      });
      if (el('mapFollowBtn')) el('mapFollowBtn').addEventListener('click', function () {
        state.follow = !state.follow;
        this.setAttribute('aria-pressed', state.follow ? 'true' : 'false');
        this.classList.toggle('active', state.follow);
        setFollowMovement(state.follow);
        if (state.follow) { state.pan = { x: 0, y: 0 }; maybeEmbed(true); drawMovement(); }
      });
      if (el('mapRecenterBtn')) el('mapRecenterBtn').addEventListener('click', function () {
        if (!state.point) { setText('mapOverlayDetail', 'No GPS fix received yet.'); renderStatus(); return; }
        if (state.view === 'google') maybeEmbed(true); else { drawMovement(); ensureMovementAnimation(); }
        setText('mapOverlayDetail', 'Centered on wheelchair · ' + state.point.lat.toFixed(6) + ', ' + state.point.lon.toFixed(6));
      });
      if (el('mapCopyBtn')) el('mapCopyBtn').addEventListener('click', function () {
        if (!state.point) { setText('mapCopyBtn', 'No position yet'); setTimeout(function(){ setText('mapCopyBtn','Copy coordinates'); }, 1600); return; }
        var text = state.point.lat.toFixed(6) + ', ' + state.point.lon.toFixed(6);
        var done = function () { setText('mapCopyBtn', 'Copied'); setTimeout(function(){ setText('mapCopyBtn','Copy coordinates'); }, 1600); };
        if (root.navigator && root.navigator.clipboard) root.navigator.clipboard.writeText(text).then(done).catch(done);
        else done();
      });
      if (el('movementFollowBtn')) el('movementFollowBtn').addEventListener('click', function () {
        setFollowMovement(!state.followMovement, true);
        if (state.followMovement) state.pan = { x: 0, y: 0 };
        drawMovement(); ensureMovementAnimation();
      });
      if (el('movementFitBtn')) el('movementFitBtn').addEventListener('click', fitMovement);
      if (el('movementClearBtn')) el('movementClearBtn').addEventListener('click', function () {
        state.trail = state.point ? [state.point] : [];
        state.events = []; state.zoom = 1; state.pan = { x: 0, y: 0 };
        snapDisplay(); renderStatus();
        movementFeedback('Trail cleared. New movement will draw from here.');
        drawMovement();
      });
      if (el('movementZoomInBtn')) el('movementZoomInBtn').addEventListener('click', function () { zoomMovement(1.35); });
      if (el('movementZoomOutBtn')) el('movementZoomOutBtn').addEventListener('click', function () { zoomMovement(1 / 1.35); });
      var mCanvas = el('movementCanvas');
      if (mCanvas) {
        var pointers = new Map(), pinch = null, dragMoved = false;
        mCanvas.addEventListener('pointerdown', function (e) {
          mCanvas.setPointerCapture(e.pointerId);
          pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          dragMoved = false;
          if (pointers.size === 2) {
            var pts = Array.from(pointers.values());
            pinch = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
                      zoom: state.zoom,
                      mid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } };
          }
        });
        mCanvas.addEventListener('pointermove', function (e) {
          if (!pointers.has(e.pointerId) || !state.viewport) return;
          var prev = pointers.get(e.pointerId);
          pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          var scale = state.viewport.scale || 1;
          if (pointers.size === 2 && pinch) {
            var pts = Array.from(pointers.values());
            var dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            var mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
            state.zoom = clampZoom(pinch.zoom * dist / Math.max(1, pinch.dist));
            state.pan.x -= (mid.x - pinch.mid.x) / scale;
            state.pan.y += (mid.y - pinch.mid.y) / scale;
            pinch.mid = mid;
            if (state.followMovement) setFollowMovement(false, true);
            drawMovement();
          } else if (pointers.size === 1) {
            var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
            if (Math.abs(dx) + Math.abs(dy) > 0) {
              if (!dragMoved && Math.hypot(dx, dy) > 3 && state.followMovement) {
                setFollowMovement(false, true);
              }
              dragMoved = true;
              state.pan.x -= dx / scale;
              state.pan.y += dy / scale;
              drawMovement();
            }
          }
        });
        var endPointer = function (e) {
          pointers.delete(e.pointerId);
          if (pointers.size < 2) pinch = null;
        };
        mCanvas.addEventListener('pointerup', endPointer);
        mCanvas.addEventListener('pointercancel', endPointer);
        mCanvas.addEventListener('wheel', function (e) {
          if (!e.ctrlKey && !e.metaKey) return;
          e.preventDefault();
          zoomMovement(Math.exp(-e.deltaY * 0.0016));
        }, { passive: false });
        mCanvas.addEventListener('keydown', function (e) {
          var step = state.viewport ? 56 / state.viewport.scale : 5;
          if (e.key === '+' || e.key === '=') { zoomMovement(1.25); }
          else if (e.key === '-' || e.key === '_') { zoomMovement(1 / 1.25); }
          else if (e.key === 'ArrowLeft') { state.pan.x -= step; setFollowMovement(false); drawMovement(); }
          else if (e.key === 'ArrowRight') { state.pan.x += step; setFollowMovement(false); drawMovement(); }
          else if (e.key === 'ArrowUp') { state.pan.y += step; setFollowMovement(false); drawMovement(); }
          else if (e.key === 'ArrowDown') { state.pan.y -= step; setFollowMovement(false); drawMovement(); }
          else if (e.key === 'Home') { setFollowMovement(true, true); state.pan = { x: 0, y: 0 }; drawMovement(); }
          else return;
          e.preventDefault();
        });
        if (root.ResizeObserver) {
          new root.ResizeObserver(function () { if (state.view === 'movement') drawMovement(); }).observe(mCanvas);
        }
        root.addEventListener('resize', function () { if (state.view === 'movement') drawMovement(); });
      }
      root.document.addEventListener('dashboard-theme', function () { scheduleRender(); });
      root.document.addEventListener('nova-language', function () { renderStatus(); drawMovement(); });
      root.document.addEventListener('simulation-state', function (e) {
        state.decision = e.detail.decision; state.motion = e.detail.motion;
        state.obstacle = !!(e.detail.flags && e.detail.flags.obstacle);
        var ctx = root.dashboardContext || {};
        if ((ctx.source === 'Browser simulation' || (!ctx.source && config().sourceMode === 'simulation')) && config().gps && config().gps.simulatedRoute !== false) {
          accept(simulatedPoint(e.detail.chair, e.detail.motion, e.detail.decision), true);
        } else { recordSafetyEvent(); scheduleRender(); }
      });
      root.document.addEventListener('wheelchair-telemetry', function (e) {
        var d = e.detail || {};
        if (d.motion) state.motion = d.motion;
        if (d.decision) state.decision = d.decision;
        if (d.gps || d.lat != null || d.latitude != null) accept(d);
        else { recordSafetyEvent(); scheduleRender(); }
      });
      root.document.addEventListener('dashboard-context', function () { scheduleRender(); });
      root.document.addEventListener('dashboard-view', function (e) {
        if (e.detail.view === 'maps') { scheduleRender(); maybeEmbed(true); }
      });
      root.document.addEventListener('nova-auth-change', function () { pollBackend(); });
      pollTimer = setInterval(pollBackend, 3000);
      setInterval(function () { if (state.point) renderStatus(); }, 1000);
      if ((root.location.hash || '').includes('movement')) setMapView('movement');
      renderStatus(); drawMovement();
    };
    // Scripts load at the end of body, so elements exist even while
    // readyState is still 'loading'. Start now or the first simulation
    // publish (which carries the simulated GPS point) is missed.
    if (root.document.getElementById('gpsStatus')) start();
    else root.document.addEventListener('DOMContentLoaded', start);
  }
  return { validateGps: validateGps, haversineM: haversineM, googleEmbedUrl: googleEmbedUrl,
           googleOpenUrl: googleOpenUrl, simulatedPoint: simulatedPoint, SIM_START: SIM_START,
           accept: accept, safetyKind: safetyKind, clampZoom: clampZoom,
           state: function () { return state; }, initBrowser: initBrowser };
});
