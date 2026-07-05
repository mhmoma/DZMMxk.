(function (S) {
  var KEY = 'dzmm_studio_mobile_view_v1';
  var views = ['todo', 'chat', 'workspace'];

  function readSaved() {
    try {
      return localStorage.getItem(KEY) || '';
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

  S.setMobileView = function (view) {
    if (!isValid(view)) view = 'chat';
    document.body.classList.remove('mobile-view-todo', 'mobile-view-chat', 'mobile-view-workspace');
    document.body.classList.add('mobile-view-' + view);
    document.querySelectorAll('[data-mobile-view]').forEach(function (btn) {
      var active = btn.getAttribute('data-mobile-view') === view;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-current', active ? 'page' : 'false');
    });
    save(view);
  };

  S.initMobileNav = function () {
    var buttons = document.querySelectorAll('[data-mobile-view]');
    if (!buttons.length) return;
    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        S.setMobileView(btn.getAttribute('data-mobile-view'));
      });
    });
    S.setMobileView(readSaved() || 'chat');
  };
})(window.DzmmStudio);
