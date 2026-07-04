(function (S) {
  function norm(name) {
    return S.normWsPath ? S.normWsPath(name) : String(name || '').trim();
  }

  function taskFiles() {
    return (S.state.taskChecklist || []).filter(function (it) { return it.file; }).map(function (it) { return it.file; });
  }

  function inTaskList(file) {
    var f = norm(file);
    return taskFiles().indexOf(f) >= 0;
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
    if (f && !inTaskList(f)) return '';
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
    if (!hit && /没(有)?(改|更新|写入)|不对|错了|重新|重写|哪来的|根据模板改|按模板改/.test(t)) {
      var active = S.state.activeFile || '';
      if (active && inTaskList(active)) hit = active;
    }
    if (!hit) return '';
    S.beginTaskTurn(hit, { force: true });
    return '继续下一项：用户要求修正输出文件 `' + hit + '`。本轮只能创建或修改这个文件，必须先依据工作区现有内容和用户最新纠错重写；不要推进任务清单下一项；不要保留与当前角色设定冲突的旧姓名、旧性别、旧关系，玩家统一用 {{user}}。';
  };

  S.taskToolGuard = function (call) {
    if (!S.isTaskTurn || !S.isTaskTurn() || !S.isMutatingTool || !S.isMutatingTool(call.name)) return '';
    var expected = S.currentTaskFile ? S.currentTaskFile() : '';
    var args = S.parseToolArgs ? S.parseToolArgs(call.name, call.raw) : {};
    var path = norm(args.path || '');
    if (path && !inTaskList(path)) return '错误: `' + path + '` 不在当前任务清单输出文件中，不能写入。请只处理清单里的待办文件。';
    if (!expected) return '错误: 当前任务清单没有待处理的输出文件，禁止继续写入；请总结已完成内容或等待用户新建任务。';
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
