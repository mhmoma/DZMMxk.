(function (S) {
  var FIELD_MAP = {
    '生成器设定.yaml': 'generator',
    '背景设定.yaml': 'background',
    '规则.yaml': 'rules',
    '开场白.md': 'opening',
    '情景.yaml': 'scenario',
    '对话示例.md': 'dialogue',
    '创作者注释.md': 'creatorNotes'
  };

  S.ensureProjectFiles = function (project) {
    if (!project.files) project.files = {};
    return project.files;
  };

  S.fileSortKey = function (name) {
    var base = { '生成器设定.yaml': 1, '背景设定.yaml': 2, '规则.yaml': 3 };
    if (base[name]) return base[name];
    if (name.indexOf('角色设定_') === 0) return 10;
    var tail = { '开场白.md': 20, '情景.yaml': 21, '对话示例.md': 22, '创作者注释.md': 23 };
    return tail[name] || 40;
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
      if (files[fname] !== undefined) project.sections[FIELD_MAP[fname]] = files[fname];
    });
    var chars = [];
    Object.keys(files).forEach(function (fname) {
      if (fname.indexOf('角色设定_') !== 0) return;
      var slot = fname.replace('角色设定_', '').replace('.yaml', '');
      chars.push({ id: 'c' + (chars.length + 1), slot: slot, name: slot, content: files[fname] || '' });
    });
    if (chars.length) project.characters = chars;
    else if (!project.characters || !project.characters.length) {
      project.characters = S.DEFAULT_PROJECT().characters;
    }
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
      project.files['角色设定_' + slot + '.yaml'] = ch.content;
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

  S.parseAndApplyFiles = function (text, cache) {
    if (S.wsApplyText) return S.wsApplyText(text, cache);
    return 0;
  };
})(window.DzmmStudio);
