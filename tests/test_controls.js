'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html');
const css = read('css/styles.css');
const access = read('js/access.js');
const auth = read('js/auth.js');
const views = read('js/views.js');
const app = read('js/app.js');
const sim = read('js/simulation.js');
const gps = read('js/gps-maps.js');
const i18n = read('js/i18n.js');
const config = read('js/config.js');
const hybrid = read('js/hybrid.js');
const prescription = read('js/prescription.js');
const registry = read('js/registry.js');

// Language and theme switches: pressed state, persistence, no repeated
// whole-DOM translation when nothing changed.
assert.ok(html.includes('id="langToggle" type="button" class="toggle-btn" aria-pressed="false"'));
assert.ok(html.includes('id="themeToggle" type="button" class="toggle-btn" aria-pressed="false"'));
assert.ok(access.includes("el('langToggle').setAttribute('aria-pressed'"));
assert.ok(access.includes("localStorage.setItem('dashLang',ctx.lang)"));
assert.ok(access.includes("localStorage.setItem('dashTheme',ctx.theme)"));
assert.ok(i18n.includes('translationCache') && i18n.includes('phraseRegexes'));
assert.ok(i18n.includes('changed || !appliedOnce'));
assert.ok(!i18n.includes('else apply(root.document.body)'));
// Query parameters must not override the user's persisted toggle on reload.
assert.ok(access.includes("q.delete('lang')") && access.includes("q.delete('theme')"));

// Ask NOVA must not be closed by the same click bubbling to document.
assert.ok(views.includes('event.stopPropagation()'));
assert.ok(views.includes("chat.classList.contains('floating-open')"));
// Chat sheet must not cover the phone bottom navigation.
assert.ok(css.includes('bottom:calc(82px + env(safe-area-inset-bottom))'));
// Touch targets and non-blocking map overlays.
assert.ok(css.includes('button{min-height:48px;touch-action:manipulation'));
assert.ok(css.includes('.map-overlay,.map-loading,.map-error{pointer-events:none}'));
assert.ok(css.includes('.history-delete{min-width:44px;min-height:44px}'));
assert.ok(css.includes('input[type=range]{height:44px'));
// Assignment selection survives unrelated re-renders until applied.
assert.ok(access.includes('__assignmentSelectVersion'));
assert.ok(access.includes("assignmentPatient').addEventListener('change'"));
// Typing in connection fields is not overwritten by config re-render.
assert.ok(config.includes('root.document.activeElement === node'));
assert.ok(access.includes("el('backendUrl').addEventListener('input'"));
// Dead controls now give immediate feedback.
assert.ok(prescription.includes('Choose a prescription PDF first'));
assert.ok(gps.includes('No position yet'));
assert.ok(app.includes("input.setAttribute('aria-invalid','true')"));
assert.ok(auth.includes('Enter Project/Device ID and your dedicated password.'));
// Network buttons time out instead of hanging silently.
assert.ok(auth.includes('controller.abort()') && auth.includes('2500'));
assert.ok(registry.includes('ctl.abort()') && registry.includes('8000'));
// Preset pressed states and duplicate publish/update guards.
assert.ok(app.includes('markPreset') && app.includes('lastUpdateSignature'));
assert.ok(sim.includes('lastPublishSignature'));
assert.ok(gps.includes("event.key !== 'ArrowRight'"));
// Offline telemetry queue replaces stale telemetry and is capped.
assert.ok(hybrid.includes("e.type!=='telemetry'") && hybrid.includes('q.length>200'));
console.log('controls tests passed');

// Live-found fixes: browser simulation reconnects without reload, floating
// NOVA button cannot cover Send while chat is open, and Google route overlay
// stays below Google's Map/Satellite control.
assert.ok(access.includes('browserSimulationConnected'));
assert.ok(access.includes('function connectBrowserSimulation()'));
assert.ok(access.includes("if(ctx.source==='Browser simulation'){connectBrowserSimulation();return;}"));
assert.ok(access.includes('browserSimulationConnected=false'));
assert.ok(access.includes('if(!browserSimulationConnected)'));
assert.ok(html.includes('id="closeChatBtn"'));
assert.ok(app.includes("document.body.classList.toggle('chat-open', open)"));
assert.ok(css.includes('body.chat-open .floating-ai{display:none!important}'));
assert.ok(css.includes('.google-map-shell .map-overlay-top{top:64px'));
assert.ok(css.includes('.google-map-shell .map-overlay-top{top:60px'));

// Google route details must stay below the iframe, never over Google's
// satellite thumbnail, zoom, attribution or Map/Satellite controls.
assert.ok(html.includes('class="map-overlay map-overlay-bottom google-route-strip"'));
assert.ok(css.includes('.google-map-shell{display:flex;flex-direction:column;min-height:0}'));
assert.ok(css.includes('.google-map-shell>.google-route-strip{position:static'));
assert.ok(css.includes('grid-template-columns:repeat(4,minmax(0,1fr))'));
assert.ok(css.includes('.google-map-shell>.google-route-strip{grid-template-columns:repeat(2,minmax(0,1fr))'));
