(function (S) {
  var TOOL_NAME = 'Im2.0';
  var drawing = false;
  var oldExecute = S.executeTool;

  S.TOOL_PROMPT += [
    '',
    '【绘画工具】',
    '当用户明确要求画图、生图、插图、封面、角色立绘、场景图，或当前任务明显需要视觉素材时，调用工具 `Im2.0`。',
    '对用户只能说工具名 `Im2.0`，不要说出、猜测或展示任何底层模型名称。',
    '调用前用一句可见中文说明：正在调用 Im2.0，预计约 30 秒。',
    '只用 JSON 工具调用：{"mode":"tool_call","tool":"Im2.0","args":{"prompt":"图片描述","dimension":"1:1","negativePrompt":"低质量、模糊"}}',
    'dimension 只能是 "1:1"、"2:3"、"3:2"；不知道比例时用 "1:1"。',
    '工具返回图片后，在最终回复中展示图片，不要编造未返回的图片链接。'
  ].join('\n');

  function drawApi() {
    return window.dzmm && window.dzmm.draw && window.dzmm.draw.generate ? window.dzmm.draw : null;
  }

  function cleanDimension(value) {
    return ['1:1', '2:3', '3:2'].indexOf(value) >= 0 ? value : '1:1';
  }

  function errorText(err) {
    var code = err && err.code;
    if (code === 'QUOTA_EXHAUSTED') return 'Im2.0 额度不足，请检查账号积分或额度。';
    if (code === 'VIP_REQUIRED') return 'Im2.0 需要会员权限。';
    if (code === 'RATE_LIMITED') return 'Im2.0 当前请求过快，请稍后重试。';
    if (code === 'SENSITIVE_CONTENT_DETECTED') return 'Im2.0 检测到敏感内容，请换一种描述。';
    if (code === 'UNAUTHORIZED' || code === 'TOKEN_EXPIRED' || code === 'FORBIDDEN') return '登录状态异常，请重新进入游戏后再使用 Im2.0。';
    if (code === 'NETWORK_ERROR' || code === 'TIMEOUT' || code === 'DRAW_TIMEOUT') return 'Im2.0 网络超时或服务繁忙，请稍后重试。';
    return 'Im2.0 生成失败：' + ((err && err.message) || '未知错误');
  }

  async function runDraw(call) {
    var api = drawApi();
    if (!api) return '错误: Im2.0 只能在 DZMM 平台内使用';
    if (drawing) return '错误: Im2.0 正在生成中，请等待当前图片完成';
    var args = S.parseToolArgs ? S.parseToolArgs(call.name, call.raw) : {};
    var prompt = String(args.prompt || '').trim().slice(0, 2000);
    var negative = String(args.negativePrompt || '').trim().slice(0, 2000);
    if (!prompt) return '错误: Im2.0 缺少 prompt';

    drawing = true;
    if (S.logToolEvent) S.logToolEvent({ tool: TOOL_NAME, status: 'info', message: '开始生成图片，预计约 30 秒' });
    try {
      var payload = { prompt: prompt, dimension: cleanDimension(args.dimension) };
      if (negative) payload.negativePrompt = negative;
      var result = await api.generate(payload);
      var images = (result && result.images) || [];
      if (!images.length) return '错误: Im2.0 没有返回图片';
      var saved = S.addProjectImage ? S.addProjectImage({
        url: images[0],
        taskId: result.taskId || '',
        prompt: prompt,
        dimension: payload.dimension
      }) : null;
      if (S.logToolEvent) S.logToolEvent({ tool: TOOL_NAME, status: 'ok', message: '图片生成完成' });
      return 'Im2.0 已生成图片' + (saved ? '，已放入 images/' + saved.name : '') + '：\n\n![Im2.0 生成图](' + images[0] + ')';
    } catch (err) {
      console.error('Im2.0 failed:', err.code, err.message, err.stack);
      var message = errorText(err);
      if (S.logToolEvent) S.logToolEvent({ tool: TOOL_NAME, status: 'error', message: message });
      return '错误: ' + message;
    } finally {
      drawing = false;
    }
  }

  S.executeTool = function (call) {
    if (call && call.name === TOOL_NAME) return runDraw(call);
    return oldExecute(call);
  };
})(window.DzmmStudio);
