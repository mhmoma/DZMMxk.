(function (S) {
  var listeners = [];
  var saveTimer = null;
  var previewTimer = null;

  S.state = {
    project: S.DEFAULT_PROJECT(),
    api: S.DEFAULT_API(),
    todoForm: S.DEFAULT_TODO_FORM(),
    chat: S.DEFAULT_CHAT(),
    activeFile: null,
    activeImageId: null,
    pendingEditAction: null,
    dirty: false
  };

  S.onChange = function (fn) {
    listeners.push(fn);
  };

  function notify(kind) {
    listeners.forEach(function (fn) {
      try { fn(kind); } catch (err) {
        console.error('listener error:', err.message, err.stack);
      }
    });
  }

  S.setProject = function (project, kind) {
    S.state.project = project;
    S.state.dirty = true;
    notify(kind || 'project');

    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      S.saveProject(project);
    }, 500);

    clearTimeout(previewTimer);
    previewTimer = setTimeout(function () {
      notify('preview');
    }, 280);
  };

  S.patchMeta = function (patch) {
    var p = S.state.project;
    p.meta = Object.assign({}, p.meta, patch);
    S.setProject(p, 'meta');
  };

  S.patchSection = function (field, value) {
    var p = S.state.project;
    p.sections[field] = value;
    S.setProject(p, 'section');
  };

  S.setActiveSection = function (id) {
    S.state.activeSection = id;
    notify('nav');
  };

  S.getActiveCharacter = function () {
    var chars = S.state.project.characters;
    var id = S.state.activeCharacterId || (chars[0] && chars[0].id);
    return chars.find(function (c) { return c.id === id; }) || chars[0] || null;
  };

  S.addCharacter = function () {
    var p = S.state.project;
    var id = 'c' + Date.now();
    var n = p.characters.length;
    var slot = n === 0 ? '主角' : '角色' + n;
    p.characters.push({ id: id, slot: slot, name: slot, content: '' });
    S.state.activeCharacterId = id;
    S.state.activeSection = 'char-' + id;
    S.setProject(p, 'characters');
  };

  S.removeCharacter = function (id) {
    var p = S.state.project;
    if (p.characters.length <= 1) return;
    p.characters = p.characters.filter(function (c) { return c.id !== id; });
    S.state.activeCharacterId = p.characters[0].id;
    S.setProject(p, 'characters');
  };

  S.patchCharacter = function (id, patch) {
    var p = S.state.project;
    p.characters = p.characters.map(function (c) {
      return c.id === id ? Object.assign({}, c, patch) : c;
    });
    S.setProject(p, 'characters');
  };
})(window.DzmmStudio);
