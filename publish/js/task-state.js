(function (S) {
  S.taskState = function () {
    var list = S.state.taskChecklist || [];
    var next = S.getNextPendingTaskFile ? S.getNextPendingTaskFile() : '';
    var done = list.filter(function (it) { return it.done; }).length;
    return { active: !!list.length, nextFile: next, done: done, total: list.length };
  };

  S.isTaskTurn = function () {
    if (S.state.taskTurnActive && S.state.taskExpectedFile && S.currentTaskFile && S.currentTaskFile()) return true;
    for (var i = S.state.chat.messages.length - 1; i >= 0; i--) {
      var m = S.state.chat.messages[i];
      if (m.role !== 'user') continue;
      var c = String(m.content || '');
      if (c.indexOf('【工具执行结果】') === 0 || c.indexOf('【工具协议错误】') === 0) continue;
      return c.indexOf('# DZMM 角色卡创作任务清单') === 0 || c.indexOf('继续下一项：') === 0;
    }
    return false;
  };

  S.markPartialDraft = function (file) {
    if (!file) return;
    S.state.partialDraft = { file: S.normWsPath ? S.normWsPath(file) : file, ts: Date.now() };
  };

  S.consumePartialDraft = function () {
    var d = S.state.partialDraft;
    S.state.partialDraft = null;
    return d || null;
  };

  S.hasPartialDraft = function () {
    return !!(S.state.partialDraft && S.state.partialDraft.file);
  };
})(window.DzmmStudio);
