(function () {
  'use strict';
  var HASH_VIEWS = {
    overview: 'overview', carePanel: 'care', prescriptionPanel: 'care',
    simulationPanel: 'simulation', simulatorPanel: 'simulation', statusPanel: 'overview',
    mapsPanel: 'maps', 'maps-movement': 'maps', 'maps-google': 'maps',
    accessPanel: 'system', registryPanel: 'system', projectPanel: 'system'
  };
  var LABELS = {
    en: { overview: 'Overview', care: 'Patient Care', maps: 'Maps', simulation: 'Simulation', system: 'System' },
    bn: { overview: 'সারসংক্ষেপ', care: 'রোগীর যত্ন', maps: 'মানচিত্র', simulation: 'পরীক্ষামূলক চালনা', system: 'সিস্টেম' }
  };
  var current = null;

  function role() {
    var account = window.novaAuth && window.novaAuth.account();
    return account && account.role ? account.role : null;
  }
  function canSee(view) {
    return !!(window.RoleAccess && window.RoleAccess.canSeeView(role(), view));
  }
  function setHidden(id, hidden) {
    var node = document.getElementById(id);
    if (node) node.hidden = !!hidden;
  }
  function applyRoleVisibility() {
    var r = role();
    var access = window.RoleAccess;
    setHidden('carePanel', !(access && access.canSeePanel(r, 'careProfile')));
    setHidden('prescriptionPanel', !(access && access.canSeePanel(r, 'prescription')));
    setHidden('registryPanel', !(access && access.canSeePanel(r, 'registry')));
    setHidden('projectPanel', !(access && access.canSeePanel(r, 'project')));
    setHidden('advancedConnection', !(access && access.canSeePanel(r, 'advancedConnection')));
    setHidden('assignmentSetup', !(access && access.canSeePanel(r, 'assignment')));
    var upload = document.getElementById('uploadPrescription');
    if (upload) upload.disabled = !(access && access.canDo(r, 'prescriptionUpload'));
    ['confirmPrescription', 'rejectPrescription'].forEach(function (id) {
      var node = document.getElementById(id);
      if (node && node.dataset.pending !== '1') node.disabled = true;
      else if (node) node.disabled = !(access && access.canDo(r, 'prescriptionVerify'));
    });
    document.querySelectorAll('[data-view-tab]').forEach(function (tab) {
      tab.hidden = !canSee(tab.getAttribute('data-view-tab'));
    });
    if (!canSee(current)) current = access ? access.firstView(r) : null;
  }
  function show(view, updateHash) {
    if (!canSee(view)) view = window.RoleAccess ? window.RoleAccess.firstView(role()) : null;
    current = view;
    applyRoleVisibility();
    document.querySelectorAll('[data-view-panel]').forEach(function (panel) {
      panel.hidden = !current || panel.getAttribute('data-view-panel') !== current;
    });
    document.querySelectorAll('[data-view-tab]').forEach(function (tab) {
      var active = !!current && tab.getAttribute('data-view-tab') === current;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      tab.tabIndex = active ? 0 : -1;
    });
    if (current && updateHash && window.history && window.location.hash !== '#' + current) {
      window.history.replaceState(null, '', '#' + current);
    }
    document.dispatchEvent(new CustomEvent('dashboard-view', { detail: { view: current, role: role() } }));
  }
  function applyLanguage() {
    var lang = window.dashboardContext && window.dashboardContext.lang === 'bn' ? 'bn' : 'en';
    document.querySelectorAll('[data-view-tab]').forEach(function (tab) {
      tab.textContent = LABELS.en[tab.getAttribute('data-view-tab')]; if(window.NovaI18n)window.NovaI18n.apply(tab);
    });
  }
  function fromHash() {
    var key = (window.location.hash || '').replace(/^#/, '');
    return HASH_VIEWS[key] || key;
  }

  document.querySelectorAll('[data-view-tab]').forEach(function (tab, index, tabs) {
    tab.addEventListener('click', function () { show(tab.getAttribute('data-view-tab'), true); });
    tab.addEventListener('keydown', function (event) {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      var visible = Array.prototype.filter.call(tabs, function (item) { return !item.hidden; });
      if (!visible.length) return;
      var at = visible.indexOf(tab);
      var next = visible[(at + (event.key === 'ArrowRight' ? 1 : -1) + visible.length) % visible.length];
      show(next.getAttribute('data-view-tab'), true);
      next.focus();
    });
  });
  document.querySelectorAll('[data-open-view]').forEach(function (button) {
    button.addEventListener('click', function () { show(button.getAttribute('data-open-view'), true); });
  });
  var novaButton = document.getElementById('overviewNovaBtn');
  if (novaButton) novaButton.addEventListener('click', function (event) {
    event.stopPropagation();
    var floating = document.getElementById('floatingAi');
    var chat = document.getElementById('chatColumn');
    if (chat && chat.classList.contains('floating-open')) {
      var input = document.getElementById('chatInput');
      if (input) input.focus();
    } else if (floating && !floating.hidden) floating.click();
  });
  window.addEventListener('hashchange', function () { show(fromHash(), false); });
  var contextSignature = '';
  document.addEventListener('dashboard-context', function (event) {
    var signature = [role() || '', event.detail && event.detail.lang || '', current || ''].join('|');
    if (signature === contextSignature) return;
    contextSignature = signature;
    applyLanguage(); show(current, false);
  });
  document.addEventListener('nova-auth-change', function () { show(fromHash(), false); });
  window.dashboardViews = { show: show, current: function () { return current; }, canSee: canSee };
  applyLanguage();
  show(fromHash(), false);
})();
