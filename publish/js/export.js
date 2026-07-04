(function (S) {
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

  function showDownloadUi(url, filename, type) {
    var ui = ensureDownloadUi();
    if (ui.url) URL.revokeObjectURL(ui.url);
    ui.url = url;
    ui.filename = filename;
    ui.hint.textContent = '已生成 ' + type + '：' + filename + '。如果没有自动下载，请手动下载；PNG 也可以新标签打开后保存。';
    ui.root.hidden = false;
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    triggerDownload(url, filename);
    showDownloadUi(url, filename, blob.type || '文件');
  }

  function safeName(name) {
    return (name || 'card').replace(/[\\/:*?"<>|]/g, '_');
  }

  function collectSourceFiles() {
    var base = S.wsRoot ? S.wsRoot() : S.workDir(S.state.project.meta.name);
    return S.listProjectFiles().map(function (fname) {
      return { path: base + fname, content: S.getFile(null, fname) };
    });
  }

  S.exportJson = function () {
    var card = S.buildCard(S.state.project);
    var name = safeName(card.name);
    downloadBlob(new Blob([JSON.stringify(card, null, 2)], { type: 'application/json' }), name + '.json');
  };

  S.exportYaml = function () {
    var name = safeName(S.state.project.meta.name);
    var yaml = S.buildYamlString(S.state.project);
    downloadBlob(new Blob([yaml], { type: 'text/yaml' }), name + '.yaml');
  };

  S.exportPng = async function (skipValidate) {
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
      var card = S.buildCard(S.state.project);
      var coverBuf = await S.getCoverBuffer(S.state.project);
      var outBuf = S.embedCardInPng(coverBuf, card);
      downloadBlob(new Blob([outBuf], { type: 'image/png' }), safeName(card.name) + '.png');
      return true;
    } catch (err) {
      console.error('PNG export failed:', err.message, err.stack);
      S.uiAlert('PNG 导出失败：' + err.message);
      return false;
    }
  };

  S.exportProjectZip = function () {
    var project = S.state.project;
    var name = safeName(project.meta.name);
    var card = S.buildCard(project);
    var files = collectSourceFiles();
    files.push({ path: name + '.yaml', content: S.buildYamlString(project) });
    files.push({ path: 'dist/' + name + '.json', content: JSON.stringify(card, null, 2) });
    downloadBlob(new Blob([S.createZip(files)], { type: 'application/zip' }), name + '_project.zip');
  };

  S.importJsonFile = function (file, onDone) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        S.importFromCard(JSON.parse(reader.result));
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
})(window.DzmmStudio);
