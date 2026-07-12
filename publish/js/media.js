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

  function cleanDimension(value) {
    return ['1:1', '2:3', '3:2'].indexOf(value) >= 0 ? value : '1:1';
  }

  function errorText(err) {
    var msg = (err && err.message) || '未知错误';
    if (/401|403|unauthorized|forbidden/i.test(msg)) return 'API 密钥无效或权限不足';
    if (/429|rate/i.test(msg)) return '请求过快，请稍后重试';
    if (/timeout|network/i.test(msg)) return '网络超时或服务繁忙，请稍后重试';
    return msg;
  }

  async function runDraw(args) {
    if (drawing) return '错误: 图像生成中，请等待当前图片完成';
    if (!S.generateOpenAiImage) return '错误: 图像生成功能未就绪';
    args = args || {};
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

  if (S.registerAgentTool) {
    S.registerAgentTool({
      type: 'function',
      function: {
        name: 'Im2.0',
        description: 'Generate an image for cover art, character portrait, or scene. Prompt must be English. Say in Chinese first: 正在调用 Im2.0，预计约 30 秒。',
        parameters: {
          type: 'object',
          properties: {
            prompt: { type: 'string', description: 'English image prompt' },
            dimension: { type: 'string', enum: ['1:1', '2:3', '3:2'], description: 'Aspect ratio' },
            negativePrompt: { type: 'string', description: 'English negative prompt (optional)' }
          },
          required: ['prompt']
        }
      }
    }, runDraw);
  }
})(window.DzmmStudio);
