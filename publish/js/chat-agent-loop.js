(function (S) {
  var abortCtrl = null;
  S.AGENT_MAX_ROUNDS = 8;

  function applyWorkspace(text, cache) {
    if (S.wsApplyText) S.wsApplyText(text, cache);
    S.renderChat();
  }

  function finishAssistantTurn(idx, cache) {
    var msg = S.state.chat.messages[idx];
    if (!msg || !msg.streaming) return;
    msg.streaming = false;
    applyWorkspace(msg.content, cache || {});
  }

  function onStreamChunk(assistantIdx, cache) {
    if (S.state.chat.aborted) return;
    var text = S.state.chat.messages[assistantIdx].content;
    applyWorkspace(text, cache || {});
  }

  function hasTaskChecklist() {
    return S.state.chat.messages.some(function (m) {
      return m.role === 'user' && String(m.content || '').indexOf('# DZMM 角色卡创作任务清单') === 0;
    });
  }

  S.streamChatToAssistant = async function (assistantIdx, signal) {
    var api = S.state.api;
    var msgs = S.buildApiMessages();
    var cache = S._applyCache || (S._applyCache = {});

    if (api.mode === 'openai') {
      var model = S.getChatModel();
      if (!api.baseUrl || !api.apiKey || !model) {
        throw { message: '请先在设置中配置 OpenAI 兼容 API 地址、密钥和模型' };
      }
      await S.streamOpenAiChat(api.baseUrl, api.apiKey, {
        model: model,
        messages: msgs,
        max_tokens: api.maxTokens || 4000
      }, function (chunk, done) {
        if (S.state.chat.aborted) return;
        if (chunk) S.state.chat.messages[assistantIdx].content += chunk;
        onStreamChunk(assistantIdx, cache);
        if (done && !S.state.chat.aborted) finishAssistantTurn(assistantIdx, cache);
      }, signal);
      return;
    }

    await S.streamDzmmChat(api, msgs, function (chunk, done) {
      if (S.state.chat.aborted) return;
      if (chunk) S.state.chat.messages[assistantIdx].content += chunk;
      onStreamChunk(assistantIdx, cache);
      if (done && !S.state.chat.aborted) finishAssistantTurn(assistantIdx, cache);
    }, signal);
  };

  S.runAgentLoop = async function (startIdx) {
    var assistantIdx = startIdx;
    var round = 0;

    while (round < S.AGENT_MAX_ROUNDS && !S.state.chat.aborted) {
      var msg = S.state.chat.messages[assistantIdx];
      if (!msg) break;

      var pending = S.state.chat.messages[assistantIdx];
      if (pending && pending.streaming) finishAssistantTurn(assistantIdx, S._applyCache);

      var calls = S.parseToolCalls(msg.content);
      if (!calls.length) {
        if (round === 0 && hasTaskChecklist()) {
          S.state.chat.messages.push({
            role: 'user',
            content: '提醒：如果本轮需要创建或更新工作区文件，请使用 write_file 工具块；普通聊天文字不会写入工作区。',
            hidden: true
          });
          S.state.chat.messages.push({ role: 'assistant', content: '', streaming: true });
          assistantIdx = S.state.chat.messages.length - 1;
          S.renderChat();
          scrollChat();
          await S.streamChatToAssistant(assistantIdx, abortCtrl ? abortCtrl.signal : null);
          round++;
          continue;
        }
        break;
      }

      var results = [];
      var writes = 0;
      calls.forEach(function (call) {
        if (call.name === 'write_file' || call.name === 'replace_in_file' || call.name === 'insert_in_file' || call.name === 'append_file') writes++;
        results.push({ name: call.name, result: S.executeTool(call) });
      });

      var visible = S.stripToolBlocks(msg.content);
      if (writes > 0) {
        visible += (visible ? '\n\n' : '') + '✓ 工具已写入 ' + writes + ' 个文件';
      } else if (!visible) {
        visible = '（正在调用工具…）';
      }
      msg.content = visible;

      S.state.chat.messages.push({
        role: 'user',
        content: '【工具执行结果】\n' + S.formatToolResults(results) +
          '\n\n如需继续创建或更新文件，请继续使用 write_file 工具块。',
        hidden: true
      });

      S.state.chat.messages.push({ role: 'assistant', content: '', streaming: true });
      assistantIdx = S.state.chat.messages.length - 1;
      S.renderChat();
      scrollChat();

      await S.streamChatToAssistant(assistantIdx, abortCtrl ? abortCtrl.signal : null);
      round++;
    }

    var last = S.state.chat.messages[assistantIdx];
    if (last && last.streaming) finishAssistantTurn(assistantIdx, S._applyCache);
    if (last && last.content) {
      var cleaned = S.stripToolBlocks(last.content);
      if (cleaned !== last.content) last.content = cleaned || '（已完成工具调用）';
    }
  };

  S.abortChatStream = function () {
    if (abortCtrl) abortCtrl.abort();
  };

  function scrollChat() {
    var box = document.getElementById('chatMessages');
    if (box) box.scrollTop = box.scrollHeight;
  }

  S.getChatAbortSignal = function () {
    return abortCtrl ? abortCtrl.signal : null;
  };

  S.setChatAbortCtrl = function (ctrl) {
    abortCtrl = ctrl;
  };
})(window.DzmmStudio);
