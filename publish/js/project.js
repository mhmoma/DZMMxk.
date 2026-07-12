(function (S) {
  // ========== project-files.js ==========
  var FIELD_MAP = {
      '生成器.yaml': 'generator',
      '世界背景.yaml': 'background',
      '写作规则.yaml': 'rules',
      '开场白.md': 'opening',
      '当前情景.yaml': 'scenario',
      '对话样例.md': 'dialogue',
      '上架说明.md': 'creatorNotes'
    };

    function readMappedFile(files, canonical) {
      var variants = S.outputFileVariants ? S.outputFileVariants(canonical) : [canonical];
      for (var i = 0; i < variants.length; i++) {
        if (files[variants[i]] !== undefined) return files[variants[i]];
      }
      return '';
    }
  
    S.ensureProjectFiles = function (project) {
      if (!project.files) project.files = {};
      return project.files;
    };
  
    S.fileSortKey = function (name) {
      var canonical = S.canonicalOutputFile ? S.canonicalOutputFile(name) : name;
      var base = { '生成器.yaml': 1, '世界背景.yaml': 2, '写作规则.yaml': 3 };
      if (base[canonical]) return base[canonical];
      if (/^(人物|角色设定)_/.test(canonical)) return 10;
      var tail = { '开场白.md': 20, '当前情景.yaml': 21, '对话样例.md': 22, '上架说明.md': 23 };
      return tail[canonical] || 40;
    };
  
    S.listProjectFiles = function () {
      if (S.wsList) return S.wsList();
      return Object.keys(S.ensureProjectFiles(S.state.project)).sort(function (a, b) {
        var d = S.fileSortKey(a) - S.fileSortKey(b);
        return d || a.localeCompare(b, 'zh-CN');
      });
    };
  
    S.getFile = function (project, name) {
      if (S.wsRead) return S.wsRead(name);
      return S.ensureProjectFiles(project || S.state.project)[name] || '';
    };
  
    S.syncLegacyFromFiles = function (project) {
      var files = S.wsList ? fileMapFromWs() : S.ensureProjectFiles(project);
      if (!project.sections) project.sections = S.DEFAULT_PROJECT().sections;
      Object.keys(FIELD_MAP).forEach(function (fname) {
        project.sections[FIELD_MAP[fname]] = readMappedFile(files, fname);
      });
      var chars = [];
      Object.keys(files).forEach(function (fname) {
        var m = fname.match(/^(人物|角色设定)_(.+)\.ya?ml$/i);
        if (!m) return;
        var slot = m[2];
        chars.push({ id: 'c' + (chars.length + 1), slot: slot, name: slot, content: files[fname] || '' });
      });
      project.characters = chars;
    };
  
    function fileMapFromWs() {
      var out = {};
      S.wsList().forEach(function (name) {
        out[name] = S.wsRead(name);
      });
      return out;
    }
  
    S.migrateProjectToFiles = function (project) {
      S.ensureProjectFiles(project);
      if (Object.keys(project.files).length) {
        S.syncLegacyFromFiles(project);
        return project;
      }
      var sec = project.sections || {};
      Object.keys(FIELD_MAP).forEach(function (fname) {
        var field = FIELD_MAP[fname];
        if (sec[field] && String(sec[field]).trim()) project.files[fname] = sec[field];
      });
      (project.characters || []).forEach(function (ch, i) {
        if (!ch.content || !String(ch.content).trim()) return;
        var slot = ch.slot || ch.name || (i === 0 ? '主角' : '角色' + i);
        project.files[S.characterOutputFile ? S.characterOutputFile(slot) : ('人物_' + slot + '.yaml')] = ch.content;
      });
      S.syncLegacyFromFiles(project);
      return project;
    };
  
    S.setProjectFile = function (name, content, opts) {
      opts = opts || {};
      if (S.wsWrite) {
        S.wsWrite(name, content, {
          source: opts.source || 'user',
          select: opts.select,
          force: opts.forceEditor
        });
        return;
      }
      var p = S.state.project;
      S.ensureProjectFiles(p);
      p.files[name] = content;
      S.syncLegacyFromFiles(p);
      if (opts.select) S.state.activeFile = name;
      S.setProject(p, 'files');
    };
  
    S.parseAndApplyFiles = function (text, cache, opts) {
      if (S.wsApplyText) return S.wsApplyText(text, cache, opts);
      return 0;
    };

  // ========== book-settings.js ==========
  var CORE_FILE = /^(生成器|生成器设定|世界背景|背景设定|写作规则|规则|对话样例|对话示例)\.(ya?ml|md)$/i;
    var ROLE_FILE = /^(人物|角色设定)_/;
    var EXTRA_KEY_HINT = /^(地点|组织|势力|道具|物品|事件|剧情|支线|人物|NPC|关系|术语|设定|地点设定|世界书)[_-]?/;
  
    S.bookSettingKey = function (cfg) {
      return cfg.file || cfg.contentPath || cfg.comment || '';
    };
  
    S.applyBookSettings = function (project, cfg) {
      var out = S.applyAutoBookSettings ? S.applyAutoBookSettings(cfg) : Object.assign({}, cfg);
      var key = S.bookSettingKey(cfg);
      var saved = project.bookSettings && project.bookSettings[key];
      if (!saved) return out;
      if (typeof saved.enabled === 'boolean') out.enabled = saved.enabled;
      if (typeof saved.constant === 'boolean') out.constant = saved.constant;
      if (Array.isArray(saved.keys)) out.keys = saved.keys.slice();
      return out;
    };
  
    S.patchBookSetting = function (key, patch) {
      if (!key) return;
      var p = S.state.project;
      if (!p.bookSettings) p.bookSettings = {};
      p.bookSettings[key] = Object.assign({}, p.bookSettings[key] || {}, patch);
      S.setProject(p, 'bookSettings');
    };
  
    S.splitBookKeys = function (text) {
      return String(text || '').split(/[,，\n]/).map(function (s) {
        return s.trim();
      }).filter(Boolean);
    };
  
    S.applyAutoBookSettings = function (cfg) {
      var out = Object.assign({}, cfg);
      var meta = parseInlineMeta(out.text || '');
      out.text = stripInlineMeta(out.text || '');
      if (typeof meta.constant === 'boolean') out.constant = meta.constant;
      if (meta.keys && meta.keys.length) out.keys = meta.keys;
      if (typeof out.constant !== 'boolean') out.constant = defaultConstant(out);
      if (out.constant === false && (!out.keys || !out.keys.length)) {
        out.keys = inferKeys(out);
      }
      return out;
    };
  
    function defaultConstant(cfg) {
      var f = cfg.file || '';
      if (CORE_FILE.test(f) || ROLE_FILE.test(f)) return true;
      if (cfg.keys && cfg.keys.length) return false;
      return !EXTRA_KEY_HINT.test(cfg.comment || f);
    }
  
    function inferKeys(cfg) {
      var raw = (cfg.comment || cfg.file || '').replace(/\.(ya?ml|md)$/i, '');
      raw = raw.replace(EXTRA_KEY_HINT, '').replace(/^角色设定_/, '');
      var keys = S.splitBookKeys(raw.replace(/[_-]/g, ','));
      var title = String(cfg.text || '').match(/(?:^|\n)\s*(?:名称|姓名|地点|组织|事件|关键词)\s*[:：]\s*([^\n]+)/);
      if (title) keys = keys.concat(S.splitBookKeys(title[1]));
      return unique(keys).slice(0, 8);
    }
  
    function parseInlineMeta(text) {
      var lines = String(text || '').split(/\r?\n/).slice(0, 30);
      var out = {};
      var active = false;
      lines.forEach(function (line) {
        if (/^\s*(世界书|worldbook)\s*[:：]/i.test(line)) active = true;
        if (!active) return;
        var m = line.match(/^\s*(常驻|constant)\s*[:：]\s*(true|false|是|否|启用|关闭)\s*$/i);
        if (m) out.constant = /true|是|启用/i.test(m[2]);
        m = line.match(/^\s*(关键词|触发词|keys|key)\s*[:：]\s*(.+)$/i);
        if (m) out.keys = parseKeys(m[2]);
      });
      return out;
    }
  
    function stripInlineMeta(text) {
      var active = false;
      return String(text || '').split(/\r?\n/).filter(function (line, i) {
        if (i > 30) return true;
        if (/^\s*(世界书|worldbook)\s*[:：]/i.test(line)) {
          active = true;
          return false;
        }
        if (active && /^\s*(常驻|constant|关键词|触发词|keys|key)\s*[:：]/i.test(line)) return false;
        return true;
      }).join('\n').replace(/^\s+/, '');
    }
  
    function parseKeys(raw) {
      return unique(S.splitBookKeys(String(raw || '').replace(/^\[|\]$/g, '').replace(/["']/g, '')));
    }
  
    function unique(list) {
      var seen = {};
      return list.filter(function (v) {
        if (!v || seen[v]) return false;
        seen[v] = true;
        return true;
      });
    }

  // ========== workspace.js ==========
  var store = { files: {}, rev: 0 };
    var listeners = [];
    var persistTimer = null;
  
    function fileMap() {
      var out = {};
      Object.keys(store.files).forEach(function (k) {
        out[k] = store.files[k].content;
      });
      return out;
    }
    function notify(changed, meta) {
      listeners.forEach(function (fn) {
        try { fn({ rev: store.rev, file: changed, meta: meta || {} }); } catch (err) {
          console.error('ws listener:', err.message);
        }
      });
    }
    function persist(opts) {
      var p = S.state.project;
      S.ensureProjectFiles(p);
      p.files = fileMap();
      S.syncLegacyFromFiles(p);
      clearTimeout(persistTimer);
      if (opts && opts.immediate) {
        S.setProject(p, 'files');
        return;
      }
      persistTimer = setTimeout(function () {
        S.setProject(p, 'files');
      }, 400);
    }
    function normName(name) {
      name = String(name || '').trim().replace(/\\/g, '/');
      if (name.indexOf(S.PATH_WRITING + '/') === 0 || name.indexOf(S.PATH_VARIABLE + '/') === 0) return name;
      if (name.indexOf(S.LEGACY_PATH_WRITING + '/') === 0 || name.indexOf(S.LEGACY_PATH_VARIABLE + '/') === 0) return name;
      var root = S.wsRoot();
      if (name.indexOf(root) === 0) name = name.slice(root.length);
      if (name.indexOf('作品/') === 0) {
        var parts = name.split('/');
        name = parts[parts.length - 1];
      }
      if (name.indexOf('/') >= 0) name = name.split('/').pop();
      return name;
    }
    S.normWsPath = normName;
    S.wsRoot = function () {
      return '作品/' + (S.state.project.meta.name || '未命名作品') + '/';
    };
    S.wsInitFromProject = function (project) {
      store.files = {};
      var src = (project && project.files) || {};
      Object.keys(src).forEach(function (name) {
        store.files[name] = { content: src[name], ts: Date.now(), source: 'disk' };
      });
      store.rev++;
    };
    S.wsGetRev = function () { return store.rev; };
    S.wsOnChange = function (fn) { listeners.push(fn); };
    S.wsBulkLoad = function (filesMap, opts) {
      opts = opts || {};
      store.files = {};
      Object.keys(filesMap || {}).forEach(function (k) {
        var name = normName(k);
        if (!name) return;
        store.files[name] = {
          content: filesMap[k],
          ts: Date.now(),
          source: opts.source || 'disk'
        };
      });
      store.rev++;
      if (!opts.silent) {
        persist();
        notify(null, { bulk: true });
      }
    };
    S.wsList = function () {
      return Object.keys(store.files).sort(function (a, b) {
        var d = S.fileSortKey(a) - S.fileSortKey(b);
        return d || a.localeCompare(b, 'zh-CN');
      });
    };
    S.wsRead = function (name) {
      var f = store.files[normName(name)];
      return f ? f.content : '';
    };
    S.wsFileHasContent = function (name) {
      return !!String(S.wsRead(name) || '').trim();
    };
    S.wsWrite = function (name, content, opts) {
      opts = opts || {};
      name = normName(name);
      if (!S.isValidWsFileName || !S.isValidWsFileName(name)) return false;
      content = content != null ? String(content) : '';
      if (S.sanitizeWriteBody) {
        var cleaned = S.sanitizeWriteBody(content, name);
        if (cleaned === null) return false;
        content = cleaned;
      }
      var prev = store.files[name];
      if (prev && prev.content === content && !opts.force) return false;
      store.files[name] = {
        content: content,
        ts: Date.now(),
        source: opts.source || 'ai'
      };
      store.rev++;
      var prevContent = prev ? prev.content : '';
      if (opts.select) S.state.activeFile = name;
      else if (!S.state.activeFile) S.state.activeFile = name;
      persist({ immediate: opts.source === 'ai' || opts.source === 'disk' });
      notify(name, Object.assign({}, opts, { prevContent: prevContent }));
      if (S.wsAfterWrite) {
        try { S.wsAfterWrite(name, content, opts); } catch (err) { console.error('wsAfterWrite:', err.message); }
      }
      if (S.renderTaskChecklist) S.renderTaskChecklist();
      return true;
    };
    S.wsDelete = function (name, opts) {
      opts = opts || {};
      name = normName(name);
      if (!store.files[name]) return false;
      delete store.files[name];
      store.rev++;
      if (S.state.activeFile === name) {
        S.state.activeFile = S.wsList()[0] || null;
      }
      persist();
      notify(name, Object.assign({}, opts, { deleted: true }));
      if (S.wsAfterDelete) {
        try { S.wsAfterDelete(name, opts); } catch (err) { console.error('wsAfterDelete:', err.message); }
      }
      if (S.renderTaskChecklist) S.renderTaskChecklist();
      return true;
    };
    S.wsClear = function (opts) {
      opts = opts || {};
      store.files = {};
      store.rev++;
      S.state.activeFile = null;
      persist();
      notify(null, Object.assign({}, opts, { cleared: true }));
      if (S.wsAfterClear) {
        try { S.wsAfterClear(opts); } catch (err) { console.error('wsAfterClear:', err.message); }
      }
      if (S.renderTaskChecklist) S.renderTaskChecklist();
    };
    S.wsApplyText = function (text, cache, opts) {
      cache = cache || {};
      opts = opts || {};
      var allowPartial = !!opts.allowPartial;
      var count = 0;
      var src = String(text || '');
      S.parseToolCalls(src).forEach(function (call) {
        if (call.name !== 'write_file') return;
        var args = S.parseToolArgs('write_file', call.raw);
        if (!args.path) return;
        if (!String(args.content || '').trim()) return;
        var key = S.normWsPath(args.path);
        if (cache[key] === args.content) return;
        cache[key] = args.content;
        if (S.wsWrite(args.path, args.content, { source: 'ai' })) count++;
      });
      src.split(/(?====FILE:)/).forEach(function (chunk) {
        if (chunk.indexOf('===FILE:') < 0) return;
        var header = chunk.match(/^===FILE:([^\n=]+)===\s*\r?\n?/);
        if (!header) return;
        var fname = S.normWsPath(header[1].trim());
        if (!fname) return;
        var rest = chunk.slice(header[0].length);
        var endMark = rest.indexOf('===END===');
        var body;
        if (endMark >= 0) body = rest.slice(0, endMark).trim();
        else {
          var next = rest.search(/\r?\n===FILE:/);
          body = (next >= 0 ? rest.slice(0, next) : rest).replace(/\s*```\s*$/, '').trim();
        }
        if (!fname || cache[fname] === body) return;
        cache[fname] = body;
        if (S.wsWrite(fname, body, { source: 'ai', streaming: endMark < 0 })) count++;
      });
      var pIdx = Math.max(src.lastIndexOf('<<<TOOL:write_file>>>'), src.lastIndexOf('<<<TOOL：write_file>>>'));
      if (allowPartial && pIdx >= 0) {
        var tail = src.slice(pIdx);
        if (tail.indexOf('<<<END_TOOL>>>') < 0) {
          var partial = tail.match(/^<<<TOOL[:：]\s*write_file>>>\s*path\s*[:：]\s*(.+?)\r?\n---\r?\n([\s\S]*)$/);
          if (partial) {
            var pName = S.normWsPath(partial[1].trim());
            var pBody = partial[2];
            if (pName && String(pBody || '').trim() && cache[pName] !== pBody) {
              cache[pName] = pBody;
              if (S.wsWrite(pName, pBody, { source: 'ai', streaming: true })) count++;
            }
          }
        }
      }
      var fIdx = src.lastIndexOf('===FILE:');
      if (allowPartial && fIdx >= 0) {
        var fTail = src.slice(fIdx);
        if (fTail.indexOf('===END===') < 0 && fTail.indexOf('\n===FILE:', 10) < 0) {
          var pf = fTail.match(/^===FILE:([^\n=]+)===\s*\r?\n([\s\S]*)$/);
          if (pf) {
            var fName = S.normWsPath(pf[1].trim());
            var fBody = pf[2].replace(/\s*```\s*$/, '');
            if (fName && cache[fName] !== fBody) {
              cache[fName] = fBody;
              if (S.wsWrite(fName, fBody, { source: 'ai', streaming: true })) count++;
            }
          }
        }
      }
      return count;
    };
    S.wsSnapshot = function () {
      return {
        root: S.wsRoot(),
        rev: store.rev,
        files: S.wsList()
      };
    };

  // ========== ws-guard.js ==========
  var BAD_NAME = /创作进度|build-card|character_book|^---$/i;
    var EXT_OK = /\.(yaml|yml|md)$/i;
  
    S.isValidWsFileName = function (name) {
      name = String(name || '').trim();
      if (!name || name.length > 120) return false;
      if (BAD_NAME.test(name)) return false;
      var profile = (S.state && S.state.project && S.state.project.meta && S.state.project.meta.platformProfile) || 'tavern';
      var extOk = EXT_OK.test(name);
      if (!extOk && profile === 'tavern') {
        extOk = /\.(xyaml|js|html)$/i.test(name);
      }
      if (!extOk) return false;
      if (/[\r\n<>]/.test(name)) return false;
      return true;
    };
  
    S.trimWriteTail = function (body) {
      body = String(body || '');
      var markers = [
        '\n<<<TOOL:', '\n===FILE:', '\n<<<END_TOOL>>>', '\n===END===',
        '\n\n✓ ', '\n\n**创作进度', '\n\n## 创作进度', '\n**创作进度跟踪',
        '\n## 创作进度跟踪', '\n\n[写入 ', '\n\n[已停止]', '\n\n[错误]'
      ];
      var cut = body.length;
      markers.forEach(function (m) {
        var i = body.indexOf(m);
        if (i >= 0 && i < cut) cut = i;
      });
      return body.slice(0, cut).replace(/^\s*---\s*\n+/, '').trim();
    };
  
    S.looksLikeProgressList = function (body) {
      var lines = String(body || '').split('\n');
      var boxes = 0;
      lines.forEach(function (line) {
        if (/^\s*-\s*\[[ xX]\]/.test(line)) boxes++;
      });
      return boxes >= 3 && boxes >= lines.length * 0.4;
    };
  
    S.sanitizeWriteBody = function (body, name) {
      body = S.trimWriteTail(body);
      if (!body) return '';
      if (S.looksLikeProgressList(body)) return null;
      if (/^✓\s*已/.test(body) || /^已(自动)?写入/.test(body)) return null;
      return body;
    };

  // ========== workspace-context.js ==========
  var TOPIC_RULES = [
      { keys: ['背景', '世界观', '背景故事', '背景设定', '世界设定', '世界背景'], file: '世界背景.yaml' },
      { keys: ['规则', '防抢话', 'rule'], file: '规则.yaml' },
      { keys: ['开场', '开场白'], file: '开场白.md' },
      { keys: ['情景', '场景', 'scenario'], file: '情景.yaml' },
      { keys: ['对话', '对白', '台词'], file: '对话示例.md' },
      { keys: ['注释', '简介', '上架', '创作者'], file: '创作者注释.md' },
      { keys: ['生成器'], file: '生成器设定.yaml' }
    ];
  
    S.resolveRelevantFiles = function (text) {
      var all = S.listProjectFiles();
      if (!all.length) return [];
      var t = String(text || '');
      var picked = {};
  
      TOPIC_RULES.forEach(function (rule) {
        if (rule.keys.some(function (k) { return t.indexOf(k) >= 0; })) {
          if (all.indexOf(rule.file) >= 0) picked[rule.file] = true;
        }
      });
  
      if (/角色|人设|主角|配角|npc/i.test(t)) {
        all.forEach(function (n) {
          if (n.indexOf('角色设定_') === 0) picked[n] = true;
        });
      }
  
      if (S.state.activeFile && all.indexOf(S.state.activeFile) >= 0) {
        picked[S.state.activeFile] = true;
      }
  
      var names = Object.keys(picked);
      return names.length ? names : all.slice();
    };
  
    function clip(text, max) {
      text = String(text || '');
      return text.length > max ? text.slice(0, max) + '\n...[已截断]' : text;
    }
  
    function contextBudget() {
      var api = S.state.api || {};
      var model = String(api.model || '').toLowerCase();
      if (/gemini|claude-3\.5|claude-3-5|claude-3\.7|claude-3-7|claude-sonnet-4|claude-opus-4/.test(model)) {
        return { total: 1200000, perFile: 240000, label: '全文' };
      }
      if (/gpt-4\.1|gpt-4o|o3|o4|qwen|deepseek|kimi|moonshot/.test(model)) {
        return { total: 120000, perFile: 24000, label: '长上下文' };
      }
      return { total: 12000, perFile: 2200, label: '摘录' };
    }
  
    S.buildWorkspaceContext = function () {
      var snap = S.wsSnapshot ? S.wsSnapshot() : { root: '', files: S.listProjectFiles() };
      var files = snap.files || [];
      var hasTodo = files.indexOf('to-do.md') >= 0 || files.indexOf(S.TODO_FILENAME || 'to-do.md') >= 0;
      var lines = [
        '【工作区】',
        '路径：' + (snap.root || '作品/'),
        '文件：' + (files.length ? files.join('、') : '（空）'),
        '当前打开：' + (S.state.activeFile || '无')
      ];
      if (hasTodo) {
        lines.push('文档：`to-do.md` 等工作区文件可用 read 查看；虚拟指导模板路径 `写作指南/…`、`变量指南/…`（list_dir 可见）。');
      } else {
        lines.push('指导模板（只读）：`写作指南/…`、`变量指南/…`（list_dir 可见）。');
      }
      return lines.join('\n');
    };
  
    function estimateTokens(text) {
      var s = String(text || '');
      var cjk = (s.match(/[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
      var rest = s.replace(/[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g, ' ');
      var latin = 0;
      (rest.match(/[A-Za-z0-9_]+/g) || []).forEach(function (w) { latin += Math.max(1, Math.ceil(w.length / 4)); });
      return cjk + latin + rest.replace(/[A-Za-z0-9_\s]/g, '').length;
    }
  
    S.cardTokenStats = function (project) {
      var data = {};
      try { data = (S.buildCard(project, { allowEmpty: true }) || {}).data || {}; } catch (_) { data = {}; }
      var entries = (data.character_book && data.character_book.entries) || [];
      var fieldText = [
        data.name, data.description, data.personality, data.scenario, data.first_mes,
        data.mes_example, data.creator_notes, data.system_prompt, data.post_history_instructions
      ].join('\n');
      var bookText = entries.map(function (e) { return e.content || ''; }).join('\n');
      var fields = estimateTokens(fieldText);
      var book = estimateTokens(bookText);
      return { fields: fields, book: book, total: fields + book };
    };
  
    S.buildProjectSnapshot = function () {
      return S.buildWorkspaceContext();
    };
})(window.DzmmStudio);
