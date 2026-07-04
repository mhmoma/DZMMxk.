(function (S) {
  S.taskState = function () {
    var list = S.state.taskChecklist || [];
    var next = S.getNextPendingTaskFile ? S.getNextPendingTaskFile() : '';
    var done = list.filter(function (it) { return it.done; }).length;
    return { active: !!list.length, nextFile: next, done: done, total: list.length };
  };

  S.isTaskTurn = function () {
    return !!(S.state.taskTurnActive && S.state.taskExpectedFile && S.currentTaskFile && S.currentTaskFile());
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
