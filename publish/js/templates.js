(function (S) {
  S.DZMM_RULES = [
    '设定全部写入 character_book，description 必须留空。',
    '称呼统一 {{user}} / {{char}}，禁止写死昵称。',
    '开场白禁止写 {{user}} 的动作或对白。',
    '禁止 MVU、HTML 状态栏、数值好感度。'
  ].join('\n');

  S.getSectionPrompt = function (sectionId, project) {
    var base = '【DZMM 平台约束】\n' + S.DZMM_RULES + '\n\n';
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
    { key: 'generator', label: '生成器设定.yaml', file: '生成器设定.yaml' },
    { key: 'background', label: '背景设定.yaml', file: '背景设定.yaml' },
    { key: 'rules', label: '规则.yaml', file: '规则.yaml', required: true },
    { key: 'characters', label: '角色设定_*.yaml', multi: true },
    { key: 'opening', label: '开场白.md', file: '开场白.md' },
    { key: 'scenario', label: '情景.yaml', file: '情景.yaml' },
    { key: 'dialogue', label: '对话示例.md', file: '对话示例.md' },
    { key: 'creatorNotes', label: '创作者注释.md', file: '创作者注释.md' },
    { key: 'yaml', label: '作品名.yaml', virtual: true },
    { key: 'export', label: 'dist/作品名.png', virtual: true }
  ];
})(window.DzmmStudio);
