(function (S) {
  var BAD_NAME = /创作进度|build-card|character_book|^---$/i;
  var EXT_OK = /\.(yaml|yml|md)$/i;

  S.isValidWsFileName = function (name) {
    name = String(name || '').trim();
    if (!name || name.length > 120) return false;
    if (BAD_NAME.test(name)) return false;
    if (!EXT_OK.test(name)) return false;
    if (/[\r\n<>]/.test(name)) return false;
    return true;
  };

  S.trimWriteTail = function (body) {
    body = String(body || '');
    var markers = [
      '\n<<<TOOL:', '\n===FILE:', '\n<<<END_TOOL>>>', '\n===END===',
      '\n\n✓ ', '\n\n**创作进度', '\n\n## 创作进度', '\n**创作进度跟踪',
      '\n## 创作进度跟踪', '\n\n[写入 ', '\n\n[已停止]', '\n\n[错误]'
    ];
    var cut = body.length;
    markers.forEach(function (m) {
      var i = body.indexOf(m);
      if (i >= 0 && i < cut) cut = i;
    });
    return body.slice(0, cut).replace(/^\s*---\s*\n+/, '').trim();
  };

  S.looksLikeProgressList = function (body) {
    var lines = String(body || '').split('\n');
    var boxes = 0;
    lines.forEach(function (line) {
      if (/^\s*-\s*\[[ xX]\]/.test(line)) boxes++;
    });
    return boxes >= 3 && boxes >= lines.length * 0.4;
  };

  S.sanitizeWriteBody = function (body, name) {
    body = S.trimWriteTail(body);
    if (!body) return '';
    if (S.looksLikeProgressList(body)) return null;
    if (/^✓\s*已/.test(body) || /^已(自动)?写入/.test(body)) return null;
    return body;
  };
})(window.DzmmStudio);
