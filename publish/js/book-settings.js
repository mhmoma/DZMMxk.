(function (S) {
  S.bookSettingKey = function (cfg) {
    return cfg.file || cfg.contentPath || cfg.comment || '';
  };

  S.applyBookSettings = function (project, cfg) {
    var out = Object.assign({}, cfg);
    var key = S.bookSettingKey(cfg);
    var saved = project.bookSettings && project.bookSettings[key];
    if (!saved) return out;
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
})(window.DzmmStudio);
