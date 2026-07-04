(function (S) {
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
