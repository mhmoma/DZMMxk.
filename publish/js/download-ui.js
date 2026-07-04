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
