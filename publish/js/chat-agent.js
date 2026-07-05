(function (S) {
  S.applyFileContent = function (filename, content) {
    S.setProjectFile(filename.trim(), content, { select: true });
  };

  S.buildApiMessages = function () {
    var tools = (S.TOOL_PROMPT || '');
    var rules = S.state.api && S.state.api.assistantRules ? '【用户自定义助手规则】\n' + S.state.api.assistantRules : '';
    var latest = '';
    for (var i = S.state.chat.messages.length - 1; i >= 0; i--) {
      var m = S.state.chat.messages[i];
      if (m.role === 'user' && m.content) { latest = m.content; break; }
    }
    var ws = S.buildWorkspaceContext(latest);
    var sys = [tools, rules, ws].filter(Boolean).join('\n\n');
    var out = sys ? [{ role: 'system', content: sys }] : [];
    S.state.chat.messages.forEach(function (m) {
      if (m.streaming || !m.content) return;
      out.push({ role: m.role, content: m.content });
    });
    return out;
  };

  S.getChatModel = function () {
    var api = S.state.api;
    if (api.mode === 'openai') {
      var sel = document.getElementById('apiModelSelect');
      var manual = document.getElementById('apiModelManual');
      if (sel && sel.value === '__manual__' && manual) return manual.value.trim();
      return api.model || '';
    }
    return api.model || '';
  };
})(window.DzmmStudio);
