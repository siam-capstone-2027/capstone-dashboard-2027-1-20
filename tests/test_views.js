const fs = require('fs');
const assert = require('assert');
const root = __dirname + '/..';
const html = fs.readFileSync(root + '/index.html', 'utf8');
const views = fs.readFileSync(root + '/js/views.js', 'utf8');

for (const view of ['overview', 'care', 'simulation', 'system']) {
  assert.ok(html.includes(`data-view-tab="${view}"`), view + ' tab');
  assert.ok(html.includes(`data-view-panel="${view}"`), view + ' panel');
}
function panel(name) {
  const start = html.indexOf(`data-view-panel="${name}"`);
  const next = html.indexOf('data-view-panel="', start + 1);
  return html.slice(start, next < 0 ? html.indexOf('chatColumn') : next);
}
const overview = panel('overview');
for (const id of ['assignedPatient', 'motionStatus', 'hrValue', 'spo2Value', 'tempValue', 'batteryValue', 'statusBadge', 'medicineText', 'alertsList', 'overviewNovaBtn']) {
  assert.ok(overview.includes(`id="${id}"`), 'overview has ' + id);
}
for (const id of ['registryPanel', 'prescriptionPanel', 'simulationPanel', 'authUsername', 'backendUrl', 'bridgeUrl', 'sourceSelect']) {
  assert.ok(!overview.includes(`id="${id}"`), 'overview hides ' + id);
}
assert.ok(panel('care').includes('id="carePanel"'));
assert.ok(panel('care').includes('id="prescriptionPanel"'));
assert.ok(panel('simulation').includes('id="simulationPanel"'));
assert.ok(panel('simulation').includes('id="simulatorPanel"'));
assert.ok(panel('system').includes('id="accessPanel"'));
assert.ok(panel('system').includes('id="registryPanel"'));
assert.ok(panel('system').includes('id="advancedConnection"'));
assert.ok(html.indexOf('id="advancedConnection"') < html.indexOf('id="sourceSelect"'), 'manual source only in advanced system area');
assert.ok(html.indexOf('id="advancedConnection"') < html.indexOf('id="backendUrl"'), 'manual backend only in advanced system area');
assert.ok(!html.includes('hero-strip'), 'old hero removed');
assert.ok(!html.includes('section-nav'), 'old section nav removed');
assert.ok(views.includes("canSeePanel(r, 'prescription')"), 'prescription panel gating');
assert.ok(views.includes("canSeePanel(r, 'registry')"), 'registry panel gating');
assert.ok(views.includes('canSeeView(role(), view)'), 'simulation view gating by role matrix');
assert.ok(views.includes('ArrowRight') && views.includes('ArrowLeft'), 'keyboard tab navigation');
console.log('view tests passed');
