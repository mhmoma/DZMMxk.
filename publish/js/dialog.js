(function (S) {
  var ui = null;
  var resolver = null;

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  }

  function ensureDialog() {
    if (ui) return ui;
    var root = document.createElement('div');
    root.className = 'app-dialog-overlay';
    root.hidden = true;
    root.innerHTML =
      '<form class="app-dialog" id="appDialogBox">' +
      '<h3 id="appDialogTitle"></h3>' +
      '<p id="appDialogMessage"></p>' +
      '<input id="appDialogInput" class="app-dialog-input">' +
      '<div class="app-dialog-actions">' +
      '<button type="button" class="btn ghost" id="appDialogCancel">取消</button>' +
      '<button type="submit" class="btn primary" id="appDialogOk">确定</button>' +
      '</div></form>';
    document.body.appendChild(root);
    ui = {
      root: root,
      box: root.querySelector('#appDialogBox'),
      title: root.querySelector('#appDialogTitle'),
      message: root.querySelector('#appDialogMessage'),
      input: root.querySelector('#appDialogInput'),
      cancel: root.querySelector('#appDialogCancel'),
      ok: root.querySelector('#appDialogOk')
    };
    ui.cancel.addEventListener('click', function () { closeDialog(false); });
    ui.box.addEventListener('submit', function (e) {
      e.preventDefault();
      closeDialog(ui.input.hidden ? true : ui.input.value);
    });
    root.addEventListener('pointerdown', function (e) {
      if (e.target === root) closeDialog(false);
    });
    document.addEventListener('keydown', function (e) {
      if (!root.hidden && e.key === 'Escape') closeDialog(false);
    });
    return ui;
  }

  function closeDialog(value) {
    var done = resolver;
    resolver = null;
    if (ui) ui.root.hidden = true;
    if (done) done(value);
  }

  function openDialog(opts) {
    var d = ensureDialog();
    if (resolver) closeDialog(false);
    d.title.textContent = opts.title || '确认';
    d.message.innerHTML = esc(opts.message || '').replace(/\n/g, '<br>');
    d.input.hidden = !opts.input;
    d.input.value = opts.value || '';
    d.input.placeholder = opts.placeholder || '';
    d.cancel.hidden = !!opts.hideCancel;
    d.cancel.textContent = opts.cancelText || '取消';
    d.ok.textContent = opts.okText || '确定';
    d.root.hidden = false;
    requestAnimationFrame(function () {
      if (opts.input) d.input.focus();
      else d.ok.focus();
    });
    return new Promise(function (resolve) { resolver = resolve; });
  }

  S.uiAlert = function (message, title) {
    return openDialog({ title: title || '提示', message: message, hideCancel: true, okText: '知道了' });
  };

  S.uiConfirm = function (message, title, opts) {
    opts = opts || {};
    return openDialog({
      title: title || '确认',
      message: message,
      okText: opts.okText || '确定',
      cancelText: opts.cancelText || '取消'
    });
  };

  S.uiPrompt = function (message, value, opts) {
    opts = opts || {};
    return openDialog({
      title: opts.title || '输入',
      message: message,
      value: value || '',
      input: true,
      placeholder: opts.placeholder || '',
      okText: opts.okText || '确定',
      cancelText: opts.cancelText || '取消'
    });
  };
})(window.DzmmStudio);
