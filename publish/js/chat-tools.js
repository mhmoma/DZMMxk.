(function (S) {
  function decodeToolText(text) {
    var s = String(text || '');
    for (var i = 0; i < 2; i++) {
      s = s.replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");
    }
    return s;
  }

  S.decodeToolText = decodeToolText;

  S.parseToolCalls = function (text) {
    var calls = [];
    text = decodeToolText(text);
    var re = /<<<TOOL[:：]\s*([a-z_]+)>>>\s*([\s\S]*?)<<<END_TOOL>>>/g;
    var m;
    while ((m = re.exec(String(text || ''))) !== null) {
      calls.push({ name: m[1], raw: m[2].trim() });
    }
    return calls;
  };

  S.parsePartialToolCalls = function (text) {
    text = decodeToolText(text);
    var i = Math.max(text.lastIndexOf('<<<TOOL:write_file>>>'), text.lastIndexOf('<<<TOOL：write_file>>>'));
    if (i < 0 || text.indexOf('<<<END_TOOL>>>', i) >= 0) return [];
    var tail = text.slice(i).replace(/<\/?code>/gi, '');
    var m = tail.match(/^<<<TOOL[:：]\s*write_file>>>\s*path\s*[:：]\s*(.+?)\r?\n---\r?\n([\s\S]*)$/);
    if (!m || !String(m[2] || '').trim()) return [];
    return [{ name: 'write_file', raw: 'path: ' + m[1].trim() + '\n---\n' + m[2], partial: true }];
  };

  S.parseToolArgs = function (name, raw) {
    if (name === 'write_file') {
      var wm = raw.match(/^path\s*[:：]\s*(.+?)\r?\n---\r?\n([\s\S]*)$/);
      if (wm) return { path: wm[1].trim(), content: wm[2] };
    }
    try {
      return JSON.parse(raw.replace(/：/g, ':'));
    } catch (_) { /* fall through */ }
    if (name === 'read_file') return { path: raw.trim() };
    if (name === 'search_files') return { query: raw.trim() };
    return {};
  };

  function readAnyFile(path) {
    var p = String(path || '').trim().replace(/\\/g, '/');
    if (p.indexOf('基础模板/') === 0 && S.getBuiltinTemplate) {
      return S.getBuiltinTemplate(p.split('/').pop());
    }
    return S.wsRead(path);
  }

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
      var body = readAnyFile(path);
      return body ? '文件: ' + path + '\n---\n' + body : '(文件不存在或为空)';
    }
    if (name === 'read_file_lines') {
      var lp = args.path;
      if (!lp) return '错误: 缺少 path';
      var lb = readAnyFile(lp);
      if (!lb) return '(文件不存在或为空)';
      var rows = lb.split('\n');
      var start = Math.max(1, parseInt(args.start, 10) || 1);
      var end = Math.min(rows.length, parseInt(args.end, 10) || Math.min(rows.length, start + 79));
      if (end < start) end = start;
      return '文件: ' + lp + ' 行 ' + start + '-' + end + '\n---\n' + rows.slice(start - 1, end).map(function (row, i) {
        return String(start + i).padStart(4, ' ') + ' | ' + row;
      }).join('\n');
    }
    if (name === 'write_file') {
      var fn = args.path;
      if (!fn) return '错误: 缺少 path';
      var content = args.content != null ? args.content : '';
      if (!String(content).trim()) return '错误: write_file content 为空，请提供完整文件正文';
      var ok = S.wsWrite(fn, content, {
        source: 'ai',
        select: !S.state.activeFile || S.state.activeFile === fn
      });
      if (!ok) {
        var expected = S.sanitizeWriteBody ? S.sanitizeWriteBody(content, fn) : String(content);
        if (expected !== null && S.wsRead(fn) === expected) {
          return S.state && S.state.taskExpectedForced ? '错误: ' + fn + ' 内容没有变化；用户要求的是修改，请根据最新纠错重写后再写入。' : '已写入 ' + fn + '（内容已存在）';
        }
      }
      if (!ok) return '未写入 ' + fn + '：文件名无效、内容未变化或格式校验未通过';
      var q = S.assessFileQuality ? S.assessFileQuality(fn, S.wsRead(fn)) : { ok: true, issues: [] };
      if (!q.ok) return '错误: ' + fn + ' 质量未达标：' + q.issues.join('；') + '。请重写完整文件。';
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
      if (!changed) return '未修改 ' + rPath + '：内容未变化或格式校验未通过';
      return '已精确替换 ' + rPath + '（1 处）';
    }
    if (name === 'insert_in_file') {
      var iPath = args.path;
      var anchor = args.anchor != null ? String(args.anchor) : '';
      var pos = args.position === 'before' ? 'before' : 'after';
      var text = args.text != null ? String(args.text) : '';
      if (!iPath) return '错误: 缺少 path';
      if (!anchor) return '错误: 缺少 anchor';
      if (!text) return '错误: 缺少 text';
      var iBody = S.wsRead(iPath);
      if (!iBody) return '错误: 文件不存在或为空: ' + iPath;
      var iParts = iBody.split(anchor);
      var iHits = iParts.length - 1;
      if (iHits === 0) return '错误: 未找到锚点，请先 read_file_lines 确认精确文本';
      if (iHits > 1) return '错误: 锚点匹配 ' + iHits + ' 处，请提供更唯一的 anchor';
      var inserted = pos === 'before' ? iParts[0] + text + anchor + iParts[1] : iParts[0] + anchor + text + iParts[1];
      var iActive = S.state && S.state.activeFile;
      var iChanged = S.wsWrite(iPath, inserted, { source: 'ai', select: iActive === iPath });
      if (!iChanged) return '未插入 ' + iPath + '：内容未变化或格式校验未通过';
      return '已在 ' + iPath + ' 的锚点' + (pos === 'before' ? '前' : '后') + '插入内容';
    }
    if (name === 'append_file') {
      var aPath = args.path;
      var aText = args.text != null ? String(args.text) : '';
      if (!aPath) return '错误: 缺少 path';
      if (!aText) return '错误: 缺少 text';
      var aBody = S.wsRead(aPath);
      var sep = aBody && !aBody.endsWith('\n') ? '\n' : '';
      var aActive = S.state && S.state.activeFile;
      var aChanged = S.wsWrite(aPath, aBody + sep + aText, { source: 'ai', select: aActive === aPath });
      if (!aChanged) return '未追加 ' + aPath + '：文件名无效、内容未变化或格式校验未通过';
      return '已追加 ' + aPath + '（' + aText.length + ' 字）';
    }
    if (name === 'delete_file') {
      var dPath = args.path;
      if (!dPath) return '错误: 缺少 path';
      if (!S.wsDelete || !S.wsDelete(dPath, { source: 'ai' })) return '错误: 文件不存在或无法删除: ' + dPath;
      return '已删除 ' + dPath;
    }
    if (name === 'search_files') {
      return S.searchProjectFiles(args.query);
    }
    return '错误: 未知工具 ' + name;
  };

  S.stripToolBlocks = function (text) {
    return decodeToolText(text).replace(/<\/?code>/gi, '')
      .replace(/<<<TOOL[:：]\s*[a-z_]+>>>\s*[\s\S]*?<<<END_TOOL>>>/g, '')
      .replace(/<<<TOOL[:：]\s*write_file>>>[\s\S]*$/g, '').trim();
  };

  S.formatToolResults = function (results) {
    return results.map(function (r) {
      var body = typeof r.result === 'string' ? r.result : JSON.stringify(r.result);
      return '### ' + r.name + '\n' + body;
    }).join('\n\n');
  };
})(window.DzmmStudio);
