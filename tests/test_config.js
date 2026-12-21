const fs = require('fs');
const assert = require('assert');
const Config = require('../js/config.js');
const root = __dirname + '/..';
const html = fs.readFileSync(root + '/index.html', 'utf8');
const access = fs.readFileSync(root + '/js/access.js', 'utf8');
const deployed = JSON.parse(fs.readFileSync(root + '/config.json', 'utf8'));

assert.strictEqual(deployed.systemId, 'WC-2027.1.20-001');
assert.strictEqual(deployed.sourceMode, 'simulation');
assert.strictEqual(deployed.backendUrl, 'http://nova-pi.local:8000');
assert.strictEqual(deployed.liveLinkUrl, 'ws://nova-pi.local:8765');
assert.strictEqual(Config.normalizeSource('Real hardware'), 'hardware');
assert.strictEqual(Config.normalizeSource('proteus-bridge'), 'proteus');
assert.strictEqual(Config.sourceLabel('hardware'), 'Real hardware');

const merged = Config.mergeConfig(Config.DEFAULTS, {
  config: {
    system_id: 'WC-2027.1.20-001', source_mode: 'hardware',
    backend_url: 'https://backend.example/', live_link_url: 'wss://link.example',
    components: { raspberry_pi: 'PI-WC-2027.1.20-001', esp32: 'ESP32-WC-2027.1.20-001', mega: 'MEGA-WC-2027.1.20-001' }
  }
});
assert.strictEqual(merged.sourceMode, 'hardware');
assert.strictEqual(merged.backendUrl, 'https://backend.example');
assert.strictEqual(merged.liveLinkUrl, 'wss://link.example');
assert.strictEqual(merged.componentIds.arduinoMega, 'MEGA-WC-2027.1.20-001');
assert.strictEqual(Config.mergeConfig(merged, { backendUrl: 'javascript:alert(1)', liveLinkUrl: 'https://wrong.example' }).backendUrl, merged.backendUrl);
assert.strictEqual(Config.mergeConfig(merged, { liveLinkUrl: 'https://wrong.example' }).liveLinkUrl, merged.liveLinkUrl);

(async () => {
  const calls = [];
  const result = await Config.discover({
    fetch: async (url) => {
      calls.push(url);
      if (url === 'config.json') return { ok: true, json: async () => deployed };
      if (url.endsWith('/api/connection/config')) return {
        ok: true,
        json: async () => ({ config: { ...deployed, sourceMode: 'hardware' }, status: { detail: 'Backend settings loaded.' } })
      };
      return { ok: false, json: async () => ({}) };
    }
  });
  assert.deepStrictEqual(calls, ['config.json', 'http://nova-pi.local:8000/api/connection/config']);
  assert.strictEqual(result.sourceMode, 'hardware');
  assert.strictEqual(Config.discovery().backendReachable, true);

  assert.ok(html.indexOf('js/config.js') < html.indexOf('js/access.js'), 'config loads before access');
  assert.ok(!access.includes("localStorage.getItem('dashSource')"), 'manual source is not restored');
  assert.ok(!access.includes("localStorage.getItem('dashBridgeUrl')"), 'manual bridge URL is not restored');
  assert.ok(access.includes("reason==='discovery'"), 'backend discovery applies automatically');
  for (const file of ['pi.env.example', 'simulation.env.example', 'esp32_config.example.h', 'mega_config.example.h']) {
    const text = fs.readFileSync(root + '/config/examples/' + file, 'utf8');
    assert.ok(text.includes('WC-2027.1.20-001'), file + ' system id');
    assert.ok(text.includes('nova-pi.local:8000'), file + ' backend');
    assert.ok(text.includes('nova-pi.local:8765'), file + ' live link');
  }
  console.log('config tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
