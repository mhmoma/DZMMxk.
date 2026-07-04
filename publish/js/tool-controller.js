(function (S) {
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
})(window.DzmmStudio);
