(function (S) {
  function esc(s) {
    var d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  function renderText(role, body) {
    var text = String(body || '');
    if (role !== 'assistant') return esc(text);
    var imgs = [];
    text = text.replace(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g, function (_, alt, url) {
      var key = '@@IMG' + imgs.length + '@@';
      imgs.push('<figure class="chat-generated-image"><img src="' + esc(url) + '" alt="' + esc(alt || 'Im2.0 生成图') + '"></figure>');
      return key;
    });
    var safe = esc(text);
    imgs.forEach(function (html, i) {
      safe = safe.replace('@@IMG' + i + '@@', html);
    });
    return safe;
  }

  S.renderChat = function () {
    var box = document.getElementById('chatMessages');
    if (!box) return;
    var html = '';
    if (!S.state.chat.messages.length) {
      html = '<div class="chat-empty">在这里与 AI 对话。</div>';
    } else {
      S.state.chat.messages.forEach(function (m) {
        if (m.hidden) return;
        var cls = 'chat-bubble ' + m.role + (m.streaming ? ' streaming' : '');
        var body = m.role === 'user' && m.content.indexOf('【工具执行结果】') === 0 ? '[工具结果]' : m.content;
        if (m.role === 'assistant' && body) {
          body = body.replace(/<<<TOOL[:：]\s*[a-z_]+>>>[\s\S]*?<<<END_TOOL>>>/g, function (block) {
            var name = (block.match(/<<<TOOL[:：]\s*([a-z_]+)>>>/) || [])[1] || 'tool';
            return '\n[' + name + ']\n';
          });
          body = body.replace(/===FILE:[^\n=]+===[\s\S]*?(?:===END===|$)/g, function (block) {
            var name = (block.match(/===FILE:([^\n=]+)===/) || [])[1] || '文件';
            return '\n[写入 ' + name.trim() + ']\n';
          });
        }
        html += '<div class="' + cls + '"><div class="chat-role">' + (m.role === 'user' ? '你' : 'AI') + '</div><div class="chat-text">' + renderText(m.role, body || (m.streaming ? '...' : '')) + '</div></div>';
      });
    }
    box.innerHTML = html;
    box.scrollTop = box.scrollHeight;
  };

  S.updateChatButtons = function () {
    var gen = S.state.chat.isGenerating;
    var btnSend = document.getElementById('btnChatSend');
    var btnStop = document.getElementById('btnChatStop');
    var btnGo = document.getElementById('btnChatContinue');
    if (btnSend) btnSend.disabled = gen;
    if (btnStop) btnStop.disabled = !gen;
    if (btnGo) btnGo.disabled = gen;
    var dot = document.getElementById('chatStatus');
    if (dot) dot.setAttribute('data-state', gen ? 'busy' : 'idle');
  };

  S.initChat = function () {
    var input = document.getElementById('chatInput');
    var btnSend = document.getElementById('btnChatSend');
    var btnStop = document.getElementById('btnChatStop');
    var btnGo = document.getElementById('btnChatContinue');
    var btnClear = document.getElementById('btnChatClear');

    if (btnSend && input) {
      btnSend.addEventListener('click', function () {
        var t = input.value.trim();
        if (!t) return;
        input.value = '';
        S.sendChatMessage(t);
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          btnSend.click();
        }
      });
    }
    if (btnStop) btnStop.addEventListener('click', S.stopChat);
    if (btnGo) btnGo.addEventListener('click', S.continueChat);
    if (btnClear) {
      btnClear.addEventListener('click', async function () {
        var ok = await S.uiConfirm('清空对话记录？', '清空对话', { okText: '清空' });
        if (!ok) return;
        S.state.chat.messages = [];
        S.saveChat();
        S.renderChat();
      });
    }
    S.renderChat();
    S.updateChatButtons();
  };
})(window.DzmmStudio);
