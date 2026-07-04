(function (S) {
  S.prepareDzmmExport = function (card) {
    var out = JSON.parse(JSON.stringify(card));
    out.description = '';
    if (out.data) out.data.description = '';
    return out;
  };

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

    return S.prepareDzmmExport(card);
  };
})(window.DzmmStudio);
