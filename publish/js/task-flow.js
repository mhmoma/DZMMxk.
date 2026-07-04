(function (S) {
  function norm(name) {
    return S.normWsPath ? S.normWsPath(name) : String(name || '').trim();
  }

  function taskFiles() {
    return (S.state.taskChecklist || []).filter(function (it) { return it.file; }).map(function (it) { return it.file; });
  }

  S.beginTaskTurn = function (file, opts) {
    opts = opts || {};
    S.state.taskTurnActive = true;
    S.state.taskExpectedForced = !!opts.force;
    S.state.taskExpectedFile = file ? norm(file) : (S.getNextPendingTaskFile ? S.getNextPendingTaskFile() : '');
  };

  S.endTaskTurn = function () {
    S.state.taskTurnActive = false;
    S.state.taskExpectedForced = false;
  };

  S.currentTaskFile = function () {
    var f = S.state.taskExpectedFile || '';
    if (f && S.state.taskExpectedForced) return f;
    if (f && (!S.isTaskFileDone || !S.isTaskFileDone(f))) return f;
    return S.getNextPendingTaskFile ? S.getNextPendingTaskFile() : '';
  };

  S.taskDirectiveFromUser = function (text) {
    if (!S.state.taskChecklist || !S.state.taskChecklist.length) return '';
    var t = String(text || '');
    var hit = taskFiles().find(function (file) {
      var base = file.replace(/\.(ya?ml|md)$/i, '').replace(/^角色设定_/, '');
      return t.indexOf(file) >= 0 || (base && t.indexOf(base) >= 0);
    });
    if (!hit) return '';
    S.beginTaskTurn(hit, { force: true });
    return '继续下一项：用户点名要求处理输出文件 `' + hit + '`。本轮只能创建或修改这个文件，必须使用 write_file 或精确修改工具写入工作区。';
  };

  S.taskToolGuard = function (call) {
    if (!S.isTaskTurn || !S.isTaskTurn() || !S.isMutatingTool || !S.isMutatingTool(call.name)) return '';
    var expected = S.currentTaskFile ? S.currentTaskFile() : '';
    if (!expected) return '';
    var args = S.parseToolArgs ? S.parseToolArgs(call.name, call.raw) : {};
    var path = norm(args.path || '');
    if (path && path !== expected) return '错误: 当前任务锁定为 ' + expected + '，不能写入 ' + path + '。请改写当前任务文件。';
    return '';
  };

  var oldExecute = S.executeTool;
  S.executeTool = function (call) {
    var blocked = S.taskToolGuard ? S.taskToolGuard(call) : '';
    if (blocked) return blocked;
    return oldExecute(call);
  };
})(window.DzmmStudio);
