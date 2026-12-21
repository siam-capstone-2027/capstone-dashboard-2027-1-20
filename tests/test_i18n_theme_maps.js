'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.join(__dirname, '..');
const i18n = require(path.join(root, 'js/i18n.js'));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8');

// Every static visible string and accessible attribute must become Bangla,
// except exact IDs/URLs/filenames and the language toggle target label.
const strings = [];
for (const m of html.replace(/<script[\s\S]*?<\/script>/g, '').matchAll(/>([^<]+)</g)) {
  const s = m[1].trim(); if (s) strings.push(s);
}
for (const m of html.matchAll(/(?:placeholder|aria-label|title|alt)="([^"]+)"/g)) strings.push(m[1]);
const latinLeft = [];
for (const s of strings) {
  if (s === 'বাংলা') continue;
  const out = i18n.toBangla(s)
    .replace(/\b(?:WC|PT|SIM-RX|PI-WC|ESP32-WC|MEGA-WC)-[A-Z0-9.-]+\b/g, '')
    .replace(/https?:\/\/\S+|wss?:\/\/\S+/g, '')
    .replace(/\b[A-Za-z0-9_-]+\.(?:js|css|html|json|md|py|pdf)\b/g, '');
  if (/[A-Za-z]/.test(out)) latinLeft.push(s + ' => ' + out);
}
assert.deepStrictEqual(latinLeft, [], 'Untranslated static strings:\n' + latinLeft.join('\n'));

// Names, medicines, roles, dynamic status and digits.
assert.strictEqual(i18n.toBangla('Farida Begum'), 'ফরিদা বেগম');
assert.strictEqual(i18n.toBangla('Dr. Sharmin Akter'), 'ডা. শারমিন আক্তার');
assert.ok(i18n.toBangla('Amlodipine 5 mg · 08:00').includes('অ্যামলোডিপাইন ৫ মিগ্রা'));
assert.ok(i18n.toBangla('Signed in as demo.doctor · doctor').includes('ডেমো.ডাক্তার'));
assert.ok(i18n.toBangla('SYSTEM NORMAL').includes('সিস্টেম স্বাভাবিক'));
assert.ok(i18n.toBangla('Delay 12 ms · RTT 4 ms · Seq 9').includes('১২'));
assert.strictEqual(i18n.toBangla('WC-2027.1.20-001'), 'WC-2027.1.20-001');
assert.strictEqual(i18n.toEnglish('স্মার্ট হুইলচেয়ার'), 'Smart Wheelchair');

// Strict 3-colour themes: only six core hex values in CSS, three per mode,
// and no other hex/rgba colours in dashboard CSS or canvas JS.
const hexes = [...new Set((css.match(/#[0-9A-Fa-f]{6}\b/g) || []).map(x => x.toUpperCase()))].sort();
assert.deepStrictEqual(hexes, ['#071E24', '#0B6E63', '#143A36', '#2DD4BF', '#E8F5F1', '#F2F8F6'].sort());
assert.ok(!/rgba?\(/.test(css), 'CSS must derive opacity from core colours');
for (const f of ['js/app.js', 'js/simulation.js', 'js/gps-maps.js']) {
  const src = fs.readFileSync(path.join(root, f), 'utf8');
  assert.ok(!/#[0-9A-Fa-f]{3,8}\b|rgba?\(/.test(src), f + ' has hardcoded colour');
}
function lum(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a, b) {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
// Primary text/background and accent/on-accent pairs must be readable.
assert.ok(contrast('#143A36', '#F2F8F6') > 7, 'light text contrast');
assert.ok(contrast('#F2F8F6', '#0B6E63') > 4.5, 'light accent contrast');
assert.ok(contrast('#E8F5F1', '#071E24') > 7, 'dark text contrast');
assert.ok(contrast('#071E24', '#2DD4BF') > 4.5, 'dark accent contrast');

// Professional map shell controls/overlays/states exist in both views.
for (const id of ['mapOverlayDetail','mapRouteDistance','mapRoutePoints','mapFreshness','mapSource',
  'mapFollowBtn','mapRecenterBtn','mapCopyBtn','mapLoading','mapError',
  'movementOverlayDetail','movementSafety','movementRouteDistance','movementFitBtn','movementClearBtn']) {
  assert.ok(html.includes('id="' + id + '"'), 'missing map element ' + id);
}
const gps = fs.readFileSync(path.join(root, 'js/gps-maps.js'), 'utf8');
assert.ok(gps.includes('routeDistanceM') && gps.includes('state.follow') && gps.includes('mapTimer'));
assert.ok(html.includes('js/i18n.js'), 'i18n script loaded');
console.log('i18n/theme/maps tests passed (' + strings.length + ' static strings audited)');
