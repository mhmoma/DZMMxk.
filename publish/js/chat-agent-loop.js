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

  function limitTaskCalls(calls) {
    var out = [];
    var stopped = false;
    var skipped = 0;
    var expected = S.currentTaskFile ? S.currentTaskFile() : '';
    calls.forEach(function (call) {
      if (stopped) {
        skipped++;
        return;
      }
      if (expected && S.isMutatingTool && S.isMutatingTool(call.name)) {
        var args = S.parseToolArgs ? S.parseToolArgs(call.name, call.raw) : {};
        var path = S.normWsPath ? S.normWsPath(args.path || '') : String(args.path || '').trim();
        if (path && path !== expected) {
          out.push(call);
          stopped = true;
          return;
        }
      }
      out.push(call);
      if (S.isMutatingTool ? S.isMutatingTool(call.name) : call.name === 'write_file') stopped = true;
    });
    return { calls: out, skipped: skipped };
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
      var taskMode = S.isTaskTurn ? S.isTaskTurn() : false;
      var calls = S.collectToolCalls ? S.collectToolCalls(msg.content) : S.parseToolCalls(msg.content);
      if (!calls.length) {
        if (taskMode) {
          var clean = (S.stripToolOutput ? S.stripToolOutput(msg.content) : S.stripToolBlocks(msg.content)).replace(/^✓ 工具已执行.*$/gm, '').trim();
          var auto = S.autoWriteNextTaskFile ? S.autoWriteNextTaskFile() : { ok: false };
          if (S.logToolEvent) S.logToolEvent({ tool: 'auto_write', status: auto.ok ? 'ok' : 'error', file: auto.file || '', message: auto.ok ? 'AI 未调用工具，系统自动写入任务文件' : '自动兜底写入失败' });
          msg.content = auto.ok
            ? (S.state.taskExpectedForced ? '已完成指定文件修改。' : '已完成当前文件。请检查，回复“继续”后我再处理下一项。')
            : (clean ? clean.slice(0, 160) + '\n\n本轮没有成功写入工作区。' : '本轮没有成功写入工作区，请重新发送“继续”或点名文件修改。');
          S.renderChat();
          break;
        }
        if (round < 2 && S.needsToolJsonRepair && S.needsToolJsonRepair(msg.content)) {
          if (S.hideBadToolReply && S.hideBadToolReply(msg.content)) msg.hidden = true;
          S.state.chat.messages.push({ role: 'user', content: S.toolRepairPrompt ? S.toolRepairPrompt(msg.content) : '【工具协议错误】JSON 未闭合或格式错误。读取/搜索可用 JSON；如果要创建完整文件，请改用 write_file 工具块：<<<TOOL:write_file>>>\\npath: 文件名\\n---\\n完整内容\\n<<<END_TOOL>>>。不要把长正文塞进 JSON content。', hidden: true });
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

      var limited = taskMode ? limitTaskCalls(calls) : { calls: calls, skipped: 0 };
      calls = limited.calls;
      var results = [];
      var writes = 0;
      var failures = 0;
      var partials = 0;
      var draws = 0;
      for (var ci = 0; ci < calls.length; ci++) {
        var call = calls[ci];
        var result = await Promise.resolve(S.executeTool(call));
        var mut = S.isMutatingTool ? S.isMutatingTool(call.name) : call.name === 'write_file';
        if (call.name === 'Im2.0') draws++;
        var ok = !mut || (S.isToolResultSuccess ? S.isToolResultSuccess(result) : /^已/.test(String(result)));
        if (mut && ok) writes++;
        if (mut && !ok) failures++;
        if (mut && ok && call.partial) {
          partials++;
          if (S.markPartialDraft) S.markPartialDraft((S.parseToolArgs(call.name, call.raw) || {}).path);
        }
        if (S.logToolEvent && mut) S.logToolEvent({
          tool: call.name, status: ok ? (call.partial ? 'partial' : 'ok') : 'error',
          file: (S.parseToolArgs(call.name, call.raw) || {}).path || '', message: result
        });
        results.push({ name: call.name, result: result });
      }
      var visible = S.stripToolOutput ? S.stripToolOutput(msg.content) : S.stripToolBlocks(msg.content);
      if (writes > 0) {
        visible += (visible ? '\n\n' : '') + '✓ 工具已执行 ' + writes + ' 个文件操作';
        if (partials) visible += '\n\n⚠ 工具块被截断，已保存当前已生成内容。';
        if (limited.skipped) visible += '\n\n已进入单步模式，跳过后续 ' + limited.skipped + ' 个工具调用。';
      } else if (failures > 0) {
        msg.hidden = true;
      } else if (!visible) {
        visible = '（正在调用工具…）';
      }
      msg.content = visible;
      if (draws > 0) {
        msg.content = (visible && visible !== '（正在调用工具…）' ? visible + '\n\n' : '') + results.filter(function (r) { return r.name === 'Im2.0'; }).map(function (r) { return String(r.result || ''); }).join('\n\n');
        S.renderChat(); break;
      }
      var nextHint = '如果任务未完成，请继续输出下一轮 JSON 工具调用；如果已完成，请用普通中文总结。';
      if (failures > 0) {
        nextHint = '刚才的文件操作失败了。请根据错误原因重试；创建完整文件优先使用 write_file 工具块，并提供完整正文。';
        if (taskMode && S.currentTaskFile && S.currentTaskFile()) {
          nextHint += ' 当前任务锁定文件：`' + S.currentTaskFile() + '`；本轮只能写入这个文件，不要写其他文件。';
        }
      } else if (taskMode && writes > 0) {
        nextHint = S.state.taskExpectedForced
          ? '用户指定文件已修改。不要推进任务清单下一项；请简短说明已完成指定修改。'
          : '单步模式：本轮已完成一个文件操作。等待用户回复“继续”后再进行下一项。';
      }
      S.state.chat.messages.push({
        role: 'user',
        content: '【工具执行结果】\n' + S.formatToolResults(results) + '\n\n' + nextHint,
        hidden: true
      });
      if (taskMode && writes > 0) {
        msg.content = S.state.taskExpectedForced
          ? '已完成指定文件修改。'
          : '已完成当前文件。请检查，回复“继续”后我再处理下一项。';
        if (partials) msg.content += '\n\n文件较长，已先保存当前生成内容。';
        S.renderChat();
        break;
      }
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
      var cleaned = S.stripToolOutput ? S.stripToolOutput(last.content) : S.stripToolBlocks(last.content);
      if (cleaned !== last.content) last.content = cleaned || '（已完成工具调用）';
      if (S.capturePendingEditAction) S.capturePendingEditAction(last.content);
    }
  };

  S.abortChatStream = function () { if (abortCtrl) abortCtrl.abort(); };
  function scrollChat() {
    var box = document.getElementById('chatMessages');
    if (box) box.scrollTop = box.scrollHeight;
  }
  S.getChatAbortSignal = function () { return abortCtrl ? abortCtrl.signal : null; };
  S.setChatAbortCtrl = function (ctrl) { abortCtrl = ctrl; };
})(window.DzmmStudio);
