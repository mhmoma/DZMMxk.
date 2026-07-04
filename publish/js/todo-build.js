(function (S) {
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
})(window.DzmmStudio);
