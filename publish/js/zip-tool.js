(function (S) {
  var TOOL_NAME = 'zip_files';

  function normOutput(name) {
    name = String(name || 'archive.zip').trim().replace(/\\/g, '/');
    var base = name.indexOf('/') >= 0 ? name.split('/').pop() : name;
    if (!/\.zip$/i.test(base)) base += '.zip';
    return base;
  }

  function normPaths(raw) {
    if (!raw) return null;
    if (Array.isArray(raw)) {
      return raw.map(function (p) { return String(p || '').trim(); }).filter(Boolean);
    }
    return [String(raw).trim()].filter(Boolean);
  }

  async function readWsFile(name) {
    if (S.normWsPath) name = S.normWsPath(name);
    if (S.agentDiskRead && S.localFs && S.localFs.enabled) {
      var r = await S.agentDiskRead(name);
      if (!r.ok) return { err: r.error || ('无法读取 ' + name) };
      return { path: name, content: r.content != null ? String(r.content) : '' };
    }
    var body = S.wsRead ? S.wsRead(name) : '';
    if (!body && body !== '') return { err: '文件不存在: ' + name };
    return { path: name, content: body };
  }

  async function zipViaServer(output, paths) {
    var slug = S.projectSlug ? S.projectSlug() : '';
    var res = await fetch(S.localFsBase() + '/api/projects/' + encodeURIComponent(slug) + '/zip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: output, files: paths || undefined })
    });
    var data = {};
    try { data = await res.json(); } catch (_) { /* ignore */ }
    if (!res.ok || !data.ok) {
      return '错误: ' + ((data && data.error) || ('ZIP 失败 HTTP ' + res.status));
    }
    var list = (data.files || []).join('、');
    return '已打包 ' + (data.count || (data.files && data.files.length) || 0) + ' 个文件到 `' + output + '`（' +
      (data.bytes || 0) + ' 字节）' + (list ? '\n含: ' + list : '');
  }

  async function zipViaBrowser(output, paths) {
    if (!S.createZip || !S.downloadBlob) return '错误: ZIP 功能未就绪';
    var names = paths && paths.length ? paths : (S.listProjectFiles ? S.listProjectFiles() : []);
    if (!names.length) return '错误: 工作区为空，无法打包';
    var files = [];
    for (var i = 0; i < names.length; i++) {
      var loaded = await readWsFile(names[i]);
      if (loaded.err) return '错误: ' + loaded.err;
      if (/\.zip$/i.test(loaded.path)) continue;
      files.push({ path: loaded.path, content: loaded.content });
    }
    if (!files.length) return '错误: 没有可打包的文件';
    var zipBuf = S.createZip(files);
    S.downloadBlob(new Blob([zipBuf], { type: 'application/zip' }), output);
    return '已生成 `' + output + '` 并开始下载（' + files.length + ' 个文件）';
  }

  async function runZipFiles(args) {
    args = args || {};
    var output = normOutput(args.output || args.name || args.path);
    var paths = normPaths(args.paths || args.files || args.include);
    if (S.localFs && S.localFs.enabled) {
      return zipViaServer(output, paths);
    }
    return zipViaBrowser(output, paths);
  }

  if (S.registerAgentTool) {
    S.registerAgentTool({
      type: 'function',
      function: {
        name: TOOL_NAME,
        description: 'Create a ZIP archive from workspace files. Saves into workspace when local server is active; otherwise triggers a browser download.',
        parameters: {
          type: 'object',
          properties: {
            output: { type: 'string', description: 'Output .zip filename, e.g. project.zip' },
            paths: {
              type: 'array',
              items: { type: 'string' },
              description: 'Files to include. Omit to pack all workspace files.'
            }
          },
          required: ['output']
        }
      }
    }, runZipFiles);
  }
})(window.DzmmStudio);
