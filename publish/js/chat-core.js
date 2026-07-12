(function (S) {
  // ========== chat-agent.js ==========
    S.applyFileContent = function (filename, content) {
      S.setProjectFile(filename.trim(), content, { select: true });
    };

    S.getChatModel = function () {
      var api = S.state.api;
      var sel = document.getElementById('apiModelSelect');
      var manual = document.getElementById('apiModelManual');
      if (sel && sel.value === '__manual__' && manual) return manual.value.trim();
      return api.model || '';
    };

  // ========== chat-tools.js ==========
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

    function toolPathLine(raw) {
      var m = String(raw || '').match(/^path\s*[:：]\s*(.+?)\r?\n/m);
      return m ? m[1].trim() : '';
    }

    function stripEndTool(s) {
      return String(s || '').replace(/\s*<<<END_TOOL>>>[\s\S]*$/, '');
    }

    function normNewlines(s) {
      return String(s || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    }

    function fileLines(body) {
      return normNewlines(body).split('\n');
    }

    function resolveReadPath(args) {
      var p = args && args.path;
      p = p ? String(p).trim().replace(/\\/g, '/')
        : '';
      if (p && !(S.isVirtualTemplatePath && S.isVirtualTemplatePath(p)) && S.normWsPath) {
        p = S.normWsPath(p);
      }
      if (p) return p;
      if (S.state && S.state.activeFile) return S.state.activeFile;
      return '';
    }

    function pathMissingError(toolName) {
      var hints = [];
      if (S.state && S.state.activeFile) hints.push('当前打开: ' + S.state.activeFile);
      var msg = '错误: ' + toolName + ' 缺少 path，请显式指定文件名';
      if (hints.length) msg += '（可参考 ' + hints.join('；') + '）';
      return msg;
    }

    function bodyMatchesFile(path, expected) {
      var cur = normNewlines(S.wsRead(path));
      var exp = normNewlines(expected);
      if (cur === exp) return true;
      if (S.sanitizeWriteBody) {
        var cleaned = S.sanitizeWriteBody(expected, path);
        if (cleaned !== null && cur === normNewlines(cleaned)) return true;
      }
      return false;
    }

    function expectedWriteBody(path, body) {
      body = body != null ? String(body) : '';
      if (S.sanitizeWriteBody) {
        var cleaned = S.sanitizeWriteBody(body, path);
        if (cleaned === null) return null;
        return normNewlines(cleaned);
      }
      return normNewlines(body);
    }

    function verifyLineRange(path, start, end, text) {
      var rows = fileLines(S.wsRead(path));
      var expRows = fileLines(text);
      var actual = rows.slice(start - 1, end);
      if (actual.length !== expRows.length) {
        return {
          ok: false,
          detail: '第 ' + start + '-' + end + ' 行数量不符（期望 ' + expRows.length + ' 行，实际 ' + actual.length + ' 行）'
        };
      }
      for (var i = 0; i < expRows.length; i++) {
        if (normNewlines(actual[i]) !== normNewlines(expRows[i])) {
          return {
            ok: false,
            detail: '第 ' + (start + i) + ' 行仍为「' + String(actual[i] || '').trim().slice(0, 80) +
              '」，期望「' + String(expRows[i] || '').trim().slice(0, 80) + '」'
          };
        }
      }
      return { ok: true };
    }

    function verifyFileBody(path, body) {
      var expected = expectedWriteBody(path, body);
      if (expected === null) return { ok: false, detail: '内容未通过格式校验' };
      if (normNewlines(S.wsRead(path)) === expected) return { ok: true };
      return { ok: false, detail: '写入后内容与预期不一致，请 read_file_lines 确认' };
    }

    S.cleanToolIntro = function (text) {
      return String(text || '')
        .replace(/###\s*执行过程[\s\S]*?(?=\n#{1,3}\s|\n\n[^✓✗\-•\d]|$)/g, '')
        .replace(/^✓\s+工具已执行.*$/gm, '')
        .replace(/^✓\s+.*(?:已替换|已读取|已写入|已修改|已更新|已追加|已删除).*$/gm, '')
        .replace(/^✗\s+.*$/gm, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    };

    function toolCallKey(call) {
      var a = S.parseToolArgs ? S.parseToolArgs(call.name, call.raw) : {};
      if (call.name === 'replace_lines') return call.name + '|' + (a.path || '') + '|' + a.start + '-' + a.end;
      if (call.name === 'replace_in_file') return call.name + '|' + (a.path || '') + '|' + String(a.find || '').slice(0, 48);
      if (call.name === 'read_file_lines') return call.name + '|' + (a.path || '') + '|' + (a.start || '') + '-' + (a.end || '');
      return call.name + '|' + (a.path || a.query || '');
    }

    function mergeToolCalls() {
      var out = [];
      var seen = {};
      for (var i = 0; i < arguments.length; i++) {
        var list = arguments[i];
        if (!list || !list.length) continue;
        list.forEach(function (c) {
          var k = toolCallKey(c);
          if (seen[k]) return;
          seen[k] = true;
          out.push(c);
        });
      }
      return out;
    }

    function splitCount(body, needle) {
      body = String(body || '');
      needle = String(needle || '');
      var hits = body.split(needle).length - 1;
      if (hits > 0) return { body: body, needle: needle, hits: hits };
      var nb = normNewlines(body);
      var nn = normNewlines(needle);
      if (nb !== body || nn !== needle) {
        hits = nb.split(nn).length - 1;
        if (hits > 0) return { body: nb, needle: nn, hits: hits };
      }
      return { body: body, needle: needle, hits: 0 };
    }

    function matchHint(body, find) {
      var first = String(find || '').split('\n')[0].trim();
      if (!first || first.length < 2) return '';
      var lines = fileLines(body);
      for (var i = 0; i < lines.length; i++) {
        if (lines[i].indexOf(first) < 0) continue;
        var s = Math.max(0, i - 1);
        var e = Math.min(lines.length, i + 2);
        return '参考片段（行 ' + (s + 1) + '-' + e + '）：\n' + lines.slice(s, e).map(function (row, j) {
          return (s + j + 1) + ' | ' + row;
        }).join('\n');
      }
      return '';
    }

    function parseFindReplaceBlock(raw) {
      var m = String(raw || '').match(/find:\s*\r?\n---\s*\r?\n([\s\S]*?)\r?\nreplace:\s*\r?\n---\s*\r?\n([\s\S]*)$/i);
      if (!m) return null;
      return { path: toolPathLine(raw), find: m[1], replace: stripEndTool(m[2]) };
    }

    function parseReplaceLinesBlock(raw) {
      var src = String(raw || '');
      var path = toolPathLine(src);
      var range = src.match(/(?:start\s*[:：]\s*(\d+)\s*\r?\n\s*end\s*[:：]\s*(\d+)|lines\s*[:：]\s*(\d+)\s*-\s*(\d+))/i);
      var containsM = src.match(/contains\s*[:：]\s*(.+?)\r?\n/i);
      var body = src.match(/\r?\n---\s*\r?\n([\s\S]*)$/);
      if (!path) return null;
      if (!range && !containsM && !body) return null;
      var out = { path: path };
      if (body && String(body[1] || '').trim()) {
        out.text = stripEndTool(body[1]);
      }
      if (range) {
        out.start = parseInt(range[1] || range[3], 10);
        out.end = parseInt(range[2] || range[4], 10);
      }
      if (containsM) out.contains = containsM[1].trim();
      var repM = src.match(/(?:replace|new|to)\s*[:：]\s*(.+?)(?:\r?\n|$)/i);
      if (repM && !out.text) out.replace = repM[1].trim();
      var findM = src.match(/(?:find|old|from)\s*[:：]\s*(.+?)(?:\r?\n|$)/i);
      if (findM) out.find = findM[1].trim();
      if (!out.text && !out.replace && !range && !containsM) return null;
      return out;
    }

    function parseInsertBlock(raw) {
      var m = String(raw || '').match(/anchor:\s*\r?\n---\s*\r?\n([\s\S]*?)\r?\n(?:position\s*[:：]\s*(\w+)\s*\r?\n)?text:\s*\r?\n---\s*\r?\n([\s\S]*)$/i);
      if (!m) return null;
      return {
        path: toolPathLine(raw),
        anchor: m[1],
        position: String(m[2] || 'after').toLowerCase() === 'before' ? 'before' : 'after',
        text: stripEndTool(m[3])
      };
    }

    function parseAppendBlock(raw) {
      var m = String(raw || '').match(/^path\s*[:：]\s*(.+?)\r?\n---\s*\r?\n([\s\S]*)$/);
      if (!m) return null;
      return { path: m[1].trim(), text: stripEndTool(m[2]) };
    }
  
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
  
    function findLinesWithNeedle(rows, needle) {
      needle = String(needle || '').trim();
      if (!needle) return [];
      var hits = [];
      rows.forEach(function (row, i) {
        if (String(row || '').indexOf(needle) >= 0) hits.push(i + 1);
      });
      return hits;
    }

    function resolveReplaceLineRange(rows, args) {
      var start = parseInt(args.start, 10) || 0;
      var end = parseInt(args.end, 10) || 0;
      var needle = String(args.contains || args.match || args.keyword || args.find_line || '').trim();
      if (needle) {
        var hits = findLinesWithNeedle(rows, needle);
        if (!hits.length) {
          return { error: '错误: 未找到包含「' + needle + '」的行。请 read_file_lines 或 search_files 确认行号。' };
        }
        if (!start && !end) {
          start = hits[0];
          end = hits[0];
        } else if (start && rows[start - 1] && rows[start - 1].indexOf(needle) < 0) {
          return {
            error: '错误: 第 ' + start + ' 行不含「' + needle + '」，该内容在第 ' + hits.join(', ') + ' 行。请改用正确行号或仅传 contains。'
          };
        }
      }
      if (!start || !end) {
        return { error: '错误: 需要 start/end 行号（1-based），或提供 contains 关键词自动定位行' };
      }
      return { start: start, end: end };
    }

    function pickTextField(args) {
      if (!args) return '';
      var keys = ['text', 'content', 'replacement', 'line', 'new_text', 'value', 'body', 'new_content', 'line_text', 'new_line', 'lines_text', 'data'];
      for (var i = 0; i < keys.length; i++) {
        if (args[keys[i]] != null && String(args[keys[i]])) return String(args[keys[i]]);
      }
      return '';
    }

    function inferReplaceLinesText(rows, start, end, args) {
      var slice = rows.slice(start - 1, end);
      var joined = slice.join('\n');
      if (!joined) return '';
      args = args || {};
      var find = String(args.find || args.old || args.from || args.search || '').trim();
      var repl = args.replace != null ? String(args.replace) : (args.new != null ? String(args.new) : (args.to != null ? String(args.to) : ''));
      if (!find || repl === '') return '';
      var match = splitCount(joined, find);
      if (match.hits === 1) return match.body.split(match.needle).join(repl);
      if (match.hits > 1) return '';
      if (joined.indexOf(find) >= 0) return joined.split(find).join(repl);
      return '';
    }

    function replaceLinesMissingTextHint(rows, start, end) {
      var span = end - start + 1;
      var head = '\n当前第 ' + start + '-' + end + ' 行（' + span + ' 行）缺少 text。';
      if (span > 15) {
        return head + '\n跨度过大：请用多次 str_replace，或 write 整页覆盖。';
      }
      return head;
    }

    function normalizeParsedArgs(name, args) {
      if (!args || typeof args !== 'object') return args || {};
      if (name === 'replace_lines') {
        if (args.text == null) {
          var t = pickTextField(args);
          if (t) args.text = t;
        }
        if ((args.start == null || args.end == null) && args.line != null) {
          var ln = parseInt(args.line, 10);
          if (ln) {
            if (args.start == null) args.start = ln;
            if (args.end == null) args.end = ln;
          }
        }
        if (!args.contains && !args.match && args.keyword) args.contains = args.keyword;
      }
      if (name === 'replace_in_file' && args.replace == null) {
        var r = args.replacement != null ? args.replacement : (args.new_text != null ? args.new_text : args.content);
        if (r != null) args.replace = String(r);
      }
      if ((name === 'append_file' || name === 'insert_in_file') && args.text == null) {
        var tx = pickTextField(args);
        if (tx) args.text = tx;
      }
      return args;
    }

    S.parseToolArgs = function (name, raw) {
      raw = String(raw || '');
      if (name === 'write_file') {
        var wm = raw.match(/^path\s*[:：]\s*(.+?)\r?\n---\r?\n([\s\S]*)$/);
        if (wm) return { path: wm[1].trim(), content: wm[2] };
      }
      if (name === 'replace_in_file') {
        var fr = parseFindReplaceBlock(raw);
        if (fr) return fr;
      }
      if (name === 'replace_lines') {
        var rl = parseReplaceLinesBlock(raw);
        if (rl) return rl;
      }
      if (name === 'insert_in_file') {
        var ins = parseInsertBlock(raw);
        if (ins) return ins;
      }
      if (name === 'append_file') {
        var ap = parseAppendBlock(raw);
        if (ap) return ap;
      }
      try {
        return normalizeParsedArgs(name, JSON.parse(raw.replace(/：/g, ':')));
      } catch (_) { /* fall through */ }
      if (name === 'read_file' || name === 'read_file_lines') {
        var lm = raw.match(/path\s*[:：]\s*(.+?)(?:\r?\n|$)/i);
        var sm = raw.match(/start\s*[:：]\s*(\d+)/i);
        var em = raw.match(/end\s*[:：]\s*(\d+)/i);
        if (lm) {
          var out = { path: lm[1].trim() };
          if (sm) out.start = parseInt(sm[1], 10);
          if (em) out.end = parseInt(em[1], 10);
          var qm = raw.match(/(?:query|keyword|search)\s*[:：]\s*(.+?)(?:\r?\n|$)/i);
          if (qm) out.query = qm[1].trim();
          return out;
        }
        return { path: raw.trim() };
      }
      if (name === 'find_in_file') {
        var fm = raw.match(/path\s*[:：]\s*(.+?)(?:\r?\n|$)/i);
        var fqm = raw.match(/(?:query|keyword|search)\s*[:：]\s*(.+?)(?:\r?\n|$)/i);
        if (fm) {
          return { path: fm[1].trim(), query: fqm ? fqm[1].trim() : raw.replace(fm[0], '').trim() };
        }
        return { query: raw.trim() };
      }
      if (name === 'search_files') return { query: raw.trim() };
      if (name === 'replace_lines') {
        var rpm = raw.match(/path\s*[:：]\s*(.+?)(?:\r?\n|$)/i);
        if (rpm) {
          var rpo = { path: rpm[1].trim() };
          var rsm = raw.match(/start\s*[:：]\s*(\d+)/i);
          var rem = raw.match(/end\s*[:：]\s*(\d+)/i);
          var rcm = raw.match(/contains\s*[:：]\s*(.+?)(?:\r?\n|$)/i);
          var rfm = raw.match(/(?:find|old|from)\s*[:：]\s*(.+?)(?:\r?\n|$)/i);
          var rrm = raw.match(/(?:replace|new|to)\s*[:：]\s*(.+?)(?:\r?\n|$)/i);
          var rtm = raw.match(/(?:text|content|replacement)\s*[:：]\s*([\s\S]*)$/i);
          if (rsm) rpo.start = parseInt(rsm[1], 10);
          if (rem) rpo.end = parseInt(rem[1], 10);
          if (rcm) rpo.contains = rcm[1].trim();
          if (rfm) rpo.find = rfm[1].trim();
          if (rrm) rpo.replace = rrm[1].trim();
          if (rtm) rpo.text = rtm[1].trim();
          return normalizeParsedArgs(name, rpo);
        }
      }
      return {};
    };
  
    function readVirtualFile(p) {
      p = String(p || '').trim().replace(/\\/g, '/');
      if (S.readVirtualTemplate) {
        var viaNaming = S.readVirtualTemplate(p);
        if (viaNaming) return viaNaming;
      }
      return null;
    }

    function virtualReadError(path) {
      path = String(path || '').trim().replace(/\\/g, '/');
      var hint = '';
      if (S.isVirtualTemplatePath && S.isVirtualTemplatePath(path) && S.parseVirtualTemplatePath) {
        var parsed = S.parseVirtualTemplatePath(path);
        if (parsed) {
          var prefix = parsed.kind === 'writing' ? S.PATH_WRITING : S.PATH_VARIABLE;
          hint = '应 read `' + prefix + '/' + parsed.key + '`';
        }
      } else if (S.templateRefForOutputFile) {
        var ref = S.templateRefForOutputFile(path);
        if (ref) hint = '应 read `' + ref + '`';
      }
      return hint ? ('错误: 无此指导模板 `' + path + '`，' + hint) : ('错误: 文件不存在或为空: ' + path);
    }

    function readAnyFile(path) {
      var p = String(path || '').trim().replace(/\\/g, '/');
      var virtual = readVirtualFile(p);
      if (virtual != null) return virtual;
      if (S.normWsPath) p = S.normWsPath(p);
      return S.wsRead(p);
    }
  
    S.searchProjectFiles = function (query) {
      return S.agentGrep({ pattern: query });
    };
  
    async function commitFileDelete(path) {
      path = String(path || '').trim();
      if (!path) return '错误: 缺少 path';
      if (S.normWsPath) path = S.normWsPath(path);
      if (agentDiskOn() && S.agentDiskDelete) {
        var d = await S.agentDiskDelete(path);
        if (!d.ok) return d.error || ('错误: 磁盘删除失败 ' + path);
        return '';
      }
      if (!S.wsDelete || !S.wsDelete(path, { source: 'ai' })) {
        return '错误: 文件不存在或无法删除: ' + path;
      }
      return '';
    }

    function formatReadOutput(path, body, opts) {
      opts = opts || {};
      var rows = fileLines(body);
      var total = rows.length;
      var start = Math.max(1, parseInt(opts.offset, 10) || 1);
      var limit = parseInt(opts.limit, 10) || 0;
      var end = limit > 0 ? Math.min(total, start + limit - 1) : total;
      if (end < start) end = start;
      var slice = rows.slice(start - 1, end);
      var numbered = slice.map(function (row, i) {
        return (start + i) + '|' + row;
      }).join('\n');
      var header = path + ' (' + start + '-' + end + ' of ' + total + ' lines)';
      var out = header + '\n' + numbered;
      if (end < total) {
        out += '\n...(共 ' + total + ' 行；read offset=' + (end + 1) + ' limit=N 续读)';
      }
      return out;
    }

    S.formatAgentRead = async function (path, offset, limit) {
      path = String(path || '').trim().replace(/\\/g, '/');
      if (path && !(S.isVirtualTemplatePath && S.isVirtualTemplatePath(path)) && S.normWsPath) {
        path = S.normWsPath(path);
      }
      if (!path) return pathMissingError('read');
      var loaded = await readFileBody(path);
      if (loaded.err) return loaded.err;
      if (!loaded.body && loaded.body !== '') return loaded.err || virtualReadError(path);
      return formatReadOutput(path, loaded.body, { offset: offset || 1, limit: limit || 0 });
    };

    function matchGlobPattern(fname, glob) {
      glob = String(glob || '').trim();
      if (!glob) return true;
      var esc = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
      try { return new RegExp('^' + esc + '$', 'i').test(fname); } catch (_) { return fname.indexOf(glob.replace(/\*/g, '')) >= 0; }
    }

    function buildGrepRegex(pattern, multiline) {
      pattern = String(pattern || '');
      try {
        return new RegExp(pattern, multiline ? 'gim' : 'gi');
      } catch (_) {
        var esc = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(esc, multiline ? 'gim' : 'gi');
      }
    }

    S.agentGrep = async function (opts) {
      opts = opts || {};
      var pattern = String(opts.pattern || '').trim();
      if (!pattern) return '错误: grep 缺少 pattern';
      var singlePath = opts.path ? String(opts.path).trim().replace(/\\/g, '/') : '';
      if (singlePath && !(S.isVirtualTemplatePath && S.isVirtualTemplatePath(singlePath)) && S.normWsPath) {
        singlePath = S.normWsPath(singlePath);
      }
      var glob = opts.glob || '';
      var headLimit = parseInt(opts.head_limit, 10) || 0;
      var ctxAfter = parseInt(opts.context_after != null ? opts.context_after : opts['-A'], 10) || 0;
      var ctxBefore = parseInt(opts.context_before != null ? opts.context_before : opts['-B'], 10) || 0;
      var ctxAround = parseInt(opts.context_around != null ? opts.context_around : opts['-C'], 10) || 0;
      if (ctxAround > 0) { ctxBefore = ctxAround; ctxAfter = ctxAround; }
      var multiline = !!opts.multiline;
      var re = buildGrepRegex(pattern, multiline);

      var fileNames = [];
      if (singlePath) {
        fileNames = [singlePath];
      } else if (agentDiskOn() && S.localFsFetchFileList) {
        var diskList = await S.localFsFetchFileList();
        fileNames = (diskList || []).map(function (f) { return f.name || f; }).filter(Boolean);
      }
      if (!fileNames.length) fileNames = S.listProjectFiles ? S.listProjectFiles() : [];
      if (glob) fileNames = fileNames.filter(function (n) { return matchGlobPattern(n, glob); });

      var totalHits = 0;
      var blocks = [];
      for (var fi = 0; fi < fileNames.length; fi++) {
        var fname = fileNames[fi];
        var loaded = await readFileBody(fname);
        if (loaded.err) continue;
        var rows = fileLines(loaded.body != null ? String(loaded.body) : '');
        var fileHits = [];
        for (var ri = 0; ri < rows.length; ri++) {
          re.lastIndex = 0;
          if (!re.test(rows[ri])) continue;
          totalHits++;
          if (headLimit > 0 && totalHits > headLimit) break;
          var from = Math.max(0, ri - ctxBefore);
          var to = Math.min(rows.length - 1, ri + ctxAfter);
          var chunk = [];
          for (var li = from; li <= to; li++) {
            var prefix = li === ri ? ':' : '-';
            chunk.push(fname + ':' + (li + 1) + prefix + rows[li]);
          }
          fileHits.push(chunk.join('\n'));
        }
        if (fileHits.length) blocks.push(fileHits.join('\n--\n'));
        if (headLimit > 0 && totalHits >= headLimit) break;
      }
      if (!blocks.length) return '未找到: ' + pattern;
      var out = blocks.join('\n\n');
      if (headLimit > 0 && totalHits >= headLimit) out += '\n...(已达 head_limit=' + headLimit + ')';
      return out;
    };

    async function listWorkspaceFileNames() {
      if (agentDiskOn() && S.localFsFetchFileList) {
        var diskList = await S.localFsFetchFileList();
        if (diskList && diskList.length) {
          return diskList.map(function (f) {
            return typeof f === 'string' ? { name: f, size: 0 } : f;
          });
        }
      }
      return (S.listProjectFiles ? S.listProjectFiles() : []).map(function (n) {
        return { name: n, size: (S.wsRead ? S.wsRead(n).length : 0) };
      });
    }

    function agentDiskOn() {
      return !!(S.localFs && S.localFs.enabled && S.agentDiskRead && S.agentDiskWrite);
    }

    async function readFileBody(path) {
      path = String(path || '').trim().replace(/\\/g, '/');
      var virtual = readVirtualFile(path);
      if (virtual != null) return { body: virtual };
      if (agentDiskOn()) {
        var r = await S.agentDiskRead(path);
        if (!r.ok) return { err: r.error || ('错误: 无法读取 ' + path) };
        return { body: r.content != null ? String(r.content) : '' };
      }
      var body = readAnyFile(path);
      if (!body && body !== '') return { err: virtualReadError(path) };
      return { body: body };
    }

    async function commitFileBody(path, body) {
      if (agentDiskOn()) {
        var w = await S.agentDiskWrite(path, body, { select: true });
        if (!w.ok) return w.error || ('错误: 磁盘写入失败 ' + path);
        return '';
      }
      var changed = S.wsWrite(path, body, { source: 'ai', select: true });
      if (!changed) {
        if (bodyMatchesFile(path, body)) return '';
        return '未写入 ' + path + '：内容未变化或格式校验未通过';
      }
      var v = verifyFileBody(path, body);
      if (!v.ok) return '错误: ' + path + ' ' + v.detail;
      return '';
    }

    var STR_REPLACE_MAX_LINES = 40;

    function strReplaceTooLarge(path, replacement) {
      if (!/\.(html?|js|ts|tsx|jsx|css)$/i.test(String(path || ''))) return '';
      var lines = normNewlines(String(replacement || '')).split('\n').length;
      if (lines > STR_REPLACE_MAX_LINES) {
        return '错误: ' + path + ' 替换内容达 ' + lines + ' 行（超过 ' + STR_REPLACE_MAX_LINES +
          ' 行）。与 Cursor 相同：请 read 后改用 write 写入整文件，不要多次 str_replace 拼接。';
      }
      return '';
    }

    function validateHtmlScripts(body) {
      var re = /<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi;
      var m;
      while ((m = re.exec(String(body || ''))) !== null) {
        var code = String(m[1] || '').trim();
        if (!code) continue;
        try {
          new Function(code);
        } catch (err) {
          return { ok: false, detail: '内嵌 script 语法错误: ' + err.message };
        }
      }
      return { ok: true };
    }

    function validateMutatedBody(path, body) {
      if (!/\.html?$/i.test(String(path || ''))) return { ok: true };
      return validateHtmlScripts(body);
    }

    function scanDuplicateMarkers(body) {
      body = String(body || '');
      var issues = [];
      var markers = [
        '// --- Game Logic ---',
        'function startGame(',
        'function gameLoop(',
        'function updateGame('
      ];
      markers.forEach(function (mk) {
        var h = splitCount(body, mk).hits;
        if (h > 1) issues.push('「' + mk + '」×' + h);
      });
      return issues;
    }

    function findMatchLineNumbers(body, find) {
      var probe = String(find || '').split('\n')[0].trim();
      if (!probe) return [];
      var lines = fileLines(body);
      var nums = [];
      for (var i = 0; i < lines.length; i++) {
        if (lines[i].indexOf(probe) >= 0) nums.push(i + 1);
      }
      return nums;
    }

    function blockStrReplaceIfDirty(path, body) {
      var dup = scanDuplicateMarkers(body);
      if (!dup.length) return '';
      return '错误: ' + path + ' 含重复代码块（' + dup.join('；') +
        '）。请 read 后 write 整文件清理；此状态下禁止 str_replace。';
    }

    function formatAgentFileHealth(path, body) {
      var notes = [];
      var dup = scanDuplicateMarkers(body);
      if (dup.length) {
        notes.push('重复代码 ' + dup.join('、') + ' → 须 write 整文件，禁止 str_replace');
      }
      if (/\.html?$/i.test(path)) {
        var hv = validateHtmlScripts(body);
        if (!hv.ok) notes.push(hv.detail + ' → 须 write 整文件修复');
      }
      if (!notes.length) return '';
      return '\n---\n【文件体检】\n' + notes.map(function (n) { return '⚠ ' + n; }).join('\n');
    }

    S.formatAgentFileHealth = formatAgentFileHealth;

    S.executeTool = async function (call) {
      var name = call.name;
      var args = S.parseToolArgs(name, call.raw);
      if (name === 'read_file' || name === 'read_file_lines' || name === 'find_in_file') {
        if (!args.path) args.path = resolveReadPath(args);
      }
      if (S.isMutatingTool && S.isMutatingTool(name) && !args.path) {
        args.path = resolveReadPath(args);
      }
  
      if (name === 'list_files') {
        var fileEntries = await listWorkspaceFileNames();
        var virtual = S.listVirtualTemplatePaths ? S.listVirtualTemplatePaths() : [];
        var lines = [];
        if (virtual.length) {
          lines.push('【指导模板 — read 可读，非工作区产出文件】');
          virtual.forEach(function (v) {
            var body = '';
            if (S.readVirtualTemplate) {
              body = S.readVirtualTemplate(v);
            }
            lines.push(v + ' (' + (body ? body.length : 0) + ' 字)');
          });
          lines.push('');
        }
        lines.push('【工作区产出文件】');
        if (!fileEntries.length) lines.push('（空）');
        else {
          for (var li = 0; li < fileEntries.length; li++) {
            var ent = fileEntries[li];
            var fn = ent.name || ent;
            var sz = ent.size != null ? ent.size : (S.wsRead ? S.wsRead(fn).length : 0);
            lines.push(fn + ' (' + sz + ' 字)');
          }
        }
        return lines.join('\n');
      }
      if (name === 'read_file') {
        var path = args.path ? String(args.path).trim().replace(/\\/g, '/') : '';
        if (path && !(S.isVirtualTemplatePath && S.isVirtualTemplatePath(path)) && S.normWsPath) {
          path = S.normWsPath(path);
        }
        if (!path) return pathMissingError('read_file');
        var loaded = await readFileBody(path);
        if (loaded.err) return loaded.err;
        if (!loaded.body && loaded.body !== '') return loaded.err || virtualReadError(path);
        return formatReadOutput(path, loaded.body, { offset: 1, limit: 0 });
      }
      if (name === 'read_file_lines') {
        var lp = args.path ? String(args.path).trim().replace(/\\/g, '/') : '';
        if (lp && !(S.isVirtualTemplatePath && S.isVirtualTemplatePath(lp)) && S.normWsPath) {
          lp = S.normWsPath(lp);
        }
        if (!lp) return pathMissingError('read_file_lines');
        var loadedLines = await readFileBody(lp);
        if (loadedLines.err) return loadedLines.err;
        var lb = loadedLines.body;
        if (!lb && lb !== '') return loadedLines.err || virtualReadError(lp);
        var start = Math.max(1, parseInt(args.start, 10) || parseInt(args.offset, 10) || 1);
        var endArg = parseInt(args.end, 10) || 0;
        var limitArg = parseInt(args.limit, 10) || 0;
        var limit = limitArg > 0 ? limitArg : (endArg >= start ? endArg - start + 1 : 0);
        return formatReadOutput(lp, lb, { offset: start, limit: limit });
      }
      if (name === 'find_in_file') {
        var fp = args.path;
        if (fp && S.normWsPath) fp = S.normWsPath(fp);
        var fq = args.query || args.keyword || args.search || '';
        if (!fp) return pathMissingError('find_in_file');
        if (!String(fq).trim()) return '错误: find_in_file 缺少 query/keyword';
        var loadedFind = await readFileBody(fp);
        if (loadedFind.err) return loadedFind.err;
        var fb = loadedFind.body;
        if (!fb && fb !== '') return '错误: 文件不存在或为空: ' + fp;
        var fr = fileLines(fb);
        var fh = findLinesWithNeedle(fr, fq);
        if (!fh.length) return '未在 ' + fp + ' 中找到「' + fq + '」（共 ' + fr.length + ' 行）';
        return '文件: ' + fp + '（共 ' + fr.length + ' 行）\n关键词「' + fq + '」匹配行（权威行号）\n---\n' +
          fh.map(function (n) {
            return String(n).padStart(4, ' ') + ' | ' + fr[n - 1];
          }).join('\n');
      }
      if (name === 'write_file') {
        var fn = args.path;
        if (fn && S.normWsPath) fn = S.normWsPath(fn);
        if (!fn) return pathMissingError('write_file');
        var content = args.content != null ? args.content : '';
        if (!String(content).trim()) return '错误: write_file content 为空，请提供完整文件正文';
        var htmlCheckW = validateMutatedBody(fn, content);
        if (!htmlCheckW.ok) return '错误: ' + fn + ' ' + htmlCheckW.detail;
        var diskErrW = await commitFileBody(fn, content);
        if (diskErrW) return diskErrW;
        return '已写入 ' + fn + '（' + content.length + ' 字）';
      }
      if (name === 'replace_in_file') {
        var rPath = args.path;
        if (rPath && S.normWsPath) rPath = S.normWsPath(rPath);
        var find = args.find != null ? String(args.find) : '';
        var replacement = args.replace != null ? String(args.replace) : '';
        if (!rPath) return pathMissingError('replace_in_file');
        if (!find) return '错误: 缺少 find';
        var loadedR = await readFileBody(rPath);
        if (loadedR.err) return loadedR.err;
        var oldBody = loadedR.body;
        if (!oldBody && oldBody !== '') return '错误: 文件不存在或为空: ' + rPath;
        var match = splitCount(oldBody, find);
        if (match.hits === 0) {
          if (replacement && normNewlines(oldBody).indexOf(normNewlines(replacement)) >= 0) {
            return '未修改 ' + rPath + '：目标内容已在文件中，无需重复 replace_in_file。请 read_file 确认后向用户说明。';
          }
          var hint = matchHint(oldBody, find);
          return '错误: 未找到要替换的原文（可能上一轮已改成功）。请先 read_file 复制当前内容再构造 find。' + (hint ? '\n' + hint : '');
        }
        if (match.hits > 1) {
          var lineNums = findMatchLineNumbers(oldBody, find);
          return '错误: 原文匹配 ' + match.hits + ' 处' +
            (lineNums.length ? '（约第 ' + lineNums.slice(0, 8).join('、') + ' 行）' : '') +
            '。请加长 old_string 使唯一，或 write 整文件。';
        }
        var newBody = match.body.split(match.needle).join(replacement);
        if (normNewlines(newBody) === normNewlines(oldBody)) {
          return '未修改 ' + rPath + '：替换后与原文相同（请 read 确认当前内容后再改）';
        }
        var htmlCheckR = validateMutatedBody(rPath, newBody);
        if (!htmlCheckR.ok) {
          return '错误: ' + rPath + ' ' + htmlCheckR.detail +
            '。请 read 后 write 整文件。';
        }
        var rDiskErr = await commitFileBody(rPath, newBody);
        if (rDiskErr) return rDiskErr;
        var verifyR = await readFileBody(rPath);
        if (replacement && verifyR.body && normNewlines(verifyR.body).indexOf(normNewlines(replacement)) < 0) {
          return '错误: ' + rPath + ' 写入后未找到替换结果，请 read 确认';
        }
        return '已精确替换 ' + rPath + '（1 处）';
      }
      if (name === 'replace_lines') {
        var lPath = args.path;
        if (lPath && S.normWsPath) lPath = S.normWsPath(lPath);
        if (!lPath) return pathMissingError('replace_lines');
        var loadedL = await readFileBody(lPath);
        if (loadedL.err) return loadedL.err;
        var lBody = loadedL.body;
        if (!lBody && lBody !== '') return '错误: 文件不存在或为空: ' + lPath;
        var lRows = fileLines(lBody);
        var range = resolveReplaceLineRange(lRows, args);
        if (range.error) return range.error;
        var start = range.start;
        var end = range.end;
        if (start < 1 || end > lRows.length || start > end) {
          return '错误: 行号超出范围（文件共 ' + lRows.length + ' 行）。请 read 后使用正确行号。';
        }
        var lText = pickTextField(args);
        if (!String(lText).trim()) lText = inferReplaceLinesText(lRows, start, end, args);
        if (!String(lText).trim()) {
          return '错误: replace_lines 缺少替换正文（text/content/replacement 字段）' +
            replaceLinesMissingTextHint(lRows, start, end);
        }
        var lNew = lRows.slice(0, start - 1).concat(normNewlines(lText).split('\n'), lRows.slice(end));
        var lJoined = lNew.join('\n');
        if (bodyMatchesFile(lPath, lJoined)) {
          return '已替换 ' + lPath + ' 第 ' + start + '-' + end + ' 行（内容已与目标一致）';
        }
        var lDiskErr = await commitFileBody(lPath, lJoined);
        if (lDiskErr) return lDiskErr;
        if (S.gotoEditorLine) S.gotoEditorLine(start);
        return '已替换 ' + lPath + ' 第 ' + start + '-' + end + ' 行（共 ' + (end - start + 1) + ' 行）';
      }
      if (name === 'insert_in_file') {
        var iPath = args.path;
        if (iPath && S.normWsPath) iPath = S.normWsPath(iPath);
        var anchor = args.anchor != null ? String(args.anchor) : '';
        var pos = args.position === 'before' ? 'before' : 'after';
        var text = args.text != null ? String(args.text) : '';
        if (!iPath) return pathMissingError('insert_in_file');
        if (!anchor) {
          return '错误: 缺少 anchor（请改用 str_replace，在 read 后复制锚点原文作为 old_string）';
        }
        if (!text) return '错误: 缺少 text';
        var loadedI = await readFileBody(iPath);
        if (loadedI.err) return loadedI.err;
        var iBody = loadedI.body;
        if (!iBody && iBody !== '') return '错误: 文件不存在或为空: ' + iPath;
        var iMatch = splitCount(iBody, anchor);
        if (iMatch.hits === 0) {
          var iHint = matchHint(iBody, anchor);
          return '错误: 未找到锚点。请 read 后原样复制 anchor，或改用 replace_lines。' + (iHint ? '\n' + iHint : '');
        }
        if (iMatch.hits > 1) return '错误: 锚点匹配 ' + iMatch.hits + ' 处，请加长 anchor 或改用 replace_lines';
        var iParts = iMatch.body.split(iMatch.needle);
        var inserted = pos === 'before'
          ? iParts[0] + text + iMatch.needle + iParts.slice(1).join(iMatch.needle)
          : iParts[0] + iMatch.needle + text + iParts.slice(1).join(iMatch.needle);
        if (bodyMatchesFile(iPath, inserted)) {
          return '已在 ' + iPath + ' 的锚点' + (pos === 'before' ? '前' : '后') + '插入内容（内容已与目标一致）';
        }
        var iDiskErr = await commitFileBody(iPath, inserted);
        if (iDiskErr) return iDiskErr;
        return '已在 ' + iPath + ' 的锚点' + (pos === 'before' ? '前' : '后') + '插入内容';
      }
      if (name === 'append_file') {
        var aPath = args.path;
        if (aPath && S.normWsPath) aPath = S.normWsPath(aPath);
        var aText = args.text != null ? String(args.text) : '';
        if (!aPath) return pathMissingError('append_file');
        if (!aText) return '错误: 缺少 text';
        var loadedA = await readFileBody(aPath);
        if (loadedA.err) return loadedA.err;
        var aBody = loadedA.body != null ? String(loadedA.body) : '';
        var sep = aBody && !normNewlines(aBody).endsWith('\n') ? '\n' : '';
        var aJoined = aBody + sep + aText;
        if (bodyMatchesFile(aPath, aJoined)) {
          return '已追加 ' + aPath + '（内容已与目标一致）';
        }
        var aDiskErr = await commitFileBody(aPath, aJoined);
        if (aDiskErr) return aDiskErr;
        return '已追加 ' + aPath + '（' + aText.length + ' 字）';
      }
      if (name === 'delete_file') {
        var dPath = args.path;
        if (dPath && S.normWsPath) dPath = S.normWsPath(dPath);
        if (!dPath) return pathMissingError('delete_file');
        var delErr = await commitFileDelete(dPath);
        if (delErr) return delErr;
        return '已删除 ' + dPath;
      }
      if (name === 'search_files') {
        return await S.agentGrep({
          pattern: args.query || args.pattern || args.keyword || '',
          glob: args.glob,
          head_limit: args.head_limit,
          context_after: args.context_after || args['-A'],
          context_before: args.context_before || args['-B'],
          context_around: args.context_around || args['-C'],
          multiline: args.multiline
        });
      }
      return '错误: 未知工具 ' + name;
    };
  
    S.stripToolBlocks = function (text) {
      return decodeToolText(text).replace(/<\/?code>/gi, '')
        .replace(/<<<TOOL[:：]\s*[a-z_]+>>>\s*[\s\S]*?<<<END_TOOL>>>/g, '')
        .replace(/<<<TOOL[:：]\s*(?:write_file|replace_in_file|replace_lines|insert_in_file|append_file)>>>[\s\S]*$/g, '').trim();
    };
  
    S.formatToolResults = function (results) {
      return results.map(function (r) {
        var body = typeof r.result === 'string' ? r.result : JSON.stringify(r.result);
        return '### ' + r.name + '\n' + body;
      }).join('\n\n');
    };

    S.describeToolCall = function (call) {
      call = call || {};
      var args = S.parseToolArgs ? S.parseToolArgs(call.name, call.raw) : {};
      var p = args.path || args.query || '';
      if (call.name === 'replace_lines' && args.start && args.end) {
        var extra = args.contains ? ' · ' + args.contains : '';
        return '按行替换 `' + p + '`（' + args.start + '-' + args.end + ' 行' + extra + '）';
      }
      var map = {
        read_file: '读取文件',
        read_file_lines: '查看片段',
        find_in_file: '查找行号',
        write_file: '写入文件',
        replace_in_file: '局部替换',
        replace_lines: '按行替换',
        insert_in_file: '插入内容',
        append_file: '追加内容',
        delete_file: '删除文件',
        search_files: '搜索工作区',
        list_files: '列出文件',
        'Im2.0': '生成图片'
      };
      return (map[call.name] || call.name) + (p ? ' `' + p + '`' : '');
    };

    S.formatToolActivityLine = function (call, result) {
      var s = String(result || '').trim();
      var head = s.split('\n')[0];
      if (head.length > 96) head = head.slice(0, 96) + '…';
      var name = call && call.name ? call.name : '';
      var failed;
      if (name === 'read_file' || name === 'read_file_lines' || name === 'list_files') {
        failed = /^错误[:：]/.test(s);
      } else if (name === 'find_in_file') {
        failed = /^错误[:：]/.test(s) || /^未在/.test(s);
      } else if (name === 'search_files') {
        failed = /^缺少/.test(s);
      } else {
        failed = S.isToolResultSuccess ? !S.isToolResultSuccess(s) : /^错误|未写入|未修改|未插入|未追加/.test(s);
      }
      return (failed ? '✗ ' : '✓ ') + S.describeToolCall(call) + (head ? ' — ' + head : '');
    };

    S.composeToolActivityMessage = function (intro, calls, results) {
      intro = S.cleanToolIntro ? S.cleanToolIntro(intro) : String(intro || '').trim();
      if (!intro) intro = '好的，我来处理。';
      var lines = [];
      (results || []).forEach(function (r, i) {
        lines.push(S.formatToolActivityLine(calls[i] || { name: r.name, raw: '' }, r.result));
      });
      if (!lines.length) return intro;
      return intro + '\n\n### 执行过程\n' + lines.map(function (line) { return '- ' + line; }).join('\n');
    };

  // ========== tool-controller.js ==========
  var MUTATING = {
      write: true,
      str_replace: true,
      write_file: true,
      replace_in_file: true,
      replace_lines: true,
      insert_in_file: true,
      append_file: true,
      delete_file: true
    };

    S.isMutatingTool = function (name) {
      return !!MUTATING[name];
    };
  
    S.isToolResultSuccess = function (result) {
      var s = String(result || '');
      if (/^错误[:：]|^未写入|^未修改|^未插入|^未追加/.test(s)) return false;
      return /^已(写入|精确替换|替换|追加|删除)/.test(s) || /^已在 .+的锚点/.test(s);
    };

})(window.DzmmStudio);
