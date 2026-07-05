(function (S) {
  // ========== todo-config.js ==========
  S.CARD_TYPE_LABELS = {
      single: '单人角色卡',
      multi: '多人角色卡',
      rpg: 'RPG 世界观卡',
      generator: '生成器卡',
      simulator: '模拟器卡'
    };

  // ========== todo-form.js ==========
  var charCount = 0;
  
    function esc(s) {
      return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    }
  
    S.collectTodoForm = function () {
      function val(id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; }
      function chk(id) { var el = document.getElementById(id); return el ? el.checked : false; }
      var chars = [];
      document.querySelectorAll('.todo-char-card').forEach(function (card) {
        chars.push({
          name: (card.querySelector('.todo-char-name') || {}).value || '',
          role: (card.querySelector('.todo-char-role') || {}).value || '主角',
          outline: (card.querySelector('.todo-char-outline') || {}).value || ''
        });
      });
      return {
        workName: val('todoWorkName'),
        cardType: val('todoCardType') || 'single',
        creator: val('todoCreator'),
        workType: val('todoWorkType'),
        needBackground: chk('todoNeedBg'),
        needCharacter: chk('todoNeedChar'),
        needOpening: chk('todoNeedOpening'),
        needScenario: chk('todoNeedScenario'),
        needDialogue: chk('todoNeedDialogue'),
        writingDepth: val('todoWritingDepth') || 'standard',
        playerProfile: val('todoPlayerProfile') || 'none',
        dynamicMode: val('todoDynamicMode') || 'none',
        ruleNoUser: chk('todoRuleNoUser'),
        ruleThirdPerson: chk('todoRuleThird'),
        ruleSlowPace: chk('todoRuleSlow'),
        ruleColloquial: chk('todoRuleColloq'),
        ruleMultiChar: chk('todoRuleMulti'),
        backgroundOutline: val('todoBgOutline'),
        bgEra: val('todoBgEra'),
        bgLocation: val('todoBgLocation'),
        bgDescription: val('todoBgDesc'),
        bgSpecialRules: val('todoBgRules'),
        openingOutline: val('todoOpeningOutline'),
        openingLength: (document.querySelector('input[name="todoOpeningLen"]:checked') || {}).value || '500-800字',
        scenarioOutline: val('todoScenarioOutline'),
        dialogueScenes: val('todoDialogueScenes'),
        creatorNotesOutline: val('todoCreatorOutline'),
        rulesCustom: val('todoRulesCustom'),
        extraRequirements: val('todoExtra'),
        characters: chars.length ? chars : [{ name: '主角', role: '主角', outline: '' }]
      };
    };
  
    S.fillTodoForm = function (form) {
      function set(id, v) { var el = document.getElementById(id); if (el) el.value = v; }
      function setChk(id, v) { var el = document.getElementById(id); if (el) el.checked = !!v; }
      set('todoWorkName', form.workName);
      set('todoCardType', form.cardType);
      set('todoCreator', form.creator);
      set('todoWorkType', form.workType);
      setChk('todoNeedBg', form.needBackground);
      setChk('todoNeedChar', form.needCharacter !== false);
      setChk('todoNeedOpening', form.needOpening);
      setChk('todoNeedScenario', form.needScenario);
      setChk('todoNeedDialogue', form.needDialogue);
      set('todoWritingDepth', form.writingDepth || 'standard');
      set('todoPlayerProfile', form.playerProfile || 'none');
      set('todoDynamicMode', form.dynamicMode || 'none');
      setChk('todoRuleNoUser', form.ruleNoUser);
      setChk('todoRuleThird', form.ruleThirdPerson);
      setChk('todoRuleSlow', form.ruleSlowPace);
      setChk('todoRuleColloq', form.ruleColloquial);
      setChk('todoRuleMulti', form.ruleMultiChar);
      set('todoBgOutline', form.backgroundOutline);
      set('todoBgEra', form.bgEra);
      set('todoBgLocation', form.bgLocation);
      set('todoBgDesc', form.bgDescription);
      set('todoBgRules', form.bgSpecialRules);
      set('todoOpeningOutline', form.openingOutline);
      var len = form.openingLength || '500-800字';
      document.querySelectorAll('input[name="todoOpeningLen"]').forEach(function (r) {
        r.checked = r.value === len;
      });
      set('todoScenarioOutline', form.scenarioOutline);
      set('todoDialogueScenes', form.dialogueScenes);
      set('todoCreatorOutline', form.creatorNotesOutline);
      set('todoRulesCustom', form.rulesCustom);
      set('todoExtra', form.extraRequirements);
      S.renderTodoCharacters(form.characters || []);
    };
  
    S.renderTodoCharacters = function (chars) {
      var box = document.getElementById('todoChars');
      if (!box) return;
      charCount = 0;
      box.innerHTML = '';
      chars.forEach(function (ch) { S.addTodoCharacter(ch); });
      if (!chars.length) S.addTodoCharacter();
    };
  
    S.addTodoCharacter = function (data) {
      var box = document.getElementById('todoChars');
      if (!box) return;
      charCount++;
      var id = charCount;
      var ch = data || { name: id === 1 ? '主角' : '角色' + id, role: '主角', outline: '' };
      var div = document.createElement('div');
      div.className = 'todo-char-card';
      div.innerHTML =
        '<label class="field"><span>角色名</span><input class="todo-char-name" value="' + esc(ch.name) + '"></label>' +
        '<label class="field"><span>定位</span><input class="todo-char-role" value="' + esc(ch.role) + '"></label>' +
        '<label class="field"><span>大纲</span><textarea class="todo-char-outline" rows="2">' + esc(ch.outline) + '</textarea></label>' +
        (id > 1 ? '<button type="button" class="btn ghost small todo-char-del">删除</button>' : '');
      box.appendChild(div);
      var del = div.querySelector('.todo-char-del');
      if (del) del.addEventListener('click', function () {
        div.remove();
        S.updateTodoSummary();
      });
      div.addEventListener('input', S.updateTodoSummary);
      S.updateTodoSummary();
    };
  
    S.updateTodoSummary = function () {
      var box = document.getElementById('todoOutputSummary');
      if (!box) return;
      var f = S.collectTodoForm();
      var files = [];
      if (f.needBackground) files.push('背景设定.yaml');
      if (f.cardType === 'generator') files.push('生成器设定.yaml');
      if (f.needCharacter !== false) {
        (f.characters || []).forEach(function (ch) {
          files.push('角色设定_' + ((ch.name || '').trim() || '主角') + '.yaml');
        });
      }
      files.push('规则.yaml');
      if (f.needOpening) files.push('开场白.md');
      if (f.needScenario) files.push('情景.yaml');
      if (f.needDialogue) files.push('对话示例.md');
      if (S.getAdvancedTodoFiles) files = files.concat(S.getAdvancedTodoFiles(f));
      files.push('创作者注释.md', (f.workName || '作品名称') + '.yaml');
      box.innerHTML = '<strong>将生成</strong> ' + files.join(' / ');
    };
  
    S.saveTodoForm = function (form) {
      return S._kvPut(S.TODO_FORM_KEY, form);
    };
  
    S.loadTodoForm = async function () {
      var saved = await S._kvGet(S.TODO_FORM_KEY);
      return Object.assign(S.DEFAULT_TODO_FORM(), saved || {});
    };
  
    S.initTodoForm = async function () {
      S.state.todoForm = await S.loadTodoForm();
      S.fillTodoForm(S.state.todoForm);
      S.updateTodoSummary();
      S.bindTodoSend();
      var addBtn = document.getElementById('btnTodoAddChar');
      if (addBtn) addBtn.addEventListener('click', function () { S.addTodoCharacter(); });
      var panel = document.getElementById('todoPanel');
      if (panel) panel.addEventListener('input', S.updateTodoSummary);
      if (panel) panel.addEventListener('change', S.updateTodoSummary);
      var workEl = document.getElementById('todoWorkName');
      if (workEl) workEl.addEventListener('input', function () {
        var f = S.collectTodoForm();
        S.saveTodoForm(f);
        if (f.workName.trim()) {
          S.patchMeta({ name: f.workName.trim() });
        }
      });
    };

  // ========== todo-build.js ==========
  function cardTypeLabel(v) {
      return S.CARD_TYPE_LABELS[v] || v;
    }
  
    function todayStr() {
      return new Date().toISOString().split('T')[0];
    }
  
    function getCharNames(form) {
      var names = form.characters.map(function (c) { return (c.name || '').trim(); }).filter(Boolean);
      return names.length ? names : ['主角'];
    }
  
    S.buildTodoMarkdown = function (form) {
      var w = form.workName || '作品名称';
      var cardType = form.cardType;
      var creator = form.creator || '';
      var needBackground = form.needBackground;
      var needCharacter = form.needCharacter !== false;
      var needOpening = form.needOpening;
      var needScenario = form.needScenario;
      var needDialogue = form.needDialogue;
      var charNames = getCharNames(form);
      var md = '# DZMM 角色卡创作任务清单\n\n';
  
      md += '## 工作区写入说明\n\n';
      md += '- 处理本清单时，直接从第一项开始产出；不要只回复“已阅读”或“我将开始”。\n';
      md += '- 需要创建新文件或完整覆盖文件时，请使用 `write_file` 工具块；普通回复不会进入工作区。\n';
      md += '- 长篇正文不要塞进 JSON 的 `content` 字段；创建完整文件请使用 `<<<TOOL:write_file>>>` 多行工具块。\n';
      md += '- 修改已有文件前，先用 `read_file` / `read_file_lines` / `search_files` 查看内容，再用 `replace_in_file` / `insert_in_file` / `append_file` 精确修改。\n';
      md += '- 信息不完整时，基于已填写内容合理补全，先输出可编辑草稿。\n';
      md += '- 每轮只创建或更新一个输出文件；完成后停下，询问用户是否继续下一项，不要一次性写完全部文件。\n';
      md += '- 输出文件名以本清单标注的 `输出文件` 为准。\n\n';
      md += '- 只有 `输出文件` 明确列出的文件才是待办；说明文字、参考模板、示例文件名不是额外任务。\n';
      md += '- 查看工作区时，只能报告 `list_files` 工具结果里真实存在的文件，禁止说“之前已确认创建”来补不存在的文件。\n\n';
      md += '## 自动补全质量要求\n\n';
      md += '- 不要把待填写内容简化成几行 `# 姓名`、`# 性格` 或普通问答；必须按参考模板扩写成完整文件。\n';
      md += '- 角色设定必须包含基础信息、背景故事、当前状态、性格、行为习惯、外貌、服装、人际关系、语气示例。\n';
      md += '- 背景设定必须包含时代、地点、日常环境、关系前提、故事基调、关键场景。\n';
      md += '- 规则文件必须使用结构化 YAML/XML 包裹，并展开每条规则的执行细则。\n';
      md += '- 开场白、对话示例、创作者注释不能只写占位句；按本清单目标篇幅直接生成可用草稿。\n\n---\n\n';
      if (S.qualityRequirementsMarkdown) md += S.qualityRequirementsMarkdown(form) + '\n\n---\n\n';
  
      md += '## 基本信息\n\n**作品名称：** ' + w + '\n\n';
      md += '**卡片类型：** ' + cardTypeLabel(cardType) + ' (`' + cardType + '`)\n\n';
      md += '**题材/风格：** ' + (form.workType || '_[待填写]_') + '\n\n';
      md += '**创作者：** ' + (creator || '_[待填写]_') + '\n\n---\n\n';
      md += '**写作深度：** ' + (form.writingDepth || 'standard') + '\n\n';
      md += '**玩家设定：** ' + (form.playerProfile || 'none') + '\n\n';
      md += '**动态内容：** ' + (form.dynamicMode || 'none') + '\n\n---\n\n';
      md += '## 创作任务清单\n\n';
  
      if (needBackground) {
        md += '### ✅ 第一步：背景 / 世界观\n\n**输出文件：** `背景设定.yaml`\n\n';
        if (form.backgroundOutline) {
          md += '```\n' + form.backgroundOutline + '\n```\n\n';
        } else {
          md += '- 时代：' + (form.bgEra || '_[待填写]_') + '\n';
          md += '- 地点：' + (form.bgLocation || '_[待填写]_') + '\n\n';
          if (form.bgDescription) md += '```\n' + form.bgDescription + '\n```\n\n';
          if (form.bgSpecialRules) md += '特殊规则：\n```\n' + form.bgSpecialRules + '\n```\n\n';
        }
        md += cardType === 'rpg'
          ? '**参考模板：** `基础模板/Z.1.RPG世界观模板.md`\n\n'
          : '**参考模板：** `基础模板/Z.1.RPG世界观模板.md`（按需删减）\n\n';
        md += '---\n\n';
      }
  
      if (cardType === 'generator') {
        md += '### ✅ 生成器设定\n\n**输出文件：** `生成器设定.yaml`\n\n';
        md += '**参考模板：** `基础模板/Z.2.生成器模板.md`\n\n---\n\n';
      } else if (needCharacter) {
        md += '### ✅ 第二步：角色设定\n\n**角色数量：** ' + form.characters.length + '\n\n';
        form.characters.forEach(function (ch, index) {
          var name = ch.name || ('角色' + (index + 1));
          md += '#### ' + name + '（' + (ch.role || '主角') + '）\n\n';
          md += '**输出文件：** `角色设定_' + name + '.yaml`\n\n';
          md += ch.outline ? '```\n' + ch.outline + '\n```\n\n' : '_[待填写]_\n\n';
        });
        md += cardType === 'multi'
          ? '**参考模板：** `基础模板/Z.2.多人角色模板.md`\n\n'
          : '**参考模板：** `基础模板/Z.2.单人角色模板.md`\n\n';
        md += '---\n\n';
      }
  
      md += '### ✅ 规则 Rule（必填）\n\n**输出文件：** `规则.yaml`\n\n**须包含的规则项：**\n';
      if (form.ruleNoUser) md += '- [x] 防抢话\n';
      if (form.ruleThirdPerson) md += '- [x] 第三人称 + {{user}}\n';
      if (form.ruleSlowPace) md += '- [x] 放慢情节\n';
      if (form.ruleColloquial) md += '- [x] 口语化对白\n';
      if (form.ruleMultiChar) md += '- [x] 多角色/旁白说明\n';
      md += '\n';
      if (form.rulesCustom) md += '**自定义：**\n```\n' + form.rulesCustom + '\n```\n\n';
      md += '**参考模板：** `基础模板/Z.6.规则模板.md`\n\n---\n\n';
  
      md += '### ✅ 世界书配置（character_book）\n\n';
      md += '打包时写入 `data.character_book`，DZMM 导入后设定显示在**世界书**栏（`description` 留空）。\n\n';
      md += '> `build-card.js` 自动处理条目格式与 PNG 嵌入（`chara` + `ccv3` 完整 v3）。\n\n';
      md += '**条目映射（自动生成到 yaml）：**\n\n';
      if (needBackground) md += '- `背景设定.yaml` → before_char\n';
      md += '- `规则.yaml` → before_char\n';
      if (cardType === 'generator') md += '- `生成器设定.yaml` → before_char\n';
      if (needCharacter) charNames.forEach(function (n) { md += '- `角色设定_' + n + '.yaml` → after_char\n'; });
      if (needDialogue) md += '- `对话示例.md` → after_char（对话补充条目）\n';
      md += '- 额外设定可新建 `.yaml` / `.md` 文件，预览和打包会自动加入世界书。\n';
      md += '- `开场白.md`、`情景.yaml`、`创作者注释.md` 属于字段文件，不会作为额外世界书条目。\n';
      md += '- 创建额外世界书文件时，请在文件顶部写配置块：`世界书:`、`常驻: true/false`、`关键词: 触发词1, 触发词2`。核心设定常驻；地点、组织、道具、事件、NPC、术语等按关键词触发。\n';
      md += '\n**参考模板：** `基础模板/Z.8.世界书条目.md`\n\n---\n\n';
  
      if (needOpening) {
        md += '### ✅ 开场白\n\n**输出文件：** `开场白.md` → 映射 `first_mes`\n\n';
        md += '**目标篇幅：** ' + (form.openingLength || '500-800字') + '\n\n';
        if (form.openingOutline) md += '```\n' + form.openingOutline + '\n```\n\n';
        md += '**参考模板：** `基础模板/Z.3.开场白.md`\n\n---\n\n';
      }
      if (needScenario) {
        md += '### ✅ 情景 Scenario\n\n**输出文件：** `情景.yaml` → 映射 `scenario`\n\n';
        if (form.scenarioOutline) md += '```\n' + form.scenarioOutline + '\n```\n\n';
        md += '---\n\n';
      }
      if (needDialogue) {
        md += '### ✅ 对话示例\n\n**输出文件：** `对话示例.md` → 映射 `mes_example`\n\n';
        if (form.dialogueScenes) md += '**场景：** ' + form.dialogueScenes + '\n\n';
        md += '**参考模板：** `基础模板/Z.4.对话示例.md`\n\n---\n\n';
      }
  
      if (S.advancedTodoMarkdown) md += S.advancedTodoMarkdown(form);
  
      md += '### ✅ 创作者注释\n\n**输出文件：** `创作者注释.md` → 映射 `creator_notes`（上架展示，≥20字）\n\n';
      if (form.creatorNotesOutline) md += '```\n' + form.creatorNotesOutline + '\n```\n\n';
      md += '**参考模板：** `基础模板/Z.7.创作者注释.md`\n\n---\n\n';
  
      if (form.extraRequirements && form.extraRequirements.trim()) {
        md += '## 额外需求\n\n```\n' + form.extraRequirements.trim() + '\n```\n\n---\n\n';
      }
  
      md += '## 📦 DZMM 打包说明\n\n在**本目录根**创建 `' + w + '.yaml`：\n\n```yaml\n';
      md += 'name: ' + w + '\ncreator: "' + creator + '"\ncharacter_version: "1.0"\ncard_type: ' + cardType + '\n\nfields:\n';
      md += '  description: ""\n  personality: ""\n';
      md += '  scenario: ' + (needScenario ? '作品/' + w + '/情景.yaml' : '""') + '\n';
      md += '  first_mes: ' + (needOpening ? '作品/' + w + '/开场白.md' : '""') + '\n';
      md += '  mes_example: ' + (needDialogue ? '作品/' + w + '/对话示例.md' : '""') + '\n';
      md += '  creator_notes: 作品/' + w + '/创作者注释.md\n  system_prompt: ""\n  post_history_instructions: ""\n\n';
      md += '# DZMM：设定全部进 character_book，description 打包时留空\n';
      S.buildCharacterBookYamlLines(w, cardType, needBackground, needCharacter, charNames, needDialogue).forEach(function (line) {
        md += line + '\n';
      });
      md += '```\n\n**导入说明：** 导入 `dist/' + w + '.png`；检查世界书有条目、详细描述为空。\n\n';
      md += '```bash\n# 网页工作室等效：顶栏「导出 PNG 上架」（无需命令行）\n';
      md += 'npm install\nnode build-card.js ' + w + '.yaml --png --cover 作品/' + w + '/assets/cover.png\n';
      md += '# 输出: dist/' + w + '.png\n```\n\n';
      md += '## 版本记录\n\n**v1.0** - ' + todayStr() + ' - 由 DZMM 任务清单生成器创建\n';
      return md;
    };
  
    S.syncTodoFormToProject = function (form) {
      S.setProject(Object.assign({}, S.state.project, {
        meta: {
          name: form.workName || '未命名作品',
          creator: form.creator || '',
          characterVersion: '1.0',
          cardType: form.cardType,
          tags: S.state.project.meta.tags || '',
          talkativeness: S.state.project.meta.talkativeness || '0.5'
        }
      }), 'meta');
    };

  // ========== todo-book.js ==========
  function entryLines(comment, content, position, order, depth) {
      depth = depth || 4;
      return [
        '    - comment: "' + comment + '"',
        '      content: ' + content,
        '      enabled: true',
        '      position: ' + position,
        '      insertion_order: ' + order,
        '      depth: ' + depth,
        '      role: 0'
      ];
    }
  
    S.buildCharacterBookYamlLines = function (workName, cardType, needBackground, needCharacter, charNames, needDialogue) {
      var base = '作品/' + workName;
      var lines = ['character_book:', '  name: ' + workName, '  entries:'];
      var beforeOrder = 1;
      var afterOrder = 1;
  
      if (cardType === 'generator') {
        lines = lines.concat(entryLines('生成器设定', base + '/生成器设定.yaml', 'before_char', beforeOrder++));
        lines = lines.concat(entryLines('规则', base + '/规则.yaml', 'before_char', beforeOrder++));
        return lines;
      }
  
      if (needBackground) {
        lines = lines.concat(entryLines('背景设定', base + '/背景设定.yaml', 'before_char', beforeOrder++));
      }
      lines = lines.concat(entryLines('规则', base + '/规则.yaml', 'before_char', beforeOrder++));
  
      if (needCharacter) {
        var names = charNames.length ? charNames : ['主角'];
        names.forEach(function (name) {
          lines = lines.concat(entryLines('角色设定_' + name, base + '/角色设定_' + name + '.yaml', 'after_char', afterOrder++));
        });
      }
  
      if (needDialogue) {
        lines = lines.concat(entryLines('对话补充', base + '/对话示例.md', 'after_char', afterOrder++));
      }
      return lines;
    };
})(window.DzmmStudio);
