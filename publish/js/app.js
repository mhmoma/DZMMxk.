(function (S) {
  S.initApp = async function () {
    if (S.bootstrapNamingAliases) S.bootstrapNamingAliases();
    if (S.detectLocalServer) await S.detectLocalServer();
    if (S.installDiskSyncHooks) S.installDiskSyncHooks();

    S.bindTodoSend();
    S.initPreview();
    S.initChat();
    if (S.initToolLog) S.initToolLog();

    S.state.project = await S.loadProject();
    if (S.localFs && S.localFs.enabled && S.localFsLoadWorkspace) {
      var loaded = await S.localFsLoadWorkspace();
      if (!loaded && S.wsInitFromProject) S.wsInitFromProject(S.state.project);
    } else if (S.wsInitFromProject) {
      S.wsInitFromProject(S.state.project);
    }
    if (S.initLocalFs) S.initLocalFs();
    if (S.localFs && S.localFs.enabled && S.setSettingsStatus) {
      S.setSettingsStatus('本地模式已启用，API 请求经本地代理转发');
    }
    S.state.api = await S.loadApiSettings();
    await S.loadChatState();
    if (S.loadTaskChecklist) await S.loadTaskChecklist();
    await S.initTodoForm();
    S.bindApiUi();
    S.initSettings();
    S.initEditor();
    if (S.initWorkspaceActions) S.initWorkspaceActions();
    if (S.initCliAgentUi) S.initCliAgentUi();
    if (S.initTaskChecklist) S.initTaskChecklist();
    if (S.initAppNav) S.initAppNav();
    if (S.initPlayMode) S.initPlayMode();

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
