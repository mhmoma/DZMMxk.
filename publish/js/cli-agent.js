(function (S) {
  'use strict';

  function cliAgentModeEnabled() {
    var el = document.getElementById('chkCliAgentMode');
    return !!(el && el.checked);
  }
  S.cliAgentModeEnabled = cliAgentModeEnabled;

  function buildActivityLine(step) {
    if (S.buildAgentActivityLine) {
      return S.buildAgentActivityLine(step.tool, step.input || {}, step.result);
    }
    var ok = step.ok !== false;
    return (ok ? '✓ ' : '✗ ') + step.tool + ' — ' + String(step.result || '').split('\n')[0];
  }

  function formatToolBlock(step, complete) {
    var inputJson = JSON.stringify(step.input || {}, null, 2);
    var result = String(step.result || '');
    var end = complete === false ? '' : '\n<<<END_TOOL>>>';
    return (
      '<<<TOOL:' + step.tool + '>>>\n' +
      inputJson + '\n---\n' +
      result + end
    );
  }

  /**
   * 与 TK 同款结构：正文（可选）+ ### 执行过程（✓/✗ 列表）+ 可展开工具卡片（全文）
   */
  function formatCliAgentContent(steps, finalResult, streaming) {
    steps = steps || [];
    var activityLines = steps.map(buildActivityLine);
    var compose = S.composeAgentVisible || function (intro, lines) {
      var head = intro || (lines.length ? '好的，开始处理。' : '');
      var body = lines.length
        ? '\n\n### 执行过程\n' + lines.map(function (l) { return '- ' + l; }).join('\n')
        : '';
      return (head + body).trim() || '（处理中…）';
    };
    var finalize = S.finalizeAgentVisible || compose;

    var lastResult = steps.length ? String(steps[steps.length - 1].result || '').trim() : '';
    var summary = String(finalResult || '').trim();
    if (summary && summary === lastResult) summary = '';

    var main;
    if (streaming) {
      main = compose('', activityLines, '', false);
    } else if (summary) {
      main = finalize('', activityLines, summary);
    } else {
      main = compose('', activityLines, '', false);
    }

    if (steps.length) {
      var cards = steps.map(function (step, idx) {
        var isLast = idx === steps.length - 1;
        return formatToolBlock(step, !(streaming && isLast));
      }).join('\n\n');
      main += '\n\n' + cards;
    }

    if (streaming && steps.length) {
      main += '\n\n_执行中…_';
    }

    return main.trim() || '（处理中…）';
  }

  function readNdjsonStream(response, onEvent) {
    var reader = response.body.getReader();
    var decoder = new TextDecoder();
    var buffer = '';
    function pump() {
      return reader.read().then(function (chunk) {
        if (chunk.done) {
          if (buffer.trim()) {
            try { onEvent(JSON.parse(buffer)); } catch (_) { /* ignore partial tail */ }
          }
          return;
        }
        buffer += decoder.decode(chunk.value, { stream: true });
        var parts = buffer.split('\n');
        buffer = parts.pop() || '';
        parts.forEach(function (line) {
          line = line.trim();
          if (!line) return;
          try { onEvent(JSON.parse(line)); } catch (e) { /* skip bad line */ }
        });
        return pump();
      });
    }
    return pump();
  }

  S.runCliAgent = async function (prompt, options) {
    options = options || {};
    var projectSlug = options.projectSlug || (S.state && S.state.project && S.state.project.slug) || '';
    var api = (S.state && S.state.api) || {};
    var model = S.getChatModel ? S.getChatModel() : (api.model || '');

    var res = await fetch('/api/agent/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: prompt,
        project_slug: projectSlug,
        max_loops: options.maxLoops || 12,
        stream: true,
        api: {
          baseUrl: api.baseUrl,
          apiKey: api.apiKey,
          model: model,
        },
      }),
    });

    if (!res.ok) {
      var errBody = {};
      try { errBody = await res.json(); } catch (_) { /* ignore */ }
      throw new Error(errBody.error || ('HTTP ' + res.status));
    }

    var steps = [];
    var donePayload = null;

    await readNdjsonStream(res, function (evt) {
      if (!evt || !evt.type) return;
      if (evt.type === 'step') {
        steps.push(evt.step);
        if (typeof options.onProgress === 'function') {
          options.onProgress(steps, null);
        }
      } else if (evt.type === 'done') {
        donePayload = evt;
        if (Array.isArray(evt.steps) && evt.steps.length) {
          steps = evt.steps;
        }
        if (typeof options.onProgress === 'function') {
          options.onProgress(steps, evt);
        }
      }
    });

    if (!donePayload) {
      throw new Error('Agent 流式响应异常结束');
    }
    if (!donePayload.ok && donePayload.error) {
      throw new Error(donePayload.error);
    }

    return {
      ok: !!donePayload.ok,
      finalResult: donePayload.finalResult || '',
      steps: steps,
      loops: donePayload.loops || 0,
      content: formatCliAgentContent(steps, donePayload.finalResult, false),
    };
  };

  S.sendCliAgentMessage = async function (text) {
    if (!text || !String(text).trim()) return;
    if (S.state.chat.isGenerating) {
      S.uiAlert('Agent 正在运行，请先停止或等待完成');
      return;
    }
    if (S.flushActiveFile) S.flushActiveFile();

    S.state.chat.messages.push({ role: 'user', content: String(text).trim() });
    S.state.chat.messages.push({ role: 'assistant', content: '', streaming: true });
    var assistantIdx = S.state.chat.messages.length - 1;
    S.state.chat.isGenerating = true;
    if (S.renderChat) S.renderChat();
    if (S.updateChatButtons) S.updateChatButtons();

    try {
      var out = await S.runCliAgent(text, {
        onProgress: function (steps) {
          var msg = S.state.chat.messages[assistantIdx];
          if (!msg) return;
          msg.content = formatCliAgentContent(steps, '', true);
          if (S.renderChat) S.renderChat();
        },
      });
      var msg = S.state.chat.messages[assistantIdx];
      if (msg) {
        msg.streaming = false;
        msg.content = out.content;
      }
    } catch (err) {
      var fail = S.state.chat.messages[assistantIdx];
      if (fail) {
        fail.streaming = false;
        fail.content = 'CLI Agent 失败：' + (err.message || String(err));
      }
    } finally {
      S.state.chat.isGenerating = false;
      if (S.renderChat) S.renderChat();
      if (S.updateChatButtons) S.updateChatButtons();
      if (S.saveChat) S.saveChat();
    }
  };

  S.initCliAgentUi = function () {
    var btn = document.getElementById('btnCliAgent');
    if (!btn || btn._bound) return;
    btn._bound = true;
    btn.addEventListener('click', function () {
      var input = document.getElementById('chatInput');
      var text = input && input.value ? input.value.trim() : '';
      if (!text) return;
      if (input) input.value = '';
      S.sendCliAgentMessage(text);
    });
  };
})(window.DzmmStudio);
