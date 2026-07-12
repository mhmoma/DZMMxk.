(function (S) {
  // ========== png-embed.js ==========
  var crcTable = null;
  
    function makeCrcTable() {
      var table = new Uint32Array(256);
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) {
          c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        }
        table[n] = c;
      }
      return table;
    }
  
    function crc32(buf) {
      if (!crcTable) crcTable = makeCrcTable();
      var c = 0xffffffff;
      for (var i = 0; i < buf.length; i++) {
        c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
      }
      return (c ^ 0xffffffff) >>> 0;
    }
  
    function readChunks(buffer) {
      var view = new DataView(buffer);
      var sig = view.getUint32(0);
      if (sig !== 0x89504e47) throw new Error('Invalid PNG');
      var chunks = [];
      var offset = 8;
      while (offset < buffer.byteLength) {
        var len = view.getUint32(offset);
        var type = String.fromCharCode(
          view.getUint8(offset + 4), view.getUint8(offset + 5),
          view.getUint8(offset + 6), view.getUint8(offset + 7)
        );
        var data = new Uint8Array(buffer, offset + 8, len);
        chunks.push({ name: type, data: data });
        offset += 12 + len;
        if (type === 'IEND') break;
      }
      return chunks;
    }
  
    function writeChunk(name, data) {
      var nameBytes = new TextEncoder().encode(name);
      var out = new Uint8Array(4 + 4 + data.length + 4);
      var view = new DataView(out.buffer);
      view.setUint32(0, data.length);
      out.set(nameBytes, 4);
      out.set(data, 8);
      var crcBuf = new Uint8Array(4 + data.length);
      crcBuf.set(nameBytes);
      crcBuf.set(data, 4);
      view.setUint32(8 + data.length, crc32(crcBuf));
      return out;
    }
  
    function createTextChunk(keyword, text) {
      var kw = new TextEncoder().encode(keyword + '\0');
      var body = new TextEncoder().encode(text);
      var data = new Uint8Array(kw.length + body.length);
      data.set(kw);
      data.set(body, kw.length);
      return { name: 'tEXt', data: data };
    }
  
    function defaultCoverPng() {
      var canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 600;
      var ctx = canvas.getContext('2d');
      var g = ctx.createLinearGradient(0, 0, 400, 600);
      g.addColorStop(0, '#ec4899');
      g.addColorStop(1, '#8b5cf6');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 400, 600);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('写卡工作室', 200, 300);
      return canvas.toDataURL('image/png');
    }
  
    function imageToPngDataUrl(dataUrl) {
      return new Promise(function (resolve, reject) {
        var img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = function () {
          var canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width || 400;
          canvas.height = img.naturalHeight || img.height || 600;
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = function () {
          reject(new Error('封面图片无法读取，请重新上传 jpg/png/webp 图片'));
        };
        img.src = dataUrl;
      });
    }
  
    S.embedCardInPng = function (pngBuffer, card) {
      var chunks = readChunks(pngBuffer);
      var filtered = chunks.filter(function (c) {
        return c.name !== 'tEXt' && c.name !== 'iTXt' && c.name !== 'zTXt';
      });
      var payload = btoa(unescape(encodeURIComponent(JSON.stringify(card))));
      var insert = [
        createTextChunk('ccv3', payload),
        createTextChunk('chara', payload)
      ];
      var iendIdx = filtered.findIndex(function (c) { return c.name === 'IEND'; });
      if (iendIdx < 0) iendIdx = filtered.length;
      filtered.splice.apply(filtered, [iendIdx, 0].concat(insert));
  
      var parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])];
      filtered.forEach(function (c) {
        parts.push(writeChunk(c.name, c.data));
      });
      var total = parts.reduce(function (n, p) { return n + p.length; }, 0);
      var out = new Uint8Array(total);
      var pos = 0;
      parts.forEach(function (p) {
        out.set(p, pos);
        pos += p.length;
      });
      return out.buffer;
    };
  
    S.dataUrlToBuffer = function (dataUrl) {
      var base64 = dataUrl.split(',')[1];
      var binary = atob(base64);
      var buf = new Uint8Array(binary.length);
      for (var i = 0; i < binary.length; i++) buf[i] = binary.charCodeAt(i);
      return buf.buffer;
    };
  
    S.getCoverBuffer = async function (project) {
      var src = project.coverDataUrl || defaultCoverPng();
      if (!/^data:image\/png[,;]/i.test(src)) src = await imageToPngDataUrl(src);
      return S.dataUrlToBuffer(src);
    };

  // ========== zip-export.js ==========
  function crc32(buf) {
      var table = S._crcTable;
      if (!table) {
        table = new Uint32Array(256);
        for (var n = 0; n < 256; n++) {
          var c = n;
          for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
          table[n] = c;
        }
        S._crcTable = table;
      }
      var c = 0xffffffff;
      for (var i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    }
  
    function u32(n) {
      var b = new Uint8Array(4);
      b[0] = n & 255; b[1] = (n >> 8) & 255; b[2] = (n >> 16) & 255; b[3] = (n >> 24) & 255;
      return b;
    }
  
    function u16(n) {
      var b = new Uint8Array(2);
      b[0] = n & 255; b[1] = (n >> 8) & 255;
      return b;
    }
  
    function makeLocalHeader(path, data) {
      var name = new TextEncoder().encode(path);
      var parts = [u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0), u32(crc32(data)), u32(data.length), u32(data.length), u16(name.length), u16(0), name, data];
      var len = parts.reduce(function (n, p) { return n + p.length; }, 0);
      var out = new Uint8Array(len);
      var pos = 0;
      parts.forEach(function (p) { out.set(p, pos); pos += p.length; });
      return { local: out, central: makeCentral(path, data, name) };
    }
  
    function makeCentral(path, data, name) {
      var parts = [u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0), u32(crc32(data)), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(0), name];
      var len = parts.reduce(function (n, p) { return n + p.length; }, 0);
      var out = new Uint8Array(len);
      var pos = 0;
      parts.forEach(function (p) { out.set(p, pos); pos += p.length; });
      return out;
    }
  
    S.createZip = function (files) {
      var locals = [];
      var centrals = [];
      files.forEach(function (f) {
        var data = new TextEncoder().encode(f.content);
        var chunk = makeLocalHeader(f.path, data);
        locals.push(chunk.local);
        centrals.push(chunk.central);
      });
      var centralSize = centrals.reduce(function (n, c) { return n + c.length; }, 0);
      var localSize = locals.reduce(function (n, c) { return n + c.length; }, 0);
      var end = new Uint8Array(22);
      var dv = new DataView(end.buffer);
      dv.setUint32(0, 0x06054b50, true);
      dv.setUint16(8, files.length, true);
      dv.setUint16(10, files.length, true);
      dv.setUint32(12, centralSize, true);
      dv.setUint32(16, localSize, true);
      var total = localSize + centralSize + 22;
      var out = new Uint8Array(total);
      var pos = 0;
      locals.forEach(function (l) { out.set(l, pos); pos += l.length; });
      centrals.forEach(function (c) { out.set(c, pos); pos += c.length; });
      out.set(end, pos);
      return out.buffer;
    };

  // ========== export.js ==========
  function safeName(name) {
      return (name || 'card').replace(/[\\/:*?"<>|]/g, '_');
    }
  
    function collectSourceFiles() {
      var base = S.wsRoot ? S.wsRoot() : S.workDir(S.state.project.meta.name);
      return S.listProjectFiles().map(function (fname) {
        return { path: base + fname, content: S.getFile(null, fname) };
      });
    }
  
    function syncBeforeExport() {
      if (S.flushActiveFile) S.flushActiveFile();
      if (S.syncLegacyFromFiles) S.syncLegacyFromFiles(S.state.project);
    }
  
    S.exportJson = async function () {
      syncBeforeExport();
      try {
        var card = await S.buildCardAsync(S.state.project);
        var name = safeName(card.name);
        S.downloadBlob(new Blob([JSON.stringify(card, null, 2)], { type: 'application/json' }), name + '.json');
      } catch (err) {
        console.error('JSON export failed:', err.message, err.stack);
        S.uiAlert('JSON 导出失败：' + err.message);
      }
    };
  
    S.exportYaml = function () {
      syncBeforeExport();
      var name = safeName(S.state.project.meta.name);
      var yaml = S.buildYamlString(S.state.project);
      S.downloadBlob(new Blob([yaml], { type: 'text/yaml' }), name + '.yaml');
    };
  
    S.exportPng = async function (skipValidate) {
      syncBeforeExport();
      var v = S.validateProject(S.state.project);
      if (!skipValidate && !v.ok) {
        S.uiAlert('无法导出：\n' + v.errors.join('\n'));
        return false;
      }
      if (!skipValidate && v.warnings.length) {
        var ok = await S.uiConfirm('上架提示：\n' + v.warnings.join('\n') + '\n\n仍要导出 PNG？', '导出 PNG', { okText: '继续导出' });
        if (!ok) return false;
      }
      try {
        var card = await S.buildCardAsync(S.state.project);
        var coverBuf = await S.getCoverBuffer(S.state.project);
        var outBuf = S.embedCardInPng(coverBuf, card);
        S.downloadBlob(new Blob([outBuf], { type: 'image/png' }), safeName(card.name) + '.png');
        return true;
      } catch (err) {
        console.error('PNG export failed:', err.message, err.stack);
        S.uiAlert('PNG 导出失败：' + err.message);
        return false;
      }
    };
  
    S.exportProjectZip = async function () {
      syncBeforeExport();
      var project = S.state.project;
      var name = safeName(project.meta.name);
      var card = await S.buildCardAsync(project);
      var files = collectSourceFiles();
      files.push({ path: name + '.yaml', content: S.buildYamlString(project) });
      files.push({ path: 'dist/' + name + '.json', content: JSON.stringify(card, null, 2) });
      S.downloadBlob(new Blob([S.createZip(files)], { type: 'application/zip' }), name + '_project.zip');
    };
  
    S.importJsonFile = function (file, onDone) {
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var card = JSON.parse(reader.result);
          if (card && card.role_card_config && S.loadPlayCard) {
            S.loadPlayCard(card, file.name);
            if (S.setAppView) S.setAppView('play');
            if (onDone) onDone(null);
            return;
          }
          S.importFromCard(card);
          if (onDone) onDone(null);
        } catch (err) {
          console.error('JSON import failed:', err.message, err.stack);
          if (onDone) onDone(err);
        }
      };
      reader.readAsText(file);
    };
  
    S.importFromCard = function (card) {
      var data = card.data || card;
      var entries = (data.character_book && data.character_book.entries) || [];
      var files = {};
      var bookSettings = {};
  
      entries.forEach(function (e) {
        if (!e.content) return;
        var c = (e.comment || '').toLowerCase();
        var fname = '';
        if (c.indexOf('生成器') >= 0) fname = '生成器设定.yaml';
        else if (c.indexOf('背景') >= 0) fname = '背景设定.yaml';
        else if (c.indexOf('规则') >= 0 || c.indexOf('rule') >= 0) fname = '规则.yaml';
        else if (c.indexOf('对话补充') >= 0) fname = '对话示例.md';
        else if (c.indexOf('角色') >= 0) {
          var slot = (e.comment || '主角').replace('角色设定_', '').replace('角色设定', '主角') || '主角';
          fname = '角色设定_' + slot + '.yaml';
        }
        if (!fname) fname = (e.comment || '世界书条目') + '.yaml';
        files[fname] = e.content;
        bookSettings[fname] = { enabled: e.enabled !== false, constant: e.constant !== false, keys: Array.isArray(e.keys) ? e.keys : [] };
      });
      if (data.first_mes || card.first_mes) files['开场白.md'] = data.first_mes || card.first_mes;
      if (data.scenario || card.scenario) files['情景.yaml'] = data.scenario || card.scenario;
      if (data.mes_example || card.mes_example) files['对话示例.md'] = data.mes_example || card.mes_example;
      if (data.creator_notes || card.creatorcomment) files['创作者注释.md'] = data.creator_notes || card.creatorcomment;
  
      var project = {
        meta: {
          name: data.name || card.name || '已导入作品',
          creator: data.creator || '',
          characterVersion: data.character_version || '1.0',
          cardType: Object.keys(files).filter(function (k) { return k.indexOf('角色设定_') === 0; }).length > 1 ? 'multi' : 'single',
          tags: (data.tags || []).join(', '),
          talkativeness: (data.extensions && data.extensions.talkativeness) || '0.5'
        },
        files: files,
        sections: S.DEFAULT_PROJECT().sections,
        characters: [],
        extraEntries: [],
        bookSettings: bookSettings,
        fields: {
          system_prompt: data.system_prompt || '',
          post_history_instructions: data.post_history_instructions || '',
          personality: data.personality || ''
        },
        coverDataUrl: S.state.project.coverDataUrl
      };
      S.migrateProjectToFiles(project);
      if (S.wsInitFromProject) S.wsInitFromProject(project);
      S.state.activeFile = S.listProjectFiles()[0] || null;
      S.setProject(project, 'files');
    };

  // ========== download-ui.js ==========
  var downloadUi = null;
  
    function ensureDownloadUi() {
      if (downloadUi) return downloadUi;
      var root = document.createElement('div');
      root.className = 'download-overlay';
      root.hidden = true;
      root.innerHTML =
        '<div class="download-panel" role="dialog" aria-label="导出完成">' +
        '<h3>导出完成</h3>' +
        '<p id="downloadHint">如果浏览器没有自动下载，请手动点击下面的按钮。</p>' +
        '<div class="download-actions">' +
        '<button type="button" class="btn primary" id="downloadManual">下载文件</button>' +
        '<button type="button" class="btn secondary" id="downloadOpen">新标签打开</button>' +
        '<button type="button" class="btn ghost" id="downloadClose">关闭</button>' +
        '</div></div>';
      document.body.appendChild(root);
      downloadUi = {
        root: root,
        hint: root.querySelector('#downloadHint'),
        manual: root.querySelector('#downloadManual'),
        open: root.querySelector('#downloadOpen'),
        close: root.querySelector('#downloadClose'),
        url: '',
        filename: ''
      };
      downloadUi.manual.addEventListener('click', function () {
        triggerDownload(downloadUi.url, downloadUi.filename);
      });
      downloadUi.open.addEventListener('click', function () {
        window.open(downloadUi.url, '_blank', 'noopener');
      });
      downloadUi.close.addEventListener('click', closeDownloadUi);
      return downloadUi;
    }
  
    function closeDownloadUi() {
      if (!downloadUi) return;
      downloadUi.root.hidden = true;
      if (downloadUi.url) URL.revokeObjectURL(downloadUi.url);
      downloadUi.url = '';
      downloadUi.filename = '';
    }
  
    function triggerDownload(url, filename) {
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { a.remove(); }, 250);
    }
  
    S.downloadBlob = function (blob, filename) {
      var url = URL.createObjectURL(blob);
      triggerDownload(url, filename);
      var ui = ensureDownloadUi();
      if (ui.url) URL.revokeObjectURL(ui.url);
      ui.url = url;
      ui.filename = filename;
      ui.hint.textContent = '已生成 ' + (blob.type || '文件') + '：' + filename + '。如果没有自动下载，请手动下载；PNG 也可以新标签打开后保存。';
      ui.root.hidden = false;
    };
})(window.DzmmStudio);
