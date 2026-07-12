(function (S) {
  // ========== app-nav.js — 顶部双页：任务填写 | 创作工作室 ==========
  var KEY = 'dzmm_studio_app_view_v1';
  var views = ['compose', 'studio', 'play'];

  function readSaved() {
    try {
      var v = localStorage.getItem(KEY);
      if (v) return v;
      return localStorage.getItem('dzmm_studio_mobile_view_v1') || '';
    } catch (_) {
      return '';
    }
  }

  function save(view) {
    try {
      localStorage.setItem(KEY, view);
    } catch (_) {}
  }

  function isValid(view) {
    return views.indexOf(view) >= 0;
  }

  function migrateLegacyView(view) {
    if (view === 'workspace') return 'studio';
    return view;
  }

  S.setAppView = function (view) {
    view = migrateLegacyView(view);
    if (!isValid(view)) view = 'compose';

    document.body.classList.remove('app-view-compose', 'app-view-studio', 'app-view-play');
    document.body.classList.add('app-view-' + view);
    document.documentElement.classList.remove('app-view-compose', 'app-view-studio', 'app-view-play');
    document.documentElement.classList.add('app-view-' + view);

    var composeEl = document.getElementById('appViewCompose');
    var studioEl = document.getElementById('appViewStudio');
    var playEl = document.getElementById('appViewPlay');
    if (composeEl) composeEl.hidden = view !== 'compose';
    if (studioEl) studioEl.hidden = view !== 'studio';
    if (playEl) playEl.hidden = view !== 'play';

    document.querySelectorAll('[data-app-view]').forEach(function (btn) {
      var active = btn.getAttribute('data-app-view') === view;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-current', active ? 'page' : 'false');
    });

    save(view);
    if (view === 'studio' && S.renderTaskChecklist) S.renderTaskChecklist();
  };

  S.initAppNav = function () {
    var buttons = document.querySelectorAll('[data-app-view]');
    if (!buttons.length) return;
    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        S.setAppView(btn.getAttribute('data-app-view'));
      });
    });
    var saved = migrateLegacyView(readSaved());
    S.setAppView(isValid(saved) ? saved : 'compose');
  };

  S.setMobileView = S.setAppView;
  S.initMobileNav = S.initAppNav;
})(window.DzmmStudio);
