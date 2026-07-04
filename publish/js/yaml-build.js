(function (S) {
  S.workDir = function (name) {
    return '作品/' + name + '/';
  };

  S.charSlotName = function (ch, index) {
    return ch.slot || (index === 0 ? '主角' : '角色' + index);
  };

  S.charFileName = function (ch, index) {
    return '角色设定_' + S.charSlotName(ch, index) + '.yaml';
  };

  S.charBookComment = function (ch, index) {
    var slot = S.charSlotName(ch, index);
    return slot === '主角' ? '角色设定' : '角色设定_' + slot;
  };

  function cleanComment(fname) {
    return String(fname || '').replace(/\.(ya?ml|md)$/i, '');
  }

  function autoBookPosition(fname) {
    if (fname.indexOf('角色设定_') === 0 || fname.indexOf('对话') >= 0) return 'after_char';
    return 'before_char';
  }

  S.buildBookConfigs = function (project) {
    var name = project.meta.name || '未命名作品';
    var base = S.workDir(name);
    var list = [];
    var sec = project.sections;
    var cardType = project.meta.cardType || 'single';
    var used = {};

    function mark(fname) {
      used[fname] = true;
    }

    function pushConfig(cfg) {
      if (cfg.file) mark(cfg.file);
      list.push(cfg);
    }

    if (cardType === 'generator' && sec.generator && sec.generator.trim()) {
      pushConfig({
        file: '生成器设定.yaml',
        comment: '生成器设定', contentPath: base + '生成器设定.yaml', text: sec.generator,
        position: 'before_char', insertion_order: 1, depth: 4, role: 0
      });
    }

    if (sec.background.trim()) {
      pushConfig({
        file: '背景设定.yaml',
        comment: '背景设定', contentPath: base + '背景设定.yaml', text: sec.background,
        position: 'before_char', insertion_order: 1, depth: 4, role: 0
      });
    }
    if (sec.rules.trim()) {
      pushConfig({
        file: '规则.yaml',
        comment: '规则', contentPath: base + '规则.yaml', text: sec.rules,
        position: 'before_char', insertion_order: 2, depth: 4, role: 0
      });
    }
    project.characters.forEach(function (ch, i) {
      if (!ch.content.trim()) return;
      var file = S.charFileName(ch, i);
      pushConfig({
        file: file,
        comment: S.charBookComment(ch, i),
        contentPath: base + file,
        text: ch.content,
        position: 'after_char', insertion_order: i + 1, depth: 4, role: 0
      });
    });
    if (sec.dialogue.trim()) {
      var dlgOrder = Math.max(project.characters.filter(function (c) { return c.content.trim(); }).length, 0) + 1;
      pushConfig({
        file: '对话示例.md',
        comment: '对话补充', contentPath: base + '对话示例.md', text: sec.dialogue,
        position: 'after_char', insertion_order: dlgOrder, depth: 4, role: 0
      });
    }
    ['开场白.md', '情景.yaml', '创作者注释.md'].forEach(mark);

    S.listProjectFiles().forEach(function (fname) {
      if (used[fname] || !/\.(ya?ml|md)$/i.test(fname)) return;
      var text = S.getFile(project, fname);
      if (!text || !String(text).trim()) return;
      var position = autoBookPosition(fname);
      var samePosCount = list.filter(function (cfg) { return cfg.position === position; }).length;
      pushConfig({
        file: fname,
        comment: cleanComment(fname),
        contentPath: base + fname,
        text: text,
        position: position,
        insertion_order: position === 'after_char' ? samePosCount + 1 : samePosCount + 1,
        depth: 4,
        role: 0
      });
    });

    (project.extraEntries || []).forEach(function (ex) {
      if (!ex.content || !ex.content.trim()) return;
      pushConfig({
        comment: ex.comment || '绿灯条目',
        contentPath: ex.contentPath || base + (ex.file || 'entry.yaml'),
        text: ex.content,
        position: ex.position || 'before_char',
        insertion_order: ex.insertion_order || 10,
        depth: ex.depth !== undefined ? ex.depth : 4,
        role: ex.role || 0,
        keys: ex.keys || []
      });
    });
    return S.applyBookSettings ? list.map(function (cfg) {
      return S.applyBookSettings(project, cfg);
    }) : list;
  };

  S.yamlQuote = function (str) {
    if (!str) return '""';
    if (/[:#\n"'{}[\],&*?]|^\s|\s$/.test(str)) return '"' + String(str).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
    return str;
  };

  S.buildYamlString = function (project) {
    var name = project.meta.name || '未命名作品';
    var meta = project.meta;
    var base = S.workDir(name);
    var sec = project.sections;
    var cardType = meta.cardType || (project.characters.length > 1 ? 'multi' : 'single');
    var tags = (meta.tags || '').split(',').map(function (t) { return t.trim(); }).filter(Boolean);
    var lines = [];

    lines.push('name: ' + S.yamlQuote(name));
    lines.push('creator: ' + S.yamlQuote(meta.creator || ''));
    lines.push('character_version: ' + S.yamlQuote(meta.characterVersion || '1.0'));
    lines.push('card_type: ' + cardType);
    lines.push('');
    lines.push('fields:');
    lines.push('  description: ""');
    lines.push('  personality: ""');
    lines.push('  scenario: ' + (sec.scenario.trim() ? base + '情景.yaml' : '""'));
    lines.push('  first_mes: ' + (sec.opening.trim() ? base + '开场白.md' : '""'));
    lines.push('  mes_example: ' + (sec.dialogue.trim() ? base + '对话示例.md' : '""'));
    lines.push('  creator_notes: ' + (sec.creatorNotes.trim() ? base + '创作者注释.md' : '""'));
    lines.push('  system_prompt: ""');
    lines.push('  post_history_instructions: ""');
    lines.push('');
    lines.push('character_book:');
    lines.push('  name: ' + S.yamlQuote(name));
    lines.push('  entries:');

    S.buildBookConfigs(project).forEach(function (cfg) {
      lines.push('    - comment: ' + S.yamlQuote(cfg.comment));
      lines.push('      content: ' + cfg.contentPath);
      lines.push('      enabled: true');
      lines.push('      position: ' + cfg.position);
      lines.push('      insertion_order: ' + cfg.insertion_order);
      lines.push('      depth: ' + cfg.depth);
      lines.push('      role: ' + cfg.role);
      lines.push('      constant: ' + (cfg.constant === false ? 'false' : 'true'));
      if (cfg.keys && cfg.keys.length) {
        lines.push('      keys: ' + JSON.stringify(cfg.keys));
      }
    });

    lines.push('');
    lines.push('tags:');
    if (!tags.length) lines.push('  - 示例');
    else tags.forEach(function (t) { lines.push('  - ' + S.yamlQuote(t)); });
    lines.push('');
    lines.push('talkativeness: ' + S.yamlQuote(meta.talkativeness || '0.5'));
    return lines.join('\n');
  };
})(window.DzmmStudio);
