(function (S) {
  // ========== chat-agent.js ==========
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

  // ========== tool-controller.js ==========
  var MUTATING = {
      write_file: true,
      replace_in_file: true,
      insert_in_file: true,
      append_file: true,
      delete_file: true
    };
  
    S.TOOL_PROMPT = [
      '【真实工作区工具 · 浏览器会执行】',
      '需要读取、搜索、创建、修改或删除文件时，必须调用工具；普通聊天文字不会写入工作区。',
      '读取、搜索、小范围修改优先使用结构化 JSON；创建完整文件时优先使用 write_file 工具块，避免长正文 JSON 被截断。',
      '',
      '【记忆与事实来源】',
      '你有两层上下文：1) 聊天历史只表示用户意图和过往说法，可能过期或错误；2) 工作区上下文和工具结果才是文件事实。',
      '判断“是否已经创建/写入/完成”时，只能相信工作区文件列表、read_file 内容、工具执行结果和创作进度状态，不能相信你自己之前在聊天里说过“已创建”。',
      '继续任务时，先看当前锁定文件和下一个待办文件；用户纠错时优先修改被点名或当前活动文件，不要擅自推进下一项。',
      '如果工作区内容与聊天记忆冲突，以工作区为准；如果不确定，先 read_file/list_files，不要编造。',
      '',
      'JSON 工具调用示例：',
      '{"mode":"tool_call","tool":"read_file","args":{"path":"背景设定.yaml"}}',
      '',
      '完整文件写入示例：',
      '<<<TOOL:write_file>>>',
      'path: 角色设定_主角.yaml',
      '---',
      '文件完整内容',
      '<<<END_TOOL>>>',
      '',
      '可用工具：',
      '- list_files args: {}',
      '- read_file args: {"path":"文件名或基础模板/Z.x.xxx.md"}',
      '- read_file_lines args: {"path":"文件名或基础模板/Z.x.xxx.md","start":1,"end":80}',
      '- search_files args: {"query":"关键词"}',
      '- write_file args: {"path":"文件名","content":"文件完整内容"}',
      '- replace_in_file args: {"path":"文件名","find":"唯一原文","replace":"替换文本"}',
      '- insert_in_file args: {"path":"文件名","anchor":"唯一锚点","position":"before|after","text":"插入文本"}',
      '- append_file args: {"path":"文件名","text":"追加文本"}',
      '- delete_file args: {"path":"文件名"}',
      '',
      '工作流程：',
      '1. 修改已有文件前，先 read_file / read_file_lines / search_files。',
      '2. 新建或完整覆盖用 write_file 工具块；小范围修改用 JSON replace_in_file / insert_in_file / append_file。',
      '3. 任务清单模式下，每轮只完成一个文件操作，写完后停止并询问用户是否继续。',
      '4. 工具执行结果会回传给你；如果用户要求继续，再输出下一轮 JSON 工具调用。',
      '5. 只有全部任务完成后，才用普通中文总结。',
      '6. 任务清单中只有“输出文件”明确列出的文件是待办；说明文字、参考模板、示例文件名不是额外任务。',
      '7. 查看工作区时，只能报告 list_files/read_file 工具结果中真实存在的文件，禁止补充“之前确认创建但未列出”的文件。',
      '',
      '写卡补全要求：',
      '- write_file 工具块正文必须是完整文件正文，不是摘要、清单或几行 `# 字段:值`。',
      '- 不要把长篇角色设定、开场白、对话示例塞进 JSON content；长文件必须用 write_file 工具块。',
      '- 遇到“待填写”或用户只给很少信息时，直接基于题材和已有字段合理扩写。',
      '- 角色文件至少展开基础信息、背景、当前状态、性格、行为、外貌、服装、关系、语气示例。',
      '- 规则、开场白、对话示例、创作者注释都必须直接产出可用草稿。',
      '- 创建额外世界书文件（地点/组织/道具/事件/NPC/关系等）时，在文件顶部写 `世界书:` 配置块：常驻核心设定写 `常驻: true`；按关键词触发的条目写 `常驻: false` 和 `关键词: 词1, 词2`。',
      '- 核心背景、规则、主要角色通常常驻；可选地点、支线事件、物品、NPC、术语通常按关键词触发。',
      '',
      '兼容旧格式：<<<TOOL:name>>>...<<<END_TOOL>>>，但优先使用 JSON。'
    ].join('\n');
  
    function tryJson(raw) {
      try { return JSON.parse(raw); } catch (_) { /* fallback */ }
      try { return JSON.parse(String(raw).replace(/：/g, ':')); } catch (_) { return null; }
    }
  
    function normalize(obj) {
      var calls = [];
      if (!obj) return calls;
      if (Array.isArray(obj)) {
        obj.forEach(function (it) { calls = calls.concat(normalize(it)); });
        return calls;
      }
      var list = obj.calls || obj.tool_calls;
      if (Array.isArray(list)) {
        list.forEach(function (it) { calls = calls.concat(normalize(it)); });
        return calls;
      }
      var tool = obj.tool || obj.name;
      if ((obj.mode === 'tool_call' || tool) && tool) {
        var args = obj.args;
        if (!args) {
          args = {};
          Object.keys(obj).forEach(function (k) {
            if (['mode', 'tool', 'name', 'calls', 'tool_calls'].indexOf(k) < 0) args[k] = obj[k];
          });
        }
        calls.push({ name: String(tool), raw: JSON.stringify(args || {}), structured: true });
      }
      return calls;
    }
  
    function jsonBlocks(text) {
      var blocks = [];
      String(text || '').replace(/```(?:json)?\s*([\s\S]*?)```/gi, function (_, body) {
        blocks.push(body.trim());
        return '';
      });
      return blocks;
    }
  
    function contentBlocks(text) {
      var blocks = [];
      String(text || '').replace(/```(?!json\b)(?:ya?ml|md|markdown|text)?\s*\n([\s\S]*?)```/gi, function (_, body) {
        body = String(body || '').trim();
        if (body.length >= 20) blocks.push(body);
        return '';
      });
      return blocks;
    }
  
    function mentionedFile(text) {
      var src = String(text || '');
      if (S.isTaskTurn && S.isTaskTurn() && S.currentTaskFile && S.currentTaskFile()) return S.currentTaskFile();
      var files = [];
      if (S.listProjectFiles) files = files.concat(S.listProjectFiles());
      if (S.state.taskChecklist) {
        S.state.taskChecklist.forEach(function (it) { if (it.file) files.push(it.file); });
      }
      files = files.filter(function (f, i, a) { return f && a.indexOf(f) === i && src.indexOf(f) >= 0; });
      if (S.currentTaskFile && S.currentTaskFile() && files.indexOf(S.currentTaskFile()) >= 0) return S.currentTaskFile();
      return files.length === 1 ? files[0] : '';
    }
  
    S.inferFencedWriteCalls = function (text) {
      var src = String(text || '');
      if (!/写入|更新|覆盖|修改|精简|重写|创建|生成|保存到工作区/.test(src)) return [];
      var blocks = contentBlocks(src);
      if (blocks.length !== 1) return [];
      var file = mentionedFile(src);
      if (!file) return [];
      return [{ name: 'write_file', raw: 'path: ' + file + '\n---\n' + blocks[0], inferred: true }];
    };
  
    S.parseStructuredToolCalls = function (text) {
      var src = String(text || '').trim();
      var calls = [];
      jsonBlocks(src).forEach(function (body) {
        calls = calls.concat(normalize(tryJson(body)));
      });
      if (calls.length) return calls;
      calls = normalize(tryJson(src));
      if (calls.length) return calls;
      var first = src.indexOf('{');
      var last = src.lastIndexOf('}');
      if (first >= 0 && last > first) calls = normalize(tryJson(src.slice(first, last + 1)));
      return calls;
    };
  
    S.collectToolCalls = function (text) {
      var structured = S.parseStructuredToolCalls(text);
      if (structured.length) {
        var inferred = S.inferFencedWriteCalls ? S.inferFencedWriteCalls(text) : [];
        if (inferred.length && structured.some(function (c) {
          var a = S.parseToolArgs ? S.parseToolArgs(c.name, c.raw) : {};
          return c.name === 'write_file' && (!a.path || !a.content);
        })) return inferred;
      }
      if (structured.length) return structured;
      var calls = S.parseToolCalls ? S.parseToolCalls(text) : [];
      if (calls.length) return calls;
      calls = S.parsePartialToolCalls ? S.parsePartialToolCalls(text) : [];
      if (calls.length) return calls;
      return S.inferFencedWriteCalls ? S.inferFencedWriteCalls(text) : [];
    };
  
    S.isMutatingTool = function (name) {
      return !!MUTATING[name];
    };
  
    S.isToolResultSuccess = function (result) {
      var s = String(result || '');
      return /^已(写入|精确替换|追加|删除)/.test(s) || /^已在 .+插入内容/.test(s);
    };
  
    S.needsToolJsonRepair = function (text) {
      var s = String(text || '');
      if (!/tool_call|tool_calls|"\s*tool\s*"|模式\s*[:：]\s*工具/.test(s)) return false;
      return !S.collectToolCalls(s).length;
    };
  
    S.stripToolOutput = function (text) {
      var src = S.stripToolBlocks ? S.stripToolBlocks(text) : String(text || '');
      src = src.replace(/```(?:json)?\s*([\s\S]*?)```/gi, function (block, body) {
        return normalize(tryJson(body)).length ? '' : block;
      }).trim();
      if (normalize(tryJson(src)).length) return '';
      var first = src.indexOf('{');
      var last = src.lastIndexOf('}');
      if (first >= 0 && last > first && normalize(tryJson(src.slice(first, last + 1))).length) {
        return (src.slice(0, first) + src.slice(last + 1)).trim();
      }
      return src;
    };

  // ========== pending-edit.js ==========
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
