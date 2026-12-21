const fs = require('fs');
const assert = require('assert');
const crypto = require('crypto');
const RoleAccess = require('../js/role-access.js');
const root = __dirname + '/..';
const html = fs.readFileSync(root + '/index.html', 'utf8');
const auth = fs.readFileSync(root + '/js/auth.js', 'utf8');
const views = fs.readFileSync(root + '/js/views.js', 'utf8');
const access = fs.readFileSync(root + '/js/access.js', 'utf8');
const config = JSON.parse(fs.readFileSync(root + '/config.json', 'utf8'));

// Exact section matrix by signed-in role.
assert.deepStrictEqual(RoleAccess.forRole('admin').views,
  ['overview', 'care', 'maps', 'simulation', 'system']);
assert.deepStrictEqual(RoleAccess.forRole('doctor').views,
  ['overview', 'care', 'maps', 'simulation', 'system']);
assert.deepStrictEqual(RoleAccess.forRole('patient').views, ['overview', 'care', 'maps']);
assert.deepStrictEqual(RoleAccess.forRole('caregiver').views,
  ['overview', 'care', 'maps', 'simulation', 'system']);
assert.deepStrictEqual(RoleAccess.forRole('relative').views, ['overview', 'care', 'maps']);
assert.deepStrictEqual(RoleAccess.forRole('device').views, []);
assert.deepStrictEqual(RoleAccess.forRole(null).views, []);
assert.deepStrictEqual(RoleAccess.forRole('unknown').views, []);

// Panel/action matrix.
assert.strictEqual(RoleAccess.canSeePanel('admin', 'registry'), true);
assert.strictEqual(RoleAccess.canSeePanel('doctor', 'registry'), false);
assert.strictEqual(RoleAccess.canSeePanel('doctor', 'assignment'), true);
assert.strictEqual(RoleAccess.canSeePanel('caregiver', 'assignment'), false);
assert.strictEqual(RoleAccess.canSeePanel('relative', 'prescription'), false);
assert.strictEqual(RoleAccess.canSeePanel('patient', 'prescription'), true);
assert.strictEqual(RoleAccess.canDo('patient', 'prescriptionUpload'), true);
assert.strictEqual(RoleAccess.canDo('patient', 'prescriptionVerify'), false);
assert.strictEqual(RoleAccess.canDo('caregiver', 'prescriptionVerify'), true);
assert.strictEqual(RoleAccess.canDo('relative', 'prescriptionUpload'), false);
assert.strictEqual(RoleAccess.canDo('device', 'assignmentChange'), false);

// No manual role preview/selector anywhere in the page flow.
assert.ok(!html.includes('roleSelect'), 'no role selector');
assert.ok(!html.includes('Simulated role preview'), 'no role preview label');
assert.ok(!access.includes('roleSelect'), 'access does not read a role selector');
assert.ok(access.includes('role:null'), 'context starts with no role');
assert.ok(views.includes('window.RoleAccess.canSeeView(role(), view)'), 'views use signed-in role only');
assert.ok(!views.includes("|| 'doctor'"), 'no default doctor fallback');

// Unauthenticated gate: locked body, login only, dashboard hidden.
assert.ok(html.includes('<body data-auth-state="locked">'));
assert.ok(html.includes('id="loginGate"'));
assert.ok(html.includes('id="viewNav" hidden'));
assert.ok(html.includes('id="mainContent" hidden'));
assert.ok(html.includes('id="floatingAi" hidden'));
for (const id of ['authDeviceId', 'authPassword', 'authUsername', 'loginBtn', 'logoutBtn',
                  'langToggle', 'themeToggle', 'linkStatus']) {
  assert.ok(html.includes(`id="${id}"`), id + ' present for login/header');
}
const gate = html.slice(html.indexOf('id="loginGate"'), html.indexOf('id="viewNav"'));
for (const id of ['assignedPatient', 'hrValue', 'mapsPanel', 'simulationPanel', 'registryPanel']) {
  assert.ok(!gate.includes(`id="${id}"`), 'login gate hides ' + id);
}
assert.ok(gate.includes('Simulated-data demonstration'), 'simulated notice on login');
assert.ok(gate.includes('Demo passwords are not security'), 'demo warning on login');

// Auth behaviour: backend first, demo only when unreachable, device rejected,
// ambiguous password preserved, logout clears private UI, restore reapplies.
assert.ok(auth.includes("e.code === 'backend_unreachable'"), 'demo fallback only when unreachable');
assert.ok(auth.includes('demoLogin(password)'), 'simulated demo login exists');
assert.ok(auth.includes('needsUsername'), 'ambiguous password flow preserved');
assert.ok(auth.includes('Device accounts cannot open the human dashboard'), 'device rejected');
assert.ok(auth.includes('clearPrivateUi()'), 'logout clears private UI');
assert.ok(auth.includes("document.body.dataset.authState = logged ? 'authenticated' : 'locked'"));
assert.ok(auth.includes('window.setDashboardRole(logged ? account.role : null)'));
assert.ok(auth.includes('Offline session restored'), 'session restore reapplies role');
assert.ok(auth.includes('Session expired. Sign in again.'), 'expired session returns to gate');

// Simulated demo passwords: hashes in config, plaintext never in UI/code.
const demoPasswords = {
  admin: 'AdminDemo-2027!', doctor: 'DoctorDemo-2027!', patient: 'PatientDemo-2027!',
  caregiver: 'CaregiverDemo-2027!', relative: 'RelativeDemo-2027!'
};
for (const [role, password] of Object.entries(demoPasswords)) {
  const hash = crypto.createHash('sha256').update(password).digest('hex');
  assert.strictEqual(config.demoLogin.passwordHashes[role], hash, role + ' demo hash');
  assert.ok(!html.includes(password), role + ' demo password not in UI');
  assert.ok(!auth.includes(password), role + ' demo password not in auth code');
}
assert.strictEqual(config.demoLogin.enabled, true);
console.log('login sections tests passed');
