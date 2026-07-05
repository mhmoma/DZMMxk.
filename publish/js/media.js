(function (S) {
  // ========== image-assets.js ==========
  var overlay = null;
  
    function esc(s) {
      return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    }
  
    function images() {
      var p = S.state.project;
      if (!Array.isArray(p.images)) p.images = [];
      return p.images;
    }
  
    function stamp() {
      var d = new Date();
      function p(n) { return String(n).padStart(2, '0'); }
      return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
    }
  
    function findImage(id) {
      return images().find(function (it) { return it.id === id; }) || null;
    }
  
    function ensureOverlay() {
      if (overlay) return overlay;
      overlay = document.createElement('div');
      overlay.className = 'image-asset-overlay';
      overlay.hidden = true;
      overlay.innerHTML =
        '<div class="image-asset-panel" role="dialog" aria-label="图像预览">' +
          '<div class="image-asset-head"><strong id="imageAssetTitle">图像</strong><button type="button" class="btn ghost small" data-img-action="close">关闭</button></div>' +
          '<div class="image-asset-body"><img id="imageAssetPreview" alt="生成图"><p id="imageAssetPrompt"></p></div>' +
          '<div class="image-asset-actions">' +
            '<button type="button" class="btn primary" data-img-action="cover">设为封面</button>' +
            '<button type="button" class="btn secondary" data-img-action="download">下载</button>' +
            '<button type="button" class="btn ghost" data-img-action="open">打开原图</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(overlay);
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) hideOverlay();
        var btn = e.target.closest('[data-img-action]');
        if (!btn) return;
        var id = overlay.getAttribute('data-image-id');
        var action = btn.getAttribute('data-img-action');
        if (action === 'close') hideOverlay();
        if (action === 'cover') S.setProjectImageAsCover(id);
        if (action === 'download') S.downloadProjectImage(id);
        if (action === 'open') {
          var item = findImage(id);
          if (item) window.open(item.url, '_blank', 'noopener');
        }
      });
      return overlay;
    }
  
    function hideOverlay() {
      if (overlay) overlay.hidden = true;
    }
  
    S.listProjectImages = function () {
      return images().slice();
    };
  
    S.addProjectImage = function (data) {
      var p = S.state.project;
      var item = {
        id: 'img' + Date.now(),
        name: 'im20-' + stamp() + '.png',
        url: data.url,
        taskId: data.taskId || '',
        prompt: data.prompt || '',
        dimension: data.dimension || '1:1',
        createdAt: new Date().toISOString()
      };
      images().unshift(item);
      S.state.activeImageId = item.id;
      S.setProject(p, 'images');
      if (S.renderFileTree) S.renderFileTree();
      return item;
    };
  
    S.renderImageTree = function () {
      var list = images();
      if (!list.length) return '';
      var html = '<div class="file-folder">images/</div>';
      return html + list.map(function (it) {
        var cls = 'image-item' + (it.id === S.state.activeImageId ? ' active' : '');
        return '<button type="button" class="' + cls + '" data-image-id="' + esc(it.id) + '">' +
          '<span class="image-dot"></span><span>' + esc(it.name) + '</span></button>';
      }).join('');
    };
  
    S.selectProjectImage = function (id) {
      var item = findImage(id);
      if (!item) return;
      S.state.activeImageId = id;
      S.state.activeFile = null;
      if (S.renderFileTree) S.renderFileTree();
      var ui = ensureOverlay();
      ui.setAttribute('data-image-id', id);
      ui.querySelector('#imageAssetTitle').textContent = 'images/' + item.name;
      ui.querySelector('#imageAssetPreview').src = item.url;
      ui.querySelector('#imageAssetPrompt').textContent = item.prompt || '无提示词记录';
      ui.hidden = false;
    };
  
    S.setProjectImageAsCover = function (id) {
      var item = findImage(id);
      if (!item) return;
      var p = S.state.project;
      p.coverDataUrl = item.url;
      S.setProject(p, 'cover');
      if (S.renderPreview) S.renderPreview();
      if (S.renderWorkflow) S.renderWorkflow();
      if (S.uiAlert) S.uiAlert('已设为封面。');
    };
  
    S.downloadProjectImage = function (id) {
      var item = findImage(id);
      if (!item) return;
      var a = document.createElement('a');
      a.href = item.url;
      a.download = item.name;
      a.target = '_blank';
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { a.remove(); }, 250);
    };

  // ========== draw-tool.js ==========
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

    function cleanDimension(value) {
      return ['1:1', '2:3', '3:2'].indexOf(value) >= 0 ? value : '1:1';
    }

    function looksLikeFakeDraw(text) {
      var s = String(text || '');
      return s.indexOf(TOOL_NAME) >= 0 && /已生成|生成图|正在调用|images\/im20-|image_url|tool_result/.test(s);
    }

    function errorText(err) {
      var msg = (err && err.message) || '未知错误';
      if (/401|403|unauthorized|forbidden/i.test(msg)) return 'API 密钥无效或权限不足';
      if (/429|rate/i.test(msg)) return '请求过快，请稍后重试';
      if (/timeout|network/i.test(msg)) return '网络超时或服务繁忙，请稍后重试';
      return msg;
    }

    async function runDraw(call) {
      if (drawing) return '错误: 图像生成中，请等待当前图片完成';
      if (!S.generateOpenAiImage) return '错误: 图像生成功能未就绪';
      var args = S.parseToolArgs ? S.parseToolArgs(call.name, call.raw) : {};
      var prompt = String(args.prompt || '').trim().slice(0, 2000);
      var negative = String(args.negativePrompt || '').trim().slice(0, 2000);
      if (!prompt) return '错误: 缺少 prompt';

      drawing = true;
      if (S.logToolEvent) S.logToolEvent({ tool: TOOL_NAME, status: 'info', message: '开始生成图片，预计约 30 秒' });
      try {
        var dimension = cleanDimension(args.dimension);
        var url = await S.generateOpenAiImage(prompt, dimension, negative);
        var saved = S.addProjectImage ? S.addProjectImage({
          url: url,
          taskId: '',
          prompt: prompt,
          dimension: dimension
        }) : null;
        if (S.logToolEvent) S.logToolEvent({ tool: TOOL_NAME, status: 'ok', message: '图片生成完成' });
        return '已生成图片' + (saved ? '，已放入 images/' + saved.name : '') + '：\n\n![生成图](' + url + ')';
      } catch (err) {
        console.error('image generation failed:', err.message, err.stack);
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
