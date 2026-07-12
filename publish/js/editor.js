(function (S) {
  // ========== editor.js ==========
  var els = {};
    var editorDirty = false;
    var editorRev = 0;
    var editorChrome = {
      gutter: null,
      findBar: null,
      findInput: null,
      findCount: null,
      statusPos: null,
      statusLines: null,
      currentLine: 1,
      aiLines: {},
      aiTimer: null,
      findOpen: false,
      lineHeight: 19.2,
      padTop: 12
    };

    function editorLines(text) {
      var s = String(text || '');
      if (!s) return [''];
      return s.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    }

    function cursorLineCol(el) {
      if (!el) return { line: 1, col: 1 };
      var val = el.value || '';
      var pos = el.selectionStart || 0;
      var line = 1;
      var col = 1;
      for (var i = 0; i < pos; i++) {
        if (val.charAt(i) === '\n') {
          line++;
          col = 1;
        } else {
          col++;
        }
      }
      return { line: line, col: col };
    }

    function markAiChangedLines(file, prevText, nextText) {
      if (!file) return;
      var oldRows = editorLines(prevText);
      var newRows = editorLines(nextText);
      var max = Math.max(oldRows.length, newRows.length);
      var changed = [];
      for (var i = 0; i < max; i++) {
        if (oldRows[i] !== newRows[i]) changed.push(i + 1);
      }
      if (!changed.length) return;
      editorChrome.aiLines[file] = changed;
      clearTimeout(editorChrome.aiTimer);
      editorChrome.aiTimer = setTimeout(function () {
        editorChrome.aiLines = {};
        refreshEditorChrome();
        if (S.updateEditorHighlight) S.updateEditorHighlight();
      }, 5000);
      refreshEditorChrome();
      if (S.updateEditorHighlight) S.updateEditorHighlight();
    }

    function refreshGutter(text, activeLine) {
      var gutter = editorChrome.gutter;
      if (!gutter) return;
      var lines = editorLines(text);
      var file = S.state.activeFile || '';
      var aiSet = {};
      (editorChrome.aiLines[file] || []).forEach(function (n) { aiSet[n] = true; });
      gutter.innerHTML = lines.map(function (_, i) {
        var n = i + 1;
        var cls = 'gutter-line';
        if (n === activeLine) cls += ' active';
        if (aiSet[n]) cls += ' ai-changed';
        return '<div class="' + cls + '">' + n + '</div>';
      }).join('');
    }

    function refreshStatusBar(text, line, col) {
      if (editorChrome.statusPos) {
        editorChrome.statusPos.textContent = '第 ' + line + ' 行，第 ' + col + ' 列';
      }
      if (editorChrome.statusLines) {
        var n = editorLines(text).length;
        editorChrome.statusLines.textContent = '共 ' + n + ' 行';
      }
    }

    function refreshEditorChrome() {
      var editor = els.editor;
      if (!editor || editor.disabled) return;
      var text = editor.value || '';
      var lc = cursorLineCol(editor);
      editorChrome.currentLine = lc.line;
      var scrollTop = editor.scrollTop || 0;
      refreshGutter(text, lc.line);
      refreshStatusBar(text, lc.line, lc.col);
      if (editorChrome.gutter) editorChrome.gutter.scrollTop = scrollTop;
    }

    function scrollEditorToLine(line) {
      var editor = els.editor;
      if (!editor || line < 1) return;
      var lh = editorChrome.lineHeight;
      var pt = editorChrome.padTop;
      var top = pt + (line - 1) * lh - editor.clientHeight / 2 + lh;
      editor.scrollTop = Math.max(0, top);
      refreshEditorChrome();
    }

    S.gotoEditorLine = function (line) {
      var editor = els.editor;
      if (!editor || editor.disabled) return false;
      line = parseInt(line, 10);
      var lines = editorLines(editor.value);
      if (!line || line > lines.length) return false;
      var pos = 0;
      for (var i = 0; i < line - 1; i++) pos += lines[i].length + 1;
      editor.focus();
      editor.setSelectionRange(pos, pos + lines[line - 1].length);
      scrollEditorToLine(line);
      refreshEditorChrome();
      return true;
    };

    function findMatches(text, query) {
      if (!query) return [];
      var low = text.toLowerCase();
      var q = query.toLowerCase();
      var out = [];
      var i = 0;
      while (i < low.length) {
        var hit = low.indexOf(q, i);
        if (hit < 0) break;
        out.push({ start: hit, end: hit + query.length });
        i = hit + (query.length || 1);
      }
      return out;
    }

    function updateFindCount() {
      var editor = els.editor;
      var input = editorChrome.findInput;
      var countEl = editorChrome.findCount;
      if (!editor || !input || !countEl) return [];
      var q = input.value;
      if (!q) {
        countEl.textContent = '';
        return [];
      }
      var matches = findMatches(editor.value, q);
      countEl.textContent = matches.length ? matches.length + ' 处' : '无匹配';
      return matches;
    }

    function findStep(backward) {
      var editor = els.editor;
      var input = editorChrome.findInput;
      if (!editor || !input) return;
      var q = input.value;
      if (!q) return;
      var matches = findMatches(editor.value, q);
      if (!matches.length) {
        updateFindCount();
        return;
      }
      var from = backward ? editor.selectionStart - 1 : editor.selectionEnd;
      var idx = -1;
      if (backward) {
        for (var i = matches.length - 1; i >= 0; i--) {
          if (matches[i].start < from) { idx = i; break; }
        }
        if (idx < 0) idx = matches.length - 1;
      } else {
        for (var j = 0; j < matches.length; j++) {
          if (matches[j].start >= from) { idx = j; break; }
        }
        if (idx < 0) idx = 0;
      }
      var m = matches[idx];
      editor.focus();
      editor.setSelectionRange(m.start, m.end);
      var before = editor.value.slice(0, m.start);
      scrollEditorToLine(editorLines(before).length);
      if (editorChrome.findCount) {
        editorChrome.findCount.textContent = (idx + 1) + ' / ' + matches.length;
      }
    }

    function openFindBar(selectWord) {
      var bar = editorChrome.findBar;
      var input = editorChrome.findInput;
      var editor = els.editor;
      if (!bar || !input || !editor) return;
      bar.hidden = false;
      editorChrome.findOpen = true;
      if (selectWord && editor.selectionStart < editor.selectionEnd) {
        input.value = editor.value.slice(editor.selectionStart, editor.selectionEnd);
      } else if (!input.value && editor.selectionStart < editor.selectionEnd) {
        input.value = editor.value.slice(editor.selectionStart, editor.selectionEnd);
      }
      input.focus();
      input.select();
      updateFindCount();
    }

    function closeFindBar() {
      if (editorChrome.findBar) editorChrome.findBar.hidden = true;
      editorChrome.findOpen = false;
      if (els.editor) els.editor.focus();
      refreshEditorChrome();
    }

    function promptGotoLine() {
      var editor = els.editor;
      if (!editor || editor.disabled) return;
      var total = editorLines(editor.value).length;
      var lc = cursorLineCol(editor);
      S.uiPrompt('跳转到行号（1–' + total + '）', String(lc.line), {
        title: '转到行',
        placeholder: '行号'
      }).then(function (raw) {
        if (raw == null || raw === '') return;
        var n = parseInt(String(raw).trim(), 10);
        if (!n || n < 1 || n > total) {
          S.uiAlert('行号无效，请输入 1 到 ' + total + ' 之间的数字。');
          return;
        }
        S.gotoEditorLine(n);
      });
    }

    function bindEditorChrome() {
      var editor = els.editor;
      if (!editor) return;
      editorChrome.gutter = document.getElementById('fileEditorGutter');
      editorChrome.findBar = document.getElementById('editorFindBar');
      editorChrome.findInput = document.getElementById('editorFindInput');
      editorChrome.findCount = document.getElementById('editorFindCount');
      editorChrome.statusPos = document.getElementById('editorStatusPos');
      editorChrome.statusLines = document.getElementById('editorStatusLines');

      editor.addEventListener('scroll', function () {
        if (S.updateEditorHighlight) S.updateEditorHighlight();
        refreshEditorChrome();
      });
      editor.addEventListener('click', function () {
        refreshEditorChrome();
        if (S.updateEditorHighlight) S.updateEditorHighlight();
      });
      editor.addEventListener('keyup', function () {
        refreshEditorChrome();
        if (S.updateEditorHighlight) S.updateEditorHighlight();
      });
      editor.addEventListener('mouseup', function () {
        refreshEditorChrome();
        if (S.updateEditorHighlight) S.updateEditorHighlight();
      });

      editor.addEventListener('keydown', function (e) {
        if (e.ctrlKey && e.key === 'f') {
          e.preventDefault();
          openFindBar(true);
          return;
        }
        if (e.ctrlKey && e.key === 'g') {
          e.preventDefault();
          promptGotoLine();
          return;
        }
        if (editorChrome.findOpen && e.key === 'Escape') {
          e.preventDefault();
          closeFindBar();
        }
      });

      var findPrev = document.getElementById('editorFindPrev');
      var findNext = document.getElementById('editorFindNext');
      var findClose = document.getElementById('editorFindClose');
      if (editorChrome.findInput) {
        editorChrome.findInput.addEventListener('input', updateFindCount);
        editorChrome.findInput.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            findStep(e.shiftKey);
          }
          if (e.key === 'Escape') {
            e.preventDefault();
            closeFindBar();
          }
        });
      }
      if (findPrev) findPrev.addEventListener('click', function () { findStep(true); });
      if (findNext) findNext.addEventListener('click', function () { findStep(false); });
      if (findClose) findClose.addEventListener('click', closeFindBar);

      var reloadDisk = document.getElementById('editorReloadDisk');
      if (reloadDisk) reloadDisk.addEventListener('click', function () {
        if (S.reloadActiveFileFromDisk) S.reloadActiveFileFromDisk();
      });
      var useDisk = document.getElementById('editorDiskUseDisk');
      var keepEditor = document.getElementById('editorDiskKeepEditor');
      if (useDisk) useDisk.addEventListener('click', function () {
        if (S.reloadActiveFileFromDisk) S.reloadActiveFileFromDisk();
      });
      if (keepEditor) keepEditor.addEventListener('click', function () {
        var name = S.state.activeFile;
        if (!name || !S.diskMeta || !S.diskMeta.conflicts) return;
        var c = S.diskMeta.conflicts[name];
        if (S.localFsIgnoreDiskVersion) {
          S.localFsIgnoreDiskVersion(name, c && c.mtime, c && c.disk);
        } else {
          delete S.diskMeta.conflicts[name];
          if (S.hideEditorDiskBanner) S.hideEditorDiskBanner(name);
          if (S.renderEditorDiskStatus) S.renderEditorDiskStatus();
        }
      });

      refreshEditorChrome();
      if (S.renderEditorDiskStatus) S.renderEditorDiskStatus();
    }

    S.isEditorDirty = function (name) {
      if (!name || name !== S.state.activeFile) return false;
      return editorDirty;
    };

    S.renderEditorDiskStatus = function () {
      var el = document.getElementById('editorDiskStatus');
      var btn = document.getElementById('editorReloadDisk');
      if (!el) return;
      if (!S.localFs || !S.localFs.enabled) {
        el.textContent = '离线';
        el.dataset.state = 'off';
        if (btn) btn.hidden = true;
        return;
      }
      var file = S.state.activeFile;
      if (!file) {
        el.textContent = '磁盘';
        el.dataset.state = 'idle';
        if (btn) btn.hidden = true;
        return;
      }
      if (S.diskMeta && S.diskMeta.pending[file]) {
        el.textContent = '同步中…';
        el.dataset.state = 'pending';
        if (btn) btn.hidden = true;
        return;
      }
      if (S.diskMeta && S.diskMeta.conflicts[file]) {
        el.textContent = '磁盘冲突';
        el.dataset.state = 'conflict';
        if (btn) btn.hidden = false;
        return;
      }
      if (editorDirty) {
        el.textContent = '未保存';
        el.dataset.state = 'dirty';
        if (btn) btn.hidden = true;
        return;
      }
      el.textContent = '磁盘已同步';
      el.dataset.state = 'synced';
      if (btn) btn.hidden = false;
    };

    S.showEditorDiskBanner = function (name) {
      var banner = document.getElementById('editorDiskBanner');
      var text = document.getElementById('editorDiskBannerText');
      if (!banner || !name || name !== S.state.activeFile) return;
      if (text) text.textContent = '磁盘上的「' + name + '」已在外部修改。要加载磁盘版本，还是保留当前编辑器内容？';
      banner.hidden = false;
    };

    S.hideEditorDiskBanner = function (name) {
      var banner = document.getElementById('editorDiskBanner');
      if (!banner) return;
      if (!name || name === S.state.activeFile) banner.hidden = true;
    };

    S.reloadActiveFileFromDisk = async function () {
      var name = S.state.activeFile;
      if (!name || !S.localFsPullFile) return;
      editorDirty = false;
      clearTimeout(S._saveFileTimer);
      await S.localFsPullFile(name, { force: true, select: true });
      if (S.hideEditorDiskBanner) S.hideEditorDiskBanner(name);
      if (S.renderEditorDiskStatus) S.renderEditorDiskStatus();
    };
  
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
          refreshEditorChrome();
          if (S.renderEditorDiskStatus) S.renderEditorDiskStatus();
          if (S.updateWebPreviewTabState) S.updateWebPreviewTabState();
          clearTimeout(S._saveFileTimer);
          S._saveFileTimer = setTimeout(function () {
            if (!S.state.activeFile || !editorDirty) return;
            S.setProjectFile(S.state.activeFile, els.editor.value, { source: 'user' });
            editorDirty = false;
            editorRev = S.wsGetRev ? S.wsGetRev() : 0;
            if (S.renderEditorDiskStatus) S.renderEditorDiskStatus();
          }, 400);
        });
        bindEditorChrome();
      }
  
      if (S.wsOnChange) {
        S.wsOnChange(function (ev) {
          S.renderFileTree();
          var active = S.state.activeFile;
          var meta = ev.meta || {};
          var fromAi = meta.source === 'ai';
          if (fromAi && ev.file && meta.prevContent != null) {
            markAiChangedLines(ev.file, meta.prevContent, S.wsRead(ev.file));
          }
          if (fromAi && ev.file) {
            clearTimeout(S._saveFileTimer);
            editorDirty = false;
            S.state.activeFile = ev.file;
            S.syncEditorFromFile(ev.file, true);
            if (/\.html?$/i.test(ev.file) && S.renderWebPreview) S.renderWebPreview(true);
          } else if (!ev.file || ev.file === active) {
            S.syncEditorFromFile(ev.file || active, fromAi || !!meta.streaming);
          }
          if (S.renderEditorDiskStatus) S.renderEditorDiskStatus();
          S.renderPreview();
          if (S.updateWebPreviewTabState) S.updateWebPreviewTabState();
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
      var webPane = document.getElementById('wsWebPreviewPane');
      var previewPane = document.getElementById('wsPreviewPane');
      var refreshWeb = document.getElementById('btnWebPreviewRefresh');
      if (refreshWeb) refreshWeb.addEventListener('click', function () {
        if (S.renderWebPreview) S.renderWebPreview(true);
      });
      tabs.forEach(function (tab) {
        tab.addEventListener('click', function () {
          if (tab.classList.contains('disabled')) return;
          tabs.forEach(function (t) { t.classList.remove('active'); });
          tab.classList.add('active');
          var key = tab.getAttribute('data-ws-tab');
          if (filesPane) filesPane.hidden = key !== 'files';
          if (webPane) webPane.hidden = key !== 'web';
          if (previewPane) previewPane.hidden = key !== 'preview';
          if (key === 'web') {
            if (S.flushActiveFile) S.flushActiveFile();
            requestAnimationFrame(function () {
              if (S.renderWebPreview) S.renderWebPreview(true);
            });
          }
          if (key === 'preview') {
            if (S.flushActiveFile) S.flushActiveFile();
            S.renderPreview();
          }
        });
      });
      if (S.updateWebPreviewTabState) S.updateWebPreviewTabState();
    };

    S.isWebPreviewFile = function (name, content) {
      name = String(name || '').toLowerCase();
      if (/\.(html?|svg|xhtml)$/i.test(name)) return true;
      var body = String(content != null ? content : '').trim();
      if (!body) return false;
      if (/^<!DOCTYPE\s+html/i.test(body)) return true;
      if (/^<html[\s>]/i.test(body)) return true;
      if (name.endsWith('.md') && /<html[\s>]/i.test(body)) return true;
      return false;
    };

    S.getActiveWebPreviewHtml = function () {
      var name = S.state.activeFile;
      if (!name) return { ok: false, reason: 'no-file' };
      var content = '';
      var useEditor = els.editor && S.state.activeFile === name && !els.editor.disabled && editorDirty;
      content = useEditor ? els.editor.value : S.getFile(S.state.project, name);
      if (!S.isWebPreviewFile(name, content)) return { ok: false, reason: 'unsupported', name: name };
      return { ok: true, name: name, html: String(content) };
    };

    S._webPreviewBlobUrl = null;

    function revokeWebPreviewBlob() {
      if (!S._webPreviewBlobUrl) return;
      try { URL.revokeObjectURL(S._webPreviewBlobUrl); } catch (_) { /* ignore */ }
      S._webPreviewBlobUrl = null;
    }

    /** 父面板 display:none 后 iframe 文档会卸载；须先清空再延迟写入，且相同 srcdoc 不会自动重载 */
    function applyWebPreviewHtml(frame, html) {
      if (!frame) return;
      revokeWebPreviewBlob();
      try { frame.removeAttribute('srcdoc'); } catch (_) { /* ignore */ }
      try { frame.removeAttribute('src'); } catch (_) { /* ignore */ }
      frame.hidden = false;
      var apply = function () {
        try {
          frame.srcdoc = html;
        } catch (err) {
          try {
            var blob = new Blob([html], { type: 'text/html;charset=utf-8' });
            S._webPreviewBlobUrl = URL.createObjectURL(blob);
            frame.src = S._webPreviewBlobUrl;
          } catch (_) {
            throw err;
          }
        }
      };
      requestAnimationFrame(function () {
        requestAnimationFrame(apply);
      });
    }

    S.renderWebPreview = function (force) {
      var frame = document.getElementById('webPreviewFrame');
      var empty = document.getElementById('webPreviewEmpty');
      var hint = document.getElementById('webPreviewHint');
      var webPane = document.getElementById('wsWebPreviewPane');
      if (!frame || !empty) return;
      if (webPane && webPane.hidden && !force) return;
      var data = S.getActiveWebPreviewHtml();
      if (!data.ok) {
        frame.hidden = true;
        empty.hidden = false;
        if (hint) {
          hint.textContent = data.reason === 'no-file'
            ? '请先选择要预览的文件'
            : '「' + (data.name || S.state.activeFile || '') + '」不是网页格式';
        }
        try {
          frame.removeAttribute('srcdoc');
          revokeWebPreviewBlob();
        } catch (_) { /* ignore */ }
        return;
      }
      frame.hidden = false;
      empty.hidden = true;
      if (hint) hint.textContent = '预览：' + data.name + '（本地沙箱，外链资源可能无法加载）';
      try {
        applyWebPreviewHtml(frame, data.html);
      } catch (err) {
        frame.hidden = true;
        empty.hidden = false;
        if (hint) hint.textContent = '预览失败：' + err.message;
      }
    };

    S.updateWebPreviewTabState = function () {
      var tab = document.getElementById('wsTabWeb');
      if (!tab) return;
      var name = S.state.activeFile;
      var useEditor = els.editor && S.state.activeFile === name && !els.editor.disabled && editorDirty;
      var content = useEditor ? els.editor.value : S.getFile(S.state.project, name);
      var can = S.isWebPreviewFile(name, content);
      tab.classList.toggle('disabled', !can);
      tab.title = can
        ? '预览当前文件的 HTML/网页效果'
        : '当前文件不是 HTML/网页（.html / .htm / .svg）';
      var webPane = document.getElementById('wsWebPreviewPane');
      if (webPane && !webPane.hidden && can && S.renderWebPreview) {
        S.renderWebPreview(true);
      }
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
        if (S.diskMeta && S.diskMeta.conflicts[name]) cls += ' disk-conflict';
        else if (S.diskMeta && S.diskMeta.pending[name]) cls += ' disk-pending';
        else if (S.diskMeta && S.diskMeta.ignored[name] && name === S.state.activeFile && editorDirty) cls += ' disk-stale';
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
      if (S.hideEditorDiskBanner) S.hideEditorDiskBanner(name);
      if (S.localFsPullFile) {
        S.localFsPullFile(name, { select: true }).then(function () {
          if (S.renderEditorDiskStatus) S.renderEditorDiskStatus();
        });
      } else if (S.renderEditorDiskStatus) {
        S.renderEditorDiskStatus();
      }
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
        if (editorChrome.gutter) editorChrome.gutter.innerHTML = '';
        refreshStatusBar('', 1, 1);
        if (S.updateWebPreviewTabState) S.updateWebPreviewTabState();
        return;
      }
      els.editor.disabled = false;
      els.editor.placeholder = '';
      var content = S.getFile(S.state.project, name);
      if (force || !editorDirty || rev !== editorRev) {
        if (force) clearTimeout(S._saveFileTimer);
        els.editor.value = content;
        editorDirty = false;
        editorRev = rev;
      }
      var root = S.wsRoot ? S.wsRoot() : '作品/';
      if (els.title) els.title.textContent = root + name;
      if (S.updateEditorHighlight) S.updateEditorHighlight(name);
      refreshEditorChrome();
      if (S.renderEditorDiskStatus) S.renderEditorDiskStatus();
      if (S.updateWebPreviewTabState) S.updateWebPreviewTabState();
    };
  
    S.promptNewFile = function () {
      S.uiPrompt('请输入新建文件名。', '', {
        title: '新建文件',
        placeholder: '例如 世界背景.yaml'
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
      if (!editorDirty) {
        editorRev = S.wsGetRev ? S.wsGetRev() : 0;
        return;
      }
      S.setProjectFile(S.state.activeFile, el.value, { source: 'user' });
      editorDirty = false;
      editorRev = S.wsGetRev ? S.wsGetRev() : 0;
    };

  // ========== editor-highlight.js ==========
  var editor = null;
    var layer = null;
    var currentName = '';
  
    S.initEditorHighlight = function (el) {
      editor = el || document.getElementById('fileEditor');
      layer = document.getElementById('fileEditorHighlight');
      if (!editor || !layer) return;
      editor.addEventListener('scroll', syncScroll);
      S.updateEditorHighlight();
    };
  
    S.updateEditorHighlight = function (name) {
      if (!editor || !layer) return;
      if (name !== undefined && name !== null) currentName = name;
      var text = editor.value || '';
      var lc = cursorLineCol(editor);
      editorChrome.currentLine = lc.line;
      layer.innerHTML = highlight(text, currentName);
      syncScroll();
      refreshGutter(text, lc.line);
      refreshStatusBar(text, lc.line, lc.col);
    };
  
    function syncScroll() {
      if (!editor || !layer) return;
      layer.scrollTop = editor.scrollTop;
      layer.scrollLeft = editor.scrollLeft;
      if (editorChrome.gutter) editorChrome.gutter.scrollTop = editor.scrollTop;
    }

    function wrapCodeLine(inner, lineNo) {
      var file = currentName;
      var aiSet = {};
      (editorChrome.aiLines[file] || []).forEach(function (n) { aiSet[n] = true; });
      var cls = 'code-line';
      if (lineNo === editorChrome.currentLine) cls += ' line-current';
      if (aiSet[lineNo]) cls += ' line-ai-changed';
      return '<div class="' + cls + '">' + (inner || '&#8203;') + '</div>';
    }

    function highlight(text, name) {
      var type = fileType(name);
      var rows = editorLines(text);
      if (!rows.length) return '';
      if (type === 'json') {
        return rows.map(function (line, i) {
          return wrapCodeLine(highlightJson(line), i + 1);
        }).join('');
      }
      if (type === 'md') {
        return rows.map(function (line, i) {
          return wrapCodeLine(highlightMarkdownLine(line), i + 1);
        }).join('');
      }
      return rows.map(function (line, i) {
        return wrapCodeLine(highlightYamlLine(line), i + 1);
      }).join('');
    }
  
    function fileType(name) {
      var n = String(name || '').toLowerCase();
      if (/\.json$/.test(n)) return 'json';
      if (/\.md$/.test(n) || /\.markdown$/.test(n)) return 'md';
      return 'yaml';
    }
  
    function highlightYamlLine(line) {
      var raw = String(line || '');
      if (/^\s*#/.test(raw)) return wrap(esc(raw), 'comment');
      var m = raw.match(/^(\s*(?:-\s*)?)([^:\n]+)(:\s*)(.*)$/);
      if (m && !/^\s*https?:\/\//.test(raw)) {
        return esc(m[1]) + wrap(esc(m[2]), 'key') + esc(m[3]) + highlightValue(m[4]);
      }
      return highlightValue(raw);
    }
  
    function highlightMarkdownLine(line) {
      var raw = String(line || '');
      var h = raw.match(/^(#{1,6}\s+)(.*)$/);
      if (h) return wrap(esc(h[1] + h[2]), 'heading');
      var b = raw.match(/^(\s*(?:[-*+]|\d+\.)\s+)(.*)$/);
      if (b) return wrap(esc(b[1]), 'bullet') + highlightMdInline(b[2]);
      if (/^\s*&lt;&lt;&lt;/.test(esc(raw)) || /^\s*<<<.*>>>/.test(raw)) return wrap(esc(raw), 'tool');
      return highlightMdInline(raw);
    }
  
    function highlightJson(text) {
      return esc(text).replace(/("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false)\b|\b(null)\b|-?\b\d+(?:\.\d+)?\b/g, function (m, str, colon, bool, nul) {
        if (str && colon) return wrap(str, 'key') + colon;
        if (str) return wrap(str, 'string');
        if (bool) return wrap(bool, 'bool');
        if (nul) return wrap(nul, 'null');
        return wrap(m, 'number');
      }).replace(/\{\{[^}]+\}\}/g, function (m) {
        return wrap(m, 'placeholder');
      });
    }
  
    function highlightValue(raw) {
      var text = String(raw || '');
      var cut = findComment(text);
      var head = cut >= 0 ? text.slice(0, cut) : text;
      var tail = cut >= 0 ? text.slice(cut) : '';
      return highlightInline(head) + (tail ? wrap(esc(tail), 'comment') : '');
    }
  
    function highlightMdInline(raw) {
      var text = esc(raw);
      return text.replace(/(&lt;&lt;&lt;\/?[^&]*?&gt;&gt;&gt;|`[^`]*`|\*\*[^*]+\*\*|\{\{[^}]+\}\})/g, function (m) {
        if (/^`/.test(m)) return wrap(m, 'code');
        if (/^\*\*/.test(m)) return wrap(m, 'bold');
        if (/^\{\{/.test(m)) return wrap(m, 'placeholder');
        return wrap(m, 'tool');
      });
    }
  
    function highlightInline(raw) {
      return esc(raw).replace(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\{\{[^}]+\}\}|&lt;\/?[A-Za-z][^&]*?&gt;|\btrue\b|\bfalse\b|\bnull\b|-?\b\d+(?:\.\d+)?\b)/g, function (m) {
        if (/^['"]/.test(m)) return wrap(m, 'string');
        if (/^\{\{/.test(m)) return wrap(m, 'placeholder');
        if (/^&lt;/.test(m)) return highlightTag(m);
        if (m === 'true' || m === 'false') return wrap(m, 'bool');
        if (m === 'null') return wrap(m, 'null');
        return wrap(m, 'number');
      });
    }
  
    function highlightTag(tag) {
      return tag.replace(/(&lt;\/?)([A-Za-z][\w-]*)([^&]*?)(&gt;)/, function (_, open, name, attrs, close) {
        return wrap(open + name, 'tag') + attrs.replace(/([A-Za-z_:][\w:.-]*)(=)/g, function (m, a, eq) {
          return wrap(a, 'attr') + eq;
        }) + wrap(close, 'tag');
      });
    }
  
    function findComment(text) {
      var quote = '';
      for (var i = 0; i < text.length; i += 1) {
        var ch = text.charAt(i);
        if ((ch === '"' || ch === "'") && text.charAt(i - 1) !== '\\') quote = quote === ch ? '' : (quote || ch);
        if (ch === '#' && !quote) return i;
      }
      return -1;
    }
  
    function esc(s) {
      return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }
  
    function wrap(s, cls) {
      return '<span class="tok-' + cls + '">' + s + '</span>';
    }

  // ========== preview.js ==========
  var els = {};
    var POS_LABEL = {
      before_char: '角色前 (before_char)',
      after_char: '角色后 (after_char)',
      before_em: '示例前',
      after_em: '示例后',
      at_depth: '指定深度'
    };
  
    S.initPreview = function () {
      els.root = document.getElementById('previewPanel');
      if (!els.root) return;
      els.tabs = els.root.querySelectorAll('[data-preview-tab]');
      els.panes = {
        overview: document.getElementById('previewOverview'),
        worldbook: document.getElementById('previewWorldbook'),
        yaml: document.getElementById('previewYaml'),
        json: document.getElementById('previewJson')
      };
      els.tabs.forEach(function (tab) {
        tab.addEventListener('click', function () {
          els.tabs.forEach(function (t) { t.classList.remove('active'); });
          tab.classList.add('active');
          var key = tab.getAttribute('data-preview-tab');
          Object.keys(els.panes).forEach(function (k) {
            els.panes[k].hidden = k !== key;
          });
        });
      });
    };
  
    function esc(s) {
      var d = document.createElement('div');
      d.textContent = s;
      return d.innerHTML;
    }
  
    function escAttr(s) {
      return esc(s).replace(/"/g, '&quot;');
    }
  
    function estimateTokens(text) {
      var s = String(text || '');
      if (!s) return 0;
      var cjk = (s.match(/[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
      var rest = s.replace(/[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g, ' ');
      var latin = 0;
      (rest.match(/[A-Za-z0-9_]+/g) || []).forEach(function (w) {
        latin += Math.max(1, Math.ceil(w.length / 4));
      });
      var symbols = rest.replace(/[A-Za-z0-9_\s]/g, '').length;
      return cjk + latin + symbols;
    }
  
    function fmtNum(n) {
      return String(Math.max(0, Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }
  
    function cardTokenStats(card) {
      var data = card && card.data ? card.data : {};
      var entries = (data.character_book && data.character_book.entries) || [];
      var fieldText = [
        data.name, data.description, data.personality, data.scenario,
        data.first_mes, data.mes_example, data.creator_notes,
        data.system_prompt, data.post_history_instructions
      ].join('\n');
      var bookText = entries.map(function (e) { return e.content || ''; }).join('\n');
      var fields = estimateTokens(fieldText);
      var book = estimateTokens(bookText);
      return { fields: fields, book: book, total: fields + book };
    }
  
    S.renderPreview = function () {
      if (!els.root) return;
      if (S.flushActiveFile) S.flushActiveFile();
      var project = S.state.project;
      var meta = project.meta;
      var cardType = meta.cardType || 'single';
      var openingLen = (S.getFile(project, '开场白.md') || project.sections.opening || '').length;
      var card = null;
      var entries = [];
      try {
        card = S.buildCard(project, { allowEmpty: true });
        entries = (card.data && card.data.character_book && card.data.character_book.entries) || [];
      } catch (err) {
        console.error('preview buildCard failed:', err.message);
      }
      var tokenStats = cardTokenStats(card);
      els.panes.overview.innerHTML =
        '<div class="preview-stat"><span>作品名</span><strong>' + esc(meta.name) + '</strong></div>' +
        '<div class="preview-stat"><span>类型</span><strong>' + cardType + '</strong></div>' +
        '<div class="preview-stat"><span>世界书</span><strong>' + entries.length + ' 条</strong></div>' +
        '<div class="preview-stat"><span>总 Token</span><strong title="估算值：字段 ' + fmtNum(tokenStats.fields) + '，世界书 ' + fmtNum(tokenStats.book) + '">' + fmtNum(tokenStats.total) + '</strong></div>' +
        '<div class="preview-stat"><span>开场白</span><strong>' + (openingLen ? openingLen + ' 字' : '空') + '</strong></div>' +
        '<div class="preview-stat"><span>详细描述</span><strong class="ok">空（推荐）</strong></div>' +
        (entries.length
          ? '<div class="preview-stat"><span>打包命令</span><strong class="mono">build-card.js ' + esc(meta.name) + '.yaml --png</strong></div>'
          : '<div class="preview-stat"><span>状态</span><strong class="empty-hint">填写内容后可预览完整卡</strong></div>') +
        '<div class="preview-cover">' +
          (project.coverDataUrl
            ? '<img src="' + project.coverDataUrl + '" alt="封面">'
            : '<div class="cover-placeholder">暂无封面</div>') +
        '</div>';
  
      var configs = [];
      try {
        configs = S.buildBookConfigs(project);
      } catch (err2) {
        console.error('preview buildBookConfigs failed:', err2.message);
      }
  
      if (!configs.length) {
        els.panes.worldbook.innerHTML = '<p class="empty-hint">还没有世界书条目。</p>';
      } else {
        els.panes.worldbook.innerHTML = configs.map(renderWorldbookEntry).join('');
        bindWorldbookControls();
      }
  
      if (els.panes.yaml) els.panes.yaml.textContent = S.buildYamlString(project);
      els.panes.json.textContent = card
        ? JSON.stringify(card, null, 2)
        : JSON.stringify({ hint: '填写背景、规则或角色设定后可生成完整 JSON' }, null, 2);
    };
  
    function renderWorldbookEntry(cfg, index) {
      var key = S.bookSettingKey ? S.bookSettingKey(cfg) : (cfg.file || cfg.comment);
      var keys = (cfg.keys || []).join(', ');
      var constant = cfg.constant !== false;
      var enabled = cfg.enabled !== false;
      var tokens = estimateTokens(cfg.text || '');
      return '<details class="wb-entry">' +
        '<summary class="wb-summary">' +
          '<span class="wb-caret">▶</span>' +
          '<span class="wb-pos">' + esc(POS_LABEL[cfg.position] || cfg.position) + '</span>' +
          '<strong>' + esc(cfg.comment) + '</strong>' +
          '<span class="wb-meta">order ' + esc(cfg.insertion_order) + ' · ' + esc(String((cfg.text || '').length)) + ' 字 · ' + fmtNum(tokens) + ' token</span>' +
        '</summary>' +
        '<div class="wb-controls">' +
          '<label class="wb-toggle"><input type="checkbox" data-wb-field="enabled" data-wb-key="' + escAttr(key) + '"' + (enabled ? ' checked' : '') + '> 启用</label>' +
          '<label class="wb-toggle"><input type="checkbox" data-wb-field="constant" data-wb-key="' + escAttr(key) + '"' + (constant ? ' checked' : '') + '> 常驻</label>' +
          '<label class="wb-keywords"><span>关键词</span><input data-wb-field="keys" data-wb-key="' + escAttr(key) + '" value="' + escAttr(keys) + '" placeholder="多个词用逗号分隔"></label>' +
          '<span class="wb-help">' + (constant ? '当前会常驻注入；取消常驻后按关键词触发。' : '当前按关键词触发；无关键词时可能不会注入。') + '</span>' +
        '</div>' +
        '<pre class="wb-body">' + esc(cfg.text || '') + '</pre>' +
      '</details>';
    }
  
    function bindWorldbookControls() {
      els.panes.worldbook.querySelectorAll('[data-wb-field]').forEach(function (el) {
        var field = el.getAttribute('data-wb-field');
        var key = el.getAttribute('data-wb-key');
        var eventName = field === 'keys' ? 'change' : 'change';
        el.addEventListener(eventName, function () {
          var patch = {};
          patch[field] = field === 'constant' || field === 'enabled' ? el.checked : S.splitBookKeys(el.value);
          if (S.patchBookSetting) S.patchBookSetting(key, patch);
        });
      });
    }

  // ========== workspace-actions.js ==========
  var menuEl = null;
  
    function closeMenu() {
      if (menuEl) menuEl.hidden = true;
    }
  
    function ensureMenu() {
      if (menuEl) return menuEl;
      menuEl = document.createElement('div');
      menuEl.className = 'file-context-menu';
      menuEl.hidden = true;
      menuEl.innerHTML = '<button type="button" class="file-context-danger" data-action="delete">删除文件</button>';
      document.body.appendChild(menuEl);
      menuEl.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-action]');
        if (!btn) return;
        var file = menuEl.getAttribute('data-file');
        closeMenu();
        if (btn.getAttribute('data-action') === 'delete') S.deleteWorkspaceFile(file);
      });
      return menuEl;
    }
  
    function showMenu(file, x, y) {
      var menu = ensureMenu();
      menu.setAttribute('data-file', file);
      menu.hidden = false;
      var maxLeft = window.innerWidth - menu.offsetWidth - 8;
      var maxTop = window.innerHeight - menu.offsetHeight - 8;
      menu.style.left = Math.max(8, Math.min(x, maxLeft)) + 'px';
      menu.style.top = Math.max(8, Math.min(y, maxTop)) + 'px';
    }
  
    function resetTransientState() {
      clearTimeout(S._saveFileTimer);
      if (S.state.chat && S.state.chat.isGenerating) S.stopChat();
    }
  
    S.deleteWorkspaceFile = async function (file) {
      if (!file) return;
      var ok = await S.uiConfirm('删除工作区文件：' + file + '？', '删除文件', { okText: '删除' });
      if (!ok) return;
      clearTimeout(S._saveFileTimer);
      if (!S.wsDelete || !S.wsDelete(file, { source: 'user' })) {
        S.uiAlert('删除失败：文件不存在');
        return;
      }
      S.renderAll();
    };
  
    S.clearCurrentProject = async function () {
      var ok = await S.uiConfirm('清空当前项目的工作区文件和封面？', '清当前项目', { okText: '清空' });
      if (!ok) return;
      resetTransientState();
      var p = S.state.project;
      if (S.wsClear) S.wsClear({ source: 'user' });
      S.state.activeImageId = null;
      p.images = [];
      p.coverDataUrl = null;
      p.extraEntries = [];
      p.fields = Object.assign({}, S.DEFAULT_PROJECT().fields);
      S.setProject(p, 'files');
      S.renderAll();
      if (S.renderTaskChecklist) S.renderTaskChecklist();
    };
  
    S.clearAllProjects = async function () {
      var ok = await S.uiConfirm('清理所有本地项目数据？这会重置当前项目、对话记录和任务进度。', '清所有项目', { okText: '清理' });
      if (!ok) return;
      resetTransientState();
      var fresh = S.DEFAULT_PROJECT();
      S.state.project = fresh;
      S.state.activeFile = null;
      if (S.wsInitFromProject) S.wsInitFromProject(fresh);
      S.setProject(fresh, 'project');
      S.state.chat = S.DEFAULT_CHAT();
      S.saveChat();
      S.state.todoForm = S.DEFAULT_TODO_FORM();
      S.saveTodoForm(S.state.todoForm);
      S.fillTodoForm(S.state.todoForm);
      S.state.taskChecklist = null;
      if (S._kvPut) S._kvPut(S.TASK_CHECKLIST_KEY, null);
      S.renderAll();
      S.renderChat();
      if (S.renderTaskChecklist) S.renderTaskChecklist();
    };
  
    S.initWorkspaceActions = function () {
      var tree = document.getElementById('fileTree');
      if (tree && !tree._contextBound) {
        tree._contextBound = true;
        tree.addEventListener('contextmenu', function (e) {
          var item = e.target.closest('.file-item');
          if (!item) return;
          e.preventDefault();
          showMenu(item.getAttribute('data-file'), e.clientX, e.clientY);
        });
      }
      var clearCurrent = document.getElementById('btnClearCurrentProject');
      if (clearCurrent && !clearCurrent._bound) {
        clearCurrent._bound = true;
        clearCurrent.addEventListener('click', S.clearCurrentProject);
      }
      var clearAll = document.getElementById('btnClearAllProjects');
      if (clearAll && !clearAll._bound) {
        clearAll._bound = true;
        clearAll.addEventListener('click', S.clearAllProjects);
      }
      document.addEventListener('click', closeMenu);
      document.addEventListener('scroll', closeMenu, true);
      window.addEventListener('resize', closeMenu);
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeMenu();
      });
    };
})(window.DzmmStudio);
