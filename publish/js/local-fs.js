(function (S) {
  S.LOCAL_FS_PORT = 3920;
  S.localFs = { enabled: false, workspaceDir: '', syncing: false, watchTimer: null };
  S.diskMeta = { files: {}, conflicts: {}, pending: {}, ignored: {}, outbound: {}, lockUntil: {} };

  S.slugifyProjectName = function (name) {
    var s = String(name || '未命名作品').trim()
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, ' ')
      .slice(0, 80);
    return s || '未命名作品';
  };

  S.projectSlug = function () {
    var meta = S.state && S.state.project && S.state.project.meta;
    return S.slugifyProjectName(meta && meta.name);
  };

  S.localFsBase = function () {
    return 'http://127.0.0.1:' + S.LOCAL_FS_PORT;
  };

  S.requestServerBuildCard = async function (project) {
    if (!S.localFs.enabled) return null;
    await S.flushDiskSync();
    var slug = S.projectSlug();
    var meta = (project && project.meta) || {};
    if (S.syncLegacyFromFiles && project) S.syncLegacyFromFiles(project);
    var res = await fetch(S.localFsBase() + '/api/build-card', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slug: slug,
        meta: {
          name: meta.name || slug,
          creator: meta.creator || '',
          cardType: meta.cardType || 'single',
          platformProfile: meta.platformProfile || 'tavern',
          characterVersion: meta.characterVersion || '1.0',
          talkativeness: meta.talkativeness || '0.5',
          system_prompt: (project.fields && project.fields.system_prompt) || '',
          post_history_instructions: (project.fields && project.fields.post_history_instructions) || ''
        }
      })
    });
    var data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error((data && data.error) || '服务器打包失败 HTTP ' + res.status);
    }
    return data.card;
  };

  S.buildCardAsync = async function (project) {
    if (S.localFs && S.localFs.enabled && S.requestServerBuildCard) {
      try {
        return await S.requestServerBuildCard(project || S.state.project);
      } catch (err) {
        console.error('server build failed, fallback to browser:', err.message);
      }
    }
    return S.buildCard(project || S.state.project);
  };

  S.detectLocalServer = async function () {
    try {
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 2000) : null;
      var res = await fetch(S.localFsBase() + '/api/health', { signal: ctrl ? ctrl.signal : undefined });
      if (timer) clearTimeout(timer);
      if (!res.ok) return false;
      var data = await res.json();
      S.localFs.enabled = !!data.ok;
      S.localFs.workspaceDir = data.workspaceDir || '';
      return S.localFs.enabled;
    } catch (_) {
      S.localFs.enabled = false;
      return false;
    }
  };

  var syncTimers = {};
  var syncInflight = {};

  function apiUrl(path) {
    return S.localFsBase() + path;
  }

  S.localFsLockFile = function (name, ms) {
    if (!name) return;
    S.diskMeta.lockUntil = S.diskMeta.lockUntil || {};
    S.diskMeta.lockUntil[name] = Date.now() + (ms || 5000);
  };

  S.localFsIsMemoryAuthoritative = function (name, diskContent) {
    if (!name) return false;
    var lock = S.diskMeta.lockUntil && S.diskMeta.lockUntil[name];
    if (lock && Date.now() < lock) return true;
    var ob = S.diskMeta.outbound[name];
    if (!ob) return false;
    var mem = S.wsRead ? S.wsRead(name) : '';
    diskContent = diskContent != null ? String(diskContent) : '';
    return S.localFsHash(mem) === ob.hash && S.localFsHash(diskContent) !== ob.hash;
  };

  S.syncFileToDisk = function (name, content, opts) {
    if (!S.localFs.enabled) return Promise.resolve(true);
    opts = opts || {};
    clearTimeout(syncTimers[name]);
    var p = new Promise(function (resolve) {
      var delay = opts.urgent ? 0 : 120;
      S.diskMeta.pending[name] = true;
      var body = content != null ? String(content) : (S.wsRead ? S.wsRead(name) : '');
      if (S.localFsMarkOutbound) S.localFsMarkOutbound(name, body);
      if (S.renderEditorDiskStatus) S.renderEditorDiskStatus();
      syncTimers[name] = setTimeout(async function () {
        var ok = false;
        try {
          var slug = S.projectSlug();
          var latest = S.wsRead ? S.wsRead(name) : body;
          var res = await fetch(apiUrl('/api/projects/' + encodeURIComponent(slug) + '/file'), {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: name, content: latest })
          });
          var data = await res.json();
          if (res.ok && data && data.mtime) {
            S.localFsNoteDiskMtime(name, data.mtime, latest);
            ok = true;
          } else {
            console.error('syncFileToDisk failed:', name, res.status, data);
          }
        } catch (err) {
          console.error('syncFileToDisk:', name, err.message);
        } finally {
          delete S.diskMeta.pending[name];
          delete syncInflight[name];
          if (S.renderEditorDiskStatus) S.renderEditorDiskStatus();
        }
        resolve(ok);
      }, delay);
    });
    syncInflight[name] = p;
    return p;
  };

  S.flushDiskSync = async function (name) {
    if (name && syncInflight[name]) {
      await syncInflight[name];
      return;
    }
    if (name && S.localFs && S.localFs.enabled && S.wsRead && !syncInflight[name]) {
      var body = S.wsRead(name);
      if (body != null && S.syncFileToDisk) {
        await S.syncFileToDisk(name, body, { urgent: true });
      }
      return;
    }
    var pending = Object.keys(syncInflight).map(function (k) { return syncInflight[k]; });
    if (pending.length) await Promise.all(pending);
  };

  S.verifyDiskFile = async function (name) {
    if (!S.localFs || !S.localFs.enabled || !name) return { ok: true, skipped: true };
    var mem = String(S.wsRead ? S.wsRead(name) : '');
    var data = await S.localFsFetchFile(name);
    if (!data) return { ok: false, detail: '磁盘读取失败，修改可能未保存到 workspace' };
    var disk = data.content != null ? String(data.content) : '';
    if (mem !== disk) {
      return { ok: false, detail: '内存与磁盘不一致，修改未落盘（请确认 npm start 已运行）' };
    }
    if (data.mtime) S.localFsNoteDiskMtime(name, data.mtime, disk);
    return { ok: true };
  };

  S.agentDiskRefreshUi = function (name) {
    if (!name) return;
    if (S.state) S.state.activeFile = name;
    if (S.syncEditorFromFile) S.syncEditorFromFile(name, true);
    if (S.renderFileTree) S.renderFileTree();
    if (/\.html?$/i.test(name) && S.renderWebPreview) S.renderWebPreview(true);
    if (S.renderEditorDiskStatus) S.renderEditorDiskStatus();
  };

  /** Agent 读：以磁盘为准（与 Cursor 相同），再镜像到内存供编辑器显示 */
  S.agentDiskRead = async function (name) {
    if (!name) return { ok: false, error: '缺少文件名' };
    if (S.normWsPath) name = S.normWsPath(name);
    if (!S.localFs || !S.localFs.enabled) {
      var mem = S.wsRead ? S.wsRead(name) : '';
      return { ok: true, content: mem != null ? String(mem) : '' };
    }
    var data = await S.localFsFetchFile(name);
    if (!data) return { ok: false, error: '文件不存在: ' + name };
    var content = data.content != null ? String(data.content) : '';
    if (S.wsWrite) S.wsWrite(name, content, { source: 'disk', force: true, select: false });
    if (data.mtime && S.localFsNoteDiskMtime) S.localFsNoteDiskMtime(name, data.mtime, content);
    return { ok: true, content: content };
  };

  S.agentDiskWrite = async function (name, content, opts) {
    opts = opts || {};
    if (!name) return { ok: false, error: '缺少文件名' };
    if (S.normWsPath) name = S.normWsPath(name);
    content = content != null ? String(content) : '';

    if (!S.localFs || !S.localFs.enabled) {
      if (!S.wsWrite) return { ok: false, error: '工作区未就绪（请 npm start 以启用磁盘工作区）' };
      S.wsWrite(name, content, { source: 'ai', select: opts.select !== false, force: true });
      S.agentDiskRefreshUi(name);
      return { ok: true };
    }

    try {
      var slug = S.projectSlug();
      var res = await fetch(apiUrl('/api/projects/' + encodeURIComponent(slug) + '/file'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name, content: content })
      });
      var data = {};
      try { data = await res.json(); } catch (_) { /* ignore */ }
      if (!res.ok) {
        return {
          ok: false,
          error: '磁盘写入失败 HTTP ' + res.status + (data.error ? ': ' + data.error : '')
        };
      }
      if (S.wsWrite) {
        S.wsWrite(name, content, { source: 'disk', force: true, select: opts.select !== false });
      }
      if (data.mtime && S.localFsNoteDiskMtime) S.localFsNoteDiskMtime(name, data.mtime, content);
      if (S.diskMeta) {
        delete S.diskMeta.outbound[name];
        delete S.diskMeta.conflicts[name];
        delete S.diskMeta.pending[name];
      }
      if (S.localFsLockFile) S.localFsLockFile(name, 4000);
      S.agentDiskRefreshUi(name);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: '磁盘写入失败: ' + err.message };
    }
  };

  /** Agent 删：先删磁盘，再同步内存 */
  S.agentDiskDelete = async function (name) {
    if (!name) return { ok: false, error: '缺少文件名' };
    if (S.normWsPath) name = S.normWsPath(name);

    if (!S.localFs || !S.localFs.enabled) {
      if (!S.wsDelete || !S.wsDelete(name, { source: 'ai' })) {
        return { ok: false, error: '文件不存在或无法删除: ' + name };
      }
      if (S.state && S.state.activeFile === name) S.state.activeFile = S.wsList ? (S.wsList()[0] || null) : null;
      if (S.renderFileTree) S.renderFileTree();
      return { ok: true };
    }

    try {
      var slug = S.projectSlug();
      var res = await fetch(
        apiUrl('/api/projects/' + encodeURIComponent(slug) + '/file?name=' + encodeURIComponent(name)),
        { method: 'DELETE' }
      );
      var data = {};
      try { data = await res.json(); } catch (_) { /* ignore */ }
      if (!res.ok) {
        return {
          ok: false,
          error: '磁盘删除失败 HTTP ' + res.status + (data.error ? ': ' + data.error : '')
        };
      }
      if (S.wsDelete) S.wsDelete(name, { source: 'disk' });
      if (S.diskMeta) {
        delete S.diskMeta.files[name];
        delete S.diskMeta.outbound[name];
        delete S.diskMeta.conflicts[name];
        delete S.diskMeta.pending[name];
        delete S.diskMeta.lockUntil[name];
      }
      if (S.renderFileTree) S.renderFileTree();
      if (S.renderEditorDiskStatus) S.renderEditorDiskStatus();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: '磁盘删除失败: ' + err.message };
    }
  };

  S.finalizeAiFileWrite = S.agentDiskRefreshUi;

  S.localFsMarkOutbound = function (name, content) {
    if (!name) return;
    S.diskMeta.outbound[name] = {
      hash: S.localFsHash(content),
      at: Date.now()
    };
  };

  S.localFsShouldPullDisk = function (name, disk, mtime) {
    if (!name || !S.localFs.enabled) return false;
    if (S.diskMeta.pending[name]) return false;
    var lock = S.diskMeta.lockUntil && S.diskMeta.lockUntil[name];
    if (lock && Date.now() < lock) return false;
    var mem = S.wsRead ? S.wsRead(name) : '';
    disk = disk != null ? String(disk) : '';
    if (disk === mem) return false;
    var ob = S.diskMeta.outbound[name];
    if (ob && S.localFsHash(mem) === ob.hash) {
      if (!S.diskMeta.pending[name]) S.syncFileToDisk(name, mem, { urgent: true });
      return false;
    }
    var known = S.diskMeta.files[name];
    if (known && mtime && mtime <= known.mtime && S.localFsHash(disk) === known.hash) return false;
    return true;
  };

  S.localFsNoteDiskMtime = function (name, mtime, content) {
    if (!name) return;
    S.diskMeta.files[name] = {
      mtime: mtime || 0,
      hash: S.localFsHash(content != null ? content : (S.wsRead && S.wsRead(name))),
      at: Date.now()
    };
    delete S.diskMeta.conflicts[name];
    delete S.diskMeta.ignored[name];
    if (S.diskMeta.outbound[name] && S.diskMeta.outbound[name].hash === S.localFsHash(content != null ? content : (S.wsRead && S.wsRead(name)))) {
      delete S.diskMeta.outbound[name];
    }
    if (S.renderEditorDiskStatus) S.renderEditorDiskStatus();
    if (S.renderFileTree) S.renderFileTree();
  };

  S.localFsHash = function (text) {
    text = String(text || '');
    var h = 0;
    for (var i = 0; i < text.length; i++) {
      h = ((h << 5) - h + text.charCodeAt(i)) | 0;
    }
    return String(h);
  };

  S.localFsDiskIgnored = function (name, mtime, content) {
    var ig = S.diskMeta.ignored[name];
    if (!ig) return false;
    var hash = S.localFsHash(content);
    return (ig.mtime && mtime && ig.mtime === mtime) || (ig.hash && ig.hash === hash);
  };

  S.localFsIgnoreDiskVersion = function (name, mtime, content) {
    if (!name) return;
    S.diskMeta.ignored[name] = {
      mtime: mtime || 0,
      hash: S.localFsHash(content),
      at: Date.now()
    };
    delete S.diskMeta.conflicts[name];
    if (S.hideEditorDiskBanner) S.hideEditorDiskBanner(name);
    if (S.renderEditorDiskStatus) S.renderEditorDiskStatus();
    if (S.renderFileTree) S.renderFileTree();
  };

  S.localFsFetchFile = async function (name) {
    if (!S.localFs.enabled || !name) return null;
    var slug = S.projectSlug();
    try {
      var res = await fetch(apiUrl('/api/projects/' + encodeURIComponent(slug) + '/file?name=' + encodeURIComponent(name)));
      if (!res.ok) return null;
      return await res.json();
    } catch (err) {
      console.error('localFsFetchFile:', name, err.message);
      return null;
    }
  };

  S.localFsFetchFileList = async function () {
    if (!S.localFs.enabled) return [];
    var slug = S.projectSlug();
    try {
      var res = await fetch(apiUrl('/api/projects/' + encodeURIComponent(slug) + '/files'));
      if (!res.ok) return [];
      var data = await res.json();
      return data.files || [];
    } catch (err) {
      console.error('localFsFetchFileList:', err.message);
      return [];
    }
  };

  S.localFsApplyDiskFile = function (name, content, mtime, opts) {
    opts = opts || {};
    if (!name || !S.wsWrite) return false;
    if (!opts.force && S.localFsIsMemoryAuthoritative(name, content)) return false;
    var prev = S.wsRead ? S.wsRead(name) : '';
    var ok = S.wsWrite(name, content != null ? String(content) : '', {
      source: 'disk',
      force: true,
      select: opts.select !== false,
      diskMtime: mtime
    });
    if (ok && mtime) S.localFsNoteDiskMtime(name, mtime, content);
    delete S.diskMeta.conflicts[name];
    if (S.hideEditorDiskBanner) S.hideEditorDiskBanner(name);
  };

  S.localFsPullFile = async function (name, opts) {
    opts = opts || {};
    if (!S.localFs.enabled || !name) return { ok: false };
    var data = await S.localFsFetchFile(name);
    if (!data || data.name == null) return { ok: false, reason: 'missing' };
    var mem = S.wsRead ? S.wsRead(name) : '';
    var disk = data.content != null ? String(data.content) : '';
    var mtime = data.mtime || 0;
    var known = S.diskMeta.files[name];
    if (disk === mem) {
      if (mtime) S.localFsNoteDiskMtime(name, mtime, disk);
      return { ok: true, changed: false };
    }
    if (!opts.force && !S.localFsShouldPullDisk(name, disk, mtime)) {
      if (mtime && disk === mem) S.localFsNoteDiskMtime(name, mtime, disk);
      return { ok: true, changed: false, skipped: true };
    }
    if (opts.force) {
      S.localFsApplyDiskFile(name, disk, mtime, { select: opts.select });
      if (S.syncEditorFromFile) S.syncEditorFromFile(name, true);
      return { ok: true, changed: true, reloaded: true };
    }
    var editorDirty = S.isEditorDirty && S.isEditorDirty(name);
    if (editorDirty) {
      if (S.localFsDiskIgnored(name, mtime, disk)) {
        return { ok: true, changed: true, ignored: true };
      }
      S.diskMeta.conflicts[name] = { disk: disk, mtime: mtime, at: Date.now() };
      if (S.showEditorDiskBanner) S.showEditorDiskBanner(name);
      return { ok: true, changed: true, conflict: true };
    }
    S.localFsApplyDiskFile(name, disk, mtime, { select: opts.select });
    if (S.syncEditorFromFile) S.syncEditorFromFile(name, true);
    return { ok: true, changed: true, reloaded: true };
  };

  S.localFsCheckFile = async function (name) {
    if (!S.localFs.enabled || !name) return;
    if (S.diskMeta.lockUntil && S.diskMeta.lockUntil[name] && Date.now() < S.diskMeta.lockUntil[name]) return;
    var data = await S.localFsFetchFile(name);
    if (!data) return;
    var disk = data.content != null ? String(data.content) : '';
    var mtime = data.mtime || 0;
    var mem = S.wsRead ? S.wsRead(name) : '';
    var known = S.diskMeta.files[name];
    if (known && mtime && mtime <= known.mtime && S.localFsHash(disk) === known.hash) return;
    if (disk === mem) {
      if (mtime) S.localFsNoteDiskMtime(name, mtime, disk);
      return;
    }
    if (!S.localFsShouldPullDisk(name, disk, mtime)) return;
    var editorDirty = S.isEditorDirty && S.isEditorDirty(name);
    if (editorDirty) {
      if (S.localFsDiskIgnored(name, mtime, disk)) return;
      S.diskMeta.conflicts[name] = { disk: disk, mtime: mtime, at: Date.now() };
      if (name === S.state.activeFile && S.showEditorDiskBanner) S.showEditorDiskBanner(name);
      if (S.renderEditorDiskStatus) S.renderEditorDiskStatus();
      return;
    }
    S.localFsApplyDiskFile(name, disk, mtime, { select: name === S.state.activeFile });
    if (name === S.state.activeFile && S.syncEditorFromFile) S.syncEditorFromFile(name, true);
  };

  S.localFsPoll = async function () {
    if (!S.localFs.enabled || S.localFs._polling) return;
    S.localFs._polling = true;
    try {
      var list = await S.localFsFetchFileList();
      var names = {};
      list.forEach(function (f) { names[f.name] = f; });
      for (var i = 0; i < list.length; i++) {
        var f = list[i];
        var known = S.diskMeta.files[f.name];
        if (!known || (f.mtime && f.mtime > known.mtime)) {
          await S.localFsCheckFile(f.name);
        }
      }
      if (S.state && S.state.activeFile && !names[S.state.activeFile] && S.wsRead) {
        var cur = S.wsRead(S.state.activeFile);
        if (cur) await S.localFsCheckFile(S.state.activeFile);
      }
    } finally {
      S.localFs._polling = false;
    }
  };

  S.localFsStartWatch = function () {
    if (!S.localFs.enabled || S.localFs.watchTimer) return;
    S.localFsPoll();
    S.localFs.watchTimer = setInterval(function () {
      if (document.hidden) return;
      S.localFsPoll();
    }, 2500);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) S.localFsPoll();
    });
    window.addEventListener('focus', function () {
      S.localFsPoll();
    });
  };

  S.localFsStopWatch = function () {
    if (S.localFs.watchTimer) clearInterval(S.localFs.watchTimer);
    S.localFs.watchTimer = null;
  };

  S.deleteFileOnDisk = async function (name) {
    if (!S.localFs.enabled) return;
    clearTimeout(syncTimers[name]);
    try {
      var slug = S.projectSlug();
      await fetch(apiUrl('/api/projects/' + encodeURIComponent(slug) + '/file?name=' + encodeURIComponent(name)), {
        method: 'DELETE'
      });
    } catch (err) {
      console.error('deleteFileOnDisk:', name, err.message);
    }
  };

  S.clearDiskWorkspace = async function () {
    if (!S.localFs.enabled) return;
    try {
      var slug = S.projectSlug();
      await fetch(apiUrl('/api/projects/' + encodeURIComponent(slug) + '/clear'), { method: 'POST' });
    } catch (err) {
      console.error('clearDiskWorkspace:', err.message);
    }
  };

  S.localFsLoadWorkspace = async function () {
    if (!S.localFs.enabled) return false;
    var slug = S.projectSlug();
    try {
      var listRes = await fetch(apiUrl('/api/projects/' + encodeURIComponent(slug) + '/files'));
      if (!listRes.ok) return false;
      var listData = await listRes.json();
      var files = listData.files || [];
      var map = {};
      for (var i = 0; i < files.length; i++) {
        var item = files[i];
        var readRes = await fetch(apiUrl('/api/projects/' + encodeURIComponent(slug) + '/file?name=' + encodeURIComponent(item.name)));
        if (!readRes.ok) continue;
        var readData = await readRes.json();
        map[item.name] = readData.content || '';
      }
      if (S.wsBulkLoad) {
        S.wsBulkLoad(map, { source: 'disk', silent: true });
      } else if (S.wsInitFromProject) {
        var p = S.state.project;
        p.files = map;
        S.wsInitFromProject(p);
      }
      files.forEach(function (item) {
        if (item.name && item.mtime) {
          S.localFsNoteDiskMtime(item.name, item.mtime, map[item.name]);
        }
      });
      var p = S.state.project;
      if (p && S.ensureProjectFiles) {
        S.ensureProjectFiles(p);
        p.files = map;
        if (S.syncLegacyFromFiles) S.syncLegacyFromFiles(p);
        if (S.setProject) S.setProject(p, 'files');
      }
      return true;
    } catch (err) {
      console.error('localFsLoadWorkspace:', err.message);
      return false;
    }
  };

  S.buildOpenAiRequest = function (apiPath, baseUrl) {
    var base = S.normalizeOpenAiBase(baseUrl || (S.state.api && S.state.api.baseUrl));
    if (S.localFs && S.localFs.enabled) {
      return {
        url: '/api/proxy' + (apiPath.charAt(0) === '/' ? apiPath : '/' + apiPath),
        extraHeaders: { 'X-Target-Base': base }
      };
    }
    return { url: base + (apiPath.charAt(0) === '/' ? apiPath : '/' + apiPath), extraHeaders: {} };
  };

  S.renderLocalFsStatus = function () {
    var el = document.getElementById('localFsStatus');
    if (!el) return;
    if (S.localFs.enabled) {
      var slug = S.projectSlug();
      el.textContent = '已连接本地服务 · workspace/' + slug + '（与编辑器双向同步，外部修改会自动提示）';
      el.className = 'settings-status local-fs-on';
    } else {
      el.textContent = '未连接。克隆仓库后执行 npm start，用浏览器打开终端显示的地址即可启用。';
      el.className = 'settings-status';
    }
    var badge = document.getElementById('localFsBadge');
    if (badge) {
      badge.hidden = !S.localFs.enabled;
      if (S.localFs.enabled) badge.textContent = '本地磁盘';
    }
  };

  S.installDiskSyncHooks = function () {
    S.wsAfterWrite = function (name, content, opts) {
      opts = opts || {};
      if (opts.source === 'disk') {
        if (opts.diskMtime && S.localFsNoteDiskMtime) {
          S.localFsNoteDiskMtime(name, opts.diskMtime, content);
        }
        return;
      }
      if (S.localFsLockFile) S.localFsLockFile(name, opts.source === 'ai' ? 8000 : 4000);
      return S.syncFileToDisk(name, content, { urgent: opts.source === 'ai' });
    };
    S.wsAfterDelete = function (name) {
      S.deleteFileOnDisk(name);
    };
    S.wsAfterClear = function () {
      S.clearDiskWorkspace();
    };
  };

  S.initLocalFs = function () {
    if (S.installDiskSyncHooks) S.installDiskSyncHooks();
    S.renderLocalFsStatus();
    if (S.localFs.enabled && S.localFsStartWatch) S.localFsStartWatch();
  };
})(window.DzmmStudio);
