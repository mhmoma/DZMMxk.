(function (S) {
  var cachedModels = null;

  function dzmmApi() {
    return window.dzmm || null;
  }

  S.clampDzmmMaxTokens = function (value) {
    var n = parseInt(value, 10) || 1000;
    return Math.max(200, Math.min(3000, n));
  };

  S.scoreDzmmModelForCards = function (id) {
    id = String(id || '').toLowerCase();
    var score = 0;
    if (id.indexOf('xl') >= 0) score += 500;
    else if (id.indexOf('max') >= 0) score += 400;
    else if (id.indexOf('medium') >= 0) score += 250;
    else if (id.indexOf('turbo') >= 0) score += 80;
    if (id.indexOf('16k') >= 0) score -= 250;
    else score += 250;
    if (id === 'nalang-xl-0826') score += 100;
    if (id === 'nalang-max-0826') score += 90;
    return score;
  };

  S.sortDzmmModelsForCards = function (models) {
    return (models || []).slice().sort(function (a, b) {
      var d = S.scoreDzmmModelForCards(b) - S.scoreDzmmModelForCards(a);
      return d || String(a).localeCompare(String(b));
    });
  };

  S.isRecommendedDzmmModel = function (id) {
    return id === 'nalang-xl-0826' || id === 'nalang-max-0826';
  };

  S.getDzmmModelContextLabel = function (id) {
    return String(id || '').toLowerCase().indexOf('16k') >= 0 ? '16K' : '32K';
  };

  S.toDzmmMessages = function (messages) {
    var out = [];
    var pendingSystem = '';
    (messages || []).forEach(function (m) {
      if (!m || !m.content) return;
      if (m.role === 'system') {
        pendingSystem += (pendingSystem ? '\n\n' : '') + m.content;
        return;
      }
      if (m.role === 'user') {
        var content = m.content;
        if (pendingSystem) {
          content = '【系统与工具规则】\n' + pendingSystem + '\n\n【当前用户任务】\n' + content;
          pendingSystem = '';
        }
        out.push({ role: 'user', content: content });
        return;
      }
      if (m.role === 'assistant') out.push({ role: 'assistant', content: m.content });
    });
    if (pendingSystem) out.unshift({ role: 'user', content: '【系统与工具规则】\n' + pendingSystem });
    return out;
  };

  S.fetchDzmmModels = async function () {
    var api = dzmmApi();
    if (!api || !api.models || !api.models.list) {
      throw { code: 'UNAVAILABLE', message: '请在 DZMM 平台内打开，或切换到 OpenAI 兼容模式' };
    }
    var data = await api.models.list();
    var models = (data.models || []).map(function (m) {
      return m.internalName;
    }).filter(Boolean);
    models = S.sortDzmmModelsForCards(models);
    cachedModels = { models: models, defaultModel: data.defaultModel || models[0] || '' };
    return cachedModels;
  };

  S.resolveDzmmModel = async function () {
    var api = S.state.api;
    if (api.model) return api.model;

    try {
      var listed = cachedModels || await S.fetchDzmmModels();
      api.modelList = listed.models;
      api.model = listed.defaultModel || listed.models[0] || 'nalang-turbo-0826';
      S.persistApiSettings();
      return api.model;
    } catch (err) {
      console.error('dzmm model list failed:', err.code, err.message, err.stack);
      return 'nalang-turbo-0826';
    }
  };

  S.streamDzmmChat = async function (apiSettings, messages, onChunk, signal) {
    var api = dzmmApi();
    if (!api || !api.completions) {
      throw { code: 'UNAVAILABLE', message: '请在 DZMM 平台内打开，或切换到 OpenAI 兼容模式' };
    }
    if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');

    var model = await S.resolveDzmmModel();
    var delivered = '';
    await api.completions({
      model: model,
      messages: S.toDzmmMessages(messages),
      maxTokens: S.clampDzmmMaxTokens(apiSettings.maxTokens)
    }, function (chunk, done) {
      if (signal && signal.aborted) return;
      var text = String(chunk || '');
      var delta = text;
      if (text && text.indexOf(delivered) === 0) {
        delta = text.slice(delivered.length);
        delivered = text;
      } else if (text) {
        delivered += text;
      }
      onChunk(delta, !!done);
    });
  };
})(window.DzmmStudio);
