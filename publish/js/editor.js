(function (S) {
  var els = {};
  var editorDirty = false;
  var editorRev = 0;

  S.initEditor = function () {
    els.tree = document.getElementById('fileTree');
    els.editor = document.getElementById('fileEditor');
    els.title = document.getElementById('editorTitle');
    var newBtn = document.getElementById('btnNewFile');
    if (newBtn) newBtn.addEventListener('click', S.promptNewFile);
    if (els.editor) {
      if (S.initEditorHighlight) S.initEditorHighlight(els.editor);
      els.editor.addEventListener('input', function () {
        editorDirty = true;
        if (S.updateEditorHighlight) S.updateEditorHighlight(S.state.activeFile);
        clearTimeout(S._saveFileTimer);
        S._saveFileTimer = setTimeout(function () {
          if (!S.state.activeFile || !editorDirty) return;
          S.setProjectFile(S.state.activeFile, els.editor.value, { source: 'user' });
          editorDirty = false;
          editorRev = S.wsGetRev ? S.wsGetRev() : 0;
        }, 400);
      });
    }

    if (S.wsOnChange) {
      S.wsOnChange(function (ev) {
        S.renderFileTree();
        var active = S.state.activeFile;
        var fromAi = ev.meta && ev.meta.source === 'ai';
        if (!ev.file || ev.file === active) {
          S.syncEditorFromFile(ev.file || active, fromAi || !!(ev.meta && ev.meta.streaming));
        }
        S.renderPreview();
        S.renderWorkflow();
      });
    }

    document.getElementById('btnExportJson').addEventListener('click', S.exportJson);
    document.getElementById('btnExportYaml').addEventListener('click', S.exportYaml);
    document.getElementById('btnExportZip').addEventListener('click', S.exportProjectZip);
    document.getElementById('btnExportPng').addEventListener('click', function () { S.exportPng(false); });
    document.getElementById('coverInput').addEventListener('change', S.onCoverSelected);
    document.getElementById('importJson').addEventListener('change', function (e) {
      var file = e.target.files[0];
      if (!file) return;
      S.importJsonFile(file, function (err) {
        if (err) S.uiAlert('导入失败');
        else S.renderAll();
      });
      e.target.value = '';
    });
    S.initWorkspaceTabs();
    S.renderFileTree();
    S.syncEditorFromFile();
  };

  S.initWorkspaceTabs = function () {
    var tabs = document.querySelectorAll('[data-ws-tab]');
    var filesPane = document.getElementById('wsFilesPane');
    var previewPane = document.getElementById('wsPreviewPane');
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        tabs.forEach(function (t) { t.classList.remove('active'); });
        tab.classList.add('active');
        var key = tab.getAttribute('data-ws-tab');
        if (filesPane) filesPane.hidden = key !== 'files';
        if (previewPane) previewPane.hidden = key !== 'preview';
        if (key === 'preview') {
          if (S.flushActiveFile) S.flushActiveFile();
          S.renderPreview();
        }
      });
    });
  };

  S.renderFileTree = function () {
    if (!els.tree) return;
    var names = S.listProjectFiles();
    var imageHtml = S.renderImageTree ? S.renderImageTree() : '';
    var root = S.wsRoot ? S.wsRoot() : '';
    if (!names.length && !imageHtml) {
      els.tree.innerHTML = '<p class="file-tree-empty">暂无文件<br><span class="ws-root">' + esc(root || '工作区') + '</span></p>';
      return;
    }
    var active = S.state.activeFile;
    var head = root ? '<p class="ws-root-label">' + esc(root) + '</p>' : '';
    els.tree.innerHTML = head + names.map(function (name) {
      var cls = 'file-item' + (name === active ? ' active' : '');
      return '<button type="button" class="' + cls + '" data-file="' + escAttr(name) + '">' + esc(name) + '</button>';
    }).join('') + imageHtml;
    els.tree.querySelectorAll('.file-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        S.selectFile(btn.getAttribute('data-file'));
      });
    });
    els.tree.querySelectorAll('.image-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (S.selectProjectImage) S.selectProjectImage(btn.getAttribute('data-image-id'));
      });
    });
  };

  S.selectFile = function (name) {
    if (editorDirty && S.state.activeFile && els.editor) {
      S.setProjectFile(S.state.activeFile, els.editor.value, { source: 'user' });
      editorDirty = false;
    }
    S.state.activeFile = name;
    S.state.activeImageId = null;
    S.renderFileTree();
    S.syncEditorFromFile(name, true);
  };

  S.syncEditorFromFile = function (name, force) {
    if (!els.editor) return;
    name = name || S.state.activeFile;
    var rev = S.wsGetRev ? S.wsGetRev() : 0;
    if (!name) {
      els.editor.value = '';
      els.editor.disabled = true;
      els.editor.placeholder = '工作区暂无文件';
      if (els.title) els.title.textContent = S.wsRoot ? S.wsRoot() : '工作区';
      if (S.updateEditorHighlight) S.updateEditorHighlight('');
      return;
    }
    els.editor.disabled = false;
    els.editor.placeholder = '';
    var content = S.getFile(S.state.project, name);
    if (force || !editorDirty || rev !== editorRev) {
      els.editor.value = content;
      editorDirty = false;
      editorRev = rev;
    }
    var root = S.wsRoot ? S.wsRoot() : '作品/';
    if (els.title) els.title.textContent = root + name;
    if (S.updateEditorHighlight) S.updateEditorHighlight(name);
  };

  S.promptNewFile = function () {
    S.uiPrompt('请输入新建文件名。', '', {
      title: '新建文件',
      placeholder: '例如 背景设定.yaml'
    }).then(function (name) {
      if (!name || !String(name).trim()) return;
      name = String(name).trim();
      S.setProjectFile(name, '', { select: true, source: 'user' });
      S.syncEditorFromFile(name, true);
      if (els.editor) els.editor.focus();
    });
  };

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  }

  function escAttr(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  }

  S.onCoverSelected = function (e) {
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var p = S.state.project;
      p.coverDataUrl = reader.result;
      S.setProject(p, 'cover');
      S.renderPreview();
      S.renderWorkflow();
    };
    reader.readAsDataURL(file);
  };

  S.renderAll = function () {
    S.renderFileTree();
    S.syncEditorFromFile(null, true);
    S.renderPreview();
    S.renderWorkflow();
  };

  S.renderNav = S.renderFileTree;

  S.flushActiveFile = function () {
    var el = document.getElementById('fileEditor');
    if (!el || !S.state.activeFile) return;
    S.setProjectFile(S.state.activeFile, el.value, { source: 'user' });
    editorDirty = false;
    editorRev = S.wsGetRev ? S.wsGetRev() : 0;
  };
})(window.DzmmStudio);
