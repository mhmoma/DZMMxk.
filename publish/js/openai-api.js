(function (S) {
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

    var res = await fetch(base + '/models', {
      method: 'GET',
      headers: { 'Authorization': 'Bearer ' + apiKey }
    });
    if (!res.ok) throw { code: 'NETWORK_ERROR', message: '拉取模型失败 HTTP ' + res.status };

    var data = await res.json();
    var list = (data.data || []).map(function (m) { return m.id; }).filter(Boolean);
    list.sort();
    return list;
  };

  S.streamOpenAiChat = async function (baseUrl, apiKey, body, onChunk, signal) {
    var url = S.normalizeOpenAiBase(baseUrl) + '/chat/completions';
    var res = await fetch(url, {
      method: 'POST',
      signal: signal,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + apiKey
      },
      body: JSON.stringify({
        model: body.model,
        messages: body.messages,
        max_tokens: body.max_tokens,
        stream: true
      })
    });

    if (!res.ok) {
      var errText = '';
      try { errText = await res.text(); } catch (_) { /* ignore */ }
      throw { code: 'NETWORK_ERROR', message: 'HTTP ' + res.status + (errText ? ': ' + errText.slice(0, 120) : '') };
    }

    if (!res.body || !res.body.getReader) {
      var json = await res.json();
      var text = json.choices && json.choices[0] && json.choices[0].message
        ? json.choices[0].message.content : '';
      onChunk(text, true);
      return;
    }

    var reader = res.body.getReader();
    var decoder = new TextDecoder();
    var buffer = '';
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
        var payload = trimmed.slice(5).trim();
        if (payload === '[DONE]') return;
        try {
          var parsed = JSON.parse(payload);
          var delta = parsed.choices && parsed.choices[0] && parsed.choices[0].delta;
          if (delta && delta.content) onChunk(delta.content, false);
        } catch (err) {
          console.error('stream parse failed:', err.message);
        }
      });
    }
    onChunk('', true);
  };
})(window.DzmmStudio);
