(function (S) {
  // ========== todo-config.js ==========
  S.CARD_TYPE_LABELS = {
      single: '单人角色卡',
      multi: '多人角色卡',
      rpg: 'RPG 世界观卡',
      generator: '生成器卡',
      simulator: '模拟器卡'
    };

  // ========== todo-form.js ==========
  var charCount = 0;
  var mvuVarCount = 0;
  var _lastPlatformProfile = 'tavern';
  var _platformSnapshots = { tavern: null, light: null };

  S.MVU_PRESET_VARIABLES = [
    { name: '世界.当前时间', desc: '格式 yyyy年mm月dd日 星期X 上午/下午 hh:mm，对话或场景转换后自然推进' },
    { name: '世界.当前地点', desc: '具体房间或场所名称，角色移动到新地点时更新' },
    { name: '角色名.好感度', desc: '0-100，每次对话后按互动更新 ±1~5；多角色时每人独立，如「小姨妈.好感度」' },
    { name: '角色名.当前着装', desc: '当前穿着描述，起床/洗澡/外出等场景更新' },
    { name: '角色名.当前姿势', desc: '此刻身体姿态与动作，随场景和情绪更新' },
    { name: '角色名.当前想法', desc: '内心真实想法，可与外在表现不一致' },
    { name: '角色名.关系状态', desc: '与 {{user}} 的关系阶段，随好感度变化' }
  ];

  S.collectMvuVariables = function () {
    var out = [];
    document.querySelectorAll('.todo-mvu-var-card').forEach(function (card) {
      var name = ((card.querySelector('.todo-mvu-var-name') || {}).value || '').trim();
      var descEl = card.querySelector('.todo-mvu-var-desc');
      var desc = descEl ? String(descEl.value || '').trim() : '';
      if (name || desc) out.push({ name: name, desc: desc });
    });
    return out;
  };

  S.renderMvuVariables = function (list) {
    var box = document.getElementById('todoMvuVars');
    if (!box) return;
    mvuVarCount = 0;
    box.innerHTML = '';
    var items = list && list.length ? list : [{ name: '', desc: '' }];
    items.forEach(function (v) { S.addMvuVariable(v); });
  };

  S.addMvuVariable = function (data) {
    var box = document.getElementById('todoMvuVars');
    if (!box) return;
    mvuVarCount++;
    var id = mvuVarCount;
    var v = data || { name: '', desc: '' };
    var div = document.createElement('div');
    div.className = 'todo-mvu-var-card';
    div.dataset.mvuId = String(id);
    div.innerHTML =
      '<label class="field"><span>变量名</span><input class="todo-mvu-var-name" placeholder="角色名.好感度" value="' + esc(v.name) + '"></label>' +
      '<label class="field"><span>说明 / 要求</span><textarea class="todo-mvu-var-desc" rows="2" placeholder="数值范围、何时更新…">' + esc(v.desc) + '</textarea></label>' +
      (id > 1 ? '<button type="button" class="btn ghost small todo-mvu-var-del">删除</button>' : '<span class="todo-mvu-var-spacer"></span>');
    box.appendChild(div);
    var del = div.querySelector('.todo-mvu-var-del');
    if (del) del.addEventListener('click', function () {
      div.remove();
      S.updateTodoSummary();
    });
    div.addEventListener('input', S.updateTodoSummary);
  };

  S.loadPresetMvuVariables = function () {
    S.renderMvuVariables(S.MVU_PRESET_VARIABLES.map(function (v) {
      return { name: v.name, desc: v.desc };
    }));
    S.updateTodoSummary();
  };
  
    function esc(s) {
      return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    }

    function isTavernProfile(profile) {
      return (profile || 'tavern') !== 'light';
    }

    S.defaultPlatformSlice = function (profile) {
      if (profile === 'light') {
        return { dynamicMode: 'staged' };
      }
      return {
        needMvu: true,
        mvuCore: true,
        mvuStaged: false,
        mvuDynamicWorld: false,
        needStatusBar: true,
        needSystemPrompt: false,
        mvuVariables: S.MVU_PRESET_VARIABLES.slice(0, 3).map(function (v) {
          return { name: v.name, desc: v.desc };
        }),
        mvuStageNotes: '',
        mvuWorldNotes: '',
        mvuStatusNotes: '',
        mvuExtraNotes: ''
      };
    };

    S.snapshotPlatformFields = function (profile) {
      function val(id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; }
      function chk(id) { var el = document.getElementById(id); return el ? el.checked : false; }
      if (profile === 'light') {
        return { dynamicMode: val('todoDynamicMode') || 'staged' };
      }
      var needMvu = chk('todoNeedMvu');
      return {
        needMvu: needMvu,
        mvuCore: needMvu && chk('todoMvuCore'),
        mvuStaged: needMvu && chk('todoMvuStaged'),
        mvuDynamicWorld: needMvu && chk('todoMvuDynamicWorld'),
        needStatusBar: needMvu && chk('todoNeedStatusBar'),
        needSystemPrompt: chk('todoNeedSystemPrompt'),
        mvuVariables: needMvu ? S.collectMvuVariables() : [],
        mvuStageNotes: val('todoMvuStageNotes'),
        mvuWorldNotes: val('todoMvuWorldNotes'),
        mvuStatusNotes: val('todoMvuStatusNotes'),
        mvuExtraNotes: val('todoMvuExtraNotes')
      };
    };

    S.fillPlatformFields = function (profile, slice) {
      var data = slice || S.defaultPlatformSlice(profile);
      function setChk(id, v) { var el = document.getElementById(id); if (el) el.checked = !!v; }
      function set(id, v) { var el = document.getElementById(id); if (el) el.value = v; }
      if (profile === 'light') {
        set('todoDynamicMode', data.dynamicMode || 'staged');
        return;
      }
      setChk('todoNeedMvu', data.needMvu !== false);
      setChk('todoMvuCore', data.mvuCore !== false);
      setChk('todoMvuStaged', !!data.mvuStaged);
      setChk('todoMvuDynamicWorld', !!data.mvuDynamicWorld);
      setChk('todoNeedStatusBar', data.needStatusBar !== false);
      setChk('todoNeedSystemPrompt', !!data.needSystemPrompt);
      set('todoMvuStageNotes', data.mvuStageNotes || '');
      set('todoMvuWorldNotes', data.mvuWorldNotes || '');
      set('todoMvuStatusNotes', data.mvuStatusNotes || '');
      set('todoMvuExtraNotes', data.mvuExtraNotes || '');
      if (S.renderMvuVariables) {
        S.renderMvuVariables(data.mvuVariables && data.mvuVariables.length
          ? data.mvuVariables
          : S.defaultPlatformSlice('tavern').mvuVariables);
      }
    };

    S.sanitizeFormForPlatform = function (form) {
      var out = Object.assign({}, form);
      if (out.platformProfile === 'light') {
        out.needMvu = false;
        out.mvuCore = false;
        out.mvuStaged = false;
        out.mvuDynamicWorld = false;
        out.needStatusBar = false;
        out.needSystemPrompt = false;
        out.mvuVariables = [];
        out.mvuStageNotes = '';
        out.mvuWorldNotes = '';
        out.mvuStatusNotes = '';
        out.mvuExtraNotes = '';
        out.dynamicMode = out.dynamicMode || 'staged';
      } else {
        out.dynamicMode = 'none';
        if (!out.needMvu) {
          out.mvuCore = false;
          out.mvuStaged = false;
          out.mvuDynamicWorld = false;
          out.needStatusBar = false;
          out.mvuVariables = [];
        }
      }
      return out;
    };

    S.onPlatformProfileChange = function (prev, next) {
      _platformSnapshots[prev] = S.snapshotPlatformFields(prev);
      var slice = _platformSnapshots[next] || S.defaultPlatformSlice(next);
      S.fillPlatformFields(next, slice);
      _lastPlatformProfile = next;
      S.updatePlatformUi(next);
      S.updateTodoSummary();
      var form = S.sanitizeFormForPlatform(S.collectTodoForm());
      S.state.todoForm = form;
      S.saveTodoForm(form);
      if (S.syncTodoFormToProject) S.syncTodoFormToProject(form);
    };
  
    S.collectTodoForm = function () {
      function val(id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; }
      function chk(id) { var el = document.getElementById(id); return el ? el.checked : false; }
      var chars = [];
      document.querySelectorAll('.todo-char-card').forEach(function (card) {
        chars.push({
          name: (card.querySelector('.todo-char-name') || {}).value || '',
          role: (card.querySelector('.todo-char-role') || {}).value || '主角',
          outline: (card.querySelector('.todo-char-outline') || {}).value || ''
        });
      });
      var profile = val('todoPlatformProfile') || 'tavern';
      var isTavern = isTavernProfile(profile);
      var needMvuEl = document.getElementById('todoNeedMvu');
      var needMvu = isTavern && needMvuEl ? needMvuEl.checked : false;
      return S.sanitizeFormForPlatform({
        workName: val('todoWorkName'),
        platformProfile: profile,
        needMvu: needMvu,
        mvuCore: needMvu && chk('todoMvuCore'),
        mvuStaged: needMvu && chk('todoMvuStaged'),
        mvuDynamicWorld: needMvu && chk('todoMvuDynamicWorld'),
        needStatusBar: needMvu && chk('todoNeedStatusBar'),
        needSystemPrompt: isTavern && chk('todoNeedSystemPrompt'),
        mvuVariables: needMvu ? S.collectMvuVariables() : [],
        mvuStageNotes: needMvu ? val('todoMvuStageNotes') : '',
        mvuWorldNotes: needMvu ? val('todoMvuWorldNotes') : '',
        mvuStatusNotes: needMvu ? val('todoMvuStatusNotes') : '',
        mvuExtraNotes: needMvu ? val('todoMvuExtraNotes') : '',
        cardType: val('todoCardType') || 'single',
        creator: val('todoCreator'),
        workType: val('todoWorkType'),
        needBackground: chk('todoNeedBg'),
        needCharacter: chk('todoNeedChar'),
        needOpening: chk('todoNeedOpening'),
        needScenario: chk('todoNeedScenario'),
        needDialogue: chk('todoNeedDialogue'),
        writingDepth: val('todoWritingDepth') || 'standard',
        playerProfile: val('todoPlayerProfile') || 'none',
        dynamicMode: isTavern ? 'none' : (val('todoDynamicMode') || 'none'),
        ruleNoUser: chk('todoRuleNoUser'),
        ruleThirdPerson: chk('todoRuleThird'),
        ruleSlowPace: chk('todoRuleSlow'),
        ruleColloquial: chk('todoRuleColloq'),
        ruleMultiChar: chk('todoRuleMulti'),
        backgroundOutline: val('todoBgOutline'),
        bgEra: val('todoBgEra'),
        bgLocation: val('todoBgLocation'),
        bgDescription: val('todoBgDesc'),
        bgSpecialRules: val('todoBgRules'),
        openingOutline: val('todoOpeningOutline'),
        openingLength: (document.querySelector('input[name="todoOpeningLen"]:checked') || {}).value || '500-800字',
        scenarioOutline: val('todoScenarioOutline'),
        dialogueScenes: val('todoDialogueScenes'),
        creatorNotesOutline: val('todoCreatorOutline'),
        rulesCustom: val('todoRulesCustom'),
        extraRequirements: val('todoExtra'),
        generatorOutline: ((S.state.todoForm || {}).generatorOutline || ''),
        characters: chars.length ? chars : [{ name: '主角', role: '主角', outline: '' }]
      });
    };
  
    S.fillTodoForm = function (form) {
      function set(id, v) { var el = document.getElementById(id); if (el) el.value = v; }
      function setChk(id, v) { var el = document.getElementById(id); if (el) el.checked = !!v; }
      form = S.sanitizeFormForPlatform(form || {});
      var profile = form.platformProfile || 'tavern';
      set('todoWorkName', form.workName);
      set('todoPlatformProfile', profile);
      set('todoCardType', form.cardType);
      set('todoCreator', form.creator);
      set('todoWorkType', form.workType);
      setChk('todoNeedBg', form.needBackground);
      setChk('todoNeedChar', form.needCharacter !== false);
      setChk('todoNeedOpening', form.needOpening);
      setChk('todoNeedScenario', form.needScenario);
      setChk('todoNeedDialogue', form.needDialogue);
      set('todoWritingDepth', form.writingDepth || 'standard');
      set('todoPlayerProfile', form.playerProfile || 'none');
      setChk('todoRuleNoUser', form.ruleNoUser);
      setChk('todoRuleThird', form.ruleThirdPerson);
      setChk('todoRuleSlow', form.ruleSlowPace);
      setChk('todoRuleColloq', form.ruleColloquial);
      setChk('todoRuleMulti', form.ruleMultiChar);
      set('todoBgOutline', form.backgroundOutline);
      set('todoBgEra', form.bgEra);
      set('todoBgLocation', form.bgLocation);
      set('todoBgDesc', form.bgDescription);
      set('todoBgRules', form.bgSpecialRules);
      set('todoOpeningOutline', form.openingOutline);
      var len = form.openingLength || '500-800字';
      document.querySelectorAll('input[name="todoOpeningLen"]').forEach(function (r) {
        r.checked = r.value === len;
      });
      set('todoScenarioOutline', form.scenarioOutline);
      set('todoDialogueScenes', form.dialogueScenes);
      set('todoCreatorOutline', form.creatorNotesOutline);
      set('todoRulesCustom', form.rulesCustom);
      set('todoExtra', form.extraRequirements);
      S.fillPlatformFields(profile, S.extractPlatformSlice(profile, form));
      if (S.updatePlatformUi) S.updatePlatformUi(profile);
      S.renderTodoCharacters(form.characters || []);
    };
  
    S.renderTodoCharacters = function (chars) {
      var box = document.getElementById('todoChars');
      if (!box) return;
      charCount = 0;
      box.innerHTML = '';
      chars.forEach(function (ch) { S.addTodoCharacter(ch); });
      if (!chars.length) S.addTodoCharacter();
    };
  
    S.addTodoCharacter = function (data) {
      var box = document.getElementById('todoChars');
      if (!box) return;
      charCount++;
      var id = charCount;
      var ch = data || { name: id === 1 ? '主角' : '角色' + id, role: '主角', outline: '' };
      var div = document.createElement('div');
      div.className = 'todo-char-card';
      div.innerHTML =
        '<label class="field"><span>角色名</span><input class="todo-char-name" value="' + esc(ch.name) + '"></label>' +
        '<label class="field"><span>定位</span><input class="todo-char-role" value="' + esc(ch.role) + '"></label>' +
        '<label class="field"><span>大纲</span><textarea class="todo-char-outline" rows="2" placeholder="可选">' + esc(ch.outline) + '</textarea></label>' +
        (id > 1 ? '<button type="button" class="btn ghost small todo-char-del">删除角色</button>' : '');
      box.appendChild(div);
      var del = div.querySelector('.todo-char-del');
      if (del) del.addEventListener('click', function () {
        div.remove();
        S.updateTodoSummary();
      });
      div.addEventListener('input', S.updateTodoSummary);
      S.updateTodoSummary();
    };
  
    S.updateTodoSummary = function () {
      var box = document.getElementById('todoOutputSummary');
      if (!box) return;
      var f = S.collectTodoForm();
      var files = [];
      if (f.needBackground) files.push('世界背景.yaml');
      if (f.cardType === 'generator') files.push('生成器.yaml');
      if (f.needCharacter !== false) {
        (f.characters || []).forEach(function (ch) {
          files.push(S.characterOutputFile((ch.name || '').trim() || '主角'));
        });
      }
      files.push('写作规则.yaml');
      if (f.needOpening) files.push('开场白.md');
      if (f.needScenario) files.push('当前情景.yaml');
      if (f.needDialogue) files.push('对话样例.md');
      if (S.getTavernTodoFiles) files = files.concat(S.getTavernTodoFiles(f));
      if (S.getAdvancedTodoFiles) files = files.concat(S.getAdvancedTodoFiles(f));
      files.push('上架说明.md', (f.workName || '作品名称') + '.yaml');
      box.innerHTML = '<strong>将生成 ' + files.length + ' 项</strong> · ' +
        files.slice(0, 5).join('、') + (files.length > 5 ? '…' : '');
    };
  
    S.loadTodoForm = async function () {
      var saved = await S._kvGet(S.TODO_FORM_KEY);
      var snapshots = await S._kvGet(S.PLATFORM_SNAPSHOT_KEY);
      if (snapshots && typeof snapshots === 'object') {
        _platformSnapshots.tavern = snapshots.tavern || null;
        _platformSnapshots.light = snapshots.light || null;
      }
      var form = Object.assign(S.DEFAULT_TODO_FORM(), saved || {});
      form = S.sanitizeFormForPlatform(form);
      if (form.platformProfile === 'light') {
        if (!saved || saved.dynamicMode === undefined) form.dynamicMode = 'staged';
      } else {
        if (!saved || saved.needMvu === undefined) form.needMvu = true;
        if (!saved || saved.mvuCore === undefined) form.mvuCore = true;
        if (!saved || saved.needStatusBar === undefined) form.needStatusBar = true;
        if (!form.mvuVariables || !form.mvuVariables.length) {
          form.mvuVariables = S.MVU_PRESET_VARIABLES.slice(0, 3).map(function (v) {
            return { name: v.name, desc: v.desc };
          });
        }
      }
      return form;
    };
  
    S.initTodoForm = async function () {
      S.state.todoForm = await S.loadTodoForm();
      S.fillTodoForm(S.state.todoForm);
      S.updateTodoSummary();
      S.bindTodoSend();
      S.bindTodoImport();
      var addBtn = document.getElementById('btnTodoAddChar');
      if (addBtn) addBtn.addEventListener('click', function () { S.addTodoCharacter(); });
      var mvuAdd = document.getElementById('btnMvuAddVar');
      if (mvuAdd) mvuAdd.addEventListener('click', function () { S.addMvuVariable(); S.updateTodoSummary(); });
      var mvuPreset = document.getElementById('btnMvuPreset');
      if (mvuPreset) mvuPreset.addEventListener('click', function () {
        if (S.uiConfirm) {
          S.uiConfirm('加载预设将替换当前变量列表，继续？', '加载预设').then(function (ok) {
            if (ok) S.loadPresetMvuVariables();
          });
        } else S.loadPresetMvuVariables();
      });
      var mvuClear = document.getElementById('btnMvuClearVars');
      if (mvuClear) mvuClear.addEventListener('click', function () {
        S.renderMvuVariables([{ name: '', desc: '' }]);
        S.updateTodoSummary();
      });
      var panel = document.getElementById('todoPanel');
      if (panel) panel.addEventListener('input', S.updateTodoSummary);
      if (panel) panel.addEventListener('change', S.updateTodoSummary);
      var platformEl = document.getElementById('todoPlatformProfile');
      if (platformEl) {
        _lastPlatformProfile = platformEl.value || 'tavern';
        platformEl.addEventListener('change', function () {
          var prev = _lastPlatformProfile || 'tavern';
          var next = platformEl.value || 'tavern';
          if (prev !== next) S.onPlatformProfileChange(prev, next);
          else {
            S.updatePlatformUi(next);
            S.updateTodoSummary();
          }
        });
      }
      ['todoNeedMvu', 'todoNeedStatusBar', 'todoMvuCore'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.addEventListener('change', function () {
          el.dataset.userTouched = '1';
          if (id === 'todoNeedMvu' && S.updatePlatformUi) {
            S.updatePlatformUi(document.getElementById('todoPlatformProfile').value || 'tavern');
          }
          S.updateTodoSummary();
        });
      });
      S.updatePlatformUi(S.state.todoForm.platformProfile || 'tavern');
      _lastPlatformProfile = S.state.todoForm.platformProfile || 'tavern';
      _platformSnapshots[_lastPlatformProfile] = S.snapshotPlatformFields(_lastPlatformProfile);
      var workEl = document.getElementById('todoWorkName');
      if (workEl) workEl.addEventListener('input', function () {
        var f = S.collectTodoForm();
        S.saveTodoForm(f);
        if (f.workName.trim()) {
          S.patchMeta({ name: f.workName.trim() });
        }
      });
    };

  // ========== todo-build.js ==========
  function cardTypeLabel(v) {
      return S.CARD_TYPE_LABELS[v] || v;
    }
  
    function todayStr() {
      return new Date().toISOString().split('T')[0];
    }
  
    function getCharNames(form) {
      var names = form.characters.map(function (c) { return (c.name || '').trim(); }).filter(Boolean);
      return names.length ? names : ['主角'];
    }
  
    S.getTavernTodoFiles = function (form) {
      if (!form || form.platformProfile === 'light' || !form.needMvu) return [];
      var out = [];
      if (form.mvuCore !== false) {
        out.push(
          '变量结构.js',
          '[初始变量]变量初始化.xyaml',
          '[变量更新]变量更新规则.xyaml',
          '变量列表.xyaml',
          '[变量更新]变量输出格式.xyaml'
        );
      }
      if (form.mvuStaged) {
        getCharNames(form).forEach(function (n) {
          out.push('分阶段设定_' + n + '.xyaml');
        });
      }
      if (form.mvuDynamicWorld) out.push('动态世界内容.xyaml');
      if (form.needStatusBar !== false) out.push('状态栏.html');
      return out.filter(function (v, i, a) { return a.indexOf(v) === i; });
    };

    S.tavernTodoMarkdown = function (form) {
      if (!form || form.platformProfile === 'light' || !form.needMvu) return '';
      var md = '';
      var vars = form.mvuVariables || [];
      if (form.mvuCore !== false) {
        md += '### ✅ 变量结构\n\n';
        if (vars.length) {
          md += '**需要追踪的变量：**\n\n';
          vars.forEach(function (v, i) {
            md += (i + 1) + '. **' + (v.name || '_[待填写]_') + '**：' + (v.desc || '_[待填写]_') + '\n';
          });
          md += '\n';
        }
        md += '**产出文件：** `变量结构.js`\n\n';
        md += '**参考模板：** `变量指南/变量结构.md`\n\n---\n\n';
        md += '### ✅ 变量初始化\n\n';
        md += '**产出文件：** `[初始变量]变量初始化.xyaml`\n\n';
        md += '**参考模板：** `变量指南/变量初始化.md`\n\n---\n\n';
        md += '### ✅ 变量更新规则\n\n';
        md += '**产出文件：** `[变量更新]变量更新规则.xyaml`\n\n';
        md += '**参考模板：** `变量指南/变量更新规则.md`\n\n---\n\n';
        md += '### ✅ 变量列表\n\n';
        md += '**产出文件：** `变量列表.xyaml`\n\n';
        md += '**参考模板：** `变量指南/变量列表.md`\n\n---\n\n';
        md += '### ✅ 变量输出格式\n\n';
        md += '**产出文件：** `[变量更新]变量输出格式.xyaml`\n\n';
        md += '**参考模板：** `变量指南/变量输出格式.md`\n\n---\n\n';
      }
      if (form.mvuStaged) {
        md += '### ✅ 分阶段角色设定\n\n';
        if (form.mvuStageNotes) md += '```\n' + form.mvuStageNotes + '\n```\n\n';
        getCharNames(form).forEach(function (n) {
          md += '**产出文件：** `分阶段设定_' + n + '.xyaml`\n\n';
        });
        md += '**参考模板：** `变量指南/分阶段角色.md`\n\n---\n\n';
      }
      if (form.mvuDynamicWorld) {
        md += '### ✅ 动态世界内容\n\n';
        if (form.mvuWorldNotes) md += '```\n' + form.mvuWorldNotes + '\n```\n\n';
        md += '**产出文件：** `动态世界内容.xyaml`\n\n';
        md += '**参考模板：** `变量指南/动态世界.md`\n\n---\n\n';
      }
      if (form.needStatusBar !== false) {
        md += '### ✅ 状态栏\n\n';
        if (form.mvuStatusNotes) md += '```\n' + form.mvuStatusNotes + '\n```\n\n';
        md += '**产出文件：** `状态栏.html`\n\n';
        md += '**参考模板：** `变量指南/状态栏.md`\n\n---\n\n';
      }
      if (form.mvuExtraNotes) {
        md += '**补充说明：**\n```\n' + form.mvuExtraNotes + '\n```\n\n';
      }
      md += '**变量系统总览：** `变量指南/变量系统说明.md`\n\n---\n\n';
      return md;
    };

    S.TODO_FILENAME = 'to-do.md';

    function todoTpl(key) {
      return '`' + S.PATH_WRITING + '/' + key + '`';
    }

    function todoVarTpl(key) {
      return '`' + S.PATH_VARIABLE + '/' + key + '`';
    }

    function todoSectionFooter(outputFile, templateKey) {
      var md = '';
      if (outputFile) md += '**产出文件：** `' + outputFile + '`\n\n';
      if (templateKey) md += '**参考模板：** ' + todoTpl(templateKey) + '\n\n';
      return md + '---\n\n';
    }

    S.buildTodoProgressSection = function (form) {
      var steps = [];
      if (form.needBackground) steps.push('世界背景完成');
      if (form.cardType === 'generator') steps.push('生成器完成');
      else if (form.needCharacter !== false) steps.push('人物设定完成');
      steps.push('写作规则完成');
      if (form.needOpening) steps.push('开场白完成');
      if (form.needScenario) steps.push('当前情景完成');
      if (form.needDialogue) steps.push('对话样例完成');
      if (S.getAdvancedTodoFiles) {
        var adv = S.getAdvancedTodoFiles(form) || [];
        if (adv.some(function (f) { return /^台词库_/.test(f); })) steps.push('台词库完成');
        if (adv.some(function (f) { return /^角色访谈_/.test(f); })) steps.push('角色访谈完成');
        if (adv.indexOf('玩家档案.yaml') >= 0) steps.push('玩家档案完成');
      }
      if (form.platformProfile !== 'light' && form.needMvu && S.getTavernTodoFiles) {
        var mvu = S.getTavernTodoFiles(form) || [];
        if (mvu.length) steps.push('变量系统完成');
      }
      steps.push('上架说明完成');
      steps.push('编写打包配置文件');
      steps.push('运行打包程序生成角色卡');
      return '## 创作进度跟踪\n\n' + steps.map(function (s) { return '- [ ] ' + s; }).join('\n') + '\n\n---\n\n';
    };

    S.buildTodoMarkdown = function (form) {
      var w = form.workName || '作品名称';
      var cardType = form.cardType;
      var creator = form.creator || '';
      var needBackground = form.needBackground;
      var needCharacter = form.needCharacter !== false;
      var needOpening = form.needOpening;
      var needScenario = form.needScenario;
      var needDialogue = form.needDialogue;
      var charNames = getCharNames(form);
      var md = '# 角色卡创作任务清单\n\n';
      md += '> 💡 **使用说明**：此文件由任务清单生成器自动生成，在创作过程中可以随时更新和调整。\n\n';
      md += '> 📁 **文件组织建议**：\n';
      md += '> - 清单保存为工作区 `to-do.md`，各设定产出文件与其同级\n';
      md += '> - 助手不会自动跑清单；你在对话里说明要写哪一节、用哪个产出文件名\n';
      md += '> - 需要规格时让助手 read `to-do.md` 与 `写作指南/…`、`变量指南/…`\n\n';
      md += '---\n\n';

      md += '## 基本信息\n\n';
      md += '**作品名称：** ' + w + '\n\n';
      md += '**作品类型：** ' + (form.workType || '_[待填写]_') + '\n\n';
      if (creator) md += '**创作者：** ' + creator + '\n\n';
      md += '---\n\n';

      md += '## 创作任务清单\n\n';

      if (needBackground) {
        md += '### ✅ 世界背景\n\n';
        md += '**📋 世界背景详细信息：**\n\n';
        if (form.backgroundOutline) {
          md += '```\n' + form.backgroundOutline + '\n```\n\n';
        } else {
          md += '- **时代/时期：** ' + (form.bgEra || '_[待填写]_') + '\n';
          md += '- **主要地点：** ' + (form.bgLocation || '_[待填写]_') + '\n\n';
          if (form.bgDescription) {
            md += '- **背景描述：**\n```\n' + form.bgDescription + '\n```\n\n';
          }
          if (form.bgSpecialRules) {
            md += '- **特殊规则：**\n```\n' + form.bgSpecialRules + '\n```\n\n';
          }
        }
        md += todoSectionFooter('世界背景.yaml', '世界背景.md');
      }

      if (cardType === 'generator') {
        md += '### ✅ 生成器\n\n';
        if (form.generatorOutline) md += '```\n' + form.generatorOutline + '\n```\n\n';
        md += todoSectionFooter('生成器.yaml', '生成器.md');
      } else if (needCharacter) {
        md += '### ✅ 人物设定\n\n';
        md += '**主要角色数量：** ' + (form.characters || []).length + '\n\n';
        (form.characters || []).forEach(function (ch, index) {
          var name = ch.name || ('角色' + (index + 1));
          md += '#### 角色 ' + (index + 1) + '\n\n';
          md += '**角色名称：** ' + name + '\n\n';
          if (ch.role) md += '**角色定位：** ' + ch.role + '\n\n';
          md += '**人物设定大纲：**\n\n';
          md += ch.outline ? '```\n' + ch.outline + '\n```\n\n' : '_[待填写]_\n\n';
          md += '**产出文件：** `' + S.characterOutputFile(name) + '`\n\n';
          md += '**参考模板：** ' + todoTpl('人物设定.md') + '\n\n';
        });
        md += '---\n\n';
      }

      md += '### ✅ 写作规则（必填）\n\n';
      md += '**须包含的规则项：**\n';
      if (form.ruleNoUser) md += '- [x] 防抢话\n';
      if (form.ruleThirdPerson) md += '- [x] 第三人称 + {{user}}\n';
      if (form.ruleSlowPace) md += '- [x] 放慢情节\n';
      if (form.ruleColloquial) md += '- [x] 口语化对白\n';
      if (form.ruleMultiChar) md += '- [x] 多角色/旁白说明\n';
      md += '\n';
      if (form.rulesCustom) md += '**自定义：**\n```\n' + form.rulesCustom + '\n```\n\n';
      md += todoSectionFooter('写作规则.yaml', '写作规则.md');

      if (needOpening) {
        md += '### ✅ 开场白\n\n';
        md += '**目标篇幅：** ' + (form.openingLength || '500-800字') + '\n\n';
        if (form.platformProfile !== 'light' && form.needMvu && form.needStatusBar !== false) {
          md += '**酒馆卡：** 正文须包含 `<StatusPlaceHolderImpl/>`\n\n';
        }
        if (form.openingOutline) md += '```\n' + form.openingOutline + '\n```\n\n';
        md += todoSectionFooter('开场白.md', '开场白.md');
      }

      if (needScenario) {
        md += '### ✅ 当前情景\n\n';
        if (form.scenarioOutline) md += '```\n' + form.scenarioOutline + '\n```\n\n';
        md += todoSectionFooter('当前情景.yaml', null);
      }

      if (needDialogue) {
        md += '### ✅ 对话样例\n\n';
        if (form.dialogueScenes) md += '**场景：** ' + form.dialogueScenes + '\n\n';
        md += todoSectionFooter('对话样例.md', '台词库.md');
      }

      if (S.advancedTodoMarkdown) md += S.advancedTodoMarkdown(form);
      if (S.tavernTodoMarkdown) md += S.tavernTodoMarkdown(form);

      md += '### ✅ 上架说明\n\n';
      if (form.creatorNotesOutline) md += '```\n' + form.creatorNotesOutline + '\n```\n\n';
      md += todoSectionFooter('上架说明.md', '上架说明.md');

      if (form.extraRequirements && form.extraRequirements.trim()) {
        md += '## 额外需求\n\n**特殊要求或补充说明：**\n```\n' + form.extraRequirements.trim() + '\n```\n\n---\n\n';
      }

      md += S.buildTodoProgressSection(form);

      md += '## 📦 角色卡打包说明\n\n';
      if (form.platformProfile === 'light') {
        md += '小体量卡：`description` 打包时留空，设定全部进 `character_book`。\n\n';
      } else {
        md += '酒馆卡：本地 `npm start` 后点「导出 JSON/PNG」，由服务端 `build-card` 打包（含变量脚本与状态栏 regex）。\n\n';
      }
      md += '在作品目录创建 `' + w + '.yaml`（本地模式会自动生成）：\n\n```yaml\n';
      md += 'name: ' + w + '\ncreator: "' + creator + '"\ncharacter_version: "1.0"\ncard_type: ' + cardType + '\n\nfields:\n';
      md += '  description: ""\n  personality: ""\n';
      md += '  scenario: ' + (needScenario ? '作品/' + w + '/当前情景.yaml' : '""') + '\n';
      md += '  first_mes: ' + (needOpening ? '作品/' + w + '/开场白.md' : '""') + '\n';
      md += '  mes_example: ' + (needDialogue ? '作品/' + w + '/对话样例.md' : '""') + '\n';
      md += '  creator_notes: 作品/' + w + '/上架说明.md\n  system_prompt: ""\n  post_history_instructions: ""\n\n';
      md += '# DZMM：设定全部进 character_book，description 打包时留空\n';
      S.buildCharacterBookYamlLines(w, cardType, needBackground, needCharacter, charNames, needDialogue).forEach(function (line) {
        md += line + '\n';
      });
      md += '```\n\n**导入说明：** 导入 `dist/' + w + '.png`；检查世界书有条目、详细描述为空。\n\n';
      md += '```bash\n# 网页工作室等效：顶栏「导出 PNG 上架」（无需命令行）\n';
      md += 'npm install\nnode build-card.js ' + w + '.yaml --png --cover 作品/' + w + '/assets/cover.png\n';
      md += '# 输出: dist/' + w + '.png\n```\n\n';
      md += '## 版本记录\n\n**v1.0** - ' + todayStr() + ' - 由 DZMM 任务清单生成器创建\n';
      return md;
    };
  
    S.updatePlatformUi = function (profile) {
      var isLight = profile === 'light';
      var isTavern = !isLight;
      document.body.classList.toggle('platform-light', isLight);
      document.body.classList.toggle('platform-tavern', isTavern);

      var tavernGroup = document.getElementById('tavernExtrasGroup');
      var lightGroup = document.getElementById('lightExtrasGroup');
      var hint = document.getElementById('platformModeHint');
      var panel = document.getElementById('mvuPanel');
      var needMvu = document.getElementById('todoNeedMvu');
      var sysPrompt = document.getElementById('todoNeedSystemPrompt');
      var sysChip = sysPrompt ? sysPrompt.closest('.todo-chip-check') : null;

      if (tavernGroup) tavernGroup.hidden = isLight;
      if (lightGroup) lightGroup.hidden = isTavern;
      if (panel && needMvu) panel.hidden = isLight || !needMvu.checked;
      if (sysChip) sysChip.hidden = isLight;
      if (!isLight && needMvu && !needMvu.dataset.userTouched) needMvu.checked = true;

      if (hint) {
        hint.textContent = isLight
          ? '小体量：静态 YAML 世界书，禁 MVU/xyaml/状态栏'
          : '酒馆：动态由 MVU（xyaml + UpdateVariable）控制';
      }

      var depthEl = document.getElementById('todoWritingDepth');
      if (depthEl) {
        depthEl.querySelectorAll('option[data-light-label]').forEach(function (opt) {
          var label = isLight ? opt.getAttribute('data-light-label') : opt.getAttribute('data-tavern-label');
          if (label) opt.textContent = label;
        });
      }
    };

    S.saveTodoForm = function (form) {
      var clean = S.sanitizeFormForPlatform(form);
      var profile = clean.platformProfile || 'tavern';
      _platformSnapshots[profile] = S.extractPlatformSlice(profile, clean);
      S._kvPut(S.PLATFORM_SNAPSHOT_KEY, {
        tavern: _platformSnapshots.tavern,
        light: _platformSnapshots.light
      });
      return S._kvPut(S.TODO_FORM_KEY, clean);
    };

    S.importCustomOrder = function (raw) {
      var data = raw;
      if (typeof raw === 'string') {
        try { data = JSON.parse(raw); } catch (e) { throw new Error('JSON 格式无效'); }
      }
      if (!data || typeof data !== 'object') throw new Error('文件内容无效');

      var formData = data;
      var clientNote = '';
      if (data.kind === 'dzmm-custom-order') {
        formData = data.form || {};
        var c = data.client || {};
        var parts = [];
        if (c.contact) parts.push('联系方式：' + c.contact);
        if (c.deadline) parts.push('期望完成：' + c.deadline);
        if (c.reference) parts.push('参考：\n' + c.reference);
        if (c.delivery && c.delivery.length) parts.push('期望交付：' + c.delivery.join('、'));
        if (parts.length) clientNote = '【定制客户信息】\n' + parts.join('\n');
      }

      var form = Object.assign(S.DEFAULT_TODO_FORM(), formData);
      if (clientNote) {
        form.extraRequirements = clientNote + (form.extraRequirements ? '\n\n' + form.extraRequirements : '');
      }
      form = S.sanitizeFormForPlatform(form);
      S.fillTodoForm(form);
      S.state.todoForm = form;
      S.saveTodoForm(form);
      if (S.syncTodoFormToProject) S.syncTodoFormToProject(form);
      S.updateTodoSummary();
      return form;
    };

    S.bindTodoImport = function () {
      var input = document.getElementById('todoImportOrder');
      if (!input) return;
      input.addEventListener('change', function () {
        var file = input.files && input.files[0];
        input.value = '';
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          try {
            S.importCustomOrder(reader.result);
            if (S.uiAlert) S.uiAlert('定制清单已导入，请核对表单后点击「生成清单」');
          } catch (err) {
            if (S.uiAlert) S.uiAlert('导入失败：' + (err.message || '未知错误'));
          }
        };
        reader.onerror = function () {
          if (S.uiAlert) S.uiAlert('读取文件失败');
        };
        reader.readAsText(file, 'UTF-8');
      });
    };

    S.extractPlatformSlice = function (profile, form) {
      if (profile === 'light') {
        return { dynamicMode: form.dynamicMode || 'staged' };
      }
      return {
        needMvu: form.needMvu,
        mvuCore: form.mvuCore,
        mvuStaged: form.mvuStaged,
        mvuDynamicWorld: form.mvuDynamicWorld,
        needStatusBar: form.needStatusBar,
        needSystemPrompt: form.needSystemPrompt,
        mvuVariables: form.mvuVariables || [],
        mvuStageNotes: form.mvuStageNotes || '',
        mvuWorldNotes: form.mvuWorldNotes || '',
        mvuStatusNotes: form.mvuStatusNotes || '',
        mvuExtraNotes: form.mvuExtraNotes || ''
      };
    };

    S.syncTodoFormToProject = function (form) {
      S.setProject(Object.assign({}, S.state.project, {
        meta: {
          name: form.workName || '未命名作品',
          creator: form.creator || '',
          characterVersion: '1.0',
          cardType: form.cardType,
          platformProfile: form.platformProfile || 'tavern',
          tags: S.state.project.meta.tags || '',
          talkativeness: S.state.project.meta.talkativeness || '0.5'
        }
      }), 'meta');
    };

  // ========== todo-book.js ==========
  function entryLines(comment, content, position, order, depth) {
      depth = depth || 4;
      return [
        '    - comment: "' + comment + '"',
        '      content: ' + content,
        '      enabled: true',
        '      position: ' + position,
        '      insertion_order: ' + order,
        '      depth: ' + depth,
        '      role: 0'
      ];
    }
  
    S.buildCharacterBookYamlLines = function (workName, cardType, needBackground, needCharacter, charNames, needDialogue) {
      var base = '作品/' + workName;
      var lines = ['character_book:', '  name: ' + workName, '  entries:'];
      var beforeOrder = 1;
      var afterOrder = 1;
  
      if (cardType === 'generator') {
        lines = lines.concat(entryLines('生成器', base + '/生成器.yaml', 'before_char', beforeOrder++));
        lines = lines.concat(entryLines('写作规则', base + '/写作规则.yaml', 'before_char', beforeOrder++));
        return lines;
      }

      if (needBackground) {
        lines = lines.concat(entryLines('世界背景', base + '/世界背景.yaml', 'before_char', beforeOrder++));
      }
      lines = lines.concat(entryLines('写作规则', base + '/写作规则.yaml', 'before_char', beforeOrder++));

      if (needCharacter) {
        var names = charNames.length ? charNames : ['主角'];
        names.forEach(function (name) {
          lines = lines.concat(entryLines('人物_' + name, base + '/人物_' + name + '.yaml', 'after_char', afterOrder++));
        });
      }

      if (needDialogue) {
        lines = lines.concat(entryLines('台词库', base + '/对话样例.md', 'after_char', afterOrder++));
      }
      return lines;
    };
})(window.DzmmStudio);
