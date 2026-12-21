/* Login gate.
   Project/Device ID from code/config + dedicated per-user password.
   Backend login is authoritative whenever the backend answers. Only a
   network-unreachable backend (for example GitHub Pages with no deployed
   backend) may fall back to the clearly labelled simulated demo login,
   whose hashed passwords open simulated sections only and are not security.
   Sections appear only from the signed-in human role. Device accounts get
   no human dashboard. */
(function () {
  'use strict';
  function el(id) { return document.getElementById(id); }
  function backend() {
    return ((window.NovaConfig && window.NovaConfig.get().backendUrl) || el('backendUrl').value || '').replace(/\/$/, '');
  }
  function deviceId() {
    return (el('authDeviceId').value || (window.NovaConfig && window.NovaConfig.get().systemId) || '').trim();
  }
  var TEXT = {
    en: { kicker: 'Secure access', title: 'Sign in to your dashboard',
      help: 'Use the Project/Device ID from the code and your own dedicated password. Your account role decides which sections appear.',
      device: 'Project/Device ID', password: 'Password', signIn: 'Sign in', signOut: 'Sign out',
      note: 'Simulated-data demonstration. Screening only, not diagnosis. If the backend is unreachable on GitHub Pages, a clearly labelled simulated demo login can open simulated sections only. Demo passwords are not security and must be changed before real use.' },
    bn: { kicker: 'নিরাপদ লগইন', title: 'আপনার ড্যাশবোর্ডে লগইন করুন',
      help: 'সিস্টেমে দেওয়া প্রকল্প/ডিভাইস আইডি আর আপনার জন্য দেওয়া পাসওয়ার্ড ব্যবহার করুন। আপনি কে, তার ওপর নির্ভর করে কোন অংশগুলো দেখতে পাবেন।',
      device: 'প্রকল্প/ডিভাইস আইডি', password: 'পাসওয়ার্ড', signIn: 'লগইন', signOut: 'লগআউট',
      note: 'এটি পরীক্ষামূলক তথ্যের ডেমো। এখানে শুধু প্রাথমিক অবস্থা দেখা যায়, রোগ নির্ণয় করা যায় না। সার্ভারে সংযোগ না পেলে ডেমো লগইনে শুধু পরীক্ষামূলক অংশ খুলবে। ডেমো পাসওয়ার্ড আসল নিরাপত্তা দেয় না, তাই আসল ব্যবহারের আগে বদলে নিতে হবে।' }
  };
  function lang() { return window.dashboardContext && window.dashboardContext.lang === 'bn' ? 'bn' : 'en'; }
  var appliedTextLang = null;
  function applyText(force) {
    if (!force && appliedTextLang === lang()) return;
    appliedTextLang = lang();
    var t = TEXT.en;
    el('loginKicker').textContent = t.kicker;
    el('loginTitle').textContent = t.title;
    el('loginHelp').textContent = t.help;
    el('loginDeviceLabel').textContent = t.device;
    el('loginPasswordLabel').textContent = t.password;
    el('loginBtn').textContent = t.signIn;
    el('logoutBtn').textContent = t.signOut;
    el('loginSimulatedNote').textContent = t.note;
    if(window.NovaI18n)window.NovaI18n.apply(el('loginGate'));
  }

  var session = null;
  try { session = JSON.parse(localStorage.getItem('novaAuthSession') || 'null'); } catch (e) {}
  function stampExpiry(s) {
    if (!s) return s;
    var now = Date.now();
    if (s.expires_in) s.access_expires_at = now + Number(s.expires_in) * 1000;
    if (s.refresh_expires_in) s.refresh_expires_at = now + Number(s.refresh_expires_in) * 1000;
    return s;
  }
  function save() {
    if (session) localStorage.setItem('novaAuthSession', JSON.stringify(session));
    else localStorage.removeItem('novaAuthSession');
  }
  function humanAccount() {
    return session && session.account && window.RoleAccess &&
      window.RoleAccess.isHumanRole(session.account.role) ? session.account : null;
  }
  function clearPrivateUi() {
    el('backendToken').value = '';
    el('authPassword').value = '';
    el('authUsername').value = '';
    el('authUsernameWrap').hidden = true;
    var chatLog = el('chatLog'); if (chatLog) chatLog.innerHTML = '';
    var history = el('chatHistory'); if (history) history.innerHTML = '';
    var chat = el('chatColumn');
    document.body.classList.remove('chat-open');
    if (chat) { chat.classList.remove('floating-open'); chat.setAttribute('aria-hidden', 'true'); }
    var floating = el('floatingAi');
    if (floating) floating.setAttribute('aria-expanded', 'false');
    var rx = el('prescriptionResult');
    if (rx) rx.textContent = 'Sign in to view prescription information.';
    var rxLive = el('prescriptionLive'); if (rxLive) rxLive.textContent = '';
    ['registryResult', 'registryStatus', 'assignmentStatus'].forEach(function (id) {
      var node = el(id); if (node) node.textContent = '';
    });
    var file = el('prescriptionFile'); if (file) file.value = '';
  }
  function apply(message) {
    var account = humanAccount();
    var logged = !!account;
    document.body.dataset.authState = logged ? 'authenticated' : 'locked';
    el('loginGate').hidden = logged;
    var skip = el('skipLink'); if (skip) skip.href = logged ? '#mainContent' : '#loginGate';
    el('viewNav').hidden = !logged;
    el('mainContent').hidden = !logged;
    el('floatingAi').hidden = !logged;
    el('dashboardFooter').hidden = !logged;
    el('accountIdentity').hidden = !logged;
    if (logged) {
      el('accountRoleBadge').textContent = account.role;
      el('accountName').textContent = account.username +
        (account.simulated ? (account.demo ? ' · simulated demo' : ' · simulated') : '');
      el('backendToken').value = account.demo ? '' : (session.access_token || '');
      el('accountStatus').textContent = 'Signed in as ' + account.username + ' · ' + account.role +
        ' · ' + (account.system_id || deviceId()) +
        (account.demo ? ' · simulated demo login, simulated data only' : '') +
        '. Sections shown come only from this role.';
      el('authStatus').textContent = 'Signed in as ' + account.username + ' · ' + account.role + '.';
    } else {
      el('accountRoleBadge').textContent = '';
      el('accountName').textContent = '';
      el('accountStatus').textContent = 'Sections shown on this dashboard come only from your signed-in role.';
      el('authStatus').textContent = message || 'Not signed in. Sign in with Project/Device ID and your dedicated password.';
    }
    el('loginBtn').disabled = false;
    el('loginBtn').removeAttribute('aria-busy');
    if (window.setDashboardRole) window.setDashboardRole(logged ? account.role : null);
    window.novaAuth = {
      session: function () { return logged ? session : null; },
      token: function () { return logged && !account.demo ? session.access_token : ''; },
      account: function () { return account; },
      refresh: refresh,
      logout: logout
    };
    applyText();
    document.dispatchEvent(new CustomEvent('nova-auth-change', { detail: { account: account } }));
  }
  async function request(path, body, token) {
    var r;
    try {
      var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = controller ? setTimeout(function () { controller.abort(); }, 2500) : null;
      try {
        r = await fetch(backend() + path, {
          method: 'POST',
          headers: Object.assign({ 'Content-Type': 'application/json' },
            token ? { Authorization: 'Bearer ' + token } : {}),
          body: JSON.stringify(body || {}),
          signal: controller ? controller.signal : undefined
        });
      } finally { if (timer) clearTimeout(timer); }
    } catch (e) {
      var net = new Error('Backend unreachable.');
      net.code = 'backend_unreachable';
      throw net;
    }
    var d = await r.json().catch(function () { return {}; });
    if (!r.ok) {
      var err = new Error(d.message || d.error || ('HTTP ' + r.status));
      err.code = d.error; err.needsUsername = !!d.needs_username;
      throw err;
    }
    return d;
  }
  async function sha256Hex(text) {
    if (!window.crypto || !crypto.subtle) return null;
    var digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.prototype.map.call(new Uint8Array(digest), function (b) {
      return b.toString(16).padStart(2, '0');
    }).join('');
  }
  async function demoLogin(password) {
    var cfg = window.NovaConfig ? window.NovaConfig.get() : null;
    if (!cfg || !cfg.demoLogin || !cfg.demoLogin.enabled) return null;
    if (deviceId() !== cfg.systemId) return null;
    var hash = await sha256Hex(password);
    if (!hash) return null;
    var roles = Object.keys(cfg.demoLogin.passwordHashes || {});
    for (var i = 0; i < roles.length; i++) {
      if (cfg.demoLogin.passwordHashes[roles[i]] === hash && window.RoleAccess.isHumanRole(roles[i])) {
        var now = Date.now();
        return stampExpiry({
          access_token: '', refresh_token: '', token_type: 'SimulatedDemo',
          expires_in: 8 * 3600, refresh_expires_in: 8 * 3600,
          account: {
            id: 'demo-' + roles[i], username: 'demo.' + roles[i], role: roles[i],
            patient_id: 'PT-2026-001', device_id: cfg.systemId, system_id: cfg.systemId,
            simulated: true, demo: true
          }
        });
      }
    }
    return null;
  }
  async function refresh() {
    if (!session || session.account.demo || !session.refresh_token) return false;
    try {
      session = stampExpiry(await request('/api/auth/refresh', { refresh_token: session.refresh_token }));
      if (!humanAccount()) { session = null; save(); clearPrivateUi(); apply('Device accounts cannot open the human dashboard.'); return false; }
      save(); apply(); return true;
    } catch (e) { session = null; save(); clearPrivateUi(); apply(); return false; }
  }
  async function restore() {
    if (!session || !session.account) { session = null; return apply(); }
    if (!humanAccount()) {
      session = null; save(); clearPrivateUi();
      return apply('Device accounts cannot open the human dashboard. Sign in with a human user password.');
    }
    var now = Date.now();
    if (session.refresh_expires_at && session.refresh_expires_at <= now) {
      session = null; save(); clearPrivateUi();
      return apply('Session expired. Sign in again.');
    }
    if (session.account.demo) return apply();
    try {
      var r = await fetch(backend() + '/api/auth/me', {
        headers: { Authorization: 'Bearer ' + session.access_token }
      });
      if (r.ok) {
        var d = await r.json();
        session.account = Object.assign({}, session.account, d.account);
        if (!humanAccount()) {
          session = null; save(); clearPrivateUi();
          return apply('Device accounts cannot open the human dashboard.');
        }
        save(); apply();
      } else if (!(await refresh())) apply();
    } catch (e) {
      // Offline restore only while the access token is still within its
      // recorded lifetime. Backend checks still guard every data request.
      if (session.access_expires_at && session.access_expires_at > now) {
        apply();
        el('accountStatus').textContent += ' · Offline session restored';
      } else if (!(await refresh())) apply();
    }
  }
  function syncDeviceId() {
    if (window.NovaConfig) el('authDeviceId').value = window.NovaConfig.get().systemId;
  }
  document.addEventListener('nova-config', syncDeviceId);
  document.addEventListener('dashboard-context', applyText);
  syncDeviceId();

  el('loginBtn').addEventListener('click', async function () {
    if (!deviceId() || !el('authPassword').value) {
      el('authStatus').textContent = 'Enter Project/Device ID and your dedicated password.';
      (deviceId() ? el('authPassword') : el('authDeviceId')).focus();
      return;
    }
    el('loginBtn').disabled = true;
    el('loginBtn').setAttribute('aria-busy', 'true');
    el('authStatus').textContent = 'Signing in…';
    var password = el('authPassword').value;
    try {
      var body = { system_id: deviceId(), device_id: deviceId(), password: password };
      if (!el('authUsernameWrap').hidden && el('authUsername').value.trim()) {
        body.username = el('authUsername').value.trim();
      }
      session = stampExpiry(await request('/api/auth/login', body));
      if (!humanAccount()) {
        session = null; save(); clearPrivateUi();
        apply('Device accounts cannot open the human dashboard. Sign in with a human user password.');
        return;
      }
      el('authPassword').value = '';
      el('authUsernameWrap').hidden = true;
      save(); apply();
    } catch (e) {
      if (e.code === 'backend_unreachable') {
        var demo = await demoLogin(password);
        if (demo) {
          session = demo;
          el('authPassword').value = '';
          el('authUsernameWrap').hidden = true;
          save(); apply();
          return;
        }
        el('authStatus').textContent = 'Backend unreachable and simulated demo login did not match. Check Project/Device ID and password.';
      } else if (e.needsUsername) {
        el('authUsernameWrap').hidden = false;
        el('authUsername').focus();
        el('authStatus').textContent = 'This password matches more than one user on this wheelchair. Enter your username as well, then sign in again.';
      } else {
        el('authStatus').textContent = 'Login failed: ' + e.message;
      }
      el('loginBtn').disabled = false;
    }
  });
  async function logout() {
    el('logoutBtn').disabled = true;
    el('logoutBtn').setAttribute('aria-busy', 'true');
    try {
      if (session && !session.account.demo) await request('/api/auth/logout', {}, session.access_token);
    } catch (e) {}
    session = null; save(); clearPrivateUi(); el('logoutBtn').disabled = false; el('logoutBtn').removeAttribute('aria-busy'); apply('Signed out. Sign in to see your role dashboard.');
    el('authPassword').focus();
  }
  el('logoutBtn').addEventListener('click', logout);
  el('authPassword').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') el('loginBtn').click();
  });
  el('authUsername').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') el('loginBtn').click();
  });
  window.addEventListener('online', function () { restore(); });
  apply();
  restore();
})();
