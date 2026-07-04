(function (S) {
  S.CHAT_STORAGE_KEY = 'dzmm_studio_chat_v1';
  S.TODO_FORM_KEY = 'dzmm_studio_todo_form_v1';

  S.DEFAULT_TODO_FORM = function () {
    return {
      workName: '',
      cardType: 'single',
      creator: '',
      workType: '',
      needBackground: true,
      needCharacter: true,
      needOpening: true,
      needScenario: false,
      needDialogue: true,
      writingDepth: 'standard',
      playerProfile: 'brief',
      dynamicMode: 'staged',
      ruleNoUser: true,
      ruleThirdPerson: true,
      ruleSlowPace: true,
      ruleColloquial: true,
      ruleMultiChar: true,
      backgroundOutline: '',
      bgEra: '',
      bgLocation: '',
      bgDescription: '',
      bgSpecialRules: '',
      openingOutline: '',
      openingLength: '500-800字',
      scenarioOutline: '',
      dialogueScenes: '',
      creatorNotesOutline: '',
      rulesCustom: '',
      extraRequirements: '',
      characters: [{ name: '主角', role: '主角', outline: '' }]
    };
  };

  S.DEFAULT_CHAT = function () {
    return { messages: [], isGenerating: false };
  };

  S.CARD_TYPE_LABELS = {
    single: '单人角色卡',
    multi: '多人角色卡',
    rpg: 'RPG 世界观卡',
    generator: '生成器卡',
    simulator: '模拟器卡'
  };
})(window.DzmmStudio);
