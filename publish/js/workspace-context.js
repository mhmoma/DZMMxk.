(function (S) {
  var TOPIC_RULES = [
    { keys: ['背景', '世界观', '背景故事', '背景设定', '世界设定'], file: '背景设定.yaml' },
    { keys: ['规则', '防抢话', 'rule'], file: '规则.yaml' },
    { keys: ['开场', '开场白'], file: '开场白.md' },
    { keys: ['情景', '场景', 'scenario'], file: '情景.yaml' },
    { keys: ['对话', '对白', '台词'], file: '对话示例.md' },
    { keys: ['注释', '简介', '上架', '创作者'], file: '创作者注释.md' },
    { keys: ['生成器'], file: '生成器设定.yaml' }
  ];

  S.resolveRelevantFiles = function (text) {
    var all = S.listProjectFiles();
    if (!all.length) return [];
    var t = String(text || '');
    var picked = {};

    TOPIC_RULES.forEach(function (rule) {
      if (rule.keys.some(function (k) { return t.indexOf(k) >= 0; })) {
        if (all.indexOf(rule.file) >= 0) picked[rule.file] = true;
      }
    });

    if (/角色|人设|主角|配角|npc/i.test(t)) {
      all.forEach(function (n) {
        if (n.indexOf('角色设定_') === 0) picked[n] = true;
      });
    }

    if (S.state.activeFile && all.indexOf(S.state.activeFile) >= 0) {
      picked[S.state.activeFile] = true;
    }

    var names = Object.keys(picked);
    return names.length ? names : all.slice();
  };

  function clip(text, max) {
    text = String(text || '');
    return text.length > max ? text.slice(0, max) + '\n...[已截断]' : text;
  }

  function contextBudget() {
    var api = S.state.api || {};
    var model = String(api.model || '').toLowerCase();
    if (/gemini|claude-3\.5|claude-3-5|claude-3\.7|claude-3-7|claude-sonnet-4|claude-opus-4/.test(model)) {
      return { total: 1200000, perFile: 240000, label: '全文' };
    }
    if (/gpt-4\.1|gpt-4o|o3|o4|qwen|deepseek|kimi|moonshot/.test(model)) {
      return { total: 120000, perFile: 24000, label: '长上下文' };
    }
    return { total: 12000, perFile: 2200, label: '摘录' };
  }

  S.buildWorkspaceContext = function (query) {
    var snap = S.wsSnapshot ? S.wsSnapshot() : { root: '', files: S.listProjectFiles() };
    var tokens = S.cardTokenStats ? S.cardTokenStats(S.state.project) : null;
    var picked = S.resolveRelevantFiles ? S.resolveRelevantFiles(query || '') : [];
    var used = {};
    var ctx = contextBudget();
    var budget = ctx.total;
    var fileBlocks = [];
    picked.forEach(function (file) {
      if (used[file] || budget <= 0) return;
      used[file] = true;
      var body = S.wsRead ? S.wsRead(file) : '';
      if (!body || !body.trim()) return;
      var take = Math.min(ctx.perFile, budget);
      var clipped = clip(body, take);
      budget -= clipped.length;
      fileBlocks.push('## ' + file + '\n' + clipped);
    });
    var lines = [
      '【工作区】',
      '事实规则：聊天历史只是线索；下列工作区文件和工具结果才是当前真实状态。',
      '路径：' + (snap.root || '作品/'),
      '当前文件：' + (S.state.activeFile || '无'),
      '文件：' + (snap.files.length ? snap.files.join('、') : '（空）'),
      '上下文策略：' + ctx.label + '（模型 ' + ((S.state.api && S.state.api.model) || '未选择') + '）',
      tokens ? '角色卡总Token估算：' + tokens.total + '（字段 ' + tokens.fields + '，世界书 ' + tokens.book + '）' : '',
      fileBlocks.length ? '【已写入文件内容' + (ctx.label === '摘录' ? '摘录' : '') + '】\n' + fileBlocks.join('\n\n') : ''
    ].filter(Boolean);
    return lines.join('\n');
  };

  function estimateTokens(text) {
    var s = String(text || '');
    var cjk = (s.match(/[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
    var rest = s.replace(/[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g, ' ');
    var latin = 0;
    (rest.match(/[A-Za-z0-9_]+/g) || []).forEach(function (w) { latin += Math.max(1, Math.ceil(w.length / 4)); });
    return cjk + latin + rest.replace(/[A-Za-z0-9_\s]/g, '').length;
  }

  S.cardTokenStats = function (project) {
    var data = {};
    try { data = (S.buildCard(project, { allowEmpty: true }) || {}).data || {}; } catch (_) { data = {}; }
    var entries = (data.character_book && data.character_book.entries) || [];
    var fieldText = [
      data.name, data.description, data.personality, data.scenario, data.first_mes,
      data.mes_example, data.creator_notes, data.system_prompt, data.post_history_instructions
    ].join('\n');
    var bookText = entries.map(function (e) { return e.content || ''; }).join('\n');
    var fields = estimateTokens(fieldText);
    var book = estimateTokens(bookText);
    return { fields: fields, book: book, total: fields + book };
  };

  S.buildProjectSnapshot = function () {
    return S.buildWorkspaceContext();
  };
})(window.DzmmStudio);
