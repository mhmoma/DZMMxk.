(function (S) {
  // ========== chat-render.js — Cursor 风格：文档流 + Markdown + 工具卡片 ==========

  var TOOL_BLOCK_RE = /<<<TOOL[:：]\s*([a-z_]+)>>>\s*([\s\S]*?)(<<<END_TOOL>>>|$)/g;
  var FILE_BLOCK_RE = /===FILE:([^\n=]+)===\s*([\s\S]*?)(===END===|$)/g;

  function escHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toolSummary(name, raw) {
    name = String(name || 'tool');
    raw = String(raw || '');
    if (name === 'replace_in_file' || name === 'insert_in_file' || name === 'append_file' || name === 'replace_lines') {
      try {
        var args = JSON.parse(raw.replace(/：/g, ':'));
        if (args.path) {
          if (name === 'replace_lines' && args.start && args.end) {
            return escHtml(args.path) + ' · 行 ' + args.start + '-' + args.end;
          }
          return escHtml(args.path) + ' · 局部编辑';
        }
      } catch (_) { /* fall through */ }
    }
    if (name === 'write_file' || name === 'append_file') {
      var wm = raw.match(/^path\s*[:：]\s*(.+?)\r?\n---\r?\n([\s\S]*)$/);
      if (wm) {
        var lines = String(wm[2] || '').split('\n').length;
        return escHtml(wm[1].trim()) + ' · ' + lines + ' 行';
      }
    }
    if (name === 'read_file') return escHtml(raw.trim() || '读取文件');
    if (name === 'search_files') return escHtml(raw.trim() || '搜索');
    if (name === 'list_files') return '列出工作区文件';
    if (name === 'list_projects') return '列出作品目录';
    if (name === 'scaffold_character_project') return '创建作品脚手架';
    if (name === 'build_card') return '打包角色卡';
    if (name === 'create_and_build_character_card') return '创建并打包';
    if (name === 'write_file' || name === 'delete_file') {
      try {
        var wargs = JSON.parse(raw.replace(/：/g, ':'));
        if (wargs.file_path) return escHtml(wargs.file_path);
      } catch (_) { /* fall through */ }
    }
    if (name === 'Im2.0') return '生成图片';
    var one = raw.split('\n')[0].trim();
    return escHtml(one.slice(0, 72) || name);
  }

  function truncateCode(text, max) {
    text = String(text || '');
    max = max || 2400;
    if (text.length <= max) return { text: text, truncated: false };
    return { text: text.slice(0, max) + '\n…（已截断，共 ' + text.length + ' 字；完整内容在工具返回中）', truncated: true };
  }

  S.splitChatBlocks = function (text) {
    text = String(text || '');
    var markers = [];
    var m;

    TOOL_BLOCK_RE.lastIndex = 0;
    while ((m = TOOL_BLOCK_RE.exec(text)) !== null) {
      markers.push({
        start: m.index,
        end: m.index + m[0].length,
        type: 'tool',
        name: m[1],
        raw: m[2],
        complete: m[0].indexOf('<<<END_TOOL>>>') >= 0
      });
    }

    FILE_BLOCK_RE.lastIndex = 0;
    while ((m = FILE_BLOCK_RE.exec(text)) !== null) {
      markers.push({
        start: m.index,
        end: m.index + m[0].length,
        type: 'file',
        path: m[1].trim(),
        content: m[2],
        complete: m[0].indexOf('===END===') >= 0
      });
    }

    markers.sort(function (a, b) { return a.start - b.start; });

    var blocks = [];
    var last = 0;
    markers.forEach(function (mk) {
      if (mk.start < last) return;
      if (mk.start > last) {
        var chunk = text.slice(last, mk.start);
        if (chunk.trim()) blocks.push({ type: 'md', text: chunk });
      }
      if (mk.type === 'tool') {
        blocks.push({
          type: 'tool',
          name: mk.name,
          raw: mk.raw,
          complete: mk.complete
        });
      } else {
        blocks.push({
          type: 'file',
          path: mk.path,
          content: mk.content,
          complete: mk.complete
        });
      }
      last = mk.end;
    });
    if (last < text.length) {
      var tail = text.slice(last);
      if (tail.trim()) blocks.push({ type: 'md', text: tail });
    }
    if (!blocks.length && text.trim()) blocks.push({ type: 'md', text: text });
    return blocks;
  };

  function renderInline(md) {
    var s = escHtml(md);
    s = s.replace(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g, function (_, alt, url) {
      return '<figure class="chat-generated-image"><img src="' + escHtml(url) + '" alt="' + escHtml(alt || '生成图') + '"></figure>';
    });
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, function (_, label, url) {
      return '<a class="chat-md-link" href="' + escHtml(url) + '" target="_blank" rel="noopener noreferrer">' + escHtml(label) + '</a>';
    });
    s = s.replace(/`([^`\n]+)`/g, '<code class="chat-md-inline-code">$1</code>');
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong class="chat-md-strong">$1</strong>');
    s = s.replace(/__([^_\n]+)__/g, '<strong class="chat-md-strong">$1</strong>');
    s = s.replace(/\*([^*\n]+)\*/g, '<em class="chat-md-em">$1</em>');
    return s;
  }

  function renderListItem(text) {
    var raw = String(text || '');
    var status = raw.match(/^([✓✔☑✗✘⚠])\s*(.*)$/);
    if (status) {
      var icon = status[1];
      var rest = status[2];
      var cls = /[✓✔☑]/.test(icon) ? 'chat-li-ok' : /[✗✘]/.test(icon) ? 'chat-li-err' : 'chat-li-warn';
      return '<li class="chat-li-status ' + cls + '">' +
        '<span class="chat-li-icon" aria-hidden="true">' + icon + '</span>' +
        '<span class="chat-li-text">' + renderInline(rest) + '</span></li>';
    }
    return '<li>' + renderInline(raw) + '</li>';
  }

  function isExecSectionTitle(title) {
    return /执行过程|工具调用|操作记录/.test(String(title || ''));
  }

  function isCalloutParagraph(text) {
    return /^\*\*结果\*\*/.test(text) || /^⚠/.test(text);
  }

  function calloutClass(text) {
    if (/^\*\*结果\*\*/.test(text)) return 'chat-md-callout-result';
    if (/^⚠/.test(text)) return 'chat-md-callout-warn';
    return 'chat-md-callout';
  }

  function renderMarkdownText(text) {
    var lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    var html = [];
    var para = [];
    var listType = '';
    var listItems = [];

    function flushPara() {
      if (!para.length) return;
      var joined = para.join(' ');
      if (isCalloutParagraph(joined)) {
        html.push('<div class="chat-md-callout ' + calloutClass(joined) + '"><p>' + renderInline(joined) + '</p></div>');
      } else {
        html.push('<p>' + renderInline(joined) + '</p>');
      }
      para = [];
    }

    function flushList() {
      if (!listItems.length) return;
      var tag = listType === 'ol' ? 'ol' : 'ul';
      var listClass = listExecSection ? 'chat-md-list chat-md-exec-list' : 'chat-md-list';
      html.push('<' + tag + ' class="' + listClass + '">' + listItems.map(function (it) {
        return renderListItem(it);
      }).join('') + '</' + tag + '>');
      listItems = [];
      listType = '';
      listExecSection = false;
    }

    var listExecSection = false;

    lines.forEach(function (line) {
      var trimmed = line.trim();
      if (!trimmed) {
        flushPara();
        flushList();
        return;
      }
      var h = trimmed.match(/^(#{1,3})\s+(.+)$/);
      if (h) {
        flushPara();
        flushList();
        var level = h[1].length;
        var title = h[2];
        var extra = isExecSectionTitle(title) ? ' chat-md-exec-title' : '';
        if (isExecSectionTitle(title)) listExecSection = true;
        html.push('<h' + level + ' class="chat-md-h' + level + extra + '">' + renderInline(title) + '</h' + level + '>');
        return;
      }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        flushPara();
        flushList();
        html.push('<hr class="chat-md-hr">');
        return;
      }
      if (/^>\s?/.test(trimmed)) {
        flushPara();
        flushList();
        html.push('<blockquote class="chat-md-quote">' + renderInline(trimmed.replace(/^>\s?/, '')) + '</blockquote>');
        return;
      }
      var ul = trimmed.match(/^[-*+]\s+(.+)$/);
      if (ul) {
        flushPara();
        if (listType && listType !== 'ul') flushList();
        listType = 'ul';
        listItems.push(ul[1]);
        return;
      }
      var ol = trimmed.match(/^\d+\.\s+(.+)$/);
      if (ol) {
        flushPara();
        if (listType && listType !== 'ol') flushList();
        listType = 'ol';
        listItems.push(ol[1]);
        return;
      }
      flushList();
      para.push(trimmed);
    });

    flushPara();
    flushList();
    return html.join('');
  }

  S.renderChatMarkdown = function (text) {
    text = String(text || '');
    var out = [];
    var re = /```([a-zA-Z0-9_+-]*)\s*\n([\s\S]*?)(```|$)/g;
    var last = 0;
    var m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) {
        out.push(renderMarkdownText(text.slice(last, m.index)));
      }
      var lang = (m[1] || 'text').toLowerCase();
      var body = m[2].replace(/\n$/, '');
      var partial = m[0].slice(-3) !== '```';
      out.push(
        '<div class="chat-code-wrap' + (partial ? ' is-partial' : '') + '">' +
          '<div class="chat-code-head"><span class="chat-code-lang">' + escHtml(lang) + '</span></div>' +
          '<pre class="chat-code"><code class="language-' + escHtml(lang) + '">' + escHtml(body) + '</code></pre>' +
        '</div>'
      );
      last = m.index + m[0].length;
    }
    if (last < text.length) out.push(renderMarkdownText(text.slice(last)));
    return '<div class="chat-md">' + out.join('') + '</div>';
  };

  function renderToolCard(block) {
    var name = escHtml(block.name || 'tool');
    var summary = toolSummary(block.name, block.raw);
    var body = String(block.raw || '');
    var wm = body.match(/^path\s*[:：]\s*(.+?)\r?\n---\r?\n([\s\S]*)$/);
    var preview = wm ? wm[2] : body;
    var cut = truncateCode(preview, 12000);
    var status = block.complete ? 'done' : 'running';
    return (
      '<div class="chat-tool-card" data-status="' + status + '">' +
        '<button type="button" class="chat-tool-head" aria-expanded="false">' +
          '<span class="chat-tool-icon" aria-hidden="true">⚙</span>' +
          '<span class="chat-tool-name">' + name + '</span>' +
          '<span class="chat-tool-summary">' + summary + '</span>' +
          '<span class="chat-tool-state">' + (block.complete ? '完成' : '执行中') + '</span>' +
          '<span class="chat-tool-chevron" aria-hidden="true">›</span>' +
        '</button>' +
        '<div class="chat-tool-body" hidden>' +
          '<pre class="chat-code"><code>' + escHtml(cut.text) + '</code></pre>' +
        '</div>' +
      '</div>'
    );
  }

  function renderFileCard(block) {
    var path = escHtml(block.path || '文件');
    var content = String(block.content || '');
    var cut = truncateCode(content, 3200);
    var status = block.complete ? 'done' : 'running';
    var lines = content ? content.split('\n').length : 0;
    return (
      '<div class="chat-file-card" data-status="' + status + '">' +
        '<button type="button" class="chat-file-head" aria-expanded="false">' +
          '<span class="chat-file-icon" aria-hidden="true">📄</span>' +
          '<span class="chat-file-name">' + path + '</span>' +
          '<span class="chat-file-meta">' + lines + ' 行</span>' +
          '<span class="chat-file-state">' + (block.complete ? '已写入' : '写入中') + '</span>' +
          '<span class="chat-tool-chevron" aria-hidden="true">›</span>' +
        '</button>' +
        '<div class="chat-file-body" hidden>' +
          '<pre class="chat-code"><code>' + escHtml(cut.text) + '</code></pre>' +
        '</div>' +
      '</div>'
    );
  }

  S.renderChatMessageBody = function (role, content, streaming) {
    content = String(content || '');
    if (role === 'assistant' && streaming) {
      if (content.indexOf('### 执行过程') >= 0 || content.indexOf('<<<TOOL:') >= 0) {
        var blocks = S.splitChatBlocks(content);
        if (blocks.length === 1 && blocks[0].type === 'md') {
          return S.renderChatMarkdown(blocks[0].text) +
            '<div class="chat-thinking"><span class="chat-thinking-label">执行中</span><span class="chat-thinking-dots" aria-hidden="true"><i></i><i></i><i></i></span></div>';
        }
        return blocks.map(function (b) {
          if (b.type === 'tool') return renderToolCard(b);
          if (b.type === 'file') return renderFileCard(b);
          return S.renderChatMarkdown(b.text);
        }).join('') +
          '<div class="chat-thinking"><span class="chat-thinking-label">执行中</span><span class="chat-thinking-dots" aria-hidden="true"><i></i><i></i><i></i></span></div>';
      }
      var stripped = S.stripToolOutput ? S.stripToolOutput(content) : content;
      if (!stripped.trim()) {
        var phase = content.indexOf('### 执行过程') >= 0 ? '正在总结' : '正在思考';
        return (content.indexOf('### 执行过程') >= 0 ? S.renderChatMarkdown(content) : '') +
          '<div class="chat-thinking"><span class="chat-thinking-label">' + phase + '</span><span class="chat-thinking-dots" aria-hidden="true"><i></i><i></i><i></i></span></div>';
      }
    }
    if (role === 'user' && content.indexOf('【工具执行结果】') === 0) {
      return '<div class="chat-system-note">工具已执行（详情见上方卡片或工具日志）</div>';
    }
    if (role === 'user') {
      return S.renderChatMarkdown(content);
    }
    var blocks = S.splitChatBlocks(content);
    if (blocks.length === 1 && blocks[0].type === 'md') {
      return S.renderChatMarkdown(blocks[0].text);
    }
    return blocks.map(function (b) {
      if (b.type === 'tool') return renderToolCard(b);
      if (b.type === 'file') return renderFileCard(b);
      return S.renderChatMarkdown(b.text);
    }).join('');
  };

  S.renderChat = function () {
    var box = document.getElementById('chatMessages');
    if (!box) return;
    var tk = S.ASSISTANT_NAME || 'TK';
    var html = '';
    if (!S.state.chat.messages.length) {
      html = '<div class="chat-empty">在这里与 ' + escHtml(tk) + ' 对话，描述你想改的文件或设定。</div>';
    } else {
      S.state.chat.messages.forEach(function (m, idx) {
        if (m.hidden) return;
        var role = m.role === 'user' ? 'user' : 'assistant';
        var notice = !!m.notice;
        var label = role === 'user' ? '你' : (notice ? '提示' : tk);
        var streaming = !!m.streaming;
        var body = m.content || (streaming ? '' : '');
        html +=
          '<article class="chat-turn ' + role + (streaming ? ' streaming' : '') + (notice ? ' notice' : '') + '" data-idx="' + idx + '">' +
            '<header class="chat-turn-head"><span class="chat-turn-label">' + escHtml(label) + '</span></header>' +
            '<div class="chat-turn-body">' + S.renderChatMessageBody(role, body, streaming) + '</div>' +
          '</article>';
      });
    }
    box.innerHTML = html;
    box.scrollTop = box.scrollHeight;
  };

  S.initChatRender = function () {
    var box = document.getElementById('chatMessages');
    if (!box || box._chatRenderBound) return;
    box._chatRenderBound = true;
    box.addEventListener('click', function (e) {
      var head = e.target.closest('.chat-tool-head, .chat-file-head');
      if (!head || !box.contains(head)) return;
      var expanded = head.getAttribute('aria-expanded') === 'true';
      head.setAttribute('aria-expanded', expanded ? 'false' : 'true');
      var body = head.nextElementSibling;
      if (body) body.hidden = expanded;
      head.parentElement.classList.toggle('is-open', !expanded);
    });
  };
})(window.DzmmStudio);
