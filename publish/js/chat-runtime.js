(function (S) {
  var abortCtrl = null;
  var API_RETRY_MAX = 3;
  var API_RETRY_DELAYS = [1200, 3000, 6000];

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function normalizeApiError(err) {
    if (!err) return { code: 'UNKNOWN', message: '生成失败', retryable: false };
    if (err.name === 'AbortError' || (err.code === 'ABORT')) {
      return { name: 'AbortError', code: 'ABORT', message: err.message || '已停止', retryable: false };
    }
    if (err.code) {
      return {
        code: err.code,
        message: err.message || String(err.code),
        retryable: err.retryable !== false && isRetryableApiError(err)
      };
    }
    var msg = err.message || String(err);
    return {
      code: /timeout|超时/i.test(msg) ? 'TIMEOUT' : (/429|rate/i.test(msg) ? 'RATE_LIMITED' : 'NETWORK_ERROR'),
      message: msg,
      retryable: isRetryableApiError({ message: msg })
    };
  }

  function isRetryableApiError(err) {
    if (!err) return false;
    if (err.retryable === true) return true;
    if (err.retryable === false) return false;
    var code = err.code || '';
    if (code === 'RATE_LIMITED' || code === 'TIMEOUT' || code === 'NETWORK_ERROR') return true;
    var msg = String(err.message || '');
    return /timeout|超时|network|fetch|failed|ECONNRESET|429|502|503|504|繁忙/i.test(msg);
  }

  function finishAssistantTurn(idx) {
    var msg = S.state.chat.messages[idx];
    if (!msg || !msg.streaming) return;
    msg.streaming = false;
    S.renderChat();
  }

  function scrollChat() {
    var box = document.getElementById('chatMessages');
    if (box) box.scrollTop = box.scrollHeight;
  }

  function parseFnArgs(raw) {
    if (!raw) return {};
    if (typeof raw === 'object') return raw;
    try { return JSON.parse(String(raw)); } catch (_) {
      return { _parseError: String(raw).slice(0, 120) };
    }
  }

  function activityLine(name, args, result) {
    var s = String(result || '').trim();
    var head = S.summarizeAgentToolResult
      ? S.summarizeAgentToolResult(name, args, s)
      : s.split('\n')[0];
    if (!S.summarizeAgentToolResult && head.length > 96) head = head.slice(0, 96) + '…';
    var ok = S.isAgentToolSuccess ? S.isAgentToolSuccess(result) : !/^错误/.test(s);
    return (ok ? '✓ ' : '✗ ') + (S.describeAgentToolCall ? S.describeAgentToolCall(name, args) : name) +
      (head ? ' — ' + head : '');
  }

  S.buildAgentActivityLine = activityLine;
  S.composeAgentVisible = composeVisible;
  S.finalizeAgentVisible = finalizeVisible;

  async function afterMutatingOk(name, args, result) {
    if (!S.isAgentMutatingTool || !S.isAgentMutatingTool(name)) return;
    if (!S.isAgentToolSuccess || !S.isAgentToolSuccess(result)) return;
    if (S.syncTaskChecklist) S.syncTaskChecklist();
    if (S.renderTaskChecklist) S.renderTaskChecklist();
  }

  function stripFakeExecution(text) {
    return String(text || '')
      .replace(/\n*###\s*执行过程[\s\S]*?(?=\n\n\*\*结果|$)/g, '')
      .replace(/^✓\s+[^\n]+$/gm, '')
      .replace(/好的[，,]开始处理[。.]?\s*/g, '')
      .trim();
  }

  function assistantTextForApi(content) {
    return String(content || '')
      .replace(/\n*###\s*执行过程[\s\S]*$/m, '')
      .replace(/\n*⏳[^\n]*自动重试[^\n]*/g, '')
      .trim();
  }

  function cloneApiMessage(m) {
    var o = { role: m.role, content: m.content };
    if (m.tool_calls) o.tool_calls = JSON.parse(JSON.stringify(m.tool_calls));
    if (m.tool_call_id) o.tool_call_id = m.tool_call_id;
    return o;
  }

  function buildTurnApiMessages() {
    var ws = S.buildWorkspaceContext ? S.buildWorkspaceContext() : '';
    var sys = [S.buildAgentSystemPrompt ? S.buildAgentSystemPrompt() : '', ws].filter(Boolean).join('\n\n');
    var out = sys ? [{ role: 'system', content: sys }] : [];
    S.state.chat.messages.forEach(function (m) {
      if (m.streaming || m.hidden || m.notice) return;
      if (m.role === 'user' && m.content) {
        out.push({ role: 'user', content: m.content });
        return;
      }
      if (m.role === 'assistant' && m.content) {
        if (m.apiError && m.apiError.retryable) return;
        if (m.toolHistory && m.toolHistory.length) {
          m.toolHistory.forEach(function (tm) {
            out.push(cloneApiMessage(tm));
          });
          var tail = assistantTextForApi(m.content);
          if (tail) out.push({ role: 'assistant', content: tail });
          return;
        }
        var assistantContent = m.content;
        if (m.toolDigest) {
          assistantContent += '\n\n[上轮工具摘要]\n' + m.toolDigest;
        }
        out.push({ role: 'assistant', content: assistantContent });
      }
    });
    return out;
  }

  function compressToolResultForApi(name, result) {
    var s = String(result || '');
    var isRead = name === 'read' || /^文件:/.test(s) || /\(\d+-\d+ of \d+ lines\)/.test(s);
    if (!isRead || s.length <= 10000) return s;
    var lines = s.split('\n');
    if (lines.length <= 120) return s;
    return lines.slice(0, 60).join('\n') +
      '\n...(已截断，共 ' + lines.length + ' 行；用 read offset/limit 续读)...\n' +
      lines.slice(-15).join('\n');
  }

  function tryDirectChatReply(text) {
    if (!/^(查看|列出|显示|看看)?\s*工作区(文件)?$|^工作区文件$|^list files$/i.test(String(text || '').trim())) return '';
    var files = S.listProjectFiles ? S.listProjectFiles() : [];
    if (!files.length) return '工作区为空。';
    return '工作区文件：\n' + files.map(function (f) {
      return '- `' + f + '`';
    }).join('\n');
  }

  function composeVisible(intro, lines, streamingTail, streaming) {
    var head = intro || (lines.length ? '好的，开始处理。' : '');
    var body = lines.length ? '\n\n### 执行过程\n' + lines.map(function (l) { return '- ' + l; }).join('\n') : '';
    var tail = streaming && streamingTail ? '\n\n' + streamingTail : '';
    return (head + body + tail).trim() || '（处理中…）';
  }

  /** 回合结束：保留模型分析正文 + 真实工具执行记录 */
  function finalizeVisible(intro, lines, finalText) {
    finalText = String(finalText || '').trim();
    var exec = lines.length
      ? '\n\n### 执行过程\n' + lines.map(function (l) { return '- ' + l; }).join('\n')
      : '';
    if (finalText) return (finalText + exec).trim();
    return composeVisible(intro, lines, '', false);
  }

  async function runToolAgentLoop(assistantIdx) {
    var msg = S.state.chat.messages[assistantIdx];
    if (!msg) return;
    var api = S.state.api;
    var model = S.getChatModel();
    if (!api.baseUrl || !api.apiKey || !model) {
      msg.content = '请先在设置中配置 API 地址、密钥和模型';
      finishAssistantTurn(assistantIdx);
      return;
    }

    var turnApi = buildTurnApiMessages();
    var turnApiBaseLen = turnApi.length;
    var tools = S.getAgentToolDefinitions ? S.getAgentToolDefinitions() : [];
    var round = 0;
    var lastFailSig = '';
    var sameFailRepeat = 0;
    var intro = '';
    var activityLines = [];

    msg.streaming = true;
    S.renderChat();

    while (round < (S.AGENT_MAX_ROUNDS || 16) && !S.state.chat.aborted) {
      var partialText = '';
      var completion;
      var lastApiErr = null;
      for (var apiAttempt = 0; apiAttempt < API_RETRY_MAX; apiAttempt++) {
        if (S.state.chat.aborted) break;
        try {
          completion = await S.streamOpenAiCompletion(api.baseUrl, api.apiKey, {
            model: model,
            messages: turnApi,
            max_tokens: api.maxTokens || 4000,
            tools: tools,
            tool_choice: 'auto'
          }, function (partial) {
            partialText = partial.content || '';
            if (!intro && partialText.trim()) {
              intro = partialText.trim().split('\n').filter(Boolean)[0].slice(0, 200);
            }
            msg.content = composeVisible(intro, activityLines, partialText, true);
            S.renderChat();
          }, abortCtrl ? abortCtrl.signal : null);
          lastApiErr = null;
          break;
        } catch (err) {
          var norm = normalizeApiError(err);
          if (norm.name === 'AbortError' || S.state.chat.aborted) {
            msg.content = (msg.content || '') + '\n\n[已停止]';
            finishAssistantTurn(assistantIdx);
            return;
          }
          lastApiErr = norm;
          if (!norm.retryable || apiAttempt >= API_RETRY_MAX - 1) throw norm;
          var waitMs = API_RETRY_DELAYS[apiAttempt] || 3000;
          msg.content = composeVisible(
            intro,
            activityLines,
            '⏳ 连接中断，' + Math.round(waitMs / 1000) + ' 秒后自动重试（' + (apiAttempt + 2) + '/' + API_RETRY_MAX + '）…',
            true
          );
          S.renderChat();
          await sleep(waitMs);
        }
      }
      if (lastApiErr) throw lastApiErr;

      if (!completion.tool_calls || !completion.tool_calls.length) {
        var finalText = stripFakeExecution((completion.content || partialText || '').trim());
        if (activityLines.length) {
          msg.content = finalizeVisible(intro, activityLines, finalText);
        } else {
          msg.content = finalText || composeVisible(intro, activityLines, '', false);
        }
        break;
      }

      turnApi.push({
        role: 'assistant',
        content: completion.content || null,
        tool_calls: completion.tool_calls
      });

      var roundFailures = 0;
      var failLines = [];

      for (var ti = 0; ti < completion.tool_calls.length; ti++) {
        if (S.state.chat.aborted) break;
        var tc = completion.tool_calls[ti];
        var fn = tc.function || {};
        var tname = fn.name || '';
        var targs = parseFnArgs(fn.arguments);
        if (targs._parseError) {
          var parseErr = '错误: 工具参数 JSON 无效 — ' + targs._parseError;
          failLines.push(parseErr);
          roundFailures++;
          turnApi.push({ role: 'tool', tool_call_id: tc.id, content: parseErr });
          activityLines.push(activityLine(tname, targs, parseErr));
          msg.content = composeVisible(intro, activityLines, '', false);
          S.renderChat();
          continue;
        }

        var result = await Promise.resolve(S.executeAgentTool(tname, targs));
        turnApi.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: compressToolResultForApi(tname, result)
        });
        activityLines.push(activityLine(tname, targs, result));
        msg.content = composeVisible(intro, activityLines, '', false);
        S.renderChat();

        if (S.logToolEvent) {
          S.logToolEvent({
            tool: tname,
            status: S.isAgentToolSuccess && S.isAgentToolSuccess(result) ? 'ok' : 'error',
            file: (targs && (targs.path ? S.resolveAgentFilePath(targs.path) : '')) || '',
            message: String(result).split('\n')[0]
          });
        }

        if (tname === 'read' && S.isAgentToolSuccess && S.isAgentToolSuccess(result)) {
          var fm = String(result).match(/^文件:\s*(.+?)(?:\s+行|\n|$)/);
          if (fm) S._lastAgentFilePath = fm[1].trim();
        }

        if (S.isAgentMutatingTool && S.isAgentMutatingTool(tname)) {
          if (S.isAgentToolSuccess && S.isAgentToolSuccess(result)) {
            await afterMutatingOk(tname, targs, result);
          } else {
            roundFailures++;
            failLines.push(String(result));
          }
        }

        if (tname === 'Im2.0' && S.isAgentToolSuccess && S.isAgentToolSuccess(result)) {
          msg.content = composeVisible(intro, activityLines, '', false) + '\n\n' + result;
          finishAssistantTurn(assistantIdx);
          return;
        }
      }

      if (roundFailures > 0) {
        var failSig = failLines.join('|').slice(0, 200);
        if (failSig && failSig === lastFailSig) sameFailRepeat++;
        else { lastFailSig = failSig; sameFailRepeat = 1; }
        if (sameFailRepeat >= (S.SAME_FAIL_LIMIT || 2)) {
          msg.content += '\n\n⚠ 同类工具错误重复出现，已停止自动重试。请补充说明或回复「继续」。';
          break;
        }
      } else {
        lastFailSig = '';
        sameFailRepeat = 0;
      }

      round++;
    }

    if (activityLines.length) {
      msg.toolDigest = activityLines.join('\n').slice(0, 1800);
    }
    var hist = turnApi.slice(turnApiBaseLen);
    if (hist.length) msg.toolHistory = hist;
    else delete msg.toolHistory;
    if (msg.apiError) delete msg.apiError;

    finishAssistantTurn(assistantIdx);
  }

  S.runAgentLoop = runToolAgentLoop;

  S.streamChatToAssistant = async function (assistantIdx) {
    await runToolAgentLoop(assistantIdx);
  };

  S.abortChatStream = function () { if (abortCtrl) abortCtrl.abort(); };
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
    scrollChat();
  }

  function formatChatError(err) {
    var norm = normalizeApiError(err);
    var msg = norm.message || '生成失败';
    var rejected = msg.indexOf('拒绝生成') >= 0 || msg.indexOf('调整后重试') >= 0;
    if (norm.code === 'INVALID_REQUEST' || rejected) {
      return '模型接口返回：' + msg;
    }
    if (norm.code === 'RATE_LIMITED' || norm.code === 'TIMEOUT' || norm.code === 'NETWORK_ERROR') {
      return 'API 暂时繁忙或网络超时，请稍后重试。';
    }
    if (norm.code === 'QUOTA_EXHAUSTED' || norm.code === 'VIP_REQUIRED') {
      return 'API 额度不足或权限不够，请检查账号配置。';
    }
    return msg;
  }

  S.isRetryableApiError = isRetryableApiError;
  S.normalizeApiError = normalizeApiError;

  S.canRetryLastChat = function () {
    if (S.state.chat.isGenerating) return false;
    var msgs = S.state.chat.messages;
    if (!msgs.length) return false;
    var last = msgs[msgs.length - 1];
    if (!last || last.role !== 'assistant' || last.streaming) return false;
    if (last.apiError && last.apiError.retryable) return true;
    return /\[错误\].*(繁忙|超时|重试|NETWORK|TIMEOUT)/i.test(String(last.content || ''));
  };

  async function runAssistantAtIndex(assistantIdx) {
    var statusEl = document.getElementById('chatStatus');
    S.state.chat.isGenerating = true;
    S.state.chat.aborted = false;
    var localAbort = new AbortController();
    if (S.setChatAbortCtrl) S.setChatAbortCtrl(localAbort);
    S.updateChatButtons();
    if (statusEl) statusEl.setAttribute('data-state', 'busy');
    try {
      await runToolAgentLoop(assistantIdx);
    } catch (err) {
      var cur = S.state.chat.messages[assistantIdx];
      var norm = normalizeApiError(err);
      if (cur && cur.streaming) {
        if (norm.name === 'AbortError' || S.state.chat.aborted) {
          if (cur.content.indexOf('[已停止]') < 0) cur.content += '\n\n[已停止]';
        } else {
          console.error('chat failed:', norm.code, norm.message, err && err.stack);
          cur.apiError = {
            code: norm.code,
            message: formatChatError(norm),
            retryable: norm.retryable
          };
          cur.content = (cur.content || '').replace(/\n*⏳[^\n]*自动重试[^\n]*\n?/g, '').trim();
          cur.content += '\n\n[错误] ' + formatChatError(norm);
          if (norm.retryable) {
            cur.content += '\n\n可点下方 **重试** 重新发起本轮（无需重复发送）。';
          }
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
  }

  S.retryLastChat = async function () {
    if (!S.canRetryLastChat()) return;
    if (S.state.chat.isGenerating) return;
    if (S.flushActiveFile) S.flushActiveFile();
    var msgs = S.state.chat.messages;
    msgs.pop();
    msgs.push({ role: 'assistant', content: '', streaming: true });
    S._applyCache = {};
    S.renderChat();
    scrollChatIntoView();
    await runAssistantAtIndex(msgs.length - 1);
  };

  S.sendChatMessage = async function (text) {
    if (!text || !String(text).trim()) return;
    if (S.state.chat.isGenerating) {
      S.uiAlert((S.ASSISTANT_NAME || 'TK') + ' 正在生成，请先停止或等待完成');
      return;
    }
    if (S.flushActiveFile) S.flushActiveFile();
    var direct = tryDirectChatReply(text);
    if (direct) {
      pushVisiblePair(text, direct);
      return;
    }
    if (S.isTodoMarkdown && S.isTodoMarkdown(text)) {
      if (S.setTaskChecklistFromMarkdown && !(S.state.taskChecklist && S.state.taskChecklist.length)) {
        S.setTaskChecklistFromMarkdown(text);
      }
    }
    S.state.chat.messages.push({ role: 'user', content: String(text).trim() });
    S.state.chat.messages.push({ role: 'assistant', content: '', streaming: true });
    S._applyCache = {};
    S._lastAgentFilePath = '';
    S.renderChat();
    S.updateChatButtons();
    scrollChatIntoView();
    await runAssistantAtIndex(S.state.chat.messages.length - 1);
  };

  function pushVisiblePair(userText, reply) {
    S.state.chat.messages.push({ role: 'user', content: String(userText).trim() });
    S.state.chat.messages.push({ role: 'assistant', content: reply, streaming: false });
    S.renderChat();
    S.saveChat();
  }

  /** 仅 UI 展示，不发给模型（如清单已保存提示） */
  S.pushChatNotice = function (text) {
    S.state.chat.messages.push({ role: 'assistant', content: String(text || '').trim(), streaming: false, notice: true });
    S.renderChat();
    S.saveChat();
  };

    S.saveTodoToWorkspace = async function (markdown) {
      var name = S.TODO_FILENAME || 'to-do.md';
      var body = String(markdown || '');
      if (S.agentDiskWrite && S.localFs && S.localFs.enabled) {
        return S.agentDiskWrite(name, body, { select: true });
      }
      if (S.wsWrite) S.wsWrite(name, body, { source: 'user', force: true, select: true });
      if (S.renderFileTree) S.renderFileTree();
      return { ok: true };
    };

  S.sendTaskFromTodo = async function () {
    if (S.state.chat.isGenerating) {
      S.uiAlert((S.ASSISTANT_NAME || 'TK') + ' 正在生成，请先停止或等待完成');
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
    if (S.saveTodoToWorkspace) await S.saveTodoToWorkspace(md);
    S.state.chat.messages = [];
    S.saveChat();
    if (S.pushChatNotice) {
      S.pushChatNotice(
        '清单已保存到 `to-do.md`。右侧「创作进度」仅供你对照，**助手不会自动执行**。\n\n' +
        '请在下方输入具体指令，例如：\n' +
        '「read to-do.md，按清单写出 `世界背景.yaml`」\n' +
        '或「按 to-do 逐项写完，用产出文件里的确切文件名」。'
      );
    }
    if (S.setAppView) S.setAppView('studio');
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
  S.updateChatButtons = function () {
    var gen = S.state.chat.isGenerating;
    var btnSend = document.getElementById('btnChatSend');
    var btnStop = document.getElementById('btnChatStop');
    var btnGo = document.getElementById('btnChatContinue');
    var btnRetry = document.getElementById('btnChatRetry');
    if (btnSend) btnSend.disabled = gen;
    if (btnStop) btnStop.disabled = !gen;
    if (btnGo) btnGo.disabled = gen;
    if (btnRetry) btnRetry.disabled = gen || !(S.canRetryLastChat && S.canRetryLastChat());
    var dot = document.getElementById('chatStatus');
    if (dot) dot.setAttribute('data-state', gen ? 'busy' : 'idle');
  };

  S.initChat = function () {
    var input = document.getElementById('chatInput');
    var btnSend = document.getElementById('btnChatSend');
    var btnStop = document.getElementById('btnChatStop');
    var btnGo = document.getElementById('btnChatContinue');
    var btnRetry = document.getElementById('btnChatRetry');
    var btnClear = document.getElementById('btnChatClear');

    if (btnSend && input) {
      btnSend.addEventListener('click', function () {
        var t = input.value.trim();
        if (!t) return;
        input.value = '';
        if (S.cliAgentModeEnabled && S.cliAgentModeEnabled()) {
          S.sendCliAgentMessage(t);
          return;
        }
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
    if (btnRetry) btnRetry.addEventListener('click', function () { S.retryLastChat(); });
    if (btnClear) {
      btnClear.addEventListener('click', async function () {
        var ok = await S.uiConfirm('清空对话记录？', '清空对话', { okText: '清空' });
        if (!ok) return;
        S.state.chat.messages = [];
        S.saveChat();
        S.renderChat();
      });
    }
    if (S.initChatRender) S.initChatRender();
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
