(function (S) {
  function names(form) {
    return (form.characters || [{ name: '主角' }]).map(function (c) {
      return (c.name || '').trim() || '主角';
    });
  }

  S.getAdvancedTodoFiles = function (form) {
    var out = [];
    var depth = form.writingDepth || 'standard';
    var dynamic = form.dynamicMode || 'none';
    if (form.playerProfile && form.playerProfile !== 'none') out.push('玩家角色_{{user}}.yaml');
    if (depth === 'standard' || depth === 'deep' || depth === 'world') {
      names(form).forEach(function (n) { out.push('对话补充_' + n + '.yaml'); });
    }
    if (depth === 'deep' || depth === 'world') {
      names(form).forEach(function (n) { out.push('角色采访_' + n + '.yaml'); });
    }
    if (depth === 'deep' || depth === 'world' || dynamic === 'staged' || dynamic === 'both') {
      names(form).forEach(function (n) { out.push('阶段设定_' + n + '.yaml'); });
    }
    if (depth === 'world' || dynamic === 'events' || dynamic === 'both') {
      out.push('地点_核心场景.yaml', '事件_关键支线.yaml', 'NPC_关键配角.yaml');
    }
    return out.filter(function (v, i, a) { return a.indexOf(v) === i; });
  };

  S.addAdvancedChecklistItems = function (items, form) {
    S.getAdvancedTodoFiles(form).forEach(function (file) {
      items.push({ file: file, label: file });
    });
  };

  S.advancedTodoMarkdown = function (form) {
    var files = S.getAdvancedTodoFiles(form);
    if (!files.length) return '';
    var hasDialogue = files.some(function (f) { return /^对话补充_/.test(f); });
    var hasInterview = files.some(function (f) { return /^角色采访_/.test(f); });
    var hasPlayer = files.indexOf('玩家角色_{{user}}.yaml') >= 0;
    var hasStage = files.some(function (f) { return /^阶段设定_/.test(f); });
    var hasWorld = files.some(function (f) { return /^(地点|事件|NPC)_/.test(f); });
    var refs = [];
    var md = '### ✅ 高级写卡质量任务\n\n';
    md += '**输出文件：** ' + files.map(function (f) { return '`' + f + '`'; }).join(' / ') + '\n\n';
    if (hasDialogue) { md += '- `对话补充_角色名.yaml`：生成 5-10 条语气语料，覆盖日常、冲突、情绪、保护、关键决策。\n'; refs.push('`基础模板/Z.4.对话示例.md`'); }
    if (hasInterview) { md += '- `角色采访_角色名.yaml`：生成 3-5 个深度问题，回答需展现动机、创伤、价值观和矛盾。\n'; refs.push('`Z.5.角色采访.md`'); }
    if (hasPlayer) { md += '- `玩家角色_{{user}}.yaml`：保留玩家自由度，简要定位身份、背景、能力，不替玩家固定性格。\n'; refs.push('`Z.6.玩家模板.md`'); }
    if (hasStage) { md += '- `阶段设定_角色名.yaml`：DZMM 静态版，不写变量/EJS；按上下文软判断阶段，默认最低阶段，禁止越级。\n'; refs.push('`Z.9.分阶段角色设定_DZMM版.md`'); }
    if (hasWorld) { md += '- `地点/事件/NPC` 文件：顶部必须写 `世界书:` 配置块，通常 `常驻: false` 并提供 3-8 个关键词。\n'; refs.push('`Z.10.动态世界事件_DZMM版.md`'); }
    md += '\n**参考模板：** ' + refs.join('、') + '\n\n---\n\n';
    return md;
  };

  S.qualityRequirementsMarkdown = function (form) {
    var files = form && S.getAdvancedTodoFiles ? S.getAdvancedTodoFiles(form) : [];
    var lines = [
      '- 背景设定必须包含时代、地点、社会环境、核心规则、关键场景，不能少于 300 字。',
      '- 角色设定必须包含身份、背景、外貌、服装、性格、动机、关系、表达方式，不能写成字段简表。',
      '- 开场白必须场景化，包含环境、角色动作/情绪、对 {{user}} 的互动钩子，不能只是问候。',
      '- 对话示例必须覆盖多种场景和情绪，不得所有条目同一种语气。'
    ];
    if (files.some(function (f) { return /^对话补充_/.test(f); })) lines.push('- 对话补充必须覆盖日常、冲突、情绪、保护、关键决策。');
    if (files.some(function (f) { return /^角色采访_/.test(f); })) lines.push('- 角色采访必须有深度问题和角色化回答，回答包含动作、犹豫、矛盾或价值观。');
    if (files.some(function (f) { return /^阶段设定_/.test(f); })) lines.push('- 阶段设定不得使用 EJS/变量/正则；必须写阶段选择规则、适用条件、行为指导和禁止越级。');
    if (files.some(function (f) { return /^(地点|事件|NPC)_/.test(f); })) lines.push('- 动态事件/地点/NPC 文件必须写 `世界书:` 配置块、触发条件、触发后指导和禁止事项。');
    return lines.join('\n');
  };

  S.assessFileQuality = function (file, body) {
    var text = String(body || '').trim();
    var bad = [];
    function need(re, msg) { if (!re.test(text)) bad.push(msg); }
    if (text.length < 20) bad.push('内容过短');
    if (file === '背景设定.yaml') {
      if (text.length < 300) bad.push('背景少于 300 字');
      ['时代', '地点', '场景'].forEach(function (k) { need(new RegExp(k), '缺少' + k); });
    } else if (/^角色设定_/.test(file)) {
      if (text.length < 600) bad.push('角色设定少于 600 字');
      ['背景', '外貌', '性格', '关系', '语气|表达'].forEach(function (k) { need(new RegExp(k), '缺少' + k); });
    } else if (file === '开场白.md') {
      if (text.length < 180) bad.push('开场白少于 180 字');
      need(/["“”「」]|问|看|走|坐|站|门|窗|房|夜|声|光|气息|{{user}}/, '缺少场景或互动钩子');
    } else if (/^(对话示例|对话补充_)/.test(file)) {
      if (text.length < 250) bad.push('对话内容过短');
      need(/情景|situation|dialogue|<START>|{{char}}|{{user}}/, '缺少对话场景结构');
    } else if (/^角色采访_/.test(file)) {
      if (text.length < 500) bad.push('角色采访过短');
      need(/question|问题|answer|回答/, '缺少问答结构');
    } else if (/^阶段设定_/.test(file)) {
      if (text.length < 500) bad.push('阶段设定过短');
      need(/阶段选择规则|适用条件|行为指导/, '缺少阶段规则结构');
      if (/<%|getvar|stat_data/.test(text)) bad.push('DZMM 不支持 EJS/变量脚本');
    } else if (/^(地点|组织|势力|道具|物品|事件|NPC|人物|关系|术语|世界书)_/.test(file)) {
      if (text.length < 220) bad.push('世界书补充过短');
      need(/世界书\s*[:：]/, '缺少世界书配置块');
      need(/关键词|触发词|触发条件/, '缺少关键词或触发条件');
    } else if (file === '规则.yaml') {
      need(/防抢话|{{user}}|第三人称/, '规则缺少核心约束');
    } else if (file === '创作者注释.md' && text.length < 20) {
      bad.push('创作者注释少于 20 字');
    }
    return { ok: bad.length === 0, issues: bad };
  };

  S.isTaskFileDone = function (file) {
    var body = S.wsRead ? S.wsRead(file) : '';
    if ((!body || !body.trim()) && file === '玩家角色_{{user}}.yaml' && S.listProjectFiles) {
      var alt = S.listProjectFiles().find(function (f) { return /^玩家角色_.*\.ya?ml$/i.test(f); });
      if (alt && S.wsRead) body = S.wsRead(alt);
    }
    if (!body || !body.trim()) return false;
    var q = S.assessFileQuality ? S.assessFileQuality(file, body) : { ok: body.trim().length >= 8 };
    return q.ok;
  };
})(window.DzmmStudio);
