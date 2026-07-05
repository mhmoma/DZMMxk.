(function (S) {
  function getEl(id) { return document.getElementById(id); }
  function esc(s) { return String(s || '').replace(/[&<"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '"': '&quot;' }[c]; }); }
  var dzmmModelLoading = false;

  S.migrateApiSettings = function (api) {
    var out = Object.assign(S.DEFAULT_API(), api || {});
    if (out.mode === 'custom') out.mode = 'openai';
    if (window.dzmm && out.mode === 'openai' && !out.apiKey) out.mode = 'dzmm';
    if (!out.baseUrl && out.customEndpoint) {
      out.baseUrl = S.normalizeOpenAiBase(out.customEndpoint);
    }
    if (!out.apiKey && out.customApiKey) out.apiKey = out.customApiKey;
    if (!out.modelList) out.modelList = [];
    if (out.assistantRules == null) out.assistantRules = S.DEFAULT_ASSISTANT_RULES || '';
    if (S.sortDzmmModelsForCards) out.modelList = S.sortDzmmModelsForCards(out.modelList);
    return out;
  };

  S.toggleApiFields = function () {
    var openai = getEl('openaiApiFields');
    var dzmmModel = getEl('dzmmModelField');
    var isOpenai = S.state.api.mode === 'openai';
    if (openai) openai.hidden = !isOpenai;
    if (dzmmModel) dzmmModel.hidden = isOpenai;
    if (!isOpenai) S.loadDzmmModelsForUi();
  };

  S.renderModelSelect = function () {
    var sel = getEl('apiModelSelect');
    if (!sel) return;
    var list = S.state.api.modelList || [];
    var html = '<option value="">选择模型</option>';
    list.forEach(function (id) {
      var selected = id === S.state.api.model ? ' selected' : '';
      html += '<option value="' + id.replace(/"/g, '&quot;') + '"' + selected + '>' + id + '</option>';
    });
    html += '<option value="__manual__">手动输入...</option>';
    sel.innerHTML = html;
    if (S.state.api.model && list.indexOf(S.state.api.model) < 0) {
      sel.value = '__manual__';
    }
    var manual = getEl('apiModelManual');
    var manualRow = getEl('apiModelManualRow');
    var showManual = sel.value === '__manual__';
    if (manualRow) manualRow.hidden = !showManual;
    if (manual && S.state.api.model) manual.value = S.state.api.model;
  };

  S.renderDzmmModelInput = function () {
    var input = getEl('apiModel');
    var list = S.sortDzmmModelsForCards ? S.sortDzmmModelsForCards(S.state.api.modelList || []) : (S.state.api.modelList || []);
    var selected = S.state.api.model || '';
    if (!input) return;
    var html = '<option value="">自动选择默认模型</option>';
    list.forEach(function (id) {
      var ctx = S.getDzmmModelContextLabel ? S.getDzmmModelContextLabel(id) : '';
      var label = id + (ctx ? ' · ' + ctx : '') + (S.isRecommendedDzmmModel && S.isRecommendedDzmmModel(id) ? '  推荐' : '');
      html += '<option value="' + esc(id) + '">' + esc(label) + '</option>';
    });
    if (selected && list.indexOf(selected) < 0) {
      html += '<option value="' + esc(selected) + '">' + esc(selected) + '</option>';
    }
    input.innerHTML = html;
    input.value = selected;
  };

  S.loadDzmmModelsForUi = async function () {
    if (S.state.api.mode !== 'dzmm' || dzmmModelLoading) return;
    S.renderDzmmModelInput();
    if (!window.dzmm || !window.dzmm.models || !window.dzmm.models.list) {
      S.setSettingsStatus('DZMM 模型列表只在平台预览/线上环境可用');
      return;
    }
    dzmmModelLoading = true;
    S.setSettingsStatus('正在拉取 DZMM 模型列表...');
    try {
      var listed = await S.fetchDzmmModels();
      S.state.api.modelList = listed.models;
      if (!S.state.api.model) S.state.api.model = listed.models[0] || listed.defaultModel || '';
      S.persistApiSettings();
      S.renderDzmmModelInput();
      S.setSettingsStatus('已加载 ' + listed.models.length + ' 个 DZMM 模型');
    } catch (err) {
      console.error('fetch dzmm models failed:', err.code, err.message, err.stack);
      S.setSettingsStatus(err.message || 'DZMM 模型列表拉取失败', true);
    } finally {
      dzmmModelLoading = false;
    }
  };

  S.persistApiSettings = function () {
    S.saveApiSettings(S.state.api);
  };

  S.bindApiUi = function () {
    var modeEl = getEl('apiMode');
    var baseEl = getEl('apiBaseUrl');
    var keyEl = getEl('apiKey');
    var modelEl = getEl('apiModel');
    var selEl = getEl('apiModelSelect');
    var manualEl = getEl('apiModelManual');
    var btnFetch = getEl('btnFetchModels');

    if (modeEl) {
      modeEl.value = S.state.api.mode;
      modeEl.addEventListener('change', function () {
        S.state.api.mode = modeEl.value;
        S.persistApiSettings();
        S.toggleApiFields();
      });
    }

    if (baseEl) {
      baseEl.value = S.state.api.baseUrl || '';
      function syncBase() {
        S.state.api.baseUrl = baseEl.value.trim();
        S.persistApiSettings();
      }
      baseEl.addEventListener('change', syncBase);
      baseEl.addEventListener('input', syncBase);
    }

    if (keyEl) {
      keyEl.value = S.state.api.apiKey || '';
      function syncKey() {
        S.state.api.apiKey = keyEl.value.trim();
        S.persistApiSettings();
      }
      keyEl.addEventListener('change', syncKey);
      keyEl.addEventListener('input', syncKey);
    }

    if (modelEl) {
      modelEl.value = S.state.api.model || '';
      modelEl.addEventListener('change', function () {
        S.state.api.model = modelEl.value.trim();
        S.persistApiSettings();
      });
      modelEl.addEventListener('input', function () {
        S.state.api.model = modelEl.value.trim();
      });
    }

    if (selEl) {
      selEl.addEventListener('change', function () {
        var showManual = selEl.value === '__manual__';
        var row = getEl('apiModelManualRow');
        if (row) row.hidden = !showManual;
        if (!showManual) {
          S.state.api.model = selEl.value;
          S.persistApiSettings();
        }
      });
    }

    if (manualEl) {
      manualEl.addEventListener('change', function () {
        S.state.api.model = manualEl.value.trim();
        S.persistApiSettings();
      });
    }

    if (btnFetch) {
      btnFetch.addEventListener('click', S.handleFetchModels);
    }

    S.renderModelSelect();
    S.renderDzmmModelInput();
    S.toggleApiFields();
  };

  S.handleFetchModels = async function () {
    var btn = getEl('btnFetchModels');
    var base = (getEl('apiBaseUrl') && getEl('apiBaseUrl').value.trim()) || S.state.api.baseUrl;
    var key = (getEl('apiKey') && getEl('apiKey').value.trim()) || S.state.api.apiKey;

    if (btn) { btn.disabled = true; btn.textContent = '拉取中...'; }
    S.setSettingsStatus('正在拉取模型列表...');

    try {
      var models = await S.fetchOpenAiModels(base, key);
      S.state.api.baseUrl = base;
      S.state.api.apiKey = key;
      S.state.api.modelList = models;
      if (!S.state.api.model && models.length) S.state.api.model = models[0];
      S.persistApiSettings();
      S.renderModelSelect();
      S.setSettingsStatus('已拉取 ' + models.length + ' 个模型');
    } catch (err) {
      console.error('fetch models failed:', err.code, err.message, err.stack);
      S.setSettingsStatus(err.message || '拉取模型失败', true);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '拉取模型'; }
    }
  };
})(window.DzmmStudio);
