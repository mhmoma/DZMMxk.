(function (S) {
  // ========== chat-agent-loop.js ==========
  var abortCtrl = null;
    S.AGENT_MAX_ROUNDS = 12;
    S._taskRetryUsed = false;

    function finishAssistantTurn(idx, cache) {
      var msg = S.state.chat.messages[idx];
      if (!msg || !msg.streaming) return;
      msg.streaming = false;
      S.renderChat();
    }
    function onStreamChunk(assistantIdx, cache) {
      if (S.state.chat.aborted) return;
      // 流式阶段不落盘，避免绕过质量校验写入残缺文件；正式写入由 agent 工具循环完成
      S.renderChat();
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
            skipped++;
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
      var model = S.getChatModel();
      if (!api.baseUrl || !api.apiKey || !model) {
        throw { message: '请先在设置中配置 API 地址、密钥和模型' };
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
            var cleanNoTool = (S.stripToolOutput ? S.stripToolOutput(msg.content) : S.stripToolBlocks(msg.content)).replace(/^✓ 工具已执行.*$/gm, '').trim();
            if (!S._taskRetryUsed && S.buildTaskToolRetryPrompt) {
              S._taskRetryUsed = true;
              if (S.logToolEvent) S.logToolEvent({ tool: 'retry_prompt', status: 'info', message: 'AI 未调用工具，注入强制重试提示' });
              S.state.chat.messages.push({ role: 'user', content: S.buildTaskToolRetryPrompt(), hidden: true });
              S.state.chat.messages.push({ role: 'assistant', content: '', streaming: true });
              assistantIdx = S.state.chat.messages.length - 1;
              S.renderChat();
              scrollChat();
              await S.streamChatToAssistant(assistantIdx, abortCtrl ? abortCtrl.signal : null);
              round++;
              continue;
            }
            msg.content = cleanNoTool
              ? cleanNoTool.slice(0, 200) + '\n\n本轮没有成功写入工作区。请回复「继续」重试，或点名要修改的文件。'
              : '本轮没有成功写入工作区。请回复「继续」重试，或点名要修改的文件。';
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
          if (limited.skipped) visible += '\n\n已进入单步模式，跳过后续 ' + limited.skipped + ' 个工具调用（含错误目标文件）。';
        } else if (failures > 0) {
          var failLines = results.filter(function (r) {
            return S.isMutatingTool && S.isMutatingTool(r.name);
          }).map(function (r) { return String(r.result || ''); }).filter(Boolean);
          visible = (visible || '工具调用未完成') + '\n\n⚠ 文件操作失败：\n' + failLines.join('\n');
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
          if (S.syncTaskChecklist) S.syncTaskChecklist();
          if (S.renderTaskChecklist) S.renderTaskChecklist();
          S.renderChat();
          break;
        }
        if (writes > 0 && S.syncTaskChecklist) S.syncTaskChecklist();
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

  // ========== chat-send.js ==========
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
          if (S.wsApplyText) S.wsApplyText(last.content, S._applyCache || {}, { allowPartial: true });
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
      if (err && (err.code === 'INVALID_REQUEST' || rejected)) {
        return '模型接口返回：' + msg;
      }
      if (err && (err.code === 'RATE_LIMITED' || err.code === 'TIMEOUT' || err.code === 'NETWORK_ERROR')) {
        return 'API 暂时繁忙或网络超时，请稍后重试。';
      }
      if (err && (err.code === 'QUOTA_EXHAUSTED' || err.code === 'VIP_REQUIRED')) {
        return 'API 额度不足或权限不够，请检查账号配置。';
      }
      return msg;
    }
    function partialContinueText(text) {
      var t = String(text || '').trim();
      if (!/^(继续|继续写|续写|接着写)$/.test(t) || !S.hasPartialDraft || !S.hasPartialDraft()) return '';
      var d = S.consumePartialDraft();
      return '继续刚才被截断的文件 `' + d.file + '`。请只输出 append_file 工具调用，把后续正文追加到该文件；不要重写已存在内容。';
    }
    function pushVisiblePair(userText, reply) {
      S.state.chat.messages.push({ role: 'user', content: String(userText).trim() });
      S.state.chat.messages.push({ role: 'assistant', content: reply, streaming: false });
      S.renderChat(); S.saveChat();
    }
  
    S.sendChatMessage = async function (text) {
      if (!text || !String(text).trim()) return;
      if (S.state.chat.isGenerating) {
        S.uiAlert('AI 正在生成，请先停止或等待完成');
        return;
      }
      if (S.flushActiveFile) S.flushActiveFile();
      var partialText = partialContinueText(text);
      var intent = partialText ? { kind: 'partial', hidden: partialText } : (S.resolveTaskIntent ? S.resolveTaskIntent(text) : { kind: 'none' });
      if (intent.kind === 'direct') {
        pushVisiblePair(text, intent.reply);
        return;
      }
      if (intent.kind === 'start_task' || intent.kind === 'continue_task' || intent.kind === 'modify_file' || intent.kind === 'partial') {
        S.state.chat.messages.push({ role: 'user', content: String(text).trim() });
        S.state.chat.messages.push({ role: 'user', content: intent.hidden, hidden: true });
      } else {
        S.state.chat.messages.push({ role: 'user', content: String(text).trim() });
      }
      S.state.chat.messages.push({ role: 'assistant', content: '', streaming: true });
      S.state.chat.isGenerating = true;
      S.state.chat.aborted = false;
      S._applyCache = {};
      S._taskRetryUsed = false;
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

  // ========== chat-ui.js ==========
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

  // ========== tool-log.js ==========
  S.TOOL_LOG_LIMIT = 80;
  
    function esc(s) {
      return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
    }
  
    S.logToolEvent = function (event) {
      if (!S.state.toolLog) S.state.toolLog = [];
      var item = Object.assign({
        ts: new Date().toLocaleTimeString(),
        tool: '',
        status: 'info',
        file: '',
        message: ''
      }, event || {});
      S.state.toolLog.unshift(item);
      S.state.toolLog = S.state.toolLog.slice(0, S.TOOL_LOG_LIMIT);
      if (S.renderToolLog) S.renderToolLog();
    };
  
    S.renderToolLog = function () {
      var box = document.getElementById('toolLogPanel');
      if (!box) return;
      var list = S.state.toolLog || [];
      if (!list.length) {
        box.innerHTML = '<p class="tool-log-empty">暂无工具执行记录</p>';
        return;
      }
      box.innerHTML = list.map(function (it) {
        return '<div class="tool-log-item ' + esc(it.status) + '">' +
          '<span class="tool-log-time">' + esc(it.ts) + '</span>' +
          '<strong>' + esc(it.tool || 'tool') + '</strong>' +
          (it.file ? '<code>' + esc(it.file) + '</code>' : '') +
          '<p>' + esc(it.message) + '</p>' +
        '</div>';
      }).join('');
    };
  
    S.initToolLog = function () {
      var btn = document.getElementById('btnToolLog');
      var box = document.getElementById('toolLogPanel');
      if (btn && box) {
        btn.addEventListener('click', function () {
          box.hidden = !box.hidden;
          if (!box.hidden) S.renderToolLog();
        });
      }
    };
})(window.DzmmStudio);
