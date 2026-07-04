(function (S) {
  function trim(s) {
    return String(s || '').trim();
  }

  function confirmLike(text) {
    return /^(继续|继续吧|继续精简|下一步|可以|可以吧|好|好的|好地呢|行|嗯|同意|统一|执行|执行吧|开始|干啊)$/.test(trim(text));
  }

  function editVerb(text) {
    return /精简|压缩|缩减|删减|修改|改写|重写|优化|润色|调整|统一|覆盖|处理/.test(String(text || ''));
  }

  function allFiles() {
    var out = [];
    if (S.listProjectFiles) out = out.concat(S.listProjectFiles());
    if (S.state.taskChecklist) {
      S.state.taskChecklist.forEach(function (it) { if (it.file) out.push(it.file); });
    }
    return out.filter(function (f, i, a) { return f && a.indexOf(f) === i; });
  }

  function aliases(file) {
    var base = file.replace(/\.(ya?ml|md)$/i, '');
    var short = base.replace(/^(角色设定|对话补充|阶段设定|玩家角色|角色采访)_/, '');
    return [file, base, short].filter(function (v, i, a) {
      return v && a.indexOf(v) === i;
    });
  }

  function topicHit(text, files) {
    var topics = ['阶段设定', '对话补充', '角色设定', '玩家角色', '角色采访', '背景设定', '开场白', '对话示例', '规则', '创作者注释'];
    for (var i = 0; i < topics.length; i++) {
      if (text.indexOf(topics[i]) < 0) continue;
      var matches = files.filter(function (f) {
        return f.indexOf(topics[i]) === 0 || f === topics[i] + '.yaml' || f === topics[i] + '.md';
      });
      if (matches.length === 1) return matches[0];
    }
    return '';
  }

  S.resolveMentionedWorkspaceFile = function (text) {
    var t = trim(text);
    var files = allFiles();
    var exact = files.filter(function (f) { return t.indexOf(f) >= 0; });
    if (exact.length === 1) return exact[0];
    var loose = files.filter(function (f) {
      return aliases(f).some(function (a) { return a && t.indexOf(a) >= 0; });
    });
    if (loose.length === 1) return loose[0];
    return topicHit(t, files);
  };

  function makeInstruction(text, file) {
    var clean = trim(text).replace(/\s+/g, ' ');
    var i = clean.indexOf(file);
    if (i > 80) clean = clean.slice(i - 80);
    if (clean.length > 220) clean = clean.slice(0, 220);
    return clean;
  }

  S.capturePendingEditAction = function (text) {
    var t = trim(text);
    if (!editVerb(t) || !/建议|接下来|下一步|我将|我会|目标|回复|同意|请/.test(t)) return;
    var file = S.resolveMentionedWorkspaceFile ? S.resolveMentionedWorkspaceFile(t) : '';
    if (!file) return;
    S.state.pendingEditAction = {
      file: file,
      instruction: makeInstruction(t, file),
      ts: Date.now()
    };
  };

  S.resolvePendingEditIntent = function (text) {
    var pending = S.state.pendingEditAction;
    if (!pending || !pending.file) return null;
    var raw = trim(text);
    var mentioned = S.resolveMentionedWorkspaceFile ? S.resolveMentionedWorkspaceFile(raw) : '';
    if (mentioned && mentioned !== pending.file && editVerb(raw)) return null;
    if (!confirmLike(raw) && !(editVerb(raw) && /继续|接着|执行|开始|处理/.test(raw))) return null;
    S.state.pendingEditAction = null;
    if (S.beginTaskTurn) S.beginTaskTurn(pending.file, { force: true });
    var prompt = S.buildTaskPrompt ? S.buildTaskPrompt(pending.file, true) : '';
    return {
      kind: 'modify_file',
      hidden: prompt + '\n用户已确认执行上一轮建议：' + (pending.instruction || '修改该文件') + '\n先 read_file 查看当前内容，再写入确实变化后的完整文件。'
    };
  };

  var oldNeedsRepair = S.needsToolJsonRepair;
  S.needsToolJsonRepair = function (text) {
    if (/tool_code|read_file\s*\(|write_file\s*\(/.test(String(text || ''))) return true;
    return oldNeedsRepair ? oldNeedsRepair(text) : false;
  };
})(window.DzmmStudio);
