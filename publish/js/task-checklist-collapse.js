(function (S) {
  var KEY = 'dzmm_studio_task_checklist_collapsed_v1';
  var mq = window.matchMedia ? window.matchMedia('(max-width: 760px)') : null;

  function readSaved() {
    try {
      return localStorage.getItem(KEY);
    } catch (_) {
      return '';
    }
  }

  function save(value) {
    try {
      localStorage.setItem(KEY, value ? '1' : '0');
    } catch (_) {}
  }

  function getBox() {
    return document.getElementById('chatTaskChecklist');
  }

  function applyState(collapsed) {
    var box = getBox();
    if (!box) return;
    if (mq && mq.matches) {
      box.style.left = '';
      box.style.top = '';
      box.style.right = '';
    }
    box.classList.toggle('is-collapsed', collapsed);
    var toggle = box.querySelector('.task-check-toggle');
    if (toggle) {
      toggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      toggle.setAttribute('aria-label', collapsed ? '展开创作进度' : '折叠创作进度');
    }
  }

  S.refreshTaskChecklistCollapse = function () {
    var saved = readSaved();
    applyState(saved ? saved === '1' : !!(mq && mq.matches));
  };

  S.initTaskChecklistCollapse = function () {
    var box = getBox();
    if (!box || box._collapseBound) return;
    box._collapseBound = true;
    box.addEventListener('click', function (e) {
      if (!e.target.closest('.task-check-toggle') && !e.target.closest('.task-check-head')) return;
      var collapsed = !box.classList.contains('is-collapsed');
      save(collapsed);
      applyState(collapsed);
    });
    if (mq && mq.addEventListener) {
      mq.addEventListener('change', function () {
        if (!readSaved()) applyState(mq.matches);
      });
    }
    S.refreshTaskChecklistCollapse();
  };
})(window.DzmmStudio);
