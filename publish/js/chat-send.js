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
      if (last.content.indexOf('===FILE:') >= 0 || /<<<TOOL[:：]/.test(last.content)) {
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
      return '模型接口返回：' + msg;
    }
    if (err && (err.code === 'RATE_LIMITED' || err.code === 'TIMEOUT' || err.code === 'NETWORK_ERROR')) {
      return '平台暂时繁忙或网络超时，请稍后重试。';
    }
    if (err && (err.code === 'QUOTA_EXHAUSTED' || err.code === 'VIP_REQUIRED')) {
      return '平台额度不足或需要会员权限，请检查账号额度。';
    }
    return msg;
  }
  function shouldHideContinue(text) {
    var t = String(text || '').trim();
    if (!/^(继续|下一步|继续下一项|可以|好|好的|行|嗯|同意|继续吧)$/.test(t)) return false;
    if (S.state.taskChecklist && S.state.taskChecklist.length) return true;
    for (var i = S.state.chat.messages.length - 1; i >= 0; i--) {
      var m = S.state.chat.messages[i];
      if (m.hidden) continue;
      return m.role === 'assistant' && /回复[“"]继续[”"]/.test(String(m.content || ''));
    }
    return false;
  }
  function partialContinueText(text) {
    var t = String(text || '').trim();
    if (!/^(继续|继续写|续写|接着写)$/.test(t) || !S.hasPartialDraft || !S.hasPartialDraft()) return '';
    var d = S.consumePartialDraft();
    return '继续刚才被截断的文件 `' + d.file + '`。请只输出 append_file 工具调用，把后续正文追加到该文件；不要重写已存在内容。';
  }
  function directWorkspaceReply(text) {
    if (!/^(查看|列出|显示|看看)?\s*工作区(文件)?$|^工作区文件$|^list files$/i.test(String(text || '').trim())) return '';
    var files = S.listProjectFiles ? S.listProjectFiles() : [];
    if (!files.length) return '工作区为空。';
    return '工作区真实文件：\n' + files.map(function (f) { return '- `' + f + '`（' + ((S.wsRead && S.wsRead(f)) || '').length + ' 字）'; }).join('\n');
  }
  S.sendChatMessage = async function (text) {
    if (!text || !String(text).trim()) return;
    if (S.state.chat.isGenerating) {
      S.uiAlert('AI 正在生成，请先停止或等待完成');
      return;
    }
    if (S.flushActiveFile) S.flushActiveFile();
    var direct = directWorkspaceReply(text);
    if (direct) {
      S.state.chat.messages.push({ role: 'user', content: String(text).trim() });
      S.state.chat.messages.push({ role: 'assistant', content: direct, streaming: false });
      S.renderChat(); S.saveChat();
      return;
    }
    var partialText = partialContinueText(text);
    var hiddenContinue = !partialText && shouldHideContinue(text);
    var nextFile = hiddenContinue && S.getNextPendingTaskFile ? S.getNextPendingTaskFile() : '';
    var taskListText = !partialText && !hiddenContinue && String(text).trim().indexOf('# DZMM 角色卡创作任务清单') === 0;
    if (hiddenContinue && !nextFile && S.state.taskChecklist && S.state.taskChecklist.length) {
      S.state.chat.messages.push({ role: 'user', content: String(text).trim() });
      S.state.chat.messages.push({ role: 'assistant', content: '当前任务清单没有下一个待写文件。需要修改某个文件时，请直接说文件名，例如“修改角色设定_主角.yaml”；如果只剩导出项，请直接使用导出 PNG。', streaming: false });
      S.renderChat(); S.saveChat();
      return;
    }
    if (hiddenContinue && S.beginTaskTurn) S.beginTaskTurn(nextFile);
    if (taskListText && S.beginTaskTurn) {
      nextFile = S.getNextPendingTaskFile ? S.getNextPendingTaskFile() : '';
      S.beginTaskTurn(nextFile);
      S.state.chat.messages.push({ role: 'user', content: String(text).trim() });
      S.state.chat.messages.push({ role: 'user', content: '继续下一项：请按任务清单处理当前待办输出文件' + (nextFile ? ' `' + nextFile + '`' : '') + '，必须使用 write_file 工具块写入工作区。', hidden: true });
    } else {
      var directive = !partialText && !hiddenContinue && S.taskDirectiveFromUser ? S.taskDirectiveFromUser(text) : '';
      if (directive) {
        S.state.chat.messages.push({ role: 'user', content: String(text).trim() });
        S.state.chat.messages.push({ role: 'user', content: directive, hidden: true });
      } else {
        S.state.chat.messages.push({ role: 'user', content: partialText || (hiddenContinue ? '继续下一项：请按任务清单处理下一个输出文件' + (nextFile ? ' `' + nextFile + '`' : '') + '，必须使用 write_file 工具块写入工作区。' : String(text).trim()), hidden: hiddenContinue || !!partialText });
      }
    }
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
      if (S.endTaskTurn) S.endTaskTurn();
      if (statusEl && !S.state.chat.isGenerating) statusEl.setAttribute('data-state', 'idle');
    }
  };
  S.sendTaskFromTodo = function () {
    if (S.state.chat.isGenerating) {
      S.uiAlert('AI 正在生成，请先停止或等待完成');
      return;
    }
    var form = S.collectTodoForm();
    if (!form.workName.trim()) {
      S.uiAlert('请填写作品名称');
      return;
    }
    var md;
    try {
      md = S.buildTodoMarkdown(form);
    } catch (err) {
      console.error('buildTodoMarkdown failed:', err.message, err.stack);
      S.uiAlert('生成任务清单失败：' + (err.message || '未知错误'));
      return;
    }
    if (!md || !md.trim()) {
      S.uiAlert('任务清单为空');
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
