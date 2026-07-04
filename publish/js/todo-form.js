(function (S) {
  var charCount = 0;

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  }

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
    return {
      workName: val('todoWorkName'),
      cardType: val('todoCardType') || 'single',
      creator: val('todoCreator'),
      workType: val('todoWorkType'),
      needBackground: chk('todoNeedBg'),
      needCharacter: chk('todoNeedChar'),
      needOpening: chk('todoNeedOpening'),
      needScenario: chk('todoNeedScenario'),
      needDialogue: chk('todoNeedDialogue'),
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
      characters: chars.length ? chars : [{ name: '主角', role: '主角', outline: '' }]
    };
  };

  S.fillTodoForm = function (form) {
    function set(id, v) { var el = document.getElementById(id); if (el) el.value = v; }
    function setChk(id, v) { var el = document.getElementById(id); if (el) el.checked = !!v; }
    set('todoWorkName', form.workName);
    set('todoCardType', form.cardType);
    set('todoCreator', form.creator);
    set('todoWorkType', form.workType);
    setChk('todoNeedBg', form.needBackground);
    setChk('todoNeedChar', form.needCharacter !== false);
    setChk('todoNeedOpening', form.needOpening);
    setChk('todoNeedScenario', form.needScenario);
    setChk('todoNeedDialogue', form.needDialogue);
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
      '<label class="field"><span>大纲</span><textarea class="todo-char-outline" rows="2">' + esc(ch.outline) + '</textarea></label>' +
      (id > 1 ? '<button type="button" class="btn ghost small todo-char-del">删除</button>' : '');
    box.appendChild(div);
    var del = div.querySelector('.todo-char-del');
    if (del) del.addEventListener('click', function () { div.remove(); });
  };

  S.saveTodoForm = function (form) {
    return S._kvPut(S.TODO_FORM_KEY, form);
  };

  S.loadTodoForm = async function () {
    var saved = await S._kvGet(S.TODO_FORM_KEY);
    return Object.assign(S.DEFAULT_TODO_FORM(), saved || {});
  };

  S.initTodoForm = async function () {
    S.state.todoForm = await S.loadTodoForm();
    S.fillTodoForm(S.state.todoForm);
    S.bindTodoSend();
    var addBtn = document.getElementById('btnTodoAddChar');
    if (addBtn) addBtn.addEventListener('click', function () { S.addTodoCharacter(); });
    var workEl = document.getElementById('todoWorkName');
    if (workEl) workEl.addEventListener('input', function () {
      var f = S.collectTodoForm();
      S.saveTodoForm(f);
      if (f.workName.trim()) {
        S.patchMeta({ name: f.workName.trim() });
      }
    });
  };
})(window.DzmmStudio);
