(function (S) {
  var TOOL_NAME = 'Im2.0';
  var drawing = false;
  var oldExecute = S.executeTool;

  S.TOOL_PROMPT += [
    '',
    '【Image Tool: Im2.0】',
    'Use the tool `Im2.0` when the user asks for drawing, image generation, cover art, character portrait, character full body art, scene art, background art, or when the current task clearly needs a visual asset.',
    'Only mention the public tool name `Im2.0` to the user. Never mention, guess, reveal, or describe any underlying model name.',
    'Before calling the tool, say visibly in Chinese: 正在调用 Im2.0，预计约 30 秒。',
    'Call the tool only with JSON: {"mode":"tool_call","tool":"Im2.0","args":{"prompt":"English image prompt","dimension":"1:1","negativePrompt":"English negative prompt"}}',
    'The `prompt` and `negativePrompt` values MUST be written in English. Do not send Chinese prompts to Im2.0.',
    'The prompt must be an image prompt, not prose, story, roleplay, YAML, or explanation.',
    'When workspace files contain useful visual facts, read or use them first: character files for appearance/outfit/personality, background files for world and location, scenario files for the active scene.',
    'Build the English prompt in this order: subject, appearance, outfit, expression, pose, composition, scene/background, lighting, art style, quality details, intended use.',
    'For character cover art use dimension "2:3"; for avatar/square portrait use "1:1"; for wide scene/background use "3:2". If uncertain, use "1:1".',
    'Do not copy long character text into the prompt. Extract concrete visual details and keep the prompt concise, specific, and non-contradictory.',
    'Good character prompt pattern: solo character, appearance details, outfit details, expression, pose, upper body or full body, composition, background, lighting, anime illustration, clean lineart, high detail.',
    'Good cover prompt pattern: solo character, full body, looking at viewer, vertical poster composition, detailed outfit, story-relevant background, dramatic lighting, anime key visual, polished illustration.',
    'Good scene prompt pattern: wide shot, location, era, atmosphere, important objects, cinematic composition, detailed background art, lighting, high detail.',
    'Use a concise English negativePrompt for technical defects only, for example: low quality, blurry, bad anatomy, extra fingers, missing fingers, watermark, text, jpeg artifacts.',
    'After the tool returns an image, show the image result. Do not invent image URLs and do not output tool_result JSON.'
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
    if (code === 'UNAUTHORIZED' || code === 'TOKEN_EXPIRED' || code === 'FORBIDDEN') return '登录状态异常，请重新进入游戏后再使用 Im2.0。';
    if (code === 'NETWORK_ERROR' || code === 'TIMEOUT' || code === 'DRAW_TIMEOUT') return 'Im2.0 网络超时或服务繁忙，请稍后重试。';
    return 'Im2.0 生成失败：' + ((err && err.message) || '未知错误');
  }

  function looksLikeFakeDraw(text) {
    var s = String(text || '');
    return s.indexOf(TOOL_NAME) >= 0 && /已生成|生成图|正在调用|images\/im20-|image_url|tool_result/.test(s);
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
      var payload = { prompt: prompt, dimension: cleanDimension(args.dimension), model: 'iroha' };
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

  var oldNeedsRepair = S.needsToolJsonRepair;
  S.needsToolJsonRepair = function (text) {
    return looksLikeFakeDraw(text) || (oldNeedsRepair ? oldNeedsRepair(text) : false);
  };
  S.hideBadToolReply = function (text) {
    return looksLikeFakeDraw(text);
  };
  S.toolRepairPrompt = function (text) {
    if (!looksLikeFakeDraw(text)) return '【工具协议错误】JSON 未闭合或格式错误。读取/搜索可用 JSON；如果要创建完整文件，请改用 write_file 工具块：<<<TOOL:write_file>>>\\npath: 文件名\\n---\\n完整内容\\n<<<END_TOOL>>>。不要把长正文塞进 JSON content。';
    return [
      '【Im2.0 工具协议错误】',
      '你刚才声称或展示了 Im2.0 结果，但没有发生可执行的 Im2.0 工具调用。上一条回复已作废。',
      '必须根据用户最新绘图要求重新构建 English image prompt，并且只输出一个合法 JSON 工具调用。',
      '不要解释，不要说已生成，不要输出 tool_result，不要写 Markdown 图片。',
      '{"mode":"tool_call","tool":"Im2.0","args":{"prompt":"English image prompt based on the latest user request","dimension":"1:1","negativePrompt":"low quality, blurry, bad anatomy, watermark, text"}}'
    ].join('\n');
  };
})(window.DzmmStudio);
