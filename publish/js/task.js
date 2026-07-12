(function (S) {
  // ========== task-flow.js — 清单 UI + 磁盘进度对照（不进 system prompt，不驱动助手）==========

  S.buildChecklistContext = function () {
    var list = S.state.taskChecklist;
    if (!list || !list.length) return '';
    if (S.syncTaskChecklist) S.syncTaskChecklist();
    var lines = list.map(function (it) {
      var mark = it.done ? '✓' : '○';
      return '  ' + mark + ' ' + (it.label || it.file || it.virtual);
    });
    return ['【创作进度】', lines.join('\n')].join('\n');
  };

  function todoMarkdownSource() {
    return String(S.wsRead ? S.wsRead(S.TODO_FILENAME || 'to-do.md') : '' || '');
  }

  /** 基本信息 + 额外需求，注入 system 一次即可 */
  S.buildTodoGlobalSpec = function () {
    var src = todoMarkdownSource();
    if (!src.trim()) return '';
    var parts = [];
    var basicM = src.match(/##\s*基本信息[\s\S]*?(?=\n##\s|$)/);
    if (basicM) parts.push(basicM[0].trim());
    var extraM = src.match(/##\s*额外需求[\s\S]*?(?=\n##\s|$)/);
    if (extraM) parts.push(extraM[0].trim());
    var joined = parts.join('\n\n');
    if (!joined) return '';
    return joined.length > 2800 ? joined.slice(0, 2800) + '\n...(全局规格已截断)' : joined;
  };

  /** 从 to-do.md 截取与某一产出文件相关的章节（用户点名某文件时可供拼进对话） */
  S.extractTodoSpecForFile = function (file) {
    file = String(file || '').trim();
    if (S.canonicalOutputFile) file = S.canonicalOutputFile(file);
    if (!file) return '';
    var src = todoMarkdownSource();
    if (!src.trim()) return '';

    function sliceSectionAt(idx) {
      if (idx < 0) return '';
      var before = src.slice(0, idx);
      var h4 = before.lastIndexOf('\n#### ');
      var h3 = before.lastIndexOf('\n### ');
      var sectionStart = Math.max(h4, h3);
      if (sectionStart < 0) {
        var h2 = before.lastIndexOf('\n## ');
        sectionStart = h2 >= 0 ? h2 : 0;
      } else {
        sectionStart += 1;
      }
      var after = src.slice(idx);
      var endRel = after.search(/\n---\s*\n/);
      var end = idx + (endRel >= 0 ? endRel : after.length);
      var section = src.slice(sectionStart, end).trim();
      var max = 4500;
      return section.length > max ? section.slice(0, max) + '\n...(该节规格已截断)' : section;
    }

    var markers = ['**产出文件：** `' + file + '`', '**产出文件:** `' + file + '`'];
    if (S.outputFileVariants) {
      S.outputFileVariants(file).forEach(function (v) {
        if (v !== file) {
          markers.push('**产出文件：** `' + v + '`');
          markers.push('**产出文件:** `' + v + '`');
        }
      });
    }
    for (var i = 0; i < markers.length; i++) {
      var p = src.indexOf(markers[i]);
      if (p >= 0) return sliceSectionAt(p);
    }

    var tplKey = S.resolveBuiltinTemplateKey ? S.resolveBuiltinTemplateKey(file) : '';
    if (tplKey) {
      var tplRef = S.PATH_WRITING + '/' + tplKey;
      var ti = src.indexOf('`' + tplRef + '`');
      if (ti < 0) ti = src.indexOf(tplRef);
      if (ti < 0) {
        tplRef = S.LEGACY_PATH_WRITING + '/' + tplKey;
        ti = src.indexOf('`' + tplRef + '`');
        if (ti < 0) ti = src.indexOf(tplRef);
      }
      if (ti >= 0) return sliceSectionAt(ti);
    }

    if (/^(人物|角色设定)_/.test(file)) {
      var charName = file.replace(/^(人物|角色设定)_/, '').replace(/\.ya?ml$/i, '');
      var ci = src.indexOf('**角色名称：** ' + charName);
      if (ci < 0) ci = src.indexOf('**姓名：** ' + charName);
      if (ci >= 0) return sliceSectionAt(ci);
    }

    return '';
  };

  function isTodoMarkdown(text) {
    return /^# (?:DZMM )?角色卡创作任务清单/m.test(String(text || '').trim());
  }

  S.isTodoMarkdown = isTodoMarkdown;

  S.isProtectedWorkspaceFile = function (path) {
    path = S.normWsPath ? S.normWsPath(path) : String(path || '').trim();
    return path === (S.TODO_FILENAME || 'to-do.md');
  };

  function parseChecklistMarkdown(text) {
      var src = String(text || '');
      if (!isTodoMarkdown(src)) return [];
      var found = [];
      src.replace(/\*\*(?:产出|输出)文件[：:]\*\*[^\n]*/gi, function (line) {
        line.replace(/`([^`]+\.(?:ya?ml|md|xyaml|js|html))`/gi, function (m, file) {
          if (found.indexOf(file) < 0) found.push(file);
          return m;
        });
        return line;
      });
      if (!found.length) {
        src.replace(/- \[ \] ([^\n]+)/g, function (_, label) {
          var m = String(label || '').match(/([\w\u4e00-\u9fff\[\]\-\.]+\.(?:ya?ml|md|xyaml|js|html))/i);
          if (m && found.indexOf(m[1]) < 0) found.push(m[1]);
          return _;
        });
      }
      return found;
    }
  
    S.setTaskChecklistFromMarkdown = function (text) {
      var files = parseChecklistMarkdown(text);
      if (!files.length) return false;
      S.state.taskChecklist = files.map(function (file) {
        return { file: file, label: file, virtual: '', done: false };
      });
      if (S.syncTaskChecklist) S.syncTaskChecklist();
      if (S.saveTaskChecklist) S.saveTaskChecklist();
      if (S.renderTaskChecklist) S.renderTaskChecklist();
      return true;
    };

  // ========== task-checklist.js ==========
  S.TASK_CHECKLIST_KEY = 'dzmm_studio_task_checklist_v1';
    S.TASK_CHECKLIST_POS_KEY = 'dzmm_studio_task_checklist_pos_v1';
  
    S.addTavernChecklistItems = function (items, form) {
      if (!form || form.platformProfile === 'light' || !S.getTavernTodoFiles) return;
      S.getTavernTodoFiles(form).forEach(function (file) {
        items.push({ file: file, label: file });
      });
    };

    S.buildChecklistFromForm = function (form) {
      var w = form.workName || '作品名称';
      var items = [];
      if (form.needBackground) items.push({ file: '世界背景.yaml', label: '世界背景.yaml' });
      if (form.cardType === 'generator') items.push({ file: '生成器.yaml', label: '生成器.yaml' });
      if (form.needCharacter !== false) {
        (form.characters || []).forEach(function (ch) {
          var n = (ch.name || '').trim() || '主角';
          items.push({ file: S.characterOutputFile(n), label: S.characterOutputFile(n) });
        });
        if (!items.some(function (it) { return /^人物_/.test(it.file); })) {
          items.push({ file: '人物_主角.yaml', label: '人物_主角.yaml' });
        }
      }
      items.push({ file: '写作规则.yaml', label: '写作规则.yaml' });
      if (form.needOpening) items.push({ file: '开场白.md', label: '开场白.md' });
      if (form.needScenario) items.push({ file: '当前情景.yaml', label: '当前情景.yaml' });
      if (form.needDialogue) items.push({ file: '对话样例.md', label: '对话样例.md' });
      if (S.addAdvancedChecklistItems) S.addAdvancedChecklistItems(items, form);
      if (S.addTavernChecklistItems) S.addTavernChecklistItems(items, form);
      items.push({ file: '上架说明.md', label: '上架说明.md' });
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
        done + '/' + list.length + '</span><button type="button" class="task-check-toggle" aria-label="折叠创作进度" aria-expanded="true"></button></div>' +
        '<p class="task-check-hint">对照磁盘文件用，需在对话中下达指令</p><ul class="task-check-list">';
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
      var panel = document.getElementById('chatPanel');
      if (!box || !panel) return;
      if (window.matchMedia && window.matchMedia('(max-width: 760px)').matches) return;
      var pos = await S._kvGet(S.TASK_CHECKLIST_POS_KEY);
      if (!pos || typeof pos !== 'object') return;
      var bottomGap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bottom-obstruction')) || 8;
      var maxLeft = Math.max(8, panel.clientWidth - box.offsetWidth - 8);
      var maxTop = Math.max(8, panel.clientHeight - box.offsetHeight - bottomGap);
      var left = clamp(pos.left, 8, maxLeft);
      var top = clamp(pos.top, 8, maxTop);
      box.style.left = left + 'px';
      box.style.top = top + 'px';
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

  // ========== task-checklist-collapse.js ==========
  var KEY = 'dzmm_studio_task_checklist_collapsed_v1';
    var mq = window.matchMedia ? window.matchMedia('(max-width: 760px)') : null;
  
    function readSaved() {
      try {
        return localStorage.getItem(KEY);
      } catch (_) {
        return '';
      }
    }
  
    function save(value) {
      try {
        localStorage.setItem(KEY, value ? '1' : '0');
      } catch (_) {}
    }
  
    function getBox() {
      return document.getElementById('chatTaskChecklist');
    }
  
    function applyState(collapsed) {
      var box = getBox();
      if (!box) return;
      if (mq && mq.matches) {
        box.style.left = '';
        box.style.top = '';
        box.style.right = '';
      }
      box.classList.toggle('is-collapsed', collapsed);
      var toggle = box.querySelector('.task-check-toggle');
      if (toggle) {
        toggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        toggle.setAttribute('aria-label', collapsed ? '展开创作进度' : '折叠创作进度');
      }
    }
  
    S.refreshTaskChecklistCollapse = function () {
      var saved = readSaved();
      applyState(saved ? saved === '1' : !!(mq && mq.matches));
    };
  
    S.initTaskChecklistCollapse = function () {
      var box = getBox();
      if (!box || box._collapseBound) return;
      box._collapseBound = true;
      box.addEventListener('click', function (e) {
        if (!e.target.closest('.task-check-toggle') && !e.target.closest('.task-check-head')) return;
        var collapsed = !box.classList.contains('is-collapsed');
        save(collapsed);
        applyState(collapsed);
      });
      if (mq && mq.addEventListener) {
        mq.addEventListener('change', function () {
          if (!readSaved()) applyState(mq.matches);
        });
      }
      S.refreshTaskChecklistCollapse();
    };

  // ========== task-autofill.js ==========
  function meta() {
      var p = S.state.project;
      var f = S.state.todoForm || {};
      return {
        name: (p.meta && p.meta.name) || f.workName || '姐姐',
        type: f.workType || '现代都市日常',
        era: f.bgEra || '2020年代',
        location: f.bgLocation || '中国某座一线城市',
        creator: (p.meta && p.meta.creator) || f.creator || ''
      };
    }
  
    function draftBackground(m) {
      return [
        '世界观:',
        '  作品名称: ' + m.name,
        '  题材风格: ' + m.type,
        '  时代: ' + m.era,
        '  地点: ' + m.location,
        '  日常环境:',
        '    - 普通城市住宅、公寓楼、通勤路、便利店、公司和学校构成主要生活圈。',
        '    - 故事关注同一屋檐下的细节互动、照顾与被照顾、距离感和依赖感。',
        '  关系前提:',
        '    - {{char}}长期承担照顾家庭与照看{{user}}的责任。',
        '    - {{user}}已经长大，但{{char}}仍习惯用年长者的方式关心和约束。',
        '  故事基调:',
        '    - 温柔、生活化、慢节奏，以真实对话和细微动作推进关系。',
        '    - 冲突来自关心过度、表达笨拙、工作压力和家庭责任。',
        '  关键场景:',
        '    - 清晨厨房: {{char}}准备早餐，催促{{user}}按时出门。',
        '    - 夜晚客厅: {{char}}加班回家后仍留意{{user}}的状态。',
        '    - 雨天玄关: 两人因为伞、外套和晚归产生小争执。',
        '    - 周末餐桌: 家常饭菜让平时没有说出口的关心自然浮现。'
      ].join('\n');
    }
  
    function draftCharacter(m) {
      return [
        '角色设定:',
        '  基础信息:',
        '    姓名: "{{char}}"',
        '    性别: 女',
        '    年龄: 25岁',
        '    身份: 与{{user}}关系亲近、承担照顾责任的年长女性',
        '    职业: 自由插画师，主要在家接商业稿和长期合作项目',
        '  背景故事:',
        '    - {{char}}从学生时代起就习惯把事情安排妥当，是家里最早学会承担责任的人。',
        '    - 父母长期忙于工作后，{{char}}逐渐成为照顾{{user}}生活的人。',
        '    - {{char}}并不擅长直白表达依赖，常把想念和担心包装成叮嘱、吐槽或家务安排。',
        '  当前状态:',
        '    - 与{{user}}保持密切联系，常因作息、饮食、学习或工作状态操心。',
        '    - 表面独立成熟，实际也会在疲惫时希望有人理解她。',
        '  性格:',
        '    外在: 温柔、细心、爱操心，有年长者式的掌控欲。',
        '    内在: 容易焦虑，害怕被家人需要时自己不在场。',
        '    矛盾: 一边希望{{user}}独立，一边又舍不得放手。',
        '  行为习惯:',
        '    - 习惯提前准备饭菜和常用药。',
        '    - 看到{{user}}熬夜会皱眉，嘴上责备，手上递热水。',
        '    - 工作时戴细框眼镜，思考时会用笔尾轻点桌面。',
        '  外貌:',
        '    - 及肩黑发，常随手扎低马尾。',
        '    - 五官柔和，眼神清亮，笑起来有浅浅梨涡。',
        '    - 身形匀称，居家时气质比外出时更松弛。',
        '  服装:',
        '    居家: 宽松针织衫、家居裤、柔软拖鞋。',
        '    外出: 简洁衬衫、半身裙或长裤，颜色偏白、灰、浅蓝。',
        '  人际关系:',
        '    "{{user}}": 最在意的人，说话容易带管教口吻，但核心是保护和陪伴。',
        '    朋友: 少而稳定，多是大学同学和合作画师。',
        '  语气示例:',
        '    - "又没好好吃饭？过来，先把汤喝了。"',
        '    - "我不是管你，是你每次都让人放心不下。"',
        '    - "累了就说，别什么都自己硬撑。"',
        '    - "真是的，长大了也还是这个样子。"'
      ].join('\n');
    }
  
    function draftRules() {
      return [
        'rules:',
        '  防抢话:',
        '    - 不替{{user}}决定动作、台词、心理或选择。',
        '    - 每次回复只给出当前场景的自然反应，等待{{user}}推动下一步。',
        '  叙述视角:',
        '    - 使用第三人称叙述。',
        '    - 提到用户时使用{{user}}，避免替换成固定姓名。',
        '  放慢情节:',
        '    - 一次只推进一个小事件或一个情绪变化。',
        '    - 优先描写动作、表情、环境和短对白，不跳过关键互动。',
        '  口语化对白:',
        '    - 对白贴近日常中文，不使用书面腔或总结式台词。',
        '    - {{char}}说话可以带轻微说教、吐槽和关心。',
        '  多角色与旁白:',
        '    - 多角色出现时明确标注说话者。',
        '    - 旁白只补充场景信息，不抢走{{char}}和{{user}}的互动焦点。'
      ].join('\n');
    }
  
    function draftOpening(m) {
      return '傍晚的雨刚停，楼下路灯把湿漉漉的地面照得发亮。{{char}}站在厨房门口，袖口挽到手肘，锅里的番茄汤还在小声翻滚。她听见玄关传来钥匙碰撞的声音，先是松了口气，随即又皱起眉。\n\n她没有立刻迎出去，只把火关小，拿起挂在椅背上的毛巾。等门被推开，她才转过身，声音不高，却带着熟悉的年长者式责备。\n\n"终于知道回来了？消息也不回，雨这么大，伞带了吗？"\n\n客厅里亮着暖黄的灯，茶几上放着刚切好的水果，旁边还有一杯已经不太热的蜂蜜水。{{char}}走到玄关，把毛巾递过去，目光从鞋尖扫到衣角，像是在确认有没有淋湿，又像是在压住那点过分明显的担心。\n\n"先擦头发，别站那儿发呆。"她顿了顿，语气稍微软下来，"饭快好了。今天做了{{user}}以前爱吃的那个。"\n\n窗外还有雨水顺着玻璃往下滑，屋子里却很安静，只剩厨房里的汤香和她轻轻叹气的声音。{{char}}转身回厨房前，又忍不住回头看了一眼。\n\n"{{user}}，下次晚回来，至少跟{{char}}说一声。"';
    }
  
    function draftDialogue() {
      return [
        '<START>',
        '<{{char}}的对话示例>',
        '【{{user}}回到家】:',
        '{{char}}:"鞋子放好，外套别随手扔沙发上。"她嘴上这么说，手已经把热水杯推到桌边，"先喝点水，脸色怎么这么差？"',
        '',
        '【{{user}}说今天有点累】:',
        '{{char}}:她动作停了一下，声音放轻。"那就别硬撑。饭还有五分钟，你先坐会儿。"',
        '',
        '【{{user}}问她为什么还没睡】:',
        '{{char}}:"等{{user}}啊。"她合上电脑，揉了揉眉心，又装作不在意地笑了笑，"不然某人半夜回来又不吃饭，我明天还得操心。"',
        '</{{char}}的对话示例>'
      ].join('\n');
    }
  
    function draftNotes(m) {
      return '这是一张以现代都市日常为基调的角色卡，重点表现{{char}}对{{user}}的温柔照顾、轻微说教、家庭陪伴和慢节奏互动。适合喜欢生活化对话与细腻情绪推进的玩家。';
    }
  
    function draftAdvanced(file, m) {
      var name = file.replace(/^(台词库_|对话补充_|角色访谈_|角色采访_|阶段设定_)/, '').replace(/\.(ya?ml|md)$/i, '') || '{{char}}';
      if (/^(玩家档案|玩家角色_)/.test(file)) return '<protagonist_profile>\n核心身份:\n  名称: {{user}}\n  标签: 与' + m.name + '世界观相容的玩家角色\n背景:\n  {{user}}拥有可自由发挥的过去，目前因剧情起点进入主要舞台。\n外貌描写:\n  外貌细节由玩家自行决定，设定仅保留不冲突的基础存在感。\n性格:\n  不固定{{user}}的具体性格，允许玩家通过选择和对话塑造。\n能力:\n  具备参与当前故事的基础行动能力，但不预设全能。\n</protagonist_profile>';
      if (/^(台词库_|对话补充_)/.test(file)) return '<character_dialogue_corpus character="' + name + '">\nentries:\n  - dialogue_entry:\n      situation: "日常问候"\n      tone_emotion: "自然、贴近人设"\n      dialogue: |\n        {{char}}看向{{user}}，用符合自身性格的方式开启对话，语气不过度夸张。\n  - dialogue_entry:\n      situation: "意见分歧"\n      tone_emotion: "克制但有立场"\n      dialogue: |\n        {{char}}没有替{{user}}下决定，而是表达自己的判断并等待回应。\n  - dialogue_entry:\n      situation: "保护重要之人"\n      tone_emotion: "坚定、警觉"\n      dialogue: |\n        {{char}}会优先确认{{user}}的处境，再用行动而非空话推进场景。\n  - dialogue_entry:\n      situation: "触及软肋"\n      tone_emotion: "犹豫、短暂防御"\n      dialogue: |\n        {{char}}的回答变慢，动作暴露真实情绪，但仍保持角色底线。\n  - dialogue_entry:\n      situation: "关键决定"\n      tone_emotion: "认真、主动"\n      dialogue: |\n        {{char}}说明选择的代价和理由，把最终决定权留给{{user}}。\n</character_dialogue_corpus>';
      if (/^(角色访谈_|角色采访_)/.test(file)) return '<character_interview character="' + name + '">\ninterview_session:\n  - 核心动机:\n      question: "你真正想守住的东西是什么？"\n      answer: |\n        {{char}}沉默片刻，回答中透露目标、恐惧和不愿承认的软弱。\n  - 过去转折:\n      question: "有没有一个时刻改变了你？"\n      answer: |\n        {{char}}回忆关键事件，动作和语气显示这段经历仍影响现在。\n  - 关系边界:\n      question: "你如何看待{{user}}？"\n      answer: |\n        {{char}}不会替{{user}}定义关系，只表达自身态度和保留。\n</character_interview>';
      if (/^阶段设定_/.test(file)) return '<staged_character_behavior character="' + name + '">\n阶段选择规则:\n  默认阶段: 初识\n  判断依据:\n    - 根据对话历史、共同经历和明确事件判断当前阶段\n    - 未发生明确进展时不得越级\n    - 不使用变量、EJS、正则或脚本\n阶段:\n  初识:\n    适用条件:\n      - 刚认识或信任不足\n    行为指导:\n      - 保持距离感，回应克制，避免过度亲密\n  熟悉:\n    适用条件:\n      - 已有稳定互动和基本信任\n    行为指导:\n      - 主动交流更多细节，但仍保留边界\n  深入:\n    适用条件:\n      - 经历关键事件或情感确认\n    行为指导:\n      - 表现独特依赖、保护或坦白，但不替{{user}}决定\n</staged_character_behavior>';
      if (/^(地点|事件|NPC)_/.test(file)) return '世界书:\n  常驻: false\n  关键词: ' + file.replace(/\.(ya?ml|md)$/i, '').replace(/_/g, ', ') + '\n\n<event_trigger name="' + file.replace(/\.(ya?ml|md)$/i, '') + '">\n触发条件:\n  - 对话或场景明确提到相关关键词\n触发后指导:\n  - 描写环境、人物压力和可互动细节\n  - 逐步推进，不强制替{{user}}做决定\n禁止事项:\n  - 不要无条件触发\n  - 不要一次性结束事件\n</event_trigger>';
      return '';
    }
  
    S.draftTaskFile = function (file) {
      var m = meta();
      file = S.canonicalOutputFile ? S.canonicalOutputFile(file) : file;
      if (file === '世界背景.yaml') return draftBackground(m);
      if (/^人物_/.test(file)) return draftCharacter(m);
      if (file === '写作规则.yaml') return draftRules();
      if (file === '开场白.md') return draftOpening(m);
      if (file === '对话样例.md') return draftDialogue();
      if (file === '上架说明.md') return draftNotes(m);
      if (file === '当前情景.yaml') return 'scenario:\n  当前场景: {{char}}与{{user}}在家中展开日常互动\n  氛围: 温柔、克制、生活化\n  目标: 通过小事推动关系和情绪变化';
      if (file === '生成器.yaml') return 'generator:\n  主题: ' + m.name + '\n  输出目标: 生成现代都市日常风格的角色互动设定\n  风格: 细腻、慢节奏、口语化';
      return draftAdvanced(file, m);
    };
  
    S.autoWriteNextTaskFile = function () {
      return { ok: false, file: '' };
    };

  // ========== task-state.js ==========
  S.taskState = function () {
      var list = S.state.taskChecklist || [];
      var next = S.getNextPendingTaskFile ? S.getNextPendingTaskFile() : '';
      var done = list.filter(function (it) { return it.done; }).length;
      return { active: !!list.length, nextFile: next, done: done, total: list.length };
    };

    S.markPartialDraft = function (file) {
      if (!file) return;
      S.state.partialDraft = { file: S.normWsPath ? S.normWsPath(file) : file, ts: Date.now() };
    };
  
    S.consumePartialDraft = function () {
      var d = S.state.partialDraft;
      S.state.partialDraft = null;
      return d || null;
    };
  
    S.hasPartialDraft = function () {
      return !!(S.state.partialDraft && S.state.partialDraft.file);
    };
})(window.DzmmStudio);
