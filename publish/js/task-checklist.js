(function (S) {
  S.TASK_CHECKLIST_KEY = 'dzmm_studio_task_checklist_v1';
  S.TASK_CHECKLIST_POS_KEY = 'dzmm_studio_task_checklist_pos_v1';

  S.buildChecklistFromForm = function (form) {
    var w = form.workName || '作品名称';
    var items = [];
    if (form.needBackground) items.push({ file: '背景设定.yaml', label: '背景设定.yaml' });
    if (form.cardType === 'generator') items.push({ file: '生成器设定.yaml', label: '生成器设定.yaml' });
    if (form.needCharacter !== false) {
      (form.characters || []).forEach(function (ch) {
        var n = (ch.name || '').trim() || '主角';
        items.push({ file: '角色设定_' + n + '.yaml', label: '角色设定_' + n + '.yaml' });
      });
      if (!items.some(function (it) { return it.file.indexOf('角色设定_') === 0; })) {
        items.push({ file: '角色设定_主角.yaml', label: '角色设定_主角.yaml' });
      }
    }
    items.push({ file: '规则.yaml', label: '规则.yaml' });
    if (form.needOpening) items.push({ file: '开场白.md', label: '开场白.md' });
    if (form.needScenario) items.push({ file: '情景.yaml', label: '情景.yaml' });
    if (form.needDialogue) items.push({ file: '对话示例.md', label: '对话示例.md' });
    if (S.addAdvancedChecklistItems) S.addAdvancedChecklistItems(items, form);
    items.push({ file: '创作者注释.md', label: '创作者注释.md' });
    items.push({ virtual: 'yaml', label: w + '.yaml' });
    items.push({ virtual: 'png', label: '导出 PNG 上架' });
    return items.map(function (it) {
      return { file: it.file || '', label: it.label, virtual: it.virtual || '', done: false };
    });
  };

  S.setTaskChecklistFromForm = function (form) {
    S.state.taskChecklist = S.buildChecklistFromForm(form);
    S.syncTaskChecklist();
    S.saveTaskChecklist();
    S.renderTaskChecklist();
  };

  S.saveTaskChecklist = function () {
    if (!S.state.taskChecklist) return;
    return S._kvPut(S.TASK_CHECKLIST_KEY, S.state.taskChecklist);
  };

  S.loadTaskChecklist = async function () {
    var saved = await S._kvGet(S.TASK_CHECKLIST_KEY);
    S.state.taskChecklist = Array.isArray(saved) ? saved : null;
  };

  S.syncTaskChecklist = function () {
    var list = S.state.taskChecklist;
    if (!list || !list.length) return;
    var valid = S.validateProject ? S.validateProject(S.state.project) : { ok: false };
    var requiredDone = list.every(function (it) {
      if (!it.file) return true;
      return S.isTaskFileDone ? S.isTaskFileDone(it.file) : !!((S.wsRead ? S.wsRead(it.file) : '').trim().length >= 8);
    });
    list.forEach(function (item) {
      if (item.virtual === 'yaml') {
        item.done = !!(requiredDone && valid.ok);
        return;
      }
      if (item.virtual === 'png') {
        item.done = !!(requiredDone && valid.ok && S.state.project.coverDataUrl);
        return;
      }
      if (!item.file) return;
      item.done = S.isTaskFileDone ? S.isTaskFileDone(item.file) : !!((S.wsRead ? S.wsRead(item.file) : '').trim().length >= 8);
    });
    S.saveTaskChecklist();
  };

  S.renderTaskChecklist = function () {
    var box = document.getElementById('chatTaskChecklist');
    if (!box) return;
    S.syncTaskChecklist();
    var list = S.state.taskChecklist;
    if (!list || !list.length) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    box.hidden = false;
    var done = list.filter(function (it) { return it.done; }).length;
    var html = '<div class="task-check-head"><span>创作进度</span><span class="task-check-meta">' +
      done + '/' + list.length + '</span><button type="button" class="task-check-toggle" aria-label="折叠创作进度" aria-expanded="true"></button></div><ul class="task-check-list">';
    list.forEach(function (it) {
      var cls = it.done ? 'done' : 'pending';
      html += '<li class="task-check-item ' + cls + '"><span class="task-check-box">' +
        (it.done ? '✓' : '○') + '</span><span>' + esc(it.label) + '</span></li>';
    });
    html += '</ul>';
    box.innerHTML = html;
    S.bindTaskChecklistDrag();
    if (S.refreshTaskChecklistCollapse) S.refreshTaskChecklistCollapse();
  };

  S.getNextPendingTaskFile = function () {
    S.syncTaskChecklist();
    var list = S.state.taskChecklist || [];
    for (var i = 0; i < list.length; i++) {
      if (!list[i].done && list[i].file) return list[i].file;
    }
    return '';
  };
  S.buildTaskToolRetryPrompt = function () {
    var file = S.getNextPendingTaskFile ? S.getNextPendingTaskFile() : '';
    return [
      '【强制工具执行】',
      '你刚才没有写入工作区文件，普通回复无效。',
      file ? '本轮只处理这个输出文件：`' + file + '`。' : '本轮只处理下一个未完成输出文件。',
      '必须立即输出 write_file 工具块，不要解释、不要说“我将创建”。',
      '格式：',
      '<<<TOOL:write_file>>>',
      'path: ' + (file || '文件名.yaml'),
      '---',
      '完整文件正文',
      '<<<END_TOOL>>>'
    ].join('\n');
  };

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  }

  S.initTaskChecklist = function () {
    if (S.wsOnChange) {
      S.wsOnChange(function () {
        S.renderTaskChecklist();
      });
    }
    S.syncTaskChecklist();
    S.renderTaskChecklist();
    S.restoreTaskChecklistPosition();
    if (S.initTaskChecklistCollapse) S.initTaskChecklistCollapse();
  };

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  S.restoreTaskChecklistPosition = async function () {
    var box = document.getElementById('chatTaskChecklist');
    if (!box) return;
    if (window.matchMedia && window.matchMedia('(max-width: 760px)').matches) return;
    var pos = await S._kvGet(S.TASK_CHECKLIST_POS_KEY);
    if (!pos || typeof pos !== 'object') return;
    box.style.left = pos.left + 'px';
    box.style.top = pos.top + 'px';
    box.style.right = 'auto';
  };

  S.bindTaskChecklistDrag = function () {
    var box = document.getElementById('chatTaskChecklist');
    if (!box || box._dragBound) return;
    box._dragBound = true;
    box.addEventListener('pointerdown', function (e) {
      var head = e.target.closest('.task-check-head');
      if (!head) return;
      if (e.target.closest('.task-check-toggle')) return;
      var panel = document.getElementById('chatPanel');
      if (!panel) return;
      e.preventDefault();
      box.setPointerCapture(e.pointerId);
      box.classList.add('is-dragging');
      var panelRect = panel.getBoundingClientRect();
      var boxRect = box.getBoundingClientRect();
      var offsetX = e.clientX - boxRect.left;
      var offsetY = e.clientY - boxRect.top;

      function move(ev) {
        var bottomGap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bottom-obstruction')) || 8;
        var maxLeft = panel.clientWidth - box.offsetWidth - 8;
        var maxTop = panel.clientHeight - box.offsetHeight - bottomGap;
        var left = clamp(ev.clientX - panelRect.left - offsetX, 8, Math.max(8, maxLeft));
        var top = clamp(ev.clientY - panelRect.top - offsetY, 8, Math.max(8, maxTop));
        box.style.left = left + 'px';
        box.style.top = top + 'px';
        box.style.right = 'auto';
      }

      function up() {
        box.classList.remove('is-dragging');
        box.removeEventListener('pointermove', move);
        box.removeEventListener('pointerup', up);
        box.removeEventListener('pointercancel', up);
        S._kvPut(S.TASK_CHECKLIST_POS_KEY, {
          left: parseInt(box.style.left, 10) || 8,
          top: parseInt(box.style.top, 10) || 8
        });
      }

      box.addEventListener('pointermove', move);
      box.addEventListener('pointerup', up);
      box.addEventListener('pointercancel', up);
    });
  };
})(window.DzmmStudio);
