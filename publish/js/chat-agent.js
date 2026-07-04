(function (S) {
  S.applyFileContent = function (filename, content) {
    S.setProjectFile(filename.trim(), content, { select: true });
  };

  S.buildApiMessages = function () {
    var tools = (S.TOOL_PROMPT || '');
    var ws = S.buildWorkspaceContext();
    var sys = [tools, ws].filter(Boolean).join('\n\n');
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
