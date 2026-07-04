(function (S) {
  var els = {};
  var POS_LABEL = {
    before_char: '角色前 (before_char)',
    after_char: '角色后 (after_char)',
    before_em: '示例前',
    after_em: '示例后',
    at_depth: '指定深度'
  };

  S.initPreview = function () {
    els.root = document.getElementById('previewPanel');
    if (!els.root) return;
    els.tabs = els.root.querySelectorAll('[data-preview-tab]');
    els.panes = {
      overview: document.getElementById('previewOverview'),
      worldbook: document.getElementById('previewWorldbook'),
      yaml: document.getElementById('previewYaml'),
      json: document.getElementById('previewJson')
    };
    els.tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        els.tabs.forEach(function (t) { t.classList.remove('active'); });
        tab.classList.add('active');
        var key = tab.getAttribute('data-preview-tab');
        Object.keys(els.panes).forEach(function (k) {
          els.panes[k].hidden = k !== key;
        });
      });
    });
  };

  function esc(s) {
    var d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  function escAttr(s) {
    return esc(s).replace(/"/g, '&quot;');
  }

  function estimateTokens(text) {
    var s = String(text || '');
    if (!s) return 0;
    var cjk = (s.match(/[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
    var rest = s.replace(/[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g, ' ');
    var latin = 0;
    (rest.match(/[A-Za-z0-9_]+/g) || []).forEach(function (w) {
      latin += Math.max(1, Math.ceil(w.length / 4));
    });
    var symbols = rest.replace(/[A-Za-z0-9_\s]/g, '').length;
    return cjk + latin + symbols;
  }

  function fmtNum(n) {
    return String(Math.max(0, Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function cardTokenStats(card) {
    var data = card && card.data ? card.data : {};
    var entries = (data.character_book && data.character_book.entries) || [];
    var fieldText = [
      data.name, data.description, data.personality, data.scenario,
      data.first_mes, data.mes_example, data.creator_notes,
      data.system_prompt, data.post_history_instructions
    ].join('\n');
    var bookText = entries.map(function (e) { return e.content || ''; }).join('\n');
    var fields = estimateTokens(fieldText);
    var book = estimateTokens(bookText);
    return { fields: fields, book: book, total: fields + book };
  }

  S.renderPreview = function () {
    if (!els.root) return;
    if (S.flushActiveFile) S.flushActiveFile();
    var project = S.state.project;
    var meta = project.meta;
    var cardType = meta.cardType || 'single';
    var openingLen = (S.getFile(project, '开场白.md') || project.sections.opening || '').length;
    var card = null;
    var entries = [];
    try {
      card = S.buildCard(project, { allowEmpty: true });
      entries = (card.data && card.data.character_book && card.data.character_book.entries) || [];
    } catch (err) {
      console.error('preview buildCard failed:', err.message);
    }
    var tokenStats = cardTokenStats(card);
    els.panes.overview.innerHTML =
      '<div class="preview-stat"><span>作品名</span><strong>' + esc(meta.name) + '</strong></div>' +
      '<div class="preview-stat"><span>类型</span><strong>' + cardType + '</strong></div>' +
      '<div class="preview-stat"><span>世界书</span><strong>' + entries.length + ' 条</strong></div>' +
      '<div class="preview-stat"><span>总 Token</span><strong title="估算值：字段 ' + fmtNum(tokenStats.fields) + '，世界书 ' + fmtNum(tokenStats.book) + '">' + fmtNum(tokenStats.total) + '</strong></div>' +
      '<div class="preview-stat"><span>开场白</span><strong>' + (openingLen ? openingLen + ' 字' : '空') + '</strong></div>' +
      '<div class="preview-stat"><span>详细描述</span><strong class="ok">空（DZMM 标准）</strong></div>' +
      (entries.length
        ? '<div class="preview-stat"><span>打包命令</span><strong class="mono">build-card.js ' + esc(meta.name) + '.yaml --png</strong></div>'
        : '<div class="preview-stat"><span>状态</span><strong class="empty-hint">填写内容后可预览完整卡</strong></div>') +
      '<div class="preview-cover">' +
        (project.coverDataUrl
          ? '<img src="' + project.coverDataUrl + '" alt="封面">'
          : '<div class="cover-placeholder">暂无封面</div>') +
      '</div>';

    var configs = [];
    try {
      configs = S.buildBookConfigs(project);
    } catch (err2) {
      console.error('preview buildBookConfigs failed:', err2.message);
    }

    if (!configs.length) {
      els.panes.worldbook.innerHTML = '<p class="empty-hint">还没有世界书条目。</p>';
    } else {
      els.panes.worldbook.innerHTML = configs.map(renderWorldbookEntry).join('');
      bindWorldbookControls();
    }

    if (els.panes.yaml) els.panes.yaml.textContent = S.buildYamlString(project);
    els.panes.json.textContent = card
      ? JSON.stringify(card, null, 2)
      : JSON.stringify({ hint: '填写背景、规则或角色设定后可生成完整 JSON' }, null, 2);
  };

  function renderWorldbookEntry(cfg, index) {
    var key = S.bookSettingKey ? S.bookSettingKey(cfg) : (cfg.file || cfg.comment);
    var keys = (cfg.keys || []).join(', ');
    var constant = cfg.constant !== false;
    var enabled = cfg.enabled !== false;
    var tokens = estimateTokens(cfg.text || '');
    return '<details class="wb-entry">' +
      '<summary class="wb-summary">' +
        '<span class="wb-caret">▶</span>' +
        '<span class="wb-pos">' + esc(POS_LABEL[cfg.position] || cfg.position) + '</span>' +
        '<strong>' + esc(cfg.comment) + '</strong>' +
        '<span class="wb-meta">order ' + esc(cfg.insertion_order) + ' · ' + esc(String((cfg.text || '').length)) + ' 字 · ' + fmtNum(tokens) + ' token</span>' +
      '</summary>' +
      '<div class="wb-controls">' +
        '<label class="wb-toggle"><input type="checkbox" data-wb-field="enabled" data-wb-key="' + escAttr(key) + '"' + (enabled ? ' checked' : '') + '> 启用</label>' +
        '<label class="wb-toggle"><input type="checkbox" data-wb-field="constant" data-wb-key="' + escAttr(key) + '"' + (constant ? ' checked' : '') + '> 常驻</label>' +
        '<label class="wb-keywords"><span>关键词</span><input data-wb-field="keys" data-wb-key="' + escAttr(key) + '" value="' + escAttr(keys) + '" placeholder="多个词用逗号分隔"></label>' +
        '<span class="wb-help">' + (constant ? '当前会常驻注入；取消常驻后按关键词触发。' : '当前按关键词触发；无关键词时可能不会注入。') + '</span>' +
      '</div>' +
      '<pre class="wb-body">' + esc(cfg.text || '') + '</pre>' +
    '</details>';
  }

  function bindWorldbookControls() {
    els.panes.worldbook.querySelectorAll('[data-wb-field]').forEach(function (el) {
      var field = el.getAttribute('data-wb-field');
      var key = el.getAttribute('data-wb-key');
      var eventName = field === 'keys' ? 'change' : 'change';
      el.addEventListener(eventName, function () {
        var patch = {};
        patch[field] = field === 'constant' || field === 'enabled' ? el.checked : S.splitBookKeys(el.value);
        if (S.patchBookSetting) S.patchBookSetting(key, patch);
      });
    });
  }
})(window.DzmmStudio);
