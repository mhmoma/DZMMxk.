(function (S) {
  S.TOOL_PROMPT = [
    '【工作区工具 · 浏览器会执行】',
    '工具说明：',
    '1. 只有 write_file 工具块会写入工作区；普通聊天文字只会显示在对话里。',
    '2. 当你决定创建或更新文件时，请使用 write_file 工具块。',
    '3. 一次回复可以包含一个或多个 write_file 工具块。',
    '4. 文件路径使用清单中的输出文件名，例如 背景设定.yaml。',
    '5. 修改已有文件时，建议先 read_file 或 search_files，再用 replace_in_file 做精确替换。',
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
    '<<<TOOL:replace_in_file>>>',
    '{"path":"文件名","find":"要替换的原文","replace":"替换后的文本"}',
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
      return body ? '文件: ' + path + '\n---\n' + body : '(文件不存在或为空)';
    }
    if (name === 'write_file') {
      var fn = args.path;
      if (!fn) return '错误: 缺少 path';
      var content = args.content != null ? args.content : '';
      var ok = S.wsWrite(fn, content, {
        source: 'ai',
        select: !S.state.activeFile || S.state.activeFile === fn
      });
      if (!ok) return '未写入 ' + fn + '：文件名无效、内容未变化或内容被守卫拒绝';
      return '已写入 ' + fn + '（' + content.length + ' 字）';
    }
    if (name === 'replace_in_file') {
      var rPath = args.path;
      var find = args.find != null ? String(args.find) : '';
      var replacement = args.replace != null ? String(args.replace) : '';
      if (!rPath) return '错误: 缺少 path';
      if (!find) return '错误: 缺少 find';
      var oldBody = S.wsRead(rPath);
      if (!oldBody) return '错误: 文件不存在或为空: ' + rPath;
      var parts = oldBody.split(find);
      var hits = parts.length - 1;
      if (hits === 0) return '错误: 未找到要替换的原文，请先 read_file 确认精确文本';
      if (hits > 1) return '错误: 原文匹配 ' + hits + ' 处，请提供更长、更唯一的 find';
      var newBody = parts.join(replacement);
      var active = S.state && S.state.activeFile;
      var changed = S.wsWrite(rPath, newBody, { source: 'ai', select: active === rPath });
      if (!changed) return '未修改 ' + rPath + '：内容未变化或被守卫拒绝';
      return '已精确替换 ' + rPath + '（1 处）';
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
