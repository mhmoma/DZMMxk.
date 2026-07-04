(function (S) {
  S.saveChat = function () {
    return S._kvPut(S.CHAT_STORAGE_KEY, {
      messages: S.state.chat.messages.filter(function (m) { return !m.streaming && !m.hidden; }),
      isGenerating: false
    });
  };

  S.loadChatState = async function () {
    var saved = await S._kvGet(S.CHAT_STORAGE_KEY);
    var chat = Object.assign(S.DEFAULT_CHAT(), saved || {});
    chat.isGenerating = false;
    S.state.chat = chat;
  };

  S.stopChat = function () {
    S.state.chat.aborted = true;
    if (S.abortChatStream) S.abortChatStream();
    var last = S.state.chat.messages[S.state.chat.messages.length - 1];
    if (last && last.role === 'assistant' && last.streaming) {
      last.streaming = false;
      if (last.content.indexOf('===FILE:') >= 0 || last.content.indexOf('<<<TOOL:') >= 0) {
        if (S.wsApplyText) S.wsApplyText(last.content, S._applyCache || {});
      }
      if (last.content.indexOf('[已停止]') < 0) last.content += '\n\n[已停止]';
    }
    S.state.chat.isGenerating = false;
    S.renderChat();
    S.updateChatButtons();
    S.saveChat();
  };

  S.continueChat = function () {
    if (S.state.chat.isGenerating) return;
    S.sendChatMessage('继续');
  };

  function scrollChatIntoView() {
    var panel = document.getElementById('chatPanel');
    if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    var box = document.getElementById('chatMessages');
    if (box) box.scrollTop = box.scrollHeight;
  }

  function formatChatError(err) {
    var msg = err && err.message ? err.message : '生成失败';
    var rejected = msg.indexOf('拒绝生成') >= 0 || msg.indexOf('调整后重试') >= 0;
    if (err && (err.code === 'SENSITIVE_CONTENT_DETECTED' || err.code === 'INVALID_REQUEST' || rejected)) {
      return '平台拒绝生成：请调整作品名称、题材或任务描述，降低敏感/露骨表达后重试。';
    }
    if (err && (err.code === 'RATE_LIMITED' || err.code === 'TIMEOUT' || err.code === 'NETWORK_ERROR')) {
      return '平台暂时繁忙或网络超时，请稍后重试。';
    }
    if (err && (err.code === 'QUOTA_EXHAUSTED' || err.code === 'VIP_REQUIRED')) {
      return '平台额度不足或需要会员权限，请检查账号额度。';
    }
    return msg;
  }

  S.sendChatMessage = async function (text) {
    if (!text || !String(text).trim()) return;
    if (S.state.chat.isGenerating) {
      alert('AI 正在生成，请先停止或等待完成');
      return;
    }

    if (S.flushActiveFile) S.flushActiveFile();

    S.state.chat.messages.push({ role: 'user', content: String(text).trim() });
    S.state.chat.messages.push({ role: 'assistant', content: '', streaming: true });
    S.state.chat.isGenerating = true;
    S.state.chat.aborted = false;
    S._applyCache = {};
    var abortCtrl = new AbortController();
    if (S.setChatAbortCtrl) S.setChatAbortCtrl(abortCtrl);
    S.renderChat();
    S.updateChatButtons();
    scrollChatIntoView();

    var assistantIdx = S.state.chat.messages.length - 1;
    var statusEl = document.getElementById('chatStatus');
    if (statusEl) statusEl.setAttribute('data-state', 'busy');

    try {
      await S.streamChatToAssistant(assistantIdx, abortCtrl.signal);
      if (!S.state.chat.aborted) await S.runAgentLoop(assistantIdx);
    } catch (err) {
      var cur = S.state.chat.messages[assistantIdx];
      if (cur && cur.streaming) {
        if (err.name === 'AbortError' || S.state.chat.aborted) {
          cur.content += '\n\n[已停止]';
        } else {
          console.error('chat failed:', err.code, err.message, err.stack);
          cur.content += '\n\n[错误] ' + formatChatError(err);
        }
        cur.streaming = false;
      }
    } finally {
      var pending = S.state.chat.messages[assistantIdx];
      if (pending && pending.streaming && !S.state.chat.aborted) {
        pending.streaming = false;
      }
      S.state.chat.isGenerating = false;
      if (S.setChatAbortCtrl) S.setChatAbortCtrl(null);
      S.updateChatButtons();
      S.saveChat();
      scrollChatIntoView();
      if (statusEl && !S.state.chat.isGenerating) statusEl.setAttribute('data-state', 'idle');
    }
  };

  S.sendTaskFromTodo = function () {
    if (S.state.chat.isGenerating) {
      alert('AI 正在生成，请先停止或等待完成');
      return;
    }
    var form = S.collectTodoForm();
    if (!form.workName.trim()) {
      alert('请填写作品名称');
      return;
    }
    var md;
    try {
      md = S.buildTodoMarkdown(form);
    } catch (err) {
      console.error('buildTodoMarkdown failed:', err.message, err.stack);
      alert('生成任务清单失败：' + (err.message || '未知错误'));
      return;
    }
    if (!md || !md.trim()) {
      alert('任务清单为空');
      return;
    }
    S.state.todoForm = form;
    S.saveTodoForm(form);
    S.syncTodoFormToProject(form);
    S.setTaskChecklistFromForm(form);
    S.renderFileTree();
    S.state.chat.messages = [];
    S.saveChat();
    S.sendChatMessage(md);
  };

  S.bindTodoSend = function () {
    var btn = document.getElementById('btnTodoSend');
    if (!btn || btn._todoBound) return;
    btn._todoBound = true;
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      S.sendTaskFromTodo();
    });
  };
})(window.DzmmStudio);
