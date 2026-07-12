(function (S) {
  // ========== assembler-entry.js ==========
  S.createEntryTemplate = function () {
      return {
        keys: [],
        secondary_keys: [],
        constant: true,
        selective: true,
        use_regex: true,
        extensions: {
          position: 0,
          exclude_recursion: false,
          display_index: 0,
          probability: 100,
          useProbability: true,
          depth: 4,
          selectiveLogic: 0,
          outlet_name: '',
          group: '',
          group_override: false,
          group_weight: 100,
          prevent_recursion: false,
          delay_until_recursion: false,
          scan_depth: null,
          match_whole_words: null,
          use_group_scoring: false,
          case_sensitive: null,
          automation_id: '',
          vectorized: false,
          sticky: 0,
          cooldown: 0,
          delay: 0,
          match_persona_description: false,
          match_character_description: false,
          match_character_personality: false,
          match_character_depth_prompt: false,
          match_scenario: false,
          match_creator_notes: false,
          triggers: [],
          ignore_budget: false,
          role: 0
        }
      };
    };
  
    S.convertPosition = function (positionStr) {
      var map = {
        before_char: 0,
        after_char: 1,
        before_em: 5,
        after_em: 6,
        before_an: 2,
        after_an: 3,
        at_depth: 4
      };
      return map[positionStr] !== undefined ? map[positionStr] : 0;
    };
  
    S.buildBookEntry = function (cfg, index, contentText) {
      var hasKeys = cfg.keys && cfg.keys.length > 0;
      var entry = S.createEntryTemplate();
      entry.id = index;
      entry.comment = cfg.comment;
      entry.content = contentText || '';
      entry.enabled = cfg.enabled !== false;
      entry.position = cfg.position || 'after_char';
      entry.insertion_order = cfg.insertion_order !== undefined ? cfg.insertion_order : 100;
      entry.extensions.position = S.convertPosition(entry.position);
      entry.extensions.display_index = index;
      entry.extensions.depth = cfg.depth !== undefined ? cfg.depth : 4;
      entry.extensions.role = cfg.role !== undefined ? cfg.role : 0;
      entry.keys = hasKeys ? cfg.keys : [];
      entry.constant = cfg.constant !== false;
      entry.selective = cfg.selective !== false;
      entry.use_regex = cfg.use_regex !== false;
      entry.extensions.useProbability = true;
      entry.extensions.selectiveLogic = cfg.selectiveLogic || 0;
      return entry;
    };

  // ========== assembler.js ==========
  S.prepareDzmmExport = function (card) {
      var out = JSON.parse(JSON.stringify(card));
      out.description = '';
      if (out.data) out.data.description = '';
      return out;
    };
  
  S.prepareLightExport = S.prepareDzmmExport;

    S.buildCard = function (project, options) {
      var allowEmpty = options && options.allowEmpty;
      var meta = project.meta;
      var name = meta.name || '未命名作品';
      var entries = [];
      var configs = S.buildBookConfigs(project);
  
      configs.forEach(function (cfg, index) {
        entries.push(S.buildBookEntry(cfg, index, cfg.text));
      });
  
      if (!entries.length && !allowEmpty) {
        throw new Error('角色卡内容为空：请填写背景、规则或角色设定');
      }
  
      var now = new Date();
      var createDate = now.getFullYear() + '-' + (now.getMonth() + 1) + '-' + now.getDate()
        + ' @' + now.getHours() + 'h ' + now.getMinutes() + 'm ' + now.getSeconds() + 's '
        + now.getMilliseconds() + 'ms';
  
      var tags = (meta.tags || '').split(',').map(function (t) { return t.trim(); }).filter(Boolean);
      var fields = project.fields || {};
      var scenario = S.projectFieldText(project, '情景.yaml', 'scenario');
      var opening = S.projectFieldText(project, '开场白.md', 'opening');
      var dialogue = S.projectFieldText(project, '对话示例.md', 'dialogue');
      var creatorNotes = S.projectFieldText(project, '创作者注释.md', 'creatorNotes');
  
      var card = {
        name: name,
        description: '',
        personality: fields.personality || '',
        scenario: scenario || '',
        first_mes: opening || '',
        mes_example: dialogue || '',
        creatorcomment: creatorNotes || '',
        avatar: 'none',
        talkativeness: meta.talkativeness || '0.5',
        fav: false,
        tags: tags,
        spec: 'chara_card_v3',
        spec_version: '3.0',
        data: {
          name: name,
          description: '',
          personality: fields.personality || '',
          scenario: scenario || '',
          first_mes: opening || '',
          mes_example: dialogue || '',
          creator_notes: creatorNotes || '',
          system_prompt: fields.system_prompt || '',
          post_history_instructions: fields.post_history_instructions || '',
          tags: tags,
          creator: meta.creator || '',
          character_version: meta.characterVersion || '1.0',
          alternate_greetings: [],
          extensions: {
            talkativeness: meta.talkativeness || '0.5',
            fav: false,
            world: name,
            depth_prompt: { prompt: '', depth: 4, role: 'system' }
          },
          group_only_greetings: [],
          character_book: { entries: entries, name: name }
        },
        create_date: createDate
      };

      var profile = meta.platformProfile || 'tavern';
      if (profile === 'light') {
        return S.prepareLightExport(card);
      }
      return card;
    };

  // ========== yaml-build.js ==========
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
      if (/^(人物|NPC|关系)[_-]?/.test(fname)) return 'after_char';
      return 'before_char';
    }
  
    S.projectFieldText = function (project, fname, field) {
      var fromFile = S.getFile ? S.getFile(project, fname) : '';
      if (fromFile && String(fromFile).trim()) return fromFile;
      return (project.sections && project.sections[field]) || '';
    };
  
    S.buildBookConfigs = function (project) {
      var name = project.meta.name || '未命名作品';
      var base = S.workDir(name);
      var list = [];
      var sec = project.sections;
      var generatorText = S.projectFieldText(project, '生成器设定.yaml', 'generator');
      var backgroundText = S.projectFieldText(project, '背景设定.yaml', 'background');
      var rulesText = S.projectFieldText(project, '规则.yaml', 'rules');
      var dialogueText = S.projectFieldText(project, '对话示例.md', 'dialogue');
      var cardType = project.meta.cardType || 'single';
      var used = {};
      var beforeOrder = 1;
      var afterOrder = 1;
  
      function mark(fname) {
        used[fname] = true;
      }
  
      function pushConfig(cfg) {
        if (cfg.file) mark(cfg.file);
        list.push(cfg);
      }
  
      if (cardType === 'generator' && generatorText && generatorText.trim()) {
        pushConfig({
          file: '生成器设定.yaml',
          comment: '生成器设定', contentPath: base + '生成器设定.yaml', text: generatorText,
          position: 'before_char', insertion_order: beforeOrder++, depth: 4, role: 0
        });
      }
  
      if (backgroundText.trim()) {
        pushConfig({
          file: '背景设定.yaml',
          comment: '背景设定', contentPath: base + '背景设定.yaml', text: backgroundText,
          position: 'before_char', insertion_order: beforeOrder++, depth: 4, role: 0
        });
      }
      if (rulesText.trim()) {
        pushConfig({
          file: '规则.yaml',
          comment: '规则', contentPath: base + '规则.yaml', text: rulesText,
          position: 'before_char', insertion_order: beforeOrder++, depth: 4, role: 0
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
          position: 'after_char', insertion_order: afterOrder++, depth: 4, role: 0
        });
      });
      if (dialogueText.trim()) {
        pushConfig({
          file: '对话示例.md',
          comment: '对话补充', contentPath: base + '对话示例.md', text: dialogueText,
          position: 'after_char', insertion_order: afterOrder++, depth: 4, role: 0
        });
      }
      ['开场白.md', '情景.yaml', '创作者注释.md'].forEach(mark);
  
      S.listProjectFiles().forEach(function (fname) {
        if (used[fname] || !/\.(ya?ml|md)$/i.test(fname)) return;
        var text = S.getFile(project, fname);
        if (!text || !String(text).trim()) return;
        var position = autoBookPosition(fname);
        pushConfig({
          file: fname,
          comment: cleanComment(fname),
          contentPath: base + fname,
          text: text,
          position: position,
          insertion_order: position === 'after_char' ? afterOrder++ : beforeOrder++,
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
      var openingText = S.projectFieldText(project, '开场白.md', 'opening');
      var scenarioText = S.projectFieldText(project, '情景.yaml', 'scenario');
      var dialogueText = S.projectFieldText(project, '对话示例.md', 'dialogue');
      var creatorNotesText = S.projectFieldText(project, '创作者注释.md', 'creatorNotes');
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
      lines.push('  scenario: ' + (scenarioText.trim() ? base + '情景.yaml' : '""'));
      lines.push('  first_mes: ' + (openingText.trim() ? base + '开场白.md' : '""'));
      lines.push('  mes_example: ' + (dialogueText.trim() ? base + '对话示例.md' : '""'));
      lines.push('  creator_notes: ' + (creatorNotesText.trim() ? base + '创作者注释.md' : '""'));
      lines.push('  system_prompt: ""');
      lines.push('  post_history_instructions: ""');
      lines.push('');
      lines.push('character_book:');
      lines.push('  name: ' + S.yamlQuote(name));
      lines.push('  entries:');
  
      S.buildBookConfigs(project).forEach(function (cfg) {
        lines.push('    - comment: ' + S.yamlQuote(cfg.comment));
        lines.push('      content: ' + cfg.contentPath);
        lines.push('      enabled: ' + (cfg.enabled === false ? 'false' : 'true'));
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

  // ========== validate.js ==========
  S.validateProject = function (project) {
      var errors = [];
      var warnings = [];
      var sec = project.sections || {};
      var rules = S.projectFieldText(project, '规则.yaml', 'rules');
      var opening = S.projectFieldText(project, '开场白.md', 'opening');
      var creatorNotes = S.projectFieldText(project, '创作者注释.md', 'creatorNotes');
      var name = (project.meta && project.meta.name || '').trim();
  
      if (!name) errors.push('缺少作品名称（name）');
      if (!rules.trim()) warnings.push('建议填写 规则.yaml（防抢话等）');
      if (!opening.trim()) warnings.push('建议填写 开场白.md');
      if (creatorNotes.trim().length < 20) {
        warnings.push('创作者注释建议不少于 20 字（上架展示）');
      }
  
      var hasBook = false;
      try {
        hasBook = S.buildBookConfigs(project).some(function (cfg) {
          return cfg.enabled !== false && cfg.text && String(cfg.text).trim();
        });
      } catch (err) {
        console.error('validate worldbook failed:', err.message, err.stack);
      }
      if (!hasBook) errors.push('世界书为空：请填写背景、规则或角色设定');
  
      if (opening && /\{\{user\}\}/.test(opening)) {
        warnings.push('开场白含 {{user}}，规范建议不写用户动作/对白');
      }
  
    if (!project.coverDataUrl) warnings.push('未上传封面，将使用占位图');
  
      return { ok: errors.length === 0, errors: errors, warnings: warnings };
    };
  
    S.isStepDone = function (project, step) {
      var sec = project.sections;
      if (step.key === 'background') return Boolean(S.projectFieldText(project, '背景设定.yaml', 'background').trim());
      if (step.key === 'generator') return Boolean(S.projectFieldText(project, '生成器设定.yaml', 'generator').trim());
      if (step.key === 'rules') return Boolean(S.projectFieldText(project, '规则.yaml', 'rules').trim());
      if (step.key === 'opening') return Boolean(S.projectFieldText(project, '开场白.md', 'opening').trim());
      if (step.key === 'scenario') return Boolean(S.projectFieldText(project, '情景.yaml', 'scenario').trim());
      if (step.key === 'dialogue') return Boolean(S.projectFieldText(project, '对话示例.md', 'dialogue').trim());
      if (step.key === 'creatorNotes') return Boolean(S.projectFieldText(project, '创作者注释.md', 'creatorNotes').trim());
      if (step.key === 'characters') {
        return project.characters.some(function (c) { return c.content.trim(); });
      }
      if (step.key === 'yaml') {
        return S.validateProject(project).ok && Boolean(S.projectFieldText(project, '规则.yaml', 'rules').trim());
      }
      if (step.key === 'export') return false;
      return false;
    };

  // ========== workflow.js ==========
  S.renderWorkflow = function () {
      var hint = document.getElementById('workflowHint');
      if (!hint) return;
      var v = S.validateProject(S.state.project);
      if (!v.ok) {
        hint.className = 'workflow-hint error';
        hint.textContent = '阻塞：' + v.errors.join('；');
      } else if (v.warnings.length) {
        hint.className = 'workflow-hint warn';
        hint.textContent = v.warnings.join('；');
      } else {
        hint.className = 'workflow-hint ok';
        hint.textContent = '符合角色卡标准，可导出 PNG';
      }
    };
})(window.DzmmStudio);
