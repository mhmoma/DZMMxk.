(function () {
  'use strict';

  var CARD_TYPE_LABELS = {
    single: '单人角色卡',
    multi: '多人角色卡',
    rpg: 'RPG 世界观卡',
    generator: '生成器卡'
  };

  var DEPTH_LABELS = {
    light: '轻量',
    standard: '标准',
    deep: '深度 + 阶段设定',
    world: '世界增强'
  };

  var DYNAMIC_LABELS = {
    none: '不需要',
    staged: '分阶段角色',
    events: '动态事件',
    both: '阶段 + 事件'
  };

  var PLAYER_LABELS = {
    none: '不需要',
    brief: '简要玩家角色',
    full: '完整玩家档案'
  };

  var charCount = 0;
  var lastExport = null;

  function $(id) { return document.getElementById(id); }

  function val(id) {
    var el = $(id);
    return el ? String(el.value || '').trim() : '';
  }

  function chk(id) {
    var el = $(id);
    return el ? el.checked : false;
  }

  function radio(name) {
    var el = document.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : '';
  }

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function safeName(s) {
    return String(s || '未命名').replace(/[\\/:*?"<>|]/g, '_').slice(0, 40);
  }

  function downloadText(filename, content, mime) {
    var blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 500);
  }

  function collectCharacters() {
    var chars = [];
    document.querySelectorAll('.char-card').forEach(function (card) {
      chars.push({
        name: ((card.querySelector('.char-name') || {}).value || '').trim(),
        role: ((card.querySelector('.char-role') || {}).value || '').trim() || '主角',
        outline: ((card.querySelector('.char-outline') || {}).value || '').trim()
      });
    });
    return chars;
  }

  function collectDelivery() {
    var out = [];
    document.querySelectorAll('input[name="delivery"]:checked').forEach(function (el) {
      out.push(el.value);
    });
    return out;
  }

  function addCharacter(data) {
    charCount++;
    var id = charCount;
    var ch = data || { name: id === 1 ? '主角' : '角色' + id, role: '主角', outline: '' };
    var div = document.createElement('div');
    div.className = 'char-card';
    div.innerHTML =
      '<div class="char-card-head"><span>角色 ' + id + '</span>' +
      (id > 1 ? '<button type="button" class="btn ghost small char-del">删除</button>' : '') +
      '</div>' +
      '<label class="field"><span>角色名</span><input class="char-name" value="' + esc(ch.name) + '" placeholder="必填"></label>' +
      '<label class="field"><span>定位</span><input class="char-role" value="' + esc(ch.role) + '" placeholder="姐姐、上司、恋人…"></label>' +
      '<label class="field"><span>一句话人设 / 大纲</span><textarea class="char-outline" rows="2" placeholder="性格、外貌关键词、与 user 的关系…">' + esc(ch.outline) + '</textarea></label>';
    $('charList').appendChild(div);
    var del = div.querySelector('.char-del');
    if (del) del.addEventListener('click', function () { div.remove(); });
  }

  function updateCardTypeUi() {
    var cardType = radio('cardType');
    var isGenerator = cardType === 'generator';
    var isMulti = cardType === 'multi';
    $('generatorBlock').hidden = !isGenerator;
    $('multiHint').hidden = !isMulti;
    $('needCharacter').checked = !isGenerator;
    $('needCharacter').disabled = isGenerator;
    if (isGenerator && $('needCharacter').closest('label')) {
      $('needCharacter').closest('label').style.opacity = '0.5';
    } else if ($('needCharacter').closest('label')) {
      $('needCharacter').closest('label').style.opacity = '';
    }
  }

  function buildTodoForm() {
    var cardType = radio('cardType') || 'single';
    var chars = collectCharacters();
    return {
      workName: val('workName'),
      platformProfile: 'light',
      needMvu: false,
      mvuCore: false,
      mvuStaged: false,
      mvuDynamicWorld: false,
      needStatusBar: false,
      needSystemPrompt: false,
      mvuVariables: [],
      mvuStageNotes: '',
      mvuWorldNotes: '',
      mvuStatusNotes: '',
      mvuExtraNotes: '',
      cardType: cardType,
      creator: val('creator'),
      workType: val('workType'),
      needBackground: chk('needBackground'),
      needCharacter: cardType === 'generator' ? false : chk('needCharacter'),
      needOpening: chk('needOpening'),
      needScenario: chk('needScenario'),
      needDialogue: chk('needDialogue'),
      writingDepth: radio('writingDepth') || 'standard',
      playerProfile: radio('playerProfile') || 'brief',
      dynamicMode: radio('dynamicMode') || 'staged',
      ruleNoUser: chk('ruleNoUser'),
      ruleThirdPerson: chk('ruleThirdPerson'),
      ruleSlowPace: chk('ruleSlowPace'),
      ruleColloquial: chk('ruleColloquial'),
      ruleMultiChar: chk('ruleMultiChar'),
      backgroundOutline: val('backgroundOutline'),
      bgEra: val('bgEra'),
      bgLocation: val('bgLocation'),
      bgDescription: val('bgDescription'),
      bgSpecialRules: val('bgSpecialRules'),
      openingOutline: val('openingOutline'),
      openingLength: radio('openingLength') || '500-800字',
      scenarioOutline: val('scenarioOutline'),
      dialogueScenes: val('dialogueScenes'),
      creatorNotesOutline: val('creatorNotesOutline'),
      rulesCustom: val('rulesCustom'),
      extraRequirements: val('extraRequirements'),
      generatorOutline: val('generatorOutline'),
      characters: chars.length ? chars : [{ name: '主角', role: '主角', outline: '' }]
    };
  }

  function buildPayload(form) {
    return {
      version: 1,
      kind: 'dzmm-custom-order',
      submittedAt: new Date().toISOString(),
      client: {
        contact: val('clientContact'),
        deadline: val('clientDeadline'),
        reference: val('clientReference'),
        delivery: collectDelivery()
      },
      form: form
    };
  }

  function buildSummaryMarkdown(payload) {
    var f = payload.form;
    var c = payload.client;
    var md = '# DZMM 定制需求摘要\n\n';
    md += '**提交时间：** ' + payload.submittedAt.replace('T', ' ').slice(0, 19) + '\n\n';
    md += '---\n\n';
    md += '## 客户信息\n\n';
    md += '- **联系方式：** ' + (c.contact || '—') + '\n';
    md += '- **期望完成：** ' + (c.deadline || '—') + '\n';
    if (c.reference) md += '- **参考：**\n```\n' + c.reference + '\n```\n';
    if (c.delivery && c.delivery.length) {
      md += '- **期望交付：** ' + c.delivery.join('、') + '\n';
    }
    md += '\n---\n\n';
    md += '## 卡片配置\n\n';
    md += '- **作品名称：** ' + (f.workName || '—') + '\n';
    md += '- **创作者署名：** ' + (f.creator || '—') + '\n';
    md += '- **卡片类型：** ' + (CARD_TYPE_LABELS[f.cardType] || f.cardType) + '\n';
    md += '- **题材风格：** ' + (f.workType || '—') + '\n';
    md += '- **写作深度：** ' + (DEPTH_LABELS[f.writingDepth] || f.writingDepth) + '\n';
    md += '- **动态模式：** ' + (DYNAMIC_LABELS[f.dynamicMode] || f.dynamicMode) + '\n';
    md += '- **玩家设定：** ' + (PLAYER_LABELS[f.playerProfile] || f.playerProfile) + '\n';
    md += '- **开场篇幅：** ' + (f.openingLength || '—') + '\n\n';

    md += '**产出内容：** ';
    var outputs = [];
    if (f.needBackground) outputs.push('世界背景');
    if (f.cardType === 'generator') outputs.push('生成器');
    else if (f.needCharacter !== false) outputs.push('角色设定');
    if (f.needOpening) outputs.push('开场白');
    if (f.needScenario) outputs.push('当前情景');
    if (f.needDialogue) outputs.push('对话样例');
    outputs.push('写作规则', '上架说明');
    md += outputs.join('、') + '\n\n';

    md += '---\n\n';

    if (f.needBackground) {
      md += '## 世界背景\n\n';
      if (f.backgroundOutline) md += '**概括：**\n```\n' + f.backgroundOutline + '\n```\n\n';
      md += '- **时代：** ' + (f.bgEra || '—') + '\n';
      md += '- **地点：** ' + (f.bgLocation || '—') + '\n';
      if (f.bgDescription) md += '- **详述：**\n```\n' + f.bgDescription + '\n```\n';
      if (f.bgSpecialRules) md += '- **特殊规则：**\n```\n' + f.bgSpecialRules + '\n```\n';
      md += '\n';
    }

    if (f.cardType === 'generator') {
      md += '## 生成器\n\n';
      md += f.generatorOutline ? '```\n' + f.generatorOutline + '\n```\n\n' : '_[待补充]_\n\n';
    } else if (f.needCharacter !== false) {
      md += '## 角色\n\n';
      (f.characters || []).forEach(function (ch, i) {
        md += '### 角色 ' + (i + 1) + '：' + (ch.name || '未命名') + '\n\n';
        md += '- **定位：** ' + (ch.role || '—') + '\n';
        md += '- **大纲：**\n```\n' + (ch.outline || '—') + '\n```\n\n';
      });
    }

    if (f.needOpening || f.needDialogue || f.scenarioOutline) {
      md += '## 开场与对话\n\n';
      if (f.openingOutline) md += '**开场第一幕：**\n```\n' + f.openingOutline + '\n```\n\n';
      if (f.scenarioOutline) md += '**情景：**\n```\n' + f.scenarioOutline + '\n```\n\n';
      if (f.dialogueScenes) md += '**对话场景：** ' + f.dialogueScenes + '\n\n';
    }

    md += '## 写作规则\n\n';
    if (f.ruleNoUser) md += '- [x] 防抢话\n';
    if (f.ruleThirdPerson) md += '- [x] 第三人称\n';
    if (f.ruleSlowPace) md += '- [x] 慢节奏\n';
    if (f.ruleColloquial) md += '- [x] 口语化\n';
    if (f.ruleMultiChar) md += '- [x] 多角色同场\n';
    if (f.rulesCustom) md += '\n**自定义：**\n```\n' + f.rulesCustom + '\n```\n';
    if (f.creatorNotesOutline) md += '\n**上架说明要点：**\n```\n' + f.creatorNotesOutline + '\n```\n';
    if (f.extraRequirements) md += '\n**其他补充：**\n```\n' + f.extraRequirements + '\n```\n';

    md += '\n---\n\n';
    md += '> 导入说明：创作者可在「写卡工作室 → 任务填写 → 导入定制清单」加载同目录下的 JSON 文件，一键填入任务表单并生成 to-do.md。\n';
    return md;
  }

  function validate(form) {
    if (!form.workName) return '请填写作品名称';
    if (!val('clientContact')) return '请填写联系方式';
    if (form.cardType === 'generator') {
      if (!form.generatorOutline) return '生成器卡请填写生成器用途说明';
    } else if (form.needCharacter !== false) {
      var hasName = (form.characters || []).some(function (c) { return (c.name || '').trim(); });
      if (!hasName) return '请至少填写一个角色名';
    }
    return '';
  }

  function showError(msg) {
    var box = $('formError');
    if (!msg) {
      box.hidden = true;
      box.textContent = '';
      return;
    }
    box.hidden = false;
    box.textContent = msg;
  }

  function onSubmit(e) {
    e.preventDefault();
    showError('');
    var form = buildTodoForm();
    var err = validate(form);
    if (err) {
      showError(err);
      return;
    }
    var payload = buildPayload(form);
    var summaryMd = buildSummaryMarkdown(payload);
    lastExport = {
      payload: payload,
      json: JSON.stringify(payload, null, 2),
      summaryMd: summaryMd,
      baseName: safeName(form.workName)
    };
    $('orderResult').hidden = false;
    $('orderResult').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function bindEvents() {
    $('orderForm').addEventListener('submit', onSubmit);
    $('btnAddChar').addEventListener('click', function () { addCharacter(); });
    document.querySelectorAll('input[name="cardType"]').forEach(function (el) {
      el.addEventListener('change', updateCardTypeUi);
    });

    $('btnDownloadJson').addEventListener('click', function () {
      if (!lastExport) return;
      downloadText('定制清单_' + lastExport.baseName + '.json', lastExport.json, 'application/json');
    });

    $('btnDownloadMd').addEventListener('click', function () {
      if (!lastExport) return;
      downloadText('定制需求_' + lastExport.baseName + '.md', lastExport.summaryMd, 'text/markdown');
    });

    $('btnCopyJson').addEventListener('click', function () {
      if (!lastExport) return;
      navigator.clipboard.writeText(lastExport.json).then(function () {
        $('btnCopyJson').textContent = '已复制';
        setTimeout(function () { $('btnCopyJson').textContent = '复制 JSON'; }, 2000);
      }).catch(function () {
        showError('复制失败，请改用下载 JSON');
      });
    });
  }

  addCharacter();
  updateCardTypeUi();
  bindEvents();
})();
