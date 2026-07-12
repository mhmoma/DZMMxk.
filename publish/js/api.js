(function (S) {
  // ========== openai-api.js ==========
  S.normalizeOpenAiBase = function (url) {
      var u = (url || '').trim().replace(/\/+$/, '');
      if (u.endsWith('/chat/completions')) {
        u = u.slice(0, -'/chat/completions'.length);
      }
      if (u.endsWith('/models')) {
        u = u.slice(0, -'/models'.length);
      }
      return u.replace(/\/+$/, '');
    };
  
    S.fetchOpenAiModels = async function (baseUrl, apiKey) {
      var base = S.normalizeOpenAiBase(baseUrl);
      if (!base) throw { code: 'INVALID_URL', message: '请填写 API 地址' };
      if (!apiKey) throw { code: 'UNAUTHORIZED', message: '请填写 API 密钥' };
  
      var req = S.buildOpenAiRequest('/models', baseUrl);
      var headers = { 'Authorization': 'Bearer ' + apiKey };
      Object.assign(headers, req.extraHeaders || {});
      var res = await fetch(req.url, {
        method: 'GET',
        headers: headers
      });
      if (!res.ok) throw { code: 'NETWORK_ERROR', message: '拉取模型失败 HTTP ' + res.status };
  
      var data = await res.json();
      var list = (data.data || []).map(function (m) { return m.id; }).filter(Boolean);
      list.sort();
      return list;
    };
  
    S.streamOpenAiChat = async function (baseUrl, apiKey, body, onChunk, signal) {
      var result = await S.streamOpenAiCompletion(baseUrl, apiKey, body, function (partial) {
        if (partial.content != null) onChunk(partial.content, false);
      }, signal);
      onChunk('', true);
      return result;
    };

    /**
     * OpenAI chat/completions with optional tools. Returns { content, tool_calls, finish_reason }.
     * onPartial({ content, tool_calls }) for streaming UI updates.
     */
    S.streamOpenAiCompletion = async function (baseUrl, apiKey, body, onPartial, signal) {
      var req = S.buildOpenAiRequest('/chat/completions', baseUrl);
      var headers = {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + apiKey
      };
      Object.assign(headers, req.extraHeaders || {});
      var payload = {
        model: body.model,
        messages: body.messages,
        max_tokens: body.max_tokens,
        stream: true
      };
      if (body.tools && body.tools.length) {
        payload.tools = body.tools;
        payload.tool_choice = body.tool_choice || 'auto';
      }

      var timeoutMs = (S.state.api && S.state.api.requestTimeoutMs) || 120000;
      var timeoutCtrl = new AbortController();
      var timeoutId = setTimeout(function () { timeoutCtrl.abort(); }, timeoutMs);
      var linked = new AbortController();
      function onAbort() { linked.abort(); }
      if (signal) {
        if (signal.aborted) {
          clearTimeout(timeoutId);
          throw new DOMException('Aborted', 'AbortError');
        }
        signal.addEventListener('abort', onAbort);
      }
      timeoutCtrl.signal.addEventListener('abort', onAbort);

      var res;
      try {
        res = await fetch(req.url, {
          method: 'POST',
          signal: linked.signal,
          headers: headers,
          body: JSON.stringify(payload)
        });
      } catch (fetchErr) {
        if (fetchErr && fetchErr.name === 'AbortError') {
          if (signal && signal.aborted) throw fetchErr;
          throw { code: 'TIMEOUT', message: '请求超时（' + Math.round(timeoutMs / 1000) + 's）', retryable: true };
        }
        var msg = fetchErr && fetchErr.message ? fetchErr.message : String(fetchErr);
        throw { code: /timeout/i.test(msg) ? 'TIMEOUT' : 'NETWORK_ERROR', message: msg, retryable: true };
      } finally {
        clearTimeout(timeoutId);
        if (signal) signal.removeEventListener('abort', onAbort);
      }

      if (!res.ok) {
        var errText = '';
        try { errText = await res.text(); } catch (_) { /* ignore */ }
        var code = 'NETWORK_ERROR';
        if (res.status === 429) code = 'RATE_LIMITED';
        else if (res.status === 502 || res.status === 503 || res.status === 504) code = 'TIMEOUT';
        throw { code: code, message: 'HTTP ' + res.status + (errText ? ': ' + errText.slice(0, 200) : ''), retryable: true };
      }

      if (!res.body || !res.body.getReader) {
        var json = await res.json();
        var msg = json.choices && json.choices[0] && json.choices[0].message;
        var out = {
          content: msg && msg.content ? msg.content : '',
          tool_calls: msg && msg.tool_calls ? msg.tool_calls : null,
          finish_reason: json.choices && json.choices[0] ? json.choices[0].finish_reason : 'stop'
        };
        if (onPartial) onPartial(out);
        return out;
      }

      var reader = res.body.getReader();
      var decoder = new TextDecoder();
      var buffer = '';
      var content = '';
      var toolCalls = {};
      var finishReason = null;

      function emit() {
        if (!onPartial) return;
        var list = null;
        var keys = Object.keys(toolCalls);
        if (keys.length) {
          list = keys.sort(function (a, b) { return Number(a) - Number(b); }).map(function (k) { return toolCalls[k]; });
        }
        onPartial({ content: content, tool_calls: list });
      }

      while (true) {
        if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
        var chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        var lines = buffer.split('\n');
        buffer = lines.pop() || '';
        lines.forEach(function (line) {
          var trimmed = line.trim();
          if (!trimmed.startsWith('data:')) return;
          var pl = trimmed.slice(5).trim();
          if (pl === '[DONE]') return;
          try {
            var parsed = JSON.parse(pl);
            var choice = parsed.choices && parsed.choices[0];
            if (!choice) return;
            if (choice.finish_reason) finishReason = choice.finish_reason;
            var delta = choice.delta || {};
            if (delta.content) {
              content += delta.content;
              emit();
            }
            if (delta.tool_calls) {
              delta.tool_calls.forEach(function (tc) {
                var idx = tc.index != null ? tc.index : 0;
                if (!toolCalls[idx]) {
                  toolCalls[idx] = { id: '', type: 'function', function: { name: '', arguments: '' } };
                }
                if (tc.id) toolCalls[idx].id = tc.id;
                if (tc.type) toolCalls[idx].type = tc.type;
                if (tc.function) {
                  if (tc.function.name) toolCalls[idx].function.name += tc.function.name;
                  if (tc.function.arguments) toolCalls[idx].function.arguments += tc.function.arguments;
                }
              });
              emit();
            }
          } catch (err) {
            console.error('stream parse failed:', err.message);
          }
        });
      }

      var finalCalls = null;
      var fkeys = Object.keys(toolCalls);
      if (fkeys.length) {
        finalCalls = fkeys.sort(function (a, b) { return Number(a) - Number(b); }).map(function (k) { return toolCalls[k]; });
      }
      return {
        content: content,
        tool_calls: finalCalls,
        finish_reason: finishReason || (finalCalls ? 'tool_calls' : 'stop')
      };
    };

    S.generateOpenAiImage = async function (prompt, dimension, negativePrompt) {
      var api = S.state.api || {};
      var base = S.normalizeOpenAiBase(api.baseUrl);
      if (!base) throw { message: '请先在设置中配置 API 地址' };
      if (!api.apiKey) throw { message: '请先在设置中配置 API 密钥' };

      var sizeMap = { '1:1': '1024x1024', '2:3': '1024x1536', '3:2': '1536x1024' };
      var body = {
        prompt: prompt,
        n: 1,
        size: sizeMap[dimension] || '1024x1024',
        response_format: 'url'
      };
      if (api.imageModel) body.model = api.imageModel;
      if (negativePrompt) body.negative_prompt = negativePrompt;

      var req = S.buildOpenAiRequest('/images/generations', api.baseUrl);
      var headers = {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + api.apiKey
      };
      Object.assign(headers, req.extraHeaders || {});
      var res = await fetch(req.url, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(body)
      });

      if (!res.ok) {
        var errText = '';
        try { errText = await res.text(); } catch (_) { /* ignore */ }
        throw { message: 'HTTP ' + res.status + (errText ? ': ' + errText.slice(0, 160) : '') };
      }

      var data = await res.json();
      var item = data.data && data.data[0];
      if (!item) throw { message: '接口未返回图片' };
      if (item.url) return item.url;
      if (item.b64_json) return 'data:image/png;base64,' + item.b64_json;
      throw { message: '无法解析图片响应' };
    };

  // ========== api-ui.js ==========
  function getEl(id) { return document.getElementById(id); }

    S.migrateApiSettings = function (api) {
      var out = Object.assign(S.DEFAULT_API(), api || {});
      if (!out.baseUrl && out.customEndpoint) {
        out.baseUrl = S.normalizeOpenAiBase(out.customEndpoint);
      }
      if (!out.apiKey && out.customApiKey) out.apiKey = out.customApiKey;
      if (!out.modelList) out.modelList = [];
      if (!out.assistantRules ||
          /For fiction and roleplay|vivid, expressive, user-first creative assistant|我的主人|主人，|遵命.*主人/i.test(out.assistantRules || '')) {
        out.assistantRules = S.DEFAULT_ASSISTANT_RULES || '';
      } else if (out.assistantRules == null) {
        out.assistantRules = S.DEFAULT_ASSISTANT_RULES || '';
      }
      if (!out.imageModel) out.imageModel = 'dall-e-3';
      return out;
    };

    S.renderModelSelect = function () {
      var sel = getEl('apiModelSelect');
      if (!sel) return;
      var list = S.state.api.modelList || [];
      var html = '<option value="">选择模型</option>';
      list.forEach(function (id) {
        var selected = id === S.state.api.model ? ' selected' : '';
        html += '<option value="' + id.replace(/"/g, '&quot;') + '"' + selected + '>' + id + '</option>';
      });
      html += '<option value="__manual__">手动输入...</option>';
      sel.innerHTML = html;
      if (S.state.api.model && list.indexOf(S.state.api.model) < 0) {
        sel.value = '__manual__';
      }
      var manual = getEl('apiModelManual');
      var manualRow = getEl('apiModelManualRow');
      var showManual = sel.value === '__manual__';
      if (manualRow) manualRow.hidden = !showManual;
      if (manual && S.state.api.model) manual.value = S.state.api.model;
    };

    S.persistApiSettings = function () {
      S.saveApiSettings(S.state.api);
    };

    S.bindApiUi = function () {
      var baseEl = getEl('apiBaseUrl');
      var keyEl = getEl('apiKey');
      var selEl = getEl('apiModelSelect');
      var manualEl = getEl('apiModelManual');
      var imageModelEl = getEl('apiImageModel');
      var btnFetch = getEl('btnFetchModels');

      if (baseEl) {
        baseEl.value = S.state.api.baseUrl || '';
        function syncBase() {
          S.state.api.baseUrl = baseEl.value.trim();
          S.persistApiSettings();
        }
        baseEl.addEventListener('change', syncBase);
        baseEl.addEventListener('input', syncBase);
      }

      if (keyEl) {
        keyEl.value = S.state.api.apiKey || '';
        function syncKey() {
          S.state.api.apiKey = keyEl.value.trim();
          S.persistApiSettings();
        }
        keyEl.addEventListener('change', syncKey);
        keyEl.addEventListener('input', syncKey);
      }

      if (imageModelEl) {
        imageModelEl.value = S.state.api.imageModel || 'dall-e-3';
        function syncImageModel() {
          S.state.api.imageModel = imageModelEl.value.trim() || 'dall-e-3';
          S.persistApiSettings();
        }
        imageModelEl.addEventListener('change', syncImageModel);
        imageModelEl.addEventListener('input', syncImageModel);
      }

      if (selEl) {
        selEl.addEventListener('change', function () {
          var showManual = selEl.value === '__manual__';
          var row = getEl('apiModelManualRow');
          if (row) row.hidden = !showManual;
          if (!showManual) {
            S.state.api.model = selEl.value;
            S.persistApiSettings();
          }
        });
      }

      if (manualEl) {
        manualEl.addEventListener('change', function () {
          S.state.api.model = manualEl.value.trim();
          S.persistApiSettings();
        });
      }

      if (btnFetch) {
        btnFetch.addEventListener('click', S.handleFetchModels);
      }

      S.renderModelSelect();
    };

    S.handleFetchModels = async function () {
      var btn = getEl('btnFetchModels');
      var base = (getEl('apiBaseUrl') && getEl('apiBaseUrl').value.trim()) || S.state.api.baseUrl;
      var key = (getEl('apiKey') && getEl('apiKey').value.trim()) || S.state.api.apiKey;

      if (btn) { btn.disabled = true; btn.textContent = '拉取中...'; }
      S.setSettingsStatus('正在拉取模型列表...');

      try {
        var models = await S.fetchOpenAiModels(base, key);
        S.state.api.baseUrl = base;
        S.state.api.apiKey = key;
        S.state.api.modelList = models;
        if (!S.state.api.model && models.length) S.state.api.model = models[0];
        S.persistApiSettings();
        S.renderModelSelect();
        S.setSettingsStatus('已拉取 ' + models.length + ' 个模型');
      } catch (err) {
        console.error('fetch models failed:', err.code, err.message, err.stack);
        S.setSettingsStatus(err.message || '拉取模型失败', true);
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = '拉取模型'; }
      }
    };

  // ========== settings-ui.js ==========
  function getEl(id) { return document.getElementById(id); }

    S.initSettings = function () {
      var overlay = getEl('settingsOverlay');
      var openBtn = getEl('btnSettings');
      var closeBtn = getEl('btnSettingsClose');

      if (openBtn && overlay) {
        openBtn.addEventListener('click', function () {
          overlay.hidden = false;
          S.renderModelSelect();
        });
      }
      if (closeBtn && overlay) {
        closeBtn.addEventListener('click', function () { overlay.hidden = true; });
      }
      if (overlay) {
        overlay.addEventListener('click', function (e) {
          if (e.target === overlay) overlay.hidden = true;
        });
      }

      var maxEl = getEl('apiMaxTokens');
      if (maxEl) {
        maxEl.value = S.state.api.maxTokens || 4000;
        maxEl.addEventListener('change', function () {
          S.state.api.maxTokens = parseInt(maxEl.value, 10) || 4000;
          S.persistApiSettings();
        });
      }

      var rulesEl = getEl('assistantRules');
      if (rulesEl) {
        rulesEl.value = S.state.api.assistantRules || S.DEFAULT_ASSISTANT_RULES || '';
        rulesEl.addEventListener('input', function () {
          S.state.api.assistantRules = rulesEl.value;
          clearTimeout(S._assistantRulesTimer);
          S._assistantRulesTimer = setTimeout(S.persistApiSettings, 350);
        });
        rulesEl.addEventListener('change', function () {
          S.state.api.assistantRules = rulesEl.value;
          S.persistApiSettings();
        });
      }
    };

    S.setSettingsStatus = function (text, isError) {
      var st = getEl('settingsStatus');
      if (!st) return;
      st.textContent = text;
      st.className = 'settings-status' + (isError ? ' error' : '');
    };
})(window.DzmmStudio);
