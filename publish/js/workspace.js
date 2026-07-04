(function (S) {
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
  function persist() {
    var p = S.state.project;
    S.ensureProjectFiles(p);
    p.files = fileMap();
    S.syncLegacyFromFiles(p);
    clearTimeout(persistTimer);
    persistTimer = setTimeout(function () {
      S.setProject(p, 'files');
    }, 400);
  }
  function normName(name) {
    name = String(name || '').trim().replace(/\\/g, '/');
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
    if (opts.select) S.state.activeFile = name;
    else if (!S.state.activeFile) S.state.activeFile = name;
    persist();
    notify(name, opts);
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
    if (S.renderTaskChecklist) S.renderTaskChecklist();
  };
  S.wsApplyText = function (text, cache) {
    cache = cache || {};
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
    if (pIdx >= 0) {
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
    if (fIdx >= 0) {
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
})(window.DzmmStudio);
