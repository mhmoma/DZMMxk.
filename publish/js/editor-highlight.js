(function (S) {
  var editor = null;
  var layer = null;
  var currentName = '';

  S.initEditorHighlight = function (el) {
    editor = el || document.getElementById('fileEditor');
    layer = document.getElementById('fileEditorHighlight');
    if (!editor || !layer) return;
    editor.addEventListener('scroll', syncScroll);
    S.updateEditorHighlight();
  };

  S.updateEditorHighlight = function (name) {
    if (!editor || !layer) return;
    if (name !== undefined && name !== null) currentName = name;
    var text = editor.value || '';
    layer.innerHTML = highlight(text, currentName) + (text.endsWith('\n') ? '\n' : '');
    syncScroll();
  };

  function syncScroll() {
    if (!editor || !layer) return;
    layer.scrollTop = editor.scrollTop;
    layer.scrollLeft = editor.scrollLeft;
  }

  function highlight(text, name) {
    var type = fileType(name);
    if (!text) return '';
    if (type === 'json') return highlightJson(text);
    if (type === 'md') return text.split('\n').map(highlightMarkdownLine).join('\n');
    return text.split('\n').map(highlightYamlLine).join('\n');
  }

  function fileType(name) {
    var n = String(name || '').toLowerCase();
    if (/\.json$/.test(n)) return 'json';
    if (/\.md$/.test(n) || /\.markdown$/.test(n)) return 'md';
    return 'yaml';
  }

  function highlightYamlLine(line) {
    var raw = String(line || '');
    if (/^\s*#/.test(raw)) return wrap(esc(raw), 'comment');
    var m = raw.match(/^(\s*(?:-\s*)?)([^:\n]+)(:\s*)(.*)$/);
    if (m && !/^\s*https?:\/\//.test(raw)) {
      return esc(m[1]) + wrap(esc(m[2]), 'key') + esc(m[3]) + highlightValue(m[4]);
    }
    return highlightValue(raw);
  }

  function highlightMarkdownLine(line) {
    var raw = String(line || '');
    var h = raw.match(/^(#{1,6}\s+)(.*)$/);
    if (h) return wrap(esc(h[1] + h[2]), 'heading');
    var b = raw.match(/^(\s*(?:[-*+]|\d+\.)\s+)(.*)$/);
    if (b) return wrap(esc(b[1]), 'bullet') + highlightMdInline(b[2]);
    if (/^\s*&lt;&lt;&lt;/.test(esc(raw)) || /^\s*<<<.*>>>/.test(raw)) return wrap(esc(raw), 'tool');
    return highlightMdInline(raw);
  }

  function highlightJson(text) {
    return esc(text).replace(/("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false)\b|\b(null)\b|-?\b\d+(?:\.\d+)?\b/g, function (m, str, colon, bool, nul) {
      if (str && colon) return wrap(str, 'key') + colon;
      if (str) return wrap(str, 'string');
      if (bool) return wrap(bool, 'bool');
      if (nul) return wrap(nul, 'null');
      return wrap(m, 'number');
    }).replace(/\{\{[^}]+\}\}/g, function (m) {
      return wrap(m, 'placeholder');
    });
  }

  function highlightValue(raw) {
    var text = String(raw || '');
    var cut = findComment(text);
    var head = cut >= 0 ? text.slice(0, cut) : text;
    var tail = cut >= 0 ? text.slice(cut) : '';
    return highlightInline(head) + (tail ? wrap(esc(tail), 'comment') : '');
  }

  function highlightMdInline(raw) {
    var text = esc(raw);
    return text.replace(/(&lt;&lt;&lt;\/?[^&]*?&gt;&gt;&gt;|`[^`]*`|\*\*[^*]+\*\*|\{\{[^}]+\}\})/g, function (m) {
      if (/^`/.test(m)) return wrap(m, 'code');
      if (/^\*\*/.test(m)) return wrap(m, 'bold');
      if (/^\{\{/.test(m)) return wrap(m, 'placeholder');
      return wrap(m, 'tool');
    });
  }

  function highlightInline(raw) {
    return esc(raw).replace(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\{\{[^}]+\}\}|&lt;\/?[A-Za-z][^&]*?&gt;|\btrue\b|\bfalse\b|\bnull\b|-?\b\d+(?:\.\d+)?\b)/g, function (m) {
      if (/^['"]/.test(m)) return wrap(m, 'string');
      if (/^\{\{/.test(m)) return wrap(m, 'placeholder');
      if (/^&lt;/.test(m)) return highlightTag(m);
      if (m === 'true' || m === 'false') return wrap(m, 'bool');
      if (m === 'null') return wrap(m, 'null');
      return wrap(m, 'number');
    });
  }

  function highlightTag(tag) {
    return tag.replace(/(&lt;\/?)([A-Za-z][\w-]*)([^&]*?)(&gt;)/, function (_, open, name, attrs, close) {
      return wrap(open + name, 'tag') + attrs.replace(/([A-Za-z_:][\w:.-]*)(=)/g, function (m, a, eq) {
        return wrap(a, 'attr') + eq;
      }) + wrap(close, 'tag');
    });
  }

  function findComment(text) {
    var quote = '';
    for (var i = 0; i < text.length; i += 1) {
      var ch = text.charAt(i);
      if ((ch === '"' || ch === "'") && text.charAt(i - 1) !== '\\') quote = quote === ch ? '' : (quote || ch);
      if (ch === '#' && !quote) return i;
    }
    return -1;
  }

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function wrap(s, cls) {
    return '<span class="tok-' + cls + '">' + s + '</span>';
  }
})(window.DzmmStudio);
