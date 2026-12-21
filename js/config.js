/* Central connection configuration.
   Edit config.json for deployment. Dashboard, simulation and hardware code
   must point to these same backend and Live Link endpoints. No secrets here:
   tokens stay in login/session or device environment, never in this file. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.NovaConfig = api;
  if (root && root.document) api.initBrowser();
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  var SOURCE_LABELS = {
    simulation: 'Browser simulation',
    proteus: 'Proteus bridge',
    hardware: 'Real hardware'
  };
  var LABEL_SOURCES = {
    'Browser simulation': 'simulation',
    'Proteus bridge': 'proteus',
    'Real hardware': 'hardware'
  };
  var DEFAULTS = {
    systemId: 'WC-2027.1.20-001',
    componentIds: {
      raspberryPi: 'PI-WC-2027.1.20-001',
      esp32: 'ESP32-WC-2027.1.20-001',
      arduinoMega: 'MEGA-WC-2027.1.20-001'
    },
    sourceMode: 'simulation',
    backendUrl: 'http://nova-pi.local:8000',
    liveLinkUrl: 'ws://nova-pi.local:8765',
    piHost: 'nova-pi.local',
    autoDiscover: true,
    discoveryTimeoutMs: 1200,
    configUrl: 'config.json',
    loginMode: 'device-id',
    demoLogin: {
      enabled: true,
      // Simulated faculty-demo accounts only. SHA-256 hashes, never plaintext
      // in the UI. These are not security and must be changed before any
      // real use; backend accounts remain authoritative when reachable.
      passwordHashes: {
        admin: 'ba5ee5180ec113633651df541a56cf5f67ced4fcf87ddbd9a8d72cc085e0b249',
        doctor: '22e2f531de0227d2a51fc8db4be5ea756e34fe5d72270ee2e7f0c9ee1e5b0dd0',
        patient: '9f3b478dbe1d9fbf2a605b62772c8a1477931293f73c851de05720031877e303',
        caregiver: 'eb6d2489d05684f7399da4fe54d778fba028c18ade9808d51f64f472206ad7c5',
        relative: 'f78def54d1ae2400bf993e84aa02e7bdd383e54a4cd58a49097fac55f0d836b6'
      }
    },
    googleMapsApiKey: '',
    maps: { provider: 'google', defaultZoom: 17, embedMinIntervalMs: 4000, embedMinMoveM: 15 },
    gps: { enabled: true, staleAfterSeconds: 30, simulatedRoute: true }
  };

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function cleanUrl(value, protocols) {
    if (typeof value !== 'string') return null;
    value = value.trim().replace(/\/$/, '');
    if (!value) return null;
    try {
      var url = new URL(value);
      if (protocols.indexOf(url.protocol) < 0) return null;
      return value;
    } catch (e) { return null; }
  }
  function normalizeSource(value) {
    if (typeof value !== 'string') return null;
    var key = value.trim().toLowerCase().replace(/[\s_-]+/g, '-');
    if (key === 'simulation' || key === 'browser' || key === 'browser-simulation') return 'simulation';
    if (key === 'proteus' || key === 'proteus-bridge') return 'proteus';
    if (key === 'hardware' || key === 'real-hardware' || key === 'pi' || key === 'raspberry-pi') return 'hardware';
    return LABEL_SOURCES[value] || null;
  }
  function mergeConfig(base, incoming) {
    var out = clone(base || DEFAULTS);
    if (!incoming || typeof incoming !== 'object') return out;
    var data = incoming.config && typeof incoming.config === 'object' ? incoming.config : incoming;
    var systemId = data.systemId || data.system_id || data.deviceId || data.device_id;
    if (typeof systemId === 'string' && /^[A-Za-z0-9._-]{3,80}$/.test(systemId.trim())) out.systemId = systemId.trim();
    var source = normalizeSource(data.sourceMode || data.source_mode || data.source);
    if (source) out.sourceMode = source;
    var backend = cleanUrl(data.backendUrl || data.backend_url, ['http:', 'https:']);
    if (backend) out.backendUrl = backend;
    var live = cleanUrl(data.liveLinkUrl || data.live_link_url || data.bridgeUrl || data.bridge_url, ['ws:', 'wss:']);
    if (live) out.liveLinkUrl = live;
    var piHost = data.piHost || data.pi_host;
    if (typeof piHost === 'string' && /^[A-Za-z0-9._-]{1,120}$/.test(piHost.trim())) out.piHost = piHost.trim();
    if (typeof data.autoDiscover === 'boolean') out.autoDiscover = data.autoDiscover;
    if (typeof data.auto_discover === 'boolean') out.autoDiscover = data.auto_discover;
    var mapsKey = data.googleMapsApiKey || data.google_maps_api_key;
    if (typeof mapsKey === 'string' && /^[A-Za-z0-9_-]{0,200}$/.test(mapsKey.trim())) out.googleMapsApiKey = mapsKey.trim();
    if (data.maps && typeof data.maps === 'object') {
      var zoom = Number(data.maps.defaultZoom || data.maps.default_zoom);
      if (Number.isFinite(zoom) && zoom >= 3 && zoom <= 21) out.maps.defaultZoom = zoom;
      var embedMs = Number(data.maps.embedMinIntervalMs);
      if (Number.isFinite(embedMs) && embedMs >= 1000 && embedMs <= 60000) out.maps.embedMinIntervalMs = embedMs;
      var embedMove = Number(data.maps.embedMinMoveM);
      if (Number.isFinite(embedMove) && embedMove >= 0 && embedMove <= 1000) out.maps.embedMinMoveM = embedMove;
    }
    if (data.gps && typeof data.gps === 'object') {
      if (typeof data.gps.enabled === 'boolean') out.gps.enabled = data.gps.enabled;
      if (typeof data.gps.simulatedRoute === 'boolean') out.gps.simulatedRoute = data.gps.simulatedRoute;
      var stale = Number(data.gps.staleAfterSeconds || data.gps.stale_after_seconds);
      if (Number.isFinite(stale) && stale >= 5 && stale <= 600) out.gps.staleAfterSeconds = stale;
    }
    if (data.demoLogin && typeof data.demoLogin === 'object') {
      if (typeof data.demoLogin.enabled === 'boolean') out.demoLogin.enabled = data.demoLogin.enabled;
      var hashes = data.demoLogin.passwordHashes;
      if (hashes && typeof hashes === 'object') {
        ['admin','doctor','patient','caregiver','relative'].forEach(function (role) {
          if (typeof hashes[role] === 'string' && /^[a-f0-9]{64}$/i.test(hashes[role].trim())) {
            out.demoLogin.passwordHashes[role] = hashes[role].trim().toLowerCase();
          }
        });
      }
    }
    var timeout = Number(data.discoveryTimeoutMs || data.discovery_timeout_ms);
    if (Number.isFinite(timeout) && timeout >= 250 && timeout <= 10000) out.discoveryTimeoutMs = timeout;
    var components = data.componentIds || data.component_ids || data.components;
    if (components && typeof components === 'object') {
      var aliases = {
        raspberryPi: ['raspberryPi', 'raspberry_pi', 'pi'],
        esp32: ['esp32'],
        arduinoMega: ['arduinoMega', 'arduino_mega', 'mega']
      };
      Object.keys(aliases).forEach(function (key) {
        aliases[key].forEach(function (alias) {
          var value = components[alias];
          if (typeof value === 'string' && /^[A-Za-z0-9._-]{3,80}$/.test(value.trim())) out.componentIds[key] = value.trim();
        });
      });
    }
    return out;
  }

  var current = mergeConfig(DEFAULTS, root && root.__NOVA_DASHBOARD_CONFIG__);
  var listeners = [];
  var discoveryState = { status: 'not-started', source: 'defaults', backendReachable: false, detail: '' };
  var readyResolve;
  var ready = typeof Promise !== 'undefined' ? new Promise(function (resolve) { readyResolve = resolve; }) : null;

  function get() { return clone(current); }
  function sourceLabel(mode) { return SOURCE_LABELS[normalizeSource(mode) || current.sourceMode]; }
  function notify(reason) {
    var detail = { config: get(), reason: reason || 'update', discovery: clone(discoveryState) };
    listeners.forEach(function (fn) { try { fn(detail); } catch (e) {} });
    if (root && root.document && typeof CustomEvent !== 'undefined') {
      root.document.dispatchEvent(new CustomEvent('nova-config', { detail: detail }));
    }
    return detail;
  }
  function apply(incoming, reason) {
    current = mergeConfig(current, incoming);
    return notify(reason || 'apply');
  }
  function setRuntime(patch) { return apply(patch, 'runtime'); }
  function onChange(fn) { if (typeof fn === 'function') listeners.push(fn); }

  function timedFetch(fetchFn, url, timeoutMs) {
    if (typeof AbortController === 'undefined') return fetchFn(url, { cache: 'no-store' });
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, timeoutMs);
    return fetchFn(url, { cache: 'no-store', signal: controller.signal }).finally(function () { clearTimeout(timer); });
  }
  function canFetchFromPage(url) {
    if (!root || !root.location) return true;
    if (root.location.protocol === 'https:' && /^http:\/\//i.test(url)) return false;
    return true;
  }
  async function discover(options) {
    options = options || {};
    var fetchFn = options.fetch || (root && root.fetch ? root.fetch.bind(root) : null);
    if (!current.autoDiscover || !fetchFn) {
      discoveryState = { status: 'disabled', source: 'config', backendReachable: false, detail: 'Automatic discovery is disabled in config.' };
      notify('discovery');
      if (readyResolve) readyResolve(get());
      return get();
    }
    discoveryState = { status: 'checking', source: 'config', backendReachable: false, detail: 'Checking config.json and backend connection settings.' };
    notify('discovery');
    try {
      var configUrl = options.configUrl || current.configUrl;
      if (configUrl && canFetchFromPage(configUrl)) {
        var fileResponse = await timedFetch(fetchFn, configUrl, current.discoveryTimeoutMs);
        if (fileResponse && fileResponse.ok) {
          current = mergeConfig(current, await fileResponse.json());
          discoveryState.source = 'config.json';
        }
      }
    } catch (e) { /* Defaults remain valid when config.json is absent. */ }
    try {
      if (canFetchFromPage(current.backendUrl)) {
        var backendResponse = await timedFetch(fetchFn, current.backendUrl + '/api/connection/config', current.discoveryTimeoutMs);
        if (backendResponse && backendResponse.ok) {
          var payload = await backendResponse.json();
          current = mergeConfig(current, payload);
          discoveryState = {
            status: 'ready', source: 'backend', backendReachable: true,
            detail: payload && payload.status && payload.status.detail ? String(payload.status.detail) : 'Backend connection settings loaded.'
          };
          notify('discovery');
          if (readyResolve) readyResolve(get());
          return get();
        }
      }
      discoveryState = {
        status: 'fallback', source: discoveryState.source, backendReachable: false,
        detail: current.sourceMode === 'simulation'
          ? 'Backend not reachable. Browser simulation remains active.'
          : 'Backend not reachable. Live Link will keep reconnecting to the configured bridge.'
      };
    } catch (e) {
      discoveryState = {
        status: 'fallback', source: discoveryState.source, backendReachable: false,
        detail: current.sourceMode === 'simulation'
          ? 'Backend not reachable. Browser simulation remains active.'
          : 'Backend not reachable. Live Link will keep reconnecting to the configured bridge.'
      };
    }
    notify('discovery');
    if (readyResolve) readyResolve(get());
    return get();
  }

  function applyToFields() {
    if (!root || !root.document) return;
    var fields = {
      backendUrl: current.backendUrl,
      bridgeUrl: current.liveLinkUrl,
      piHost: current.piHost,
      sourceSelect: sourceLabel(current.sourceMode)
    };
    Object.keys(fields).forEach(function (id) {
      var node = root.document.getElementById(id);
      if (node && node.value !== fields[id] && !(root.document.activeElement === node)) node.value = fields[id];
    });
    var summary = root.document.getElementById('connectionConfigSummary');
    if (summary) {
      summary.textContent = current.systemId + ' · ' + sourceLabel(current.sourceMode) +
        ' · Backend ' + current.backendUrl + ' · Live Link ' + current.liveLinkUrl;
    }
    var status = root.document.getElementById('backendConnectionStatus');
    if (status) status.textContent = discoveryState.detail || 'Connection settings come from config.json and backend discovery.';
  }
  function initBrowser() {
    onChange(applyToFields);
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', function () { applyToFields(); discover(); });
    } else {
      applyToFields();
      discover();
    }
  }

  return {
    DEFAULTS: clone(DEFAULTS), SOURCE_LABELS: clone(SOURCE_LABELS),
    get: get, apply: apply, setRuntime: setRuntime, onChange: onChange,
    discover: discover, ready: ready, normalizeSource: normalizeSource,
    sourceLabel: sourceLabel, mergeConfig: mergeConfig, initBrowser: initBrowser,
    discovery: function () { return clone(discoveryState); }
  };
});
