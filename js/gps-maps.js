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
  var state = { point: null, trail: [], decision: 'SYSTEM NORMAL', motion: 'Stationary',
                obstacle: false, view: 'google', lastEmbedAt: 0, lastEmbedPoint: null, raf: 0, follow: true, mapTimer: 0, mapLoaded: false };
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
    setText('movementOverlayDetail', detail);
    setText('mapRouteDistance', distanceText(routeDistanceM()));
    setText('movementRouteDistance', distanceText(routeDistanceM()));
    setText('mapRoutePoints', String(state.trail.length));
    setText('mapFreshness', age < 1.5 ? 'just now' : age.toFixed(0) + ' seconds ago');
    setText('mapSource', p.simulated ? 'Simulated route' : 'Hardware GPS');
    setText('movementSafety', state.decision);
    setText('movementSpeed', fmt(p.speed_mps == null ? null : p.speed_mps * 3.6, 1, ' km/h'));
    setText('movementHeading', fmt(p.heading_deg, 0, '°'));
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
  function drawMovement() {
    var canvas = el('movementCanvas'); if (!canvas) return;
    var ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
    var styles = getComputedStyle(root.document.body);
    var ink = styles.getPropertyValue('--text').trim();
    var muted = styles.getPropertyValue('--muted').trim();
    var line = styles.getPropertyValue('--line').trim();
    var accent = styles.getPropertyValue('--accent').trim();
    var surface = styles.getPropertyValue('--surface').trim();
    var loc = function (x) { return root.NovaI18n ? root.NovaI18n.localize(x) : x; };
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = styles.getPropertyValue('--canvas-bg').trim(); ctx.fillRect(0, 0, w, h);
    var trail = state.trail;
    // Project trail to metres around its centroid, fit with padding.
    var pts = trail.map(function (p) {
      var ref = trail[0];
      return { x: (p.lon - ref.lon) * 111320 * Math.cos(ref.lat * Math.PI / 180),
               y: (p.lat - ref.lat) * 111320, p: p };
    });
    var spanX = 40, spanY = 30;
    pts.forEach(function (pt) { spanX = Math.max(spanX, Math.abs(pt.x) * 2 + 20); spanY = Math.max(spanY, Math.abs(pt.y) * 2 + 20); });
    var scale = Math.min((w - 90) / spanX, (h - 90) / spanY);
    var cx = w / 2, cy = h / 2;
    var gridM = scale > 4 ? 5 : scale > 1.5 ? 10 : 25;
    ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.fillStyle = muted; ctx.font = '11px system-ui';
    for (var gx = cx % (gridM * scale); gx < w; gx += gridM * scale) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
    for (var gy = cy % (gridM * scale); gy < h; gy += gridM * scale) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }
    ctx.fillText(loc(gridM + ' m grid'), 12, h - 84);
    // North arrow
    ctx.fillStyle = ink; ctx.beginPath(); ctx.moveTo(w - 28, 16); ctx.lineTo(w - 21, 36); ctx.lineTo(w - 35, 36); ctx.closePath(); ctx.fill();
    ctx.font = 'bold 12px system-ui'; ctx.fillText(loc('N'), w - 33, 52);
    // Precise scale bar: choose a round metre length near 120 px.
    var scaleChoices = [1,2,5,10,20,25,50,100,200,500];
    var barM = scaleChoices[0];
    scaleChoices.forEach(function(m){ if (Math.abs(m*scale-120) < Math.abs(barM*scale-120)) barM=m; });
    var barW = Math.max(24, Math.min(220, barM*scale));
    ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.beginPath();
    ctx.moveTo(w-barW-18,h-84); ctx.lineTo(w-18,h-84); ctx.stroke();
    ctx.fillStyle = ink; ctx.font = 'bold 11px system-ui'; ctx.textAlign='right';
    ctx.fillText(loc(barM + ' m'), w-18, h-92); ctx.textAlign='left';
    if (!pts.length) {
      ctx.fillStyle = muted; ctx.font = '15px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(loc('Waiting for a valid GPS fix…'), cx, cy); ctx.textAlign = 'left';
      return;
    }
    function xy(pt) { return [cx + pt.x * scale, cy - pt.y * scale]; }
    // Accuracy circle
    var cur = pts[pts.length - 1], curXY = xy(cur);
    if (cur.p.accuracy_m) {
      ctx.save(); ctx.globalAlpha = .14; ctx.fillStyle = accent; ctx.beginPath();
      ctx.arc(curXY[0], curXY[1], Math.max(6, cur.p.accuracy_m * scale), 0, Math.PI * 2); ctx.fill(); ctx.restore(); ctx.strokeStyle = accent; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(curXY[0], curXY[1], Math.max(6, cur.p.accuracy_m * scale), 0, Math.PI * 2); ctx.stroke();
    }
    // Trail
    ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.beginPath();
    pts.forEach(function (pt, i) { var q = xy(pt); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); });
    ctx.stroke();
    // Start
    var startXY = xy(pts[0]);
    ctx.fillStyle = surface; ctx.strokeStyle = accent; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(startXY[0], startXY[1], 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ink; ctx.font = 'bold 11px system-ui'; ctx.fillText(loc('START'), startXY[0] + 9, startXY[1] + 4);
    // Wheelchair marker with heading wedge
    var heading = (cur.p.heading_deg || 0) * Math.PI / 180;
    ctx.save(); ctx.translate(curXY[0], curXY[1]); ctx.rotate(heading);
    ctx.save(); ctx.globalAlpha = .18; ctx.fillStyle = accent;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 52, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.fillStyle = ink; ctx.beginPath(); ctx.roundRect(-13, -17, 26, 34, 7); ctx.fill();
    ctx.fillStyle = surface; ctx.beginPath(); ctx.roundRect(-8, -11, 16, 22, 5); ctx.fill();
    ctx.fillStyle = accent; ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(6, -4); ctx.lineTo(-6, -4); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = ink; ctx.font = 'bold 12px system-ui';
    ctx.fillText(loc(state.motion), 12, 96);
    ctx.fillStyle = state.decision === 'SYSTEM NORMAL' ? accent : ink;
    ctx.fillText(loc(state.decision), 12, 114);
    ctx.fillStyle = muted; ctx.font = '11px system-ui';
    ctx.fillText(loc('Trail ' + trail.length + ' points · ' + distanceText(routeDistanceM()) + ' · ' + (cur.p.simulated ? 'simulated' : 'hardware')), 12, 132);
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
    if (state.view === 'google') maybeEmbed(true); else drawMovement();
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
        if (state.follow) maybeEmbed(true);
      });
      if (el('mapRecenterBtn')) el('mapRecenterBtn').addEventListener('click', function () {
        if (!state.point) { setText('mapOverlayDetail', 'No GPS fix received yet.'); renderStatus(); return; }
        if (state.view === 'google') maybeEmbed(true); else drawMovement();
        setText('mapOverlayDetail', 'Centered on wheelchair · ' + state.point.lat.toFixed(6) + ', ' + state.point.lon.toFixed(6));
      });
      if (el('mapCopyBtn')) el('mapCopyBtn').addEventListener('click', function () {
        if (!state.point) { setText('mapCopyBtn', 'No position yet'); setTimeout(function(){ setText('mapCopyBtn','Copy coordinates'); }, 1600); return; }
        var text = state.point.lat.toFixed(6) + ', ' + state.point.lon.toFixed(6);
        var done = function () { setText('mapCopyBtn', 'Copied'); setTimeout(function(){ setText('mapCopyBtn','Copy coordinates'); }, 1600); };
        if (root.navigator && root.navigator.clipboard) root.navigator.clipboard.writeText(text).then(done).catch(done);
        else done();
      });
      if (el('movementFitBtn')) el('movementFitBtn').addEventListener('click', function () { drawMovement(); setText('movementOverlayDetail', state.trail.length ? 'Trail fitted to view · ' + state.trail.length + ' points' : 'No GPS fix received yet.'); });
      if (el('movementClearBtn')) el('movementClearBtn').addEventListener('click', function () {
        state.trail = state.point ? [state.point] : [];
        renderStatus(); drawMovement(); setText('movementOverlayDetail', 'Trail cleared. New movement will draw from here.');
      });
      root.document.addEventListener('dashboard-theme', function () { scheduleRender(); });
      root.document.addEventListener('nova-language', function () { renderStatus(); drawMovement(); });
      root.document.addEventListener('simulation-state', function (e) {
        state.decision = e.detail.decision; state.motion = e.detail.motion;
        state.obstacle = !!(e.detail.flags && e.detail.flags.obstacle);
        var ctx = root.dashboardContext || {};
        if ((ctx.source === 'Browser simulation' || (!ctx.source && config().sourceMode === 'simulation')) && config().gps && config().gps.simulatedRoute !== false) {
          accept(simulatedPoint(e.detail.chair, e.detail.motion, e.detail.decision), true);
        } else scheduleRender();
      });
      root.document.addEventListener('wheelchair-telemetry', function (e) {
        var d = e.detail || {};
        if (d.motion) state.motion = d.motion;
        if (d.decision) state.decision = d.decision;
        if (d.gps || d.lat != null || d.latitude != null) accept(d);
        else scheduleRender();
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
           accept: accept, state: function () { return state; }, initBrowser: initBrowser };
});
