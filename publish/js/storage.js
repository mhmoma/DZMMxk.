(function (S) {
  async function kvPut(key, value) {
    if (window.dzmm && window.dzmm.kv && window.dzmm.kv.put) {
      try {
        await window.dzmm.kv.put(key, value);
        return;
      } catch (err) {
        console.error('kv put failed:', err.code, err.message, err.stack);
      }
    }
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) { /* ignore */ }
  }

  async function kvGet(key) {
    if (window.dzmm && window.dzmm.kv && window.dzmm.kv.get) {
      try {
        var data = await window.dzmm.kv.get(key);
        if (data && data.value !== undefined) return data.value;
      } catch (err) {
        console.error('kv get failed:', err.code, err.message, err.stack);
      }
    }
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  S._kvGet = kvGet;
  S._kvPut = kvPut;
  S.saveProject = function (project) { return kvPut(S.STORAGE_KEY, project); };
  S.saveApiSettings = function (settings) { return kvPut(S.API_SETTINGS_KEY, settings); };

  S.loadApiSettings = async function () {
    var saved = await kvGet(S.API_SETTINGS_KEY);
    return S.migrateApiSettings(saved);
  };

  S.loadProject = async function () {
    var saved = await kvGet(S.STORAGE_KEY);
    if (!saved) saved = await kvGet('dzmm_studio_project_v1');
    if (!saved || typeof saved !== 'object') return S.DEFAULT_PROJECT();
    var base = S.DEFAULT_PROJECT();
    var merged = Object.assign({}, base, saved, {
      meta: Object.assign({}, base.meta, saved.meta || {}),
      sections: Object.assign({}, base.sections, saved.sections || {}),
      fields: Object.assign({}, base.fields, saved.fields || {}),
      bookSettings: Object.assign({}, base.bookSettings, saved.bookSettings || {}),
      images: Array.isArray(saved.images) ? saved.images : []
    });
    if (!merged.characters) merged.characters = [];
    merged.characters = merged.characters.map(function (ch, i) {
      return Object.assign({ slot: i === 0 ? '主角' : '角色' + i, name: '主角', content: '' }, ch);
    });
    if (!merged.extraEntries) merged.extraEntries = [];
    return S.migrateProjectToFiles(merged);
  };
})(window.DzmmStudio);
