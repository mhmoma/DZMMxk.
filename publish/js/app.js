(function (S) {
  S.initApp = async function () {
    S.bindTodoSend();
    S.initPreview();
    S.initChat();
    if (S.initToolLog) S.initToolLog();

    S.state.project = await S.loadProject();
    if (S.wsInitFromProject) S.wsInitFromProject(S.state.project);
    S.state.api = await S.loadApiSettings();
    await S.loadChatState();
    if (S.loadTaskChecklist) await S.loadTaskChecklist();
    await S.initTodoForm();
    S.bindApiUi();
    S.initSettings();
    S.initEditor();
    if (S.initWorkspaceActions) S.initWorkspaceActions();
    if (S.initTaskChecklist) S.initTaskChecklist();
    if (S.initMobileNav) S.initMobileNav();

    S.onChange(function (kind) {
      if (kind === 'preview' || kind === 'project' || kind === 'files' || kind === 'meta' || kind === 'cover') {
        S.renderPreview();
        S.renderWorkflow();
      }
      if (kind === 'files' || kind === 'meta') {
        S.renderFileTree();
        S.syncEditorFromFile(null, kind === 'files');
      }
    });

    S.renderAll();
    S.renderChat();
  };

  document.addEventListener('DOMContentLoaded', function () {
    S.initApp().catch(function (err) {
      console.error('初始化失败:', err.message, err.stack);
    });
  });
})(window.DzmmStudio);
