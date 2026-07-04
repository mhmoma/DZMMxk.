(function (S) {
  S.renderWorkflow = function () {
    var hint = document.getElementById('workflowHint');
    if (!hint) return;
    var v = S.validateProject(S.state.project);
    if (!v.ok) {
      hint.className = 'workflow-hint error';
      hint.textContent = '阻塞：' + v.errors.join('；');
    } else if (v.warnings.length) {
      hint.className = 'workflow-hint warn';
      hint.textContent = v.warnings.join('；');
    } else {
      hint.className = 'workflow-hint ok';
      hint.textContent = '符合 DZMM 标准，可导出 PNG 上架';
    }
  };
})(window.DzmmStudio);
