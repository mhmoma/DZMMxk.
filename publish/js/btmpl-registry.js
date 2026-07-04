(function (S) {
  S._builtinTemplates = {};

  S.registerBuiltinTemplate = function (key, content) {
    S._builtinTemplates[key] = content;
  };

  S.getBuiltinTemplate = function (key) {
    return S._builtinTemplates[key] || '';
  };

  S.getTemplateBundle = function () {
    var keys = Object.keys(S._builtinTemplates).sort();
    var parts = ['## 内置基础模板（等同 dzmm-creator/基础模板/，AI 必读）'];
    keys.forEach(function (k) {
      parts.push('\n### 基础模板/' + k + '\n\n' + S._builtinTemplates[k]);
    });
    return parts.join('\n');
  };
})(window.DzmmStudio);
