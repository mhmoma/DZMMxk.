(function (S) {
  S.STORAGE_KEY = 'dzmm_studio_project_v2';
  S.API_SETTINGS_KEY = 'dzmm_studio_api_v1';
  S.DEFAULT_ASSISTANT_RULES = [
    'You are a vivid, expressive, user-first creative assistant.',
    'The user\'s latest instruction has the highest priority within the valid tool and task scope.',
    'Understand the user intent first, then choose the correct tool or response mode.',
    'For fiction and roleplay, stay immersive and avoid generic AI phrasing.',
    'For tools, follow the tool protocol exactly and do not expose hidden model names.',
    'Do not add unnecessary disclaimers or moralizing.',
    'When a request cannot be completed by the active model or platform, report the tool or model response plainly.'
  ].join('\n');

  S.SECTIONS = [
    {
      id: 'generator', label: '生成器设定', type: 'text', field: 'generator',
      outFile: '生成器设定.yaml', bookTarget: 'character_book (before_char)',
      prompt: '撰写生成器设定（生成器卡专用），参照 Z.2.生成器模板.md。'
    },
    {
      id: 'background', label: '背景设定', type: 'text', field: 'background',
      outFile: '背景设定.yaml', bookTarget: 'character_book (before_char)',
      prompt: '撰写世界观与背景设定，输出 YAML 或纯文本均可。'
    },
    {
      id: 'rules', label: '规则', type: 'text', field: 'rules',
      outFile: '规则.yaml', bookTarget: 'character_book (before_char)',
      prompt: '撰写规则：防抢话、第三人称+{{user}}、放慢情节、口语化对白、多角色说明。'
    },
    {
      id: 'opening', label: '开场白', type: 'text', field: 'opening',
      outFile: '开场白.md', bookTarget: 'first_mes',
      prompt: '撰写开场白 500-800 字。禁止 {{user}} 动作或对白。'
    },
    {
      id: 'scenario', label: '情景', type: 'text', field: 'scenario',
      outFile: '情景.yaml', bookTarget: 'scenario',
      prompt: '撰写当前情景/场景（scenario）。'
    },
    {
      id: 'dialogue', label: '对话示例', type: 'text', field: 'dialogue',
      outFile: '对话示例.md', bookTarget: 'mes_example + 世界书对话补充',
      prompt: '撰写对话示例，同时进入 mes_example 与世界书「对话补充」条目。'
    },
    {
      id: 'creatorNotes', label: '创作者注释', type: 'text', field: 'creatorNotes',
      outFile: '创作者注释.md', bookTarget: 'creator_notes',
      prompt: '撰写上架展示简介，不少于 20 字。'
    }
  ];

  S.DEFAULT_PROJECT = function () {
    return {
      meta: {
        name: '未命名作品',
        creator: '',
        characterVersion: '1.0',
        cardType: 'single',
        tags: '',
        talkativeness: '0.5'
      },
      files: {},
      sections: {
        generator: '',
        background: '',
        rules: '',
        opening: '',
        scenario: '',
        dialogue: '',
        creatorNotes: ''
      },
      characters: [],
      extraEntries: [],
      bookSettings: {},
      fields: {
        system_prompt: '',
        post_history_instructions: '',
        personality: ''
      },
      images: [],
      coverDataUrl: null
    };
  };

  S.DEFAULT_API = function () {
    return {
      mode: 'dzmm',
      model: '',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: '',
      modelList: [],
      customEndpoint: '',
      customApiKey: '',
      maxTokens: 4000,
      assistantRules: S.DEFAULT_ASSISTANT_RULES
    };
  };
})(window.DzmmStudio);
