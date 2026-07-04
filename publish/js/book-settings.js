(function (S) {
  var CORE_FILE = /^(生成器设定|背景设定|规则|对话示例)\.(ya?ml|md)$/i;
  var ROLE_FILE = /^角色设定_/;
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
})(window.DzmmStudio);
