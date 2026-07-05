(function (S) {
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
