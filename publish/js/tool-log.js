(function (S) {
  S.TOOL_LOG_LIMIT = 80;

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  }

  S.logToolEvent = function (event) {
    if (!S.state.toolLog) S.state.toolLog = [];
    var item = Object.assign({
      ts: new Date().toLocaleTimeString(),
      tool: '',
      status: 'info',
      file: '',
      message: ''
    }, event || {});
    S.state.toolLog.unshift(item);
    S.state.toolLog = S.state.toolLog.slice(0, S.TOOL_LOG_LIMIT);
    if (S.renderToolLog) S.renderToolLog();
  };

  S.renderToolLog = function () {
    var box = document.getElementById('toolLogPanel');
    if (!box) return;
    var list = S.state.toolLog || [];
    if (!list.length) {
      box.innerHTML = '<p class="tool-log-empty">暂无工具执行记录</p>';
      return;
    }
    box.innerHTML = list.map(function (it) {
      return '<div class="tool-log-item ' + esc(it.status) + '">' +
        '<span class="tool-log-time">' + esc(it.ts) + '</span>' +
        '<strong>' + esc(it.tool || 'tool') + '</strong>' +
        (it.file ? '<code>' + esc(it.file) + '</code>' : '') +
        '<p>' + esc(it.message) + '</p>' +
      '</div>';
    }).join('');
  };

  S.initToolLog = function () {
    var btn = document.getElementById('btnToolLog');
    var box = document.getElementById('toolLogPanel');
    if (btn && box) {
      btn.addEventListener('click', function () {
        box.hidden = !box.hidden;
        if (!box.hidden) S.renderToolLog();
      });
    }
  };
})(window.DzmmStudio);
