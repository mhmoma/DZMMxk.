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
    els.panes.overview.innerHTML =
      '<div class="preview-stat"><span>作品名</span><strong>' + esc(meta.name) + '</strong></div>' +
      '<div class="preview-stat"><span>类型</span><strong>' + cardType + '</strong></div>' +
      '<div class="preview-stat"><span>世界书</span><strong>' + entries.length + ' 条</strong></div>' +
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

    if (!entries.length) {
      els.panes.worldbook.innerHTML = '<p class="empty-hint">还没有世界书条目。</p>';
    } else {
      els.panes.worldbook.innerHTML = entries.map(function (e) {
        return '<article class="wb-entry">' +
          '<header><span class="wb-pos">' + esc(POS_LABEL[e.position] || e.position) + '</span>' +
          '<h4>' + esc(e.comment) + ' · order ' + e.insertion_order + '</h4></header>' +
          '<pre class="wb-body">' + esc(e.content.slice(0, 600)) + (e.content.length > 600 ? '...' : '') + '</pre>' +
        '</article>';
      }).join('');
    }

    if (els.panes.yaml) els.panes.yaml.textContent = S.buildYamlString(project);
    els.panes.json.textContent = card
      ? JSON.stringify(card, null, 2)
      : JSON.stringify({ hint: '填写背景、规则或角色设定后可生成完整 JSON' }, null, 2);
  };
})(window.DzmmStudio);
