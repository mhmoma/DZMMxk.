(function (S) {
  // ========== btmpl-registry.js ==========
  S._builtinTemplates = {};
  
    S.registerBuiltinTemplate = function (key, content) {
      S._builtinTemplates[key] = content;
    };
  
    S.getBuiltinTemplate = function (key) {
      return S._builtinTemplates[key] || '';
    };

    S.listVirtualTemplatePaths = function () {
      var out = [];
      var oldWriting = Object.keys(S.WRITING_TEMPLATE_ALIASES || {});
      var oldVar = Object.keys(S.VARIABLE_TEMPLATE_ALIASES || {});
      Object.keys(S._builtinTemplates || {}).sort().forEach(function (k) {
        if (oldWriting.indexOf(k) >= 0) return;
        out.push(S.PATH_WRITING + '/' + k);
      });
      Object.keys(S._mvuTemplates || {}).sort().forEach(function (k) {
        if (oldVar.indexOf(k) >= 0) return;
        out.push(S.PATH_VARIABLE + '/' + k);
      });
      return out;
    };

    S.templateRefForOutputFile = function (file) {
      file = String(file || '').trim();
      if (!file) return '';
      var mvu = S.resolveMvuTemplateKey(file);
      if (mvu) return S.PATH_VARIABLE + '/' + mvu;
      var base = S.resolveBuiltinTemplateKey(file);
      if (base) return S.PATH_WRITING + '/' + base;
      return '';
    };

    S.resolveMvuTemplateKey = function (file) {
      file = S.canonicalOutputFile ? S.canonicalOutputFile(file) : file;
      file = String(file || '');
      if (file === '变量结构.js') return '变量结构.md';
      if (S.isInitVarFile && S.isInitVarFile(file)) return '变量初始化.md';
      if (S.isUpdateVarFile && S.isUpdateVarFile(file) && /变量更新规则/i.test(file)) return '变量更新规则.md';
      if (file === '变量列表.xyaml') return '变量列表.md';
      if (S.isUpdateVarFile && S.isUpdateVarFile(file) && /变量输出格式/i.test(file)) return '变量输出格式.md';
      if (/^分阶段设定_.*\.xyaml$/i.test(file)) return '分阶段角色.md';
      if (file === '动态世界内容.xyaml') return '动态世界.md';
      if (file === '状态栏.html') return '状态栏.md';
      return '';
    };

    S.getTemplateBundle = function () {
      var keys = Object.keys(S._builtinTemplates).sort();
      var parts = ['## 内置写作指南（AI 必读）'];
      keys.forEach(function (k) {
        if ((S.WRITING_TEMPLATE_ALIASES || {})[k]) return;
        parts.push('\n### ' + S.PATH_WRITING + '/' + k + '\n\n' + S._builtinTemplates[k]);
      });
      return parts.join('\n');
    };

    S.resolveBuiltinTemplateKey = function (file) {
      file = S.canonicalOutputFile ? S.canonicalOutputFile(String(file || '')) : String(file || '');
      if (file === '世界背景.yaml') return '世界背景.md';
      if (file === '写作规则.yaml') return '写作规则.md';
      if (file === '开场白.md') return '开场白.md';
      if (file === '对话样例.md') return '台词库.md';
      if (/^台词库_/.test(file)) return '台词库.md';
      if (/^角色访谈_/.test(file)) return '角色访谈.md';
      if (file === '玩家档案.yaml') return '玩家档案.md';
      if (file === '上架说明.md') return '上架说明.md';
      if (file === '生成器.yaml') return '生成器.md';
      if (/^人物_/.test(file)) return '人物设定.md';
      if (/^阶段设定_/.test(file)) return '阶段设定.md';
      if (/^(地点|事件|NPC)_/.test(file)) return '动态世界事件.md';
      return '';
    };

    S.buildTemplateIndex = function () {
      var hints = [
        '世界背景.yaml', '写作规则.yaml', '开场白.md', '对话样例.md', '上架说明.md',
        '生成器.yaml', '人物_角色名.yaml', '玩家档案.yaml'
      ];
      var lines = ['【产出文件 → 内置模板】需要时 read `' + S.PATH_WRITING + '/文件名`'];
      hints.forEach(function (f) {
        var k = S.resolveBuiltinTemplateKey(f);
        if (k) lines.push('- `' + f + '` → `' + S.PATH_WRITING + '/' + k + '`');
      });
      return lines.join('\n');
    };

    S.buildContinueTurnBrief = function (file, heading) {
      file = String(file || '').trim();
      if (!file) return '';
      heading = heading || '任务说明';
      var lines = [
        '【' + heading + '】',
        '目标：`' + file + '`',
        '请先 read `to-do.md` 了解该节要求；需要格式时 read `' + S.PATH_WRITING + '/…` 或清单中的参考模板路径。'
      ];
      var spec = S.extractTodoSpecForFile ? S.extractTodoSpecForFile(file) : '';
      if (spec) lines.push('', '### 清单相关章节', '', spec);
      var key = S.resolveBuiltinTemplateKey ? S.resolveBuiltinTemplateKey(file) : '';
      if (key) lines.push('', '参考模板：`' + S.PATH_WRITING + '/' + key + '`');
      return lines.join('\n');
    };

  // ========== btmpl-z0-z1.js ==========
  S.registerBuiltinTemplate("Z.0.DZMM平台约束.md", "# DZMM 平台约束（AI 必读）\r\n\r\n## 核心策略：世界书承载设定，description 留空\r\n\r\nDZMM 导入 PNG/JSON 时，若 `description` 有内容会进「详细描述」栏；**设定应全部写在 `character_book.entries`**，打包时 `description` 强制为空。\r\n\r\n```\r\n背景设定.yaml ──→ character_book (before_char)\r\n规则.yaml     ──→ character_book (before_char)\r\n角色设定.yaml ──→ character_book (after_char)\r\n对话示例.md   ──→ mes_example + character_book（对话补充条目）\r\n开场白.md     ──→ first_mes\r\n情景.yaml     ──→ scenario\r\n```\r\n\r\n## 打包输出（chara_card_v3）\r\n\r\n| 输出 | 说明 |\r\n|------|------|\r\n| `dist/作品名.json` | v3 JSON，`description` 为空，`data.character_book` 含全部条目 |\r\n| `dist/作品名.png` | 封面图 + `chara`/`ccv3` 双块嵌入**完整 v3**（推荐导入 DZMM） |\r\n\r\n```bash\r\nnode build-card.js 作品名.yaml --png --cover path/to/cover.jpg\r\n```\r\n\r\n## 平台能力边界\r\n\r\n| 不支持 | 说明 |\r\n|--------|------|\r\n| MVU / 变量结构.js | 无运行时 |\r\n| HTML 状态栏 | 无 regex |\r\n| 高级定义·角色备注 | DZMM 不读 |\r\n| 高级定义·越狱 | DZMM 不读 |\r\n| 数值好感度 | 长对话不稳定 |\r\n\r\n## 世界书条目\r\n\r\n`build-card.js` 自动输出与可导入样例一致的条目格式：`constant: true` + `selective: true` + `useProbability: true`。yaml 中只需声明 `comment` / `content` / `position`，勿手写 selective 字段。\r\n\r\n## 导入 DZMM\r\n\r\n1. 导入 `dist/作品名.png`（或 JSON）\r\n2. 检查：**详细描述为空**，**世界书有条目**\r\n3. 检查 `name` 与导出文件名一致\r\n\r\n## 格式建议\r\n\r\n- 对话/叙事用 `{{user}}`、`{{char}}`，禁止写死具体人名昵称\r\n- 开场白禁止写 {{user}} 的动作/对白\r\n- 参考 `基础模板/Z.8.世界书条目.md`\r\n");
    S.registerBuiltinTemplate("Z.1.RPG世界观模板.md", "# RPG 世界观模板（DZMM）\r\n\r\n## 生成要求\r\n\r\n1. 输出文件：`作品/[作品名]/背景设定.yaml`\r\n2. 覆盖时间/空间/人性三轴（按需取舍）\r\n3. 规则类建议英文\r\n\r\n## 极简可用示例\r\n\r\n```yaml\r\n---\r\n<WorldInfo>\r\n时代: 后启示录\r\n地点: 废土避难所联盟\r\n规则:\r\n  - AI 禁止输出 {{user}} 的对白/动作/想法\r\n  - 强调生存与探索场景\r\n</WorldInfo>\r\n```\r\n\r\n## 完整结构参考\r\n\r\n```yaml\r\n<WorldInfo>\r\n世界信息:\r\n  时代: \r\n  主题: \r\n时间轴:\r\n  历史进程:\r\n    - \r\n  关键事件:\r\n    - \r\n空间轴:\r\n  地理:\r\n    - \r\n  势力:\r\n    - \r\n人性轴:\r\n  价值观:\r\n    - \r\n  冲突:\r\n    - \r\n</WorldInfo>\r\n```\r\n\r\n## 配套文件\r\n\r\n- `情景.yaml` → 映射到 `scenario` 字段\r\n- `规则.yaml` → 合并进 description\r\n");

  // ========== btmpl-z2.js ==========
  S.registerBuiltinTemplate("Z.2.单人角色模板.md", "# 单人角色模板（DZMM）\r\n\r\n## 生成要求\r\n\r\n1. 输出文件：`作品/[作品名]/角色设定_[角色名].yaml`\r\n2. 使用 XML 包裹 YAML 结构\r\n3. 不要输出注释\r\n4. 遵循 `基础模板/Z.0.DZMM平台约束.md`\r\n5. 不允许只写几行 `# 姓名/# 性格` 简表；每个字段都要补成可直接使用的完整设定\r\n\r\n## 模板\r\n\r\n```yaml\r\n<角色名>\r\n角色名:\r\n  基础信息:\r\n    姓名: \r\n    性别: \r\n    年龄: \r\n    身份: \r\n  背景故事:\r\n    - \r\n  现在:\r\n    当前状态: \r\n    性格:\r\n      - \r\n    行为习惯:\r\n      - \r\n    外貌:\r\n      性别: \r\n      体型: \r\n      头发: \r\n      眼睛: \r\n      特征: \r\n    服装:\r\n      - \r\n  人际关系:\r\n    {{user}}:\r\n      关系: \r\n      备注: \r\n  语气:\r\n    风格: \r\n    口癖: \r\n    示例:\r\n      - \r\n</角色名>\r\n```\r\n\r\n## 注意事项\r\n\r\n- 信息不足时必须合理补全为完整草稿，不要停留在占位或提纲\r\n- 非 POV 角色应大幅删减\r\n- 不要写 Personality 标签堆叠（如 `[嚣张+雌小鬼+...]`）\r\n- 同一含义不重复描述\r\n");
    S.registerBuiltinTemplate("Z.2.多人角色模板.md", "# 多人角色模板（DZMM）\r\n\r\n## 生成要求\r\n\r\n1. 每个角色单独文件：`角色设定_[角色名].yaml`\r\n2. 各角色对应一条 `character_book` 世界书条目\r\n3. 非主角大幅删减（去掉与 POV 无关的详细设定）\r\n\r\n## 结构示例\r\n\r\n```yaml\r\n<角色A>\r\n角色A:\r\n  ...\r\n</角色A>\r\n```\r\n\r\n```yaml\r\n<角色B>\r\n角色B:\r\n  ...\r\n</角色B>\r\n```\r\n\r\n## 合并顺序建议\r\n\r\n1. 背景设定.yaml（如有）\r\n2. 规则.yaml\r\n3. 角色设定_主角.yaml\r\n4. 角色设定_配角2.yaml\r\n5. ...\r\n\r\n## 注意\r\n\r\nDZMM 设定走世界书；所有出场角色须有对应 `character_book` 条目。\r\n");
    S.registerBuiltinTemplate("Z.2.生成器模板.md", "# 生成器角色模板（DZMM）\r\n\r\n## 生成要求\r\n\r\n1. 输出文件：`作品/[作品名]/生成器设定.yaml`\r\n2. description 即为生成器本体\r\n3. first_mes 可留空或写一句启动语\r\n\r\n## 模板\r\n\r\n```yaml\r\n<生成器名称>\r\n生成器名称:\r\n  type: 文字互动系统\r\n  description: 按照 {{user}} 输入生成...\r\n  Writing_style:\r\n    - \r\n  Traits:\r\n    - \r\n  Requirement:\r\n    - \r\n  Limitations:\r\n    - \r\n  Output_format: |\r\n    ```\r\n    格式占位\r\n    ```\r\n  Output_example: |\r\n    ```\r\n    完整输出示例\r\n    ```\r\n  Rule:\r\n    - AI 禁止输出无关内容\r\n</生成器名称>\r\n```\r\n\r\n## 参考\r\n\r\nTelegram 教程《角色卡制作：进阶》3.4 生成器章节。\r\n");

  // ========== btmpl-z3-z7.js ==========
  S.registerBuiltinTemplate("Z.3.开场白.md", "# 开场白模板（DZMM）\r\n\r\n## 生成要求\r\n\r\n- 文件：`作品/[作品名]/开场白.md`\r\n- 映射到 `first_mes` 字段\r\n- **DZMM 上开场白权重 ≥ 角色描述**\r\n\r\n## 核心原则\r\n\r\n1. **禁止写 {{user}} 的动作、对白、心理**（防抢话最有效）\r\n2. 让 char 主动说话、行动、引导互动\r\n3. 第三人称，用 `{{user}}` 代替「你」\r\n4. 场景 + 神态 + 对话，决定后续文风下限\r\n\r\n## 错误 vs 正确\r\n\r\n❌ 你走进房间，xx 看向你说……  \r\n✅ xx 抬起头，目光落在 {{user}} 身上：「……」\r\n\r\n## 篇幅\r\n\r\n- 简单：300-500 字\r\n- 标准：500-800 字\r\n- 复杂：800-1200 字\r\n\r\n## 质量标准\r\n\r\n- 立即建立沉浸感\r\n- 鲜明展现角色性格\r\n- 自然引导 {{user}} 回应\r\n- 不写 user 已做的事\r\n\r\n参考上级项目 `基础模板/Z.3.开场白.md` 获取更多示例。\r\n");
    S.registerBuiltinTemplate("Z.4.对话示例.md", "# 对话示例模板（DZMM）\r\n\r\n## 生成要求\r\n\r\n- 文件：`作品/[作品名]/对话示例.md`\r\n- 映射到 `mes_example` 字段\r\n- 使用 SillyTavern 标准格式\r\n\r\n## 格式\r\n\r\n```\r\n<START>\r\n<{{char}}的对话示例>\r\n【{{user}}做了某事】:\r\n{{char}}:\"台词\"\r\n\r\n【{{user}}拒绝/request】:\r\n{{char}}:\"台词\"\r\n</{{char}}的对话示例>\r\n```\r\n\r\n## 作用\r\n\r\n规范角色说话习惯，比 Speech 字段更有效。\r\n\r\n## 注意\r\n\r\n- 每个场景至少 2-3 组\r\n- 台词符合人设，展示不同情绪\r\n- 不要在此写 Rule（Rule 单独文件）\r\n");
    S.registerBuiltinTemplate("Z.6.规则模板.md", "# 规则模板（DZMM 必填）\r\n\r\n## 生成要求\r\n\r\n1. 输出文件：`作品/[作品名]/规则.yaml`\r\n2. **每张 DZMM 卡都必须有 Rule**\r\n3. 全部写入 `character_book.entries`（各文件一条目）\r\n\r\n## 必备规则\r\n\r\n```yaml\r\n<Rule>\r\n写作规则:\r\n  防抢话:\r\n    - Avoid writing {{user}}'s words, actions, or thoughts\r\n    - Address {{user}} in second/third person\r\n  叙事:\r\n    - 使用第三人称全知视角\r\n    - 用 {{user}} 代替\"你\"\r\n  篇幅:\r\n    - 每次回复 400-800 中文字\r\n</Rule>\r\n```\r\n\r\n## 可选规则（按需添加）\r\n\r\n```yaml\r\n  文风:\r\n    - 使用中国口语化语言，对白必须是大白话\r\n  限制:\r\n    - 放慢情节发展，详细描写场景\r\n  多角色:\r\n    - {{char}} 是多个角色 / {{char}} 是旁白\r\n```\r\n\r\n## 禁止\r\n\r\n- 不要把规则只写在 creator_notes（DZMM 不读高级定义）\r\n- 不要用数值好感度规则（DZMM 不适合）\r\n");
    S.registerBuiltinTemplate("Z.7.创作者注释.md", "# 创作者注释模板（DZMM 上架）\r\n\r\n## 生成要求\r\n\r\n- 文件：`作品/[作品名]/创作者注释.md`\r\n- 映射到 `creator_notes` 字段\r\n- **不少于 20 字**，上架 DZMM 时展示给玩家\r\n\r\n## 建议内容\r\n\r\n```markdown\r\n## 作品简介\r\n[一两句话概括]\r\n\r\n## 玩法说明\r\n- 作品类型：单人/RPG/...\r\n- 推荐模型：max-4\r\n- 注意事项：...\r\n\r\n## 更新记录\r\n- v1.0 - 初版\r\n```\r\n\r\n## 注意\r\n\r\n- 不要把核心设定只写在这里（玩家可能不看，AI 也不读高级备注）\r\n- 设定必须在 description 源文件中\r\n");

  // ========== btmpl-z8.js ==========
  S.registerBuiltinTemplate("Z.8.世界书条目.md", [
      "# 世界书条目（character_book）",
      "",
      "## 作用",
      "",
      "打包时写入 JSON 的 `data.character_book.entries`；DZMM 导入后设定显示在**世界书**栏（非详细描述）。",
      "",
      "## 与 description 的分工",
      "",
      "| 内容 | character_book | description |",
      "|------|----------------|-------------|",
      "| 背景 / 规则 / 角色 | ✅ 各一条目 | **留空** |",
      "| 额外设定文件 | ✅ 自动收集 | — |",
      "| 开场白 / 情景 | — | 走 `first_mes` / `scenario` |",
      "| 对话示例 | ✅ 对话补充条目 + `mes_example` | — |",
      "",
      "> 勿用 `description_parts` 合并进 description；DZMM 设定应通过世界书承载。",
      "",
      "## 自动收集约定",
      "",
      "任务清单中的标准文件会按映射进入世界书；除此之外，工作区内新增的非空 `.yaml` / `.yml` / `.md` 文件也会自动加入 `character_book.entries`。",
      "",
      "推荐文件名：",
      "",
      "- `地点_*.yaml`：场所、城市、房间、据点",
      "- `组织_*.yaml`：公司、社团、家族、势力",
      "- `物品_*.yaml`：道具、信物、装备、文件",
      "- `事件_*.yaml`：过去事件、当前危机、阶段剧情",
      "- `关系_*.yaml`：人物关系、矛盾、约定",
      "- `世界书_*.md`：补充设定、长文本条目",
      "",
      "自动位置规则：",
      "",
      "- 文件名包含 `角色设定_` 或 `对话`：默认 `after_char`",
      "- 文件名以 `人物` / `NPC` / `关系` 开头：默认 `after_char`",
      "- 其他额外设定文件：默认 `before_char`",
      "- `开场白.md`、`情景.yaml`、`创作者注释.md` 是字段文件，不作为额外世界书条目",
      "",
      "## 文件内世界书配置块（可选）",
      "",
      "额外世界书文件顶部可写配置块，打包时会读取并从正文中移除：",
      "",
      "```yaml",
      "世界书:",
      "  常驻: false",
      "  关键词: 云顶, 云顶会所, 会所经理",
      "```",
      "",
      "- 核心背景、规则、主要角色：通常 `常驻: true`",
      "- 地点、组织、道具、事件、NPC、术语：通常 `常驻: false` + 关键词",
      "",
      "## YAML 配置格式",
      "",
      "```yaml",
      "character_book:",
      "  name: 作品名",
      "  entries:",
      "    - comment: \"背景设定\"",
      "      content: 作品/作品名/背景设定.yaml",
      "      enabled: true",
      "      position: before_char",
      "      insertion_order: 1",
      "      depth: 4",
      "      role: 0",
      "```",
      "",
      "## position 说明",
      "",
      "- `before_char`：角色定义之前（背景、规则、地点、组织、事件）",
      "- `after_char`：角色定义之后（各角色设定、对话补充、关系补充）",
      "- `at_depth`：插入对话深度（一般 depth: 1-2）",
      "",
      "## 世界书条目格式（打包器自动处理）",
      "",
      "| 类型 | constant | selective | keys |",
      "|------|----------|-----------|------|",
      "| **常量条目**（默认） | true | true | [] |",
      "| **绿灯条目** | false | true | 非空 |",
      "",
      "## PNG 嵌入",
      "",
      "- `description` 为空",
      "- `chara` 与 `ccv3` 均写入完整 v3 JSON",
      "- 封面 PNG 自动清除 ComfyUI `prompt` 等杂项元数据",
      "",
      "## 绿灯条目（可选）",
      "",
      "```yaml",
      "    - comment: \"云顶会所\"",
      "      content: 作品/作品名/地点_云顶会所.yaml",
      "      keys: [\"云顶\", \"云顶会所\"]",
      "      constant: false",
      "      position: before_char",
      "      insertion_order: 10",
      "```"
    ].join("\\r\\n"));

  // ========== templates.js ==========
  S.LIGHT_RULES = [
      '设定全部写入 character_book，description 导出时留空。',
      '称呼统一 {{user}} / {{char}}，禁止写死昵称。',
      '开场白禁止写 {{user}} 的动作或对白。',
      '禁止 MVU、HTML 状态栏、数值好感度。'
    ].join('\n');

  S.TAVERN_RULES = [
      '目标平台为 SillyTavern（酒馆），支持 character_book、description、MVU 变量与 HTML 状态栏。',
      '单角色卡可将角色设定写入 description 或 character_book；多角色全部进世界书。',
      '称呼统一 {{user}} / {{char}}。',
      '若启用 MVU：按 MVU 组件包写 变量结构.js 与 xyaml 规则文件；更新用 <UpdateVariable> 块。',
      '若启用 HTML 状态栏：开场白须含 <StatusPlaceHolderImpl/>，状态栏用 getAllVariables() 读变量。',
      '长文件用 write 整文件，小改用 read 后 str_replace（old_string 从 read 原文复制）。'
    ].join('\n');

  S.DZMM_RULES = S.LIGHT_RULES;

  S.getPlatformRules = function (project) {
      var profile = (project && project.meta && project.meta.platformProfile) || 'tavern';
      return profile === 'light' ? S.LIGHT_RULES : S.TAVERN_RULES;
    };

  S.getSectionPrompt = function (sectionId, project) {
      var label = (project.meta && project.meta.platformProfile) === 'light' ? '小体量卡约束' : '酒馆卡约束';
      var base = '【' + label + '】\n' + S.getPlatformRules(project) + '\n\n';
      var link = '【联动要求】必须承接下方「联动上下文」中所有已完成模块，只补写当前文件，不得另起炉灶。\n\n';
      if (sectionId === 'basic') {
        return base + link + '生成作品标题与创作者署名（简短）。';
      }
      if (sectionId.indexOf('char-') === 0) {
        var ch = project.characters.find(function (c) { return ('char-' + c.id) === sectionId; });
        var slot = ch ? ch.slot : '主角';
        return base + link + '撰写角色设定文件（角色设定_' + slot + '.yaml）。人设须与背景/规则一致，使用 {{user}} 和 {{char}}。';
      }
      var sec = S.SECTIONS.find(function (s) { return s.id === sectionId; });
      if (!sec) return base + link + '生成当前分区内容。';
      return base + link + sec.prompt + '\n输出文件：' + sec.outFile;
    };
  
    S.WORKFLOW_STEPS = [
      { key: 'generator', label: '生成器.yaml', file: '生成器.yaml' },
      { key: 'background', label: '世界背景.yaml', file: '世界背景.yaml' },
      { key: 'rules', label: '写作规则.yaml', file: '写作规则.yaml', required: true },
      { key: 'characters', label: '人物_*.yaml', multi: true },
      { key: 'opening', label: '开场白.md', file: '开场白.md' },
      { key: 'scenario', label: '当前情景.yaml', file: '当前情景.yaml' },
      { key: 'dialogue', label: '对话样例.md', file: '对话样例.md' },
      { key: 'creatorNotes', label: '上架说明.md', file: '上架说明.md' },
      { key: 'yaml', label: '作品名.yaml', virtual: true },
      { key: 'export', label: 'dist/作品名.png', virtual: true }
    ];

  // ========== writing-quality.js ==========
  function names(form) {
      return (form.characters || [{ name: '主角' }]).map(function (c) {
        return (c.name || '').trim() || '主角';
      });
    }
  
    S.getAdvancedTodoFiles = function (form) {
      var out = [];
      if (!form) return out;
      var depth = form.writingDepth || 'standard';
      var dynamic = form.dynamicMode || 'none';
      var isLight = form.platformProfile === 'light';
      if (form.playerProfile && form.playerProfile !== 'none') out.push('玩家档案.yaml');
      if (depth === 'standard' || depth === 'deep' || depth === 'world') {
        names(form).forEach(function (n) { out.push('台词库_' + n + '.yaml'); });
      }
      if (depth === 'deep' || depth === 'world') {
        names(form).forEach(function (n) { out.push('角色访谈_' + n + '.yaml'); });
      }
      if (isLight) {
        if (depth === 'deep' || depth === 'world' || dynamic === 'staged' || dynamic === 'both') {
          names(form).forEach(function (n) { out.push('阶段设定_' + n + '.yaml'); });
        }
        if (depth === 'world' || dynamic === 'events' || dynamic === 'both') {
          out.push('地点_核心场景.yaml', '事件_关键支线.yaml', 'NPC_关键配角.yaml');
        }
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
      var md = '';
      if (files.some(function (f) { return /^台词库_/.test(f); })) {
        md += '### ✅ 台词库（可选）\n\n';
        md += '**对应角色：** _[见各角色文件名]_\n\n';
        md += '**场景需求：** _[待填写]_\n\n';
        files.filter(function (f) { return /^台词库_/.test(f); }).forEach(function (f) {
          md += '**产出文件：** `' + f + '`\n\n';
        });
        md += '**参考模板：** `写作指南/台词库.md`\n\n---\n\n';
      }
      if (files.some(function (f) { return /^角色访谈_/.test(f); })) {
        md += '### ✅ 角色访谈（可选）\n\n';
        md += '**采访主题：** _[待填写]_\n\n';
        files.filter(function (f) { return /^角色访谈_/.test(f); }).forEach(function (f) {
          md += '**产出文件：** `' + f + '`\n\n';
        });
        md += '**参考模板：** `写作指南/角色访谈.md`\n\n---\n\n';
      }
      if (files.indexOf('玩家档案.yaml') >= 0) {
        md += '### ✅ 玩家档案（可选）\n\n';
        md += '**玩家角色大纲：** _[待填写]_\n\n';
        md += '**产出文件：** `玩家档案.yaml`\n\n';
        md += '**参考模板：** `写作指南/玩家档案.md`\n\n---\n\n';
      }
      if (form.platformProfile === 'light') {
        var staged = files.filter(function (f) { return /^阶段设定_/.test(f); });
        if (staged.length) {
          md += '### ✅ 分阶段角色设定（小体量）\n\n';
          staged.forEach(function (f) {
            md += '**产出文件：** `' + f + '`\n\n';
          });
          md += '**参考模板：** `写作指南/阶段设定.md`\n\n---\n\n';
        }
        var world = files.filter(function (f) { return /^(地点|事件|NPC)_/.test(f); });
        if (world.length) {
          md += '### ✅ 动态世界事件（小体量）\n\n';
          world.forEach(function (f) {
            md += '**产出文件：** `' + f + '`\n\n';
          });
          md += '**参考模板：** `写作指南/动态世界事件.md`\n\n---\n\n';
        }
      }
      return md;
    };
  
    S.qualityRequirementsMarkdown = function (form) {
      var files = form && S.getAdvancedTodoFiles ? S.getAdvancedTodoFiles(form) : [];
      var isLight = form && form.platformProfile === 'light';
      var isTavern = form && form.platformProfile !== 'light';
      var lines = [
        '- 世界背景必须包含时代、地点、社会环境、核心规则、关键场景，不能少于 300 字。',
        '- 人物设定必须包含身份、背景、外貌、服装、性格、动机、关系、表达方式，不能写成字段简表。',
        '- 开场白必须场景化，包含环境、角色动作/情绪、对 {{user}} 的互动钩子，不能只是问候。',
        '- 对话样例必须覆盖多种场景和情绪，不得所有条目同一种语气。'
      ];
      if (isLight) {
        lines.push('- 小体量卡禁止变量脚本、xyaml、UpdateVariable、状态栏与数值好感度脚本。');
      }
      if (isTavern && form.needMvu) {
        lines.push('- 酒馆卡动态内容必须通过变量系统（变量结构.js + xyaml + UpdateVariable），禁止混用小体量静态阶段设定 YAML。');
      }
      if (files.some(function (f) { return /^对话补充_/.test(f); })) lines.push('- 对话补充必须覆盖日常、冲突、情绪、保护、关键决策。');
      if (files.some(function (f) { return /^角色采访_/.test(f); })) lines.push('- 角色采访必须有深度问题和角色化回答，回答包含动作、犹豫、矛盾或价值观。');
      if (isLight && files.some(function (f) { return /^阶段设定_/.test(f); })) {
        lines.push('- 阶段设定不得使用 EJS/变量/正则；必须写阶段选择规则、适用条件、行为指导和禁止越级。');
      }
      if (isLight && files.some(function (f) { return /^(地点|事件|NPC)_/.test(f); })) {
        lines.push('- 动态事件/地点/NPC 文件必须写 `世界书:` 配置块、触发条件、触发后指导和禁止事项。');
      }
      return lines.join('\n');
    };
    S.buildWriteBriefForFile = S.buildContinueTurnBrief;

    S.assessFileQuality = function (file, body) {
      var text = String(body || '').trim();
      var bad = [];
      function need(re, msg) { if (!re.test(text)) bad.push(msg); }
      if (text.length < 20) bad.push('内容过短');
      file = S.canonicalOutputFile ? S.canonicalOutputFile(file) : file;
      if (file === '世界背景.yaml') {
        if (text.length < 300) bad.push('背景少于 300 字');
        if (!/时代|年代|时期|时间/.test(text)) bad.push('缺少时代/时间信息');
        if (!/地点|城市|场所|位置|世界|环境|新海|都市|国家/.test(text)) bad.push('缺少地点/环境信息');
        if (!/场景|氛围|基调|舞台|日常|故事|设定|世界观/.test(text)) bad.push('缺少场景/氛围描述');
      } else if (/^人物_/.test(file)) {
        if (text.length < 600) bad.push('人物设定少于 600 字');
        ['背景', '外貌', '性格', '关系', '语气|表达'].forEach(function (k) { need(new RegExp(k), '缺少' + k); });
      } else if (file === '开场白.md') {
        if (text.length < 180) bad.push('开场白少于 180 字');
        need(/["“”「」]|问|看|走|坐|站|门|窗|房|夜|声|光|气息|{{user}}/, '缺少场景或互动钩子');
      } else if (/^(对话样例|台词库_)/.test(file)) {
        if (text.length < 120) bad.push('对话内容过短');
        var hasDialogueShape = /情景|场景|situation|dialogue|对话|语料|entries|dialogue_entry|tone_emotion|<START>|{{char}}|{{user}}/i.test(text);
        if (!hasDialogueShape) bad.push('缺少对话场景结构');
      } else if (/^角色访谈_/.test(file)) {
        if (text.length < 500) bad.push('角色访谈过短');
        need(/question|问题|answer|回答/, '缺少问答结构');
      } else if (/^阶段设定_/.test(file)) {
        if (S.state && S.state.project && S.state.project.meta
          && S.state.project.meta.platformProfile !== 'light') {
          bad.push('酒馆卡应使用分阶段设定_*.xyaml（变量系统），不是小体量阶段设定 YAML');
        }
        if (text.length < 500) bad.push('阶段设定过短');
        need(/阶段选择规则|适用条件|行为指导/, '缺少阶段规则结构');
        var isLight = S.state && S.state.project && S.state.project.meta
          && S.state.project.meta.platformProfile === 'light';
        if (isLight && /<%|getvar|stat_data/.test(text)) bad.push('小体量卡不支持 EJS/变量脚本');
      } else if (/^(地点|组织|势力|道具|物品|事件|NPC|人物|关系|术语|世界书)_/.test(file)) {
        if (text.length < 220) bad.push('世界书补充过短');
        need(/世界书\s*[:：]/, '缺少世界书配置块');
        need(/关键词|触发词|触发条件/, '缺少关键词或触发条件');
      } else if (file === '写作规则.yaml') {
        need(/防抢话|{{user}}|第三人称/, '规则缺少核心约束');
      } else if (file === '上架说明.md' && text.length < 20) {
        bad.push('上架说明少于 20 字');
      } else if (file === '变量结构.js') {
        if (text.length < 80) bad.push('变量结构过短');
        need(/z\.|Zod|stat_data|defineVariable|registerMvu/, '缺少 Zod/MVU schema 结构');
      } else if (/\.xyaml$/i.test(file)) {
        if (text.length < 40) bad.push('xyaml 内容过短');
      } else if (file === '状态栏.html') {
        if (text.length < 60) bad.push('状态栏 HTML 过短');
        need(/getAllVariables|stat_data|<html|<div/i, '缺少状态栏读取变量或 HTML 结构');
      } else if (/^分阶段设定_.*\.xyaml$/i.test(file)) {
        if (text.length < 80) bad.push('分阶段设定过短');
      } else if (file === '动态世界内容.xyaml') {
        if (text.length < 80) bad.push('动态世界内容过短');
      }
      return { ok: bad.length === 0, issues: bad };
    };

    S.resolveChecklistFileBody = function (expectedFile) {
      var file = String(expectedFile || '').trim();
      var variants = S.outputFileVariants ? S.outputFileVariants(file) : [file];
      for (var vi = 0; vi < variants.length; vi++) {
        var body = S.wsRead ? (S.wsRead(variants[vi]) || '') : '';
        if (body.trim()) return { file: variants[vi], body: body };
      }

      var list = S.listProjectFiles ? S.listProjectFiles() : [];
      var prefixRules = [
        { test: /^(台词库|对话补充)_/, pattern: /^(台词库|对话补充)_.+\.ya?ml$/i },
        { test: /^(角色访谈|角色采访)_/, pattern: /^(角色访谈|角色采访)_.+\.ya?ml$/i },
        { test: /^阶段设定_/, pattern: /^阶段设定_.+\.ya?ml$/i },
        { test: /^(玩家档案|玩家角色)_/, pattern: /^(玩家档案|玩家角色_.+)\.ya?ml$/i },
        { test: /^人物_/, pattern: /^人物_.+\.ya?ml$/i }
      ];

      for (var i = 0; i < prefixRules.length; i++) {
        var rule = prefixRules[i];
        if (!rule.test.test(file)) continue;
        var candidates = list.filter(function (f) { return rule.pattern.test(f); });
        if (!candidates.length) continue;
        if (candidates.length === 1) {
          return { file: candidates[0], body: S.wsRead(candidates[0]) || '' };
        }
        var expectedSlug = file.replace(rule.test, '').replace(/\.ya?ml$/i, '');
        var matched = candidates.find(function (f) {
          return f.replace(rule.test, '').replace(/\.ya?ml$/i, '') === expectedSlug;
        });
        if (matched) return { file: matched, body: S.wsRead(matched) || '' };
      }

      return { file: file, body: '' };
    };

    S.isTaskFileDone = function (file) {
      var resolved = S.resolveChecklistFileBody ? S.resolveChecklistFileBody(file) : { file: file, body: S.wsRead ? S.wsRead(file) : '' };
      var body = resolved.body || '';
      if (!body.trim()) return false;
      var q = S.assessFileQuality ? S.assessFileQuality(file, body) : { ok: body.trim().length >= 8 };
      return q.ok;
    };
})(window.DzmmStudio);
