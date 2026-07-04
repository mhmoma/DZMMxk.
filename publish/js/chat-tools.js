(function (S) {
  S.TOOL_PROMPT = [
    '【工作区工具 · 浏览器会执行】',
    '执行规则：',
    '1. 收到“# DZMM 角色卡创作任务清单”后，必须立即按清单创作文件。',
    '2. 不要只说已阅读、将开始、需要确认；除非缺少作品名，否则直接写入工作区。',
    '3. 每次回复至少输出一个 write_file 工具块；内容较长时先写第一个未完成文件。',
    '4. 文件内容必须放进工具块，普通聊天文字不会进入工作区。',
    '工具格式：',
    '<<<TOOL:list_files>>>',
    '{}',
    '<<<END_TOOL>>>',
    '<<<TOOL:read_file>>>',
    '{"path":"文件名"}',
    '<<<END_TOOL>>>',
    '<<<TOOL:search_files>>>',
    '{"query":"关键词"}',
    '<<<END_TOOL>>>',
    '<<<TOOL:write_file>>>',
    'path: 文件名',
    '---',
    '文件完整内容',
    '<<<END_TOOL>>>',
    '兼容：===FILE:文件名=== ... ===END==='
  ].join('\n');

  S.parseToolCalls = function (text) {
    var calls = [];
    var re = /<<<TOOL:([a-z_]+)>>>\s*([\s\S]*?)<<<END_TOOL>>>/g;
    var m;
    while ((m = re.exec(String(text || ''))) !== null) {
      calls.push({ name: m[1], raw: m[2].trim() });
    }
    return calls;
  };

  S.parseToolArgs = function (name, raw) {
    if (name === 'write_file') {
      var wm = raw.match(/^path:\s*(.+?)\r?\n---\r?\n([\s\S]*)$/);
      if (wm) return { path: wm[1].trim(), content: wm[2] };
    }
    try {
      return JSON.parse(raw);
    } catch (_) { /* fall through */ }
    if (name === 'read_file') return { path: raw.trim() };
    if (name === 'search_files') return { query: raw.trim() };
    return {};
  };

  S.searchProjectFiles = function (query) {
    var files = S.listProjectFiles();
    var esc = String(query || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (!esc) return '缺少搜索词';
    var re = new RegExp(esc, 'gi');
    var lines = [];
    files.forEach(function (fname) {
      var text = S.wsRead(fname);
      var hits = [];
      text.split('\n').forEach(function (row, i) {
        re.lastIndex = 0;
        if (re.test(row)) hits.push((i + 1) + ': ' + row.trim().slice(0, 140));
      });
      if (hits.length) lines.push('## ' + fname + '\n' + hits.slice(0, 25).join('\n'));
    });
    return lines.length ? lines.join('\n\n') : '未找到: ' + query;
  };

  S.executeTool = function (call) {
    var name = call.name;
    var args = S.parseToolArgs(name, call.raw);

    if (name === 'list_files') {
      var files = S.listProjectFiles();
      if (!files.length) return '(工作区为空)';
      return files.map(function (f) {
        return f + ' (' + S.wsRead(f).length + ' 字)';
      }).join('\n');
    }
    if (name === 'read_file') {
      var path = args.path;
      if (!path) return '错误: 缺少 path';
      var body = S.wsRead(path);
      return body || '(文件不存在或为空)';
    }
    if (name === 'write_file') {
      var fn = args.path;
      if (!fn) return '错误: 缺少 path';
      var content = args.content != null ? args.content : '';
      S.wsWrite(fn, content, {
        source: 'ai',
        select: !S.state.activeFile || S.state.activeFile === fn
      });
      return '已写入 ' + fn + '（' + content.length + ' 字）';
    }
    if (name === 'search_files') {
      return S.searchProjectFiles(args.query);
    }
    return '错误: 未知工具 ' + name;
  };

  S.stripToolBlocks = function (text) {
    return String(text || '').replace(/<<<TOOL:[a-z_]+>>>\s*[\s\S]*?<<<END_TOOL>>>/g, '').trim();
  };

  S.formatToolResults = function (results) {
    return results.map(function (r) {
      var body = typeof r.result === 'string' ? r.result : JSON.stringify(r.result);
      return '### ' + r.name + '\n' + body;
    }).join('\n\n');
  };
})(window.DzmmStudio);
