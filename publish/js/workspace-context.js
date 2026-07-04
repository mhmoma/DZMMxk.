(function (S) {
  var TOPIC_RULES = [
    { keys: ['背景', '世界观', '背景故事', '背景设定', '世界设定'], file: '背景设定.yaml' },
    { keys: ['规则', '防抢话', 'rule'], file: '规则.yaml' },
    { keys: ['开场', '开场白'], file: '开场白.md' },
    { keys: ['情景', '场景', 'scenario'], file: '情景.yaml' },
    { keys: ['对话', '对白', '台词'], file: '对话示例.md' },
    { keys: ['注释', '简介', '上架', '创作者'], file: '创作者注释.md' },
    { keys: ['生成器'], file: '生成器设定.yaml' }
  ];

  S.resolveRelevantFiles = function (text) {
    var all = S.listProjectFiles();
    if (!all.length) return [];
    var t = String(text || '');
    var picked = {};

    TOPIC_RULES.forEach(function (rule) {
      if (rule.keys.some(function (k) { return t.indexOf(k) >= 0; })) {
        if (all.indexOf(rule.file) >= 0) picked[rule.file] = true;
      }
    });

    if (/角色|人设|主角|配角|npc/i.test(t)) {
      all.forEach(function (n) {
        if (n.indexOf('角色设定_') === 0) picked[n] = true;
      });
    }

    if (S.state.activeFile && all.indexOf(S.state.activeFile) >= 0) {
      picked[S.state.activeFile] = true;
    }

    var names = Object.keys(picked);
    return names.length ? names : all.slice();
  };

  S.buildWorkspaceContext = function () {
    var snap = S.wsSnapshot ? S.wsSnapshot() : { root: '', files: S.listProjectFiles() };
    var lines = [
      '【工作区】',
      '路径：' + (snap.root || '作品/'),
      '当前文件：' + (S.state.activeFile || '无'),
      '文件：' + (snap.files.length ? snap.files.join('、') : '（空）')
    ];
    return lines.join('\n');
  };

  S.buildProjectSnapshot = function () {
    return S.buildWorkspaceContext();
  };
})(window.DzmmStudio);
