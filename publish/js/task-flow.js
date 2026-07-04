(function (S) {
  function norm(name) {
    return S.normWsPath ? S.normWsPath(name) : String(name || '').trim();
  }

  function taskFiles() {
    return (S.state.taskChecklist || []).filter(function (it) { return it.file; }).map(function (it) { return it.file; });
  }

  function editableFiles() {
    var out = taskFiles();
    if (S.listProjectFiles) out = out.concat(S.listProjectFiles());
    return out.filter(function (f, i, a) { return f && a.indexOf(f) === i; });
  }

  function inTaskList(file) {
    var f = norm(file);
    return taskFiles().indexOf(f) >= 0;
  }

  function continueLike(text) {
    return /^(继续|下一步|继续下一项|可以|好|好的|行|嗯|同意|继续吧)$/.test(String(text || '').trim());
  }

  function workspaceReply(text) {
    if (!/^(查看|列出|显示|看看)?\s*工作区(文件)?$|^工作区文件$|^list files$/i.test(String(text || '').trim())) return '';
    var files = S.listProjectFiles ? S.listProjectFiles() : [];
    if (!files.length) return '工作区为空。';
    return '工作区真实文件：\n' + files.map(function (f) {
      return '- `' + f + '`（' + ((S.wsRead && S.wsRead(f)) || '').length + ' 字）';
    }).join('\n');
  }

  function taskPrompt(file, forced) {
    var base = forced ? '用户要求修正输出文件' : '请按任务清单处理当前待办输出文件';
    return [
      '继续下一项：' + base + (file ? ' `' + file + '`' : '') + '。',
      file ? '本轮只能创建或修改这个文件。' : '本轮只能处理下一个未完成输出文件。',
      '必须使用 write_file 工具块写入工作区；普通回复不会写入。',
      '写入前以工作区文件和工具结果为准，不要相信聊天里曾经说过“已创建”。',
      forced ? '这是用户指定修改，不要推进任务清单下一项；必须根据最新纠错改变内容。' : '每轮只完成一个文件操作，写完后停止等待用户继续。',
      '不要保留与当前角色设定冲突的旧姓名、旧性别、旧关系；玩家统一用 {{user}}。'
    ].join('\n');
  }
  S.buildTaskPrompt = taskPrompt;

  function parseChecklistMarkdown(text) {
    var src = String(text || '');
    if (src.indexOf('# DZMM 角色卡创作任务清单') !== 0) return [];
    var found = [];
    src.replace(/\*\*输出文件：\*\*([^\n]+)/g, function (_, line) {
      line.replace(/`([^`]+\.(?:ya?ml|md))`/gi, function (m, file) {
        if (found.indexOf(file) < 0) found.push(file);
        return m;
      });
      return _;
    });
    return found;
  }

  S.setTaskChecklistFromMarkdown = function (text) {
    var files = parseChecklistMarkdown(text);
    if (!files.length) return false;
    S.state.taskChecklist = files.map(function (file) {
      return { file: file, label: file, virtual: '', done: false };
    });
    if (S.syncTaskChecklist) S.syncTaskChecklist();
    if (S.saveTaskChecklist) S.saveTaskChecklist();
    if (S.renderTaskChecklist) S.renderTaskChecklist();
    return true;
  };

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

  S.resolveTaskIntent = function (text) {
    var raw = String(text || '').trim();
    var direct = workspaceReply(raw);
    if (direct) return { kind: 'direct', reply: direct };
    if (raw.indexOf('# DZMM 角色卡创作任务清单') === 0) {
      S.state.pendingEditAction = null;
      if (S.setTaskChecklistFromMarkdown) S.setTaskChecklistFromMarkdown(raw);
      var first = S.getNextPendingTaskFile ? S.getNextPendingTaskFile() : '';
      if (S.beginTaskTurn) S.beginTaskTurn(first);
      return { kind: 'start_task', hidden: taskPrompt(first, false) };
    }
    var pending = S.resolvePendingEditIntent ? S.resolvePendingEditIntent(raw) : null;
    if (pending) return pending;
    if (continueLike(raw) && S.state.taskChecklist && S.state.taskChecklist.length) {
      var next = S.getNextPendingTaskFile ? S.getNextPendingTaskFile() : '';
      if (!next) return { kind: 'direct', reply: '当前任务清单没有下一个待写文件。需要修改某个文件时，请直接说文件名，例如“修改角色设定_主角.yaml”；如果只剩导出项，请直接使用导出 PNG。' };
      if (S.beginTaskTurn) S.beginTaskTurn(next);
      return { kind: 'continue_task', hidden: taskPrompt(next, false) };
    }
    var directive = S.taskDirectiveFromUser ? S.taskDirectiveFromUser(raw) : '';
    if (directive) return { kind: 'modify_file', hidden: directive };
    return { kind: 'none' };
  };

  S.taskDirectiveFromUser = function (text) {
    var t = String(text || '');
    var hit = S.resolveMentionedWorkspaceFile ? S.resolveMentionedWorkspaceFile(t) : '';
    if (!hit) hit = editableFiles().find(function (file) {
      var base = file.replace(/\.(ya?ml|md)$/i, '').replace(/^角色设定_/, '');
      return t.indexOf(file) >= 0 || (base && t.indexOf(base) >= 0);
    });
    if (!hit && /没(有)?(改|更新|写入)|不对|错了|重新|重写|哪来的|根据模板改|按模板改/.test(t)) {
      var active = S.state.activeFile || '';
      if (active && editableFiles().indexOf(active) >= 0) hit = active;
    }
    if (!hit) return '';
    S.state.pendingEditAction = null;
    S.beginTaskTurn(hit, { force: true });
    return taskPrompt(hit, true);
  };

  S.taskToolGuard = function (call) {
    if (!S.isTaskTurn || !S.isTaskTurn() || !S.isMutatingTool || !S.isMutatingTool(call.name)) return '';
    var expected = S.currentTaskFile ? S.currentTaskFile() : '';
    var args = S.parseToolArgs ? S.parseToolArgs(call.name, call.raw) : {};
    var path = norm(args.path || '');
    if (path && !inTaskList(path) && !(S.state.taskExpectedForced && expected && path === expected)) return '错误: `' + path + '` 不在当前任务清单输出文件中，不能写入。请只处理清单里的待办文件。';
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
