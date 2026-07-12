(function (S) {
  var AGENT_MAX_TOOL_ROUNDS = 16;
  var SAME_FAIL_LIMIT = 2;

  S.AGENT_MAX_ROUNDS = AGENT_MAX_TOOL_ROUNDS;

  S.AGENT_DOCTRINE = [
    '你是工作区助理，通过工具读写、搜索、管理文件，完成用户交给你的各类任务（创作、改稿、计划执行、代码与文档等）。',
    '以用户最新一条可见消息为本轮指令；需要了解背景时自行 read / grep / list_dir，不要假设固定流程。',
    '编辑：先 read 未知内容（返回行号|正文，与 Cursor 相同）；新建或大改 → write；小改且唯一匹配 → str_replace（old_string 须与 read 原文一致）。',
    '工作区内的清单、计划书、说明文档（如 to-do.md）与其他文件同等对待——用户让读就读，让改就改；清单不会自动执行。'
  ].join('\n');

  S.buildAgentSystemPrompt = function () {
    var parts = [S.AGENT_DOCTRINE];
    var rules = S.state.api && S.state.api.assistantRules
      ? '【用户自定义助手规则】\n' + S.state.api.assistantRules : '';
    if (rules) parts.push(rules);
    return parts.filter(Boolean).join('\n\n');
  };

  var CORE_TOOLS = [
    {
      type: 'function',
      function: {
        name: 'read',
        description: 'Read a file from the workspace. Returns numbered lines as LINE|CONTENT (Cursor format). Use offset/limit for partial reads.',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Exact filename from list_dir (e.g. 世界背景.yaml). Virtual: 写作指南/… or 变量指南/…' },
            offset: { type: 'integer', description: '1-based start line (default 1)' },
            limit: { type: 'integer', description: 'Max lines to read (omit for remainder of file)' }
          },
          required: ['path']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'write',
        description: 'Create or overwrite a file with full contents. Use when the file is new, empty, or structure is broken.',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Exact filename from read/list_dir (e.g. index.html). No folder prefix.' },
            contents: { type: 'string', description: 'Complete file body' }
          },
          required: ['path', 'contents']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'str_replace',
        description: 'Replace exactly one occurrence of old_string with new_string in a file. Copy old_string verbatim from read output.',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Exact filename from read/list_dir (e.g. index.html). No folder prefix.' },
            old_string: { type: 'string', description: 'Exact text to find (must be unique in file)' },
            new_string: { type: 'string', description: 'Replacement text' }
          },
          required: ['path', 'old_string', 'new_string']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'grep',
        description: 'Search workspace files with regex (ripgrep-style). Use before str_replace to locate unique anchors.',
        parameters: {
          type: 'object',
          properties: {
            pattern: { type: 'string', description: 'Regex or literal text pattern' },
            path: { type: 'string', description: 'Optional single file; omit to search workspace' },
            glob: { type: 'string', description: 'Optional filter e.g. *.yaml' },
            context_before: { type: 'integer', description: 'Lines before match (like rg -B)' },
            context_after: { type: 'integer', description: 'Lines after match (like rg -A)' },
            context_around: { type: 'integer', description: 'Lines before and after (like rg -C)' },
            head_limit: { type: 'integer', description: 'Max matches across all files' },
            multiline: { type: 'boolean', description: 'Multiline regex mode' }
          },
          required: ['pattern']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'list_dir',
        description: 'List all files in the workspace with sizes.',
        parameters: { type: 'object', properties: {} }
      }
    },
    {
      type: 'function',
      function: {
        name: 'delete_file',
        description: 'Delete a file from the workspace.',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Workspace file path' }
          },
          required: ['path']
        }
      }
    }
  ];

  S._extraAgentTools = [];

  S.registerAgentTool = function (def, executor) {
    if (!def || !def.function || !def.function.name || typeof executor !== 'function') return;
    S._extraAgentTools.push({ def: def, exec: executor });
  };

  S.getAgentToolDefinitions = function () {
    return CORE_TOOLS.concat(S._extraAgentTools.map(function (x) { return x.def; }));
  };

  function parseToolArgs(raw) {
    if (!raw) return {};
    if (typeof raw === 'object') return raw;
    try { return JSON.parse(String(raw)); } catch (_) { return {}; }
  }

  function validateToolCall(name, args) {
    args = args || {};
    if (name === 'read') {
      if (!String(args.path || '').trim()) return '错误: read 缺少 path';
    } else if (name === 'write') {
      if (!String(args.path || '').trim()) return '错误: write 缺少 path';
      if (args.contents == null || !String(args.contents).trim()) return '错误: write 缺少 contents';
    } else if (name === 'str_replace') {
      if (!String(args.path || '').trim()) return '错误: str_replace 缺少 path';
      if (args.old_string == null || args.old_string === '') return '错误: str_replace 缺少 old_string';
      if (args.new_string == null) return '错误: str_replace 缺少 new_string';
    } else if (name === 'grep') {
      if (!String(args.pattern || '').trim()) return '错误: grep 缺少 pattern';
    } else if (name === 'delete_file') {
      if (!String(args.path || '').trim()) return '错误: delete_file 缺少 path';
    }
    return '';
  }

  function legacyCall(name, args) {
    return { name: name, raw: JSON.stringify(args || {}) };
  }

  S.resolveAgentFilePath = function (path, options) {
    options = options || {};
    path = String(path || '').trim().replace(/\\/g, '/');
    if (!path) return '';
    if (S.isVirtualTemplatePath && S.isVirtualTemplatePath(path)) return path;
    var base = path.indexOf('/') >= 0 ? path.split('/').pop() : path;
    return S.normWsPath ? S.normWsPath(base) : base;
  };

  S.executeAgentTool = async function (name, args) {
    args = args || {};
    var err = validateToolCall(name, args);
    if (err) return err;

    var extra = S._extraAgentTools.find(function (x) {
      return x.def.function.name === name;
    });
    if (extra) return extra.exec(args);

    if (!S.executeTool) return '错误: 工具执行器未就绪';

    if (name === 'read') {
      var readPath = S.resolveAgentFilePath(args.path);
      var offset = parseInt(args.offset, 10) || 1;
      var limit = parseInt(args.limit, 10) || 0;
      if (S.formatAgentRead) return S.formatAgentRead(readPath, offset, limit);
      return S.executeTool(legacyCall('read_file', { path: readPath }));
    }
    if (name === 'write') {
      var writePath = S.resolveAgentFilePath(args.path);
      if (!writePath) return '错误: write 缺少有效 path';
      return S.executeTool(legacyCall('write_file', {
        path: writePath,
        content: String(args.contents)
      }));
    }
    if (name === 'str_replace') {
      var repPath = S.resolveAgentFilePath(args.path);
      if (!repPath) return '错误: str_replace 缺少有效 path';
      return S.executeTool(legacyCall('replace_in_file', {
        path: repPath,
        find: String(args.old_string),
        replace: String(args.new_string)
      }));
    }
    if (name === 'grep') {
      if (S.agentGrep) {
        return S.agentGrep({
          pattern: String(args.pattern || '').trim(),
          path: args.path ? S.resolveAgentFilePath(args.path) : '',
          glob: args.glob,
          head_limit: args.head_limit,
          context_after: args.context_after,
          context_before: args.context_before,
          context_around: args.context_around,
          multiline: args.multiline
        });
      }
      var pat = String(args.pattern).trim();
      if (args.path) {
        return S.executeTool(legacyCall('find_in_file', {
          path: S.resolveAgentFilePath(args.path),
          query: pat
        }));
      }
      return S.executeTool(legacyCall('search_files', { query: pat }));
    }
    if (name === 'list_dir') {
      return S.executeTool(legacyCall('list_files', {}));
    }
    if (name === 'delete_file') {
      var delPath = S.resolveAgentFilePath(args.path);
      if (!delPath) return '错误: delete_file 缺少有效 path';
      return S.executeTool(legacyCall('delete_file', { path: delPath }));
    }
    return '错误: 未知工具 ' + name;
  };

  S.isAgentMutatingTool = function (name) {
    return name === 'write' || name === 'str_replace' || name === 'delete_file';
  };

  S.describeAgentToolCall = function (name, args) {
    args = args || {};
    var map = {
      read: '读取',
      write: '写入',
      str_replace: '替换',
      grep: '搜索',
      list_dir: '列出文件',
      delete_file: '删除',
      zip_files: '打包 ZIP',
      'Im2.0': '生成图片',
      list_projects: '列出作品',
      list_files: '列出文件',
      read_file: '读取',
      write_file: '写入',
      scaffold_character_project: '创建作品',
      build_card: '打包角色卡',
      create_and_build_character_card: '创建并打包'
    };
    var p = args.path || args.pattern || args.file_path || args.config_file_path || '';
    if (name === 'scaffold_character_project' && args.character_name) {
      p = args.character_name;
    }
    if (name === 'build_card' && args.project_slug) {
      p = args.project_slug + (args.config_file_path ? '/' + args.config_file_path : '');
    }
    if (name === 'create_and_build_character_card' && args.character_name) {
      p = args.character_name;
    }
    return (map[name] || name) + (p ? ' `' + p + '`' : '');
  };

  S.summarizeAgentToolResult = function (name, args, text) {
    text = String(text || '').trim();
    if (!text) return '';
    if (name === 'list_projects' || name === 'list_files') {
      var n = (text.match(/^-/gm) || []).length;
      if (n) return '共 ' + n + ' 项';
    }
    if (name === 'read_file') {
      return text.split('\n').length + ' 行';
    }
    if (name === 'write_file' || name === 'delete_file') {
      return text.split('\n')[0].slice(0, 160);
    }
    var lines = text.split('\n').filter(Boolean);
    if (lines.length > 3) {
      return lines[0].slice(0, 120) + ' …（共 ' + lines.length + ' 行，点开卡片看全文）';
    }
    return text.length > 200 ? text.slice(0, 200) + '…' : text;
  };

  S.isAgentToolSuccess = function (result) {
    var s = String(result || '');
    if (/^Error executing/i.test(s)) return false;
    if (/^错误[:：]|^未写入|^未修改|^未插入|^未追加|^未找到/.test(s)) return false;
    return /^已(写入|精确替换|替换|追加|删除|生成图片|打包)/.test(s) ||
      /^Successfully |^文件:|^工作区|^可用作品|^项目文件|^未在 /.test(s) || /^\(工作区/.test(s);
  };

  S.SAME_FAIL_LIMIT = SAME_FAIL_LIMIT;
})(window.DzmmStudio);
