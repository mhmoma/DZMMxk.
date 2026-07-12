(function (S) {
  var PLAY_KEY = 'dzmm_play_state_v1';
  var DEFAULT_CARD_PATH = '我的姐姐-aifengyue-import.json';

  function el(id) {
    return document.getElementById(id);
  }

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isAifengyueCard(card) {
    return !!(card && card.role_card_config);
  }

  function defaultPlayState() {
    return {
      card: null,
      protagonist: { name: '', gender: 'male' },
      relationStage: '姐姐主场',
      messages: [],
      pane: 'landing',
      loadedFrom: ''
    };
  }

  function loadPlayState() {
    try {
      var raw = localStorage.getItem(PLAY_KEY);
      if (!raw) return defaultPlayState();
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return defaultPlayState();
      s.protagonist = s.protagonist || { name: '', gender: 'male' };
      s.messages = Array.isArray(s.messages) ? s.messages : [];
      return s;
    } catch (_) {
      return defaultPlayState();
    }
  }

  function savePlayState() {
    try {
      var slim = {
        protagonist: S.state.play.protagonist,
        relationStage: S.state.play.relationStage,
        messages: S.state.play.messages.slice(-80),
        pane: S.state.play.pane,
        loadedFrom: S.state.play.loadedFrom,
        cardName: S.state.play.card && S.state.play.card.name
      };
      localStorage.setItem(PLAY_KEY, JSON.stringify(slim));
    } catch (_) {}
  }

  function getNpc(card) {
    var rc = card && card.role_card_config;
    var list = (rc && rc.npc_settings) || [];
    return list[0] || null;
  }

  function protagonistLabel() {
    var p = S.state.play.protagonist;
    return (p && p.name && p.name.trim()) || '你';
  }

  function buildSystemPrompt(card) {
    var rc = card.role_card_config || {};
    var p = S.state.play.protagonist;
    var name = protagonistLabel();
    var gender = (p && p.gender) || 'male';
    var parts = [];
    if (card.pre_text) parts.push(card.pre_text);
    parts.push('【当前主角】姓名：' + name + '；性别：' + (gender === 'female' ? '女' : '男'));
    parts.push('【关系阶段】' + (S.state.play.relationStage || '姐姐主场'));
    if (rc.worldview_setting) {
      var w = rc.worldview_setting;
      parts.push('【世界观】' + (w.name || '') + '\n' + (w.era_background || '') + '\n核心冲突：' + (w.core_conflict || '') + '\n氛围：' + (w.overall_atmosphere || ''));
    }
    if (rc.main_plot) parts.push('【主线剧情】\n' + rc.main_plot);
    if (rc.play_rule) parts.push('【玩法规则】\n' + rc.play_rule);
    if (rc.status_bar) parts.push('【状态栏输出模板】\n' + rc.status_bar);
    if (rc.init_plot_status) parts.push('【初始剧情状态】\n' + rc.init_plot_status);
    if (rc.protagonist_setting && rc.protagonist_setting.setting) {
      parts.push('【主角设定】\n' + rc.protagonist_setting.setting);
    }
    var npc = getNpc(card);
    if (npc) {
      parts.push('【NPC·' + npc.name + '】\n外貌：' + (npc.appearance || '') + '\n性格：' + (npc.personality || '') + '\n背景：' + (npc.background_setting || '') + '\n语气：' + (npc.tone || ''));
    }
    if (card.post_text) parts.push(card.post_text);
    return parts.join('\n\n');
  }

  function buildApiMessages() {
    var card = S.state.play.card;
    if (!card) return [];
    var msgs = [{ role: 'system', content: buildSystemPrompt(card) }];
    S.state.play.messages.forEach(function (m) {
      if (m.role === 'user' || m.role === 'assistant') {
        msgs.push({ role: m.role, content: m.content });
      }
    });
    return msgs;
  }

  function parseProtagonistFromText(text) {
    var t = String(text || '');
    var name = '';
    var gender = '';
    var m = t.match(/我叫([^\s，,。.！!？?]{2,4})/);
    if (m) name = m[1];
    if (/性别女|妹妹/.test(t)) gender = 'female';
    if (/性别男|弟弟/.test(t)) gender = 'male';
    if (/林浩/.test(t)) { name = name || '林浩'; gender = 'male'; }
    if (/林小雨/.test(t)) { name = name || '林小雨'; gender = 'female'; }
    if (/跳过|不取名|直接开始/.test(t)) name = '你';
    return { name: name, gender: gender };
  }

  function applyProtagonistPatch(patch) {
    if (!patch) return;
    var p = S.state.play.protagonist;
    if (patch.name) p.name = patch.name;
    if (patch.gender) p.gender = patch.gender;
    syncProtagonistForm();
    savePlayState();
  }

  function detectRelationStage(text) {
    var stages = ['姐姐主场', '暗涌暧昧', '边界试探', '意外破防', '尺寸震撼', '尊严瓦解', '彻底臣服'];
    for (var i = 0; i < stages.length; i++) {
      if (text.indexOf(stages[i]) >= 0) return stages[i];
    }
    return null;
  }

  function injectBuiltInCss(html) {
    var css = (S.state.play.card && S.state.play.card.builtInCss) || '';
    if (!css) return html;
    return '<style>' + css + '</style>' + html;
  }

  function isHtmlReply(text) {
    return /class="fy-/.test(text) || /<details/.test(text);
  }

  function bindChoiceClicks(container) {
    if (!container) return;
    container.querySelectorAll('.fy-choice-item').forEach(function (node) {
      node.addEventListener('click', function () {
        var txt = (node.textContent || '').replace(/^[A-D][.．、)\s]+/, '').trim();
        if (!txt || txt === '顺其自然') return;
        var input = el('playChatInput');
        if (input) input.value = txt;
        S.playSendMessage();
      });
    });
  }

  function renderMessages() {
    var box = el('playChatMessages');
    if (!box) return;
    var msgs = S.state.play.messages;
    if (!msgs.length) {
      box.innerHTML =
        '<div class="play-chat-welcome">' +
        '<h3>💗 开始故事</h3>' +
        '<p>设定主角姓名与性别后，发送消息或点下方开场选项进入剧情。<br>AI 将按状态栏模板输出正文与 ABCD 选项。</p>' +
        '<button type="button" class="btn primary" id="playBtnStartStory">进入剧情</button>' +
        '</div>';
      var btn = el('playBtnStartStory');
      if (btn) {
        btn.addEventListener('click', function () {
          S.playSendMessage('【开始剧情】请根据初始剧情状态，输出第一回合正文与状态栏。');
        });
      }
      return;
    }

    var html = '';
    msgs.forEach(function (m, idx) {
      var role = m.role;
      var av = role === 'assistant' ? '秋' : role === 'user' ? protagonistLabel().slice(0, 1) : '·';
      var bubble;
      if (role === 'assistant' && isHtmlReply(m.content)) {
        bubble = '<div class="play-msg-content">' + injectBuiltInCss(m.content) + '</div>';
      } else if (role === 'assistant') {
        bubble = '<div class="play-msg-text">' + esc(m.content) + '</div>';
      } else if (role === 'user') {
        bubble = '<div class="play-msg-text">' + esc(m.content) + '</div>';
      } else {
        bubble = '<div class="play-msg-text">' + esc(m.content) + '</div>';
      }
      var streamCls = m.streaming ? ' play-msg-streaming' : '';
      html +=
        '<div class="play-msg ' + role + '" data-idx="' + idx + '">' +
        '<div class="play-msg-avatar">' + esc(av) + '</div>' +
        '<div class="play-msg-bubble">' +
        (role === 'assistant' && isHtmlReply(m.content)
          ? '<div class="play-msg-text' + streamCls + '">' + bubble + '</div>'
          : bubble) +
        '</div></div>';
    });
    box.innerHTML = html;
    box.querySelectorAll('.play-msg-content').forEach(bindChoiceClicks);
    box.scrollTop = box.scrollHeight;
  }

  function renderSuggestions() {
    var bar = el('playSuggestions');
    if (!bar) return;
    var card = S.state.play.card;
    var list = (card && card.suggested_questions) || [];
    if (!list.length) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    bar.innerHTML = list
      .slice(0, 8)
      .map(function (q) {
        var short = q.length > 36 ? q.slice(0, 36) + '…' : q;
        return '<button type="button" class="play-suggest-chip" data-q="' + esc(q) + '" title="' + esc(q) + '">' + esc(short) + '</button>';
      })
      .join('');
    bar.querySelectorAll('.play-suggest-chip').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var q = btn.getAttribute('data-q') || '';
        var input = el('playChatInput');
        if (input) input.value = q;
        var patch = parseProtagonistFromText(q);
        if (patch.name || patch.gender) applyProtagonistPatch(patch);
        S.playSendMessage();
      });
    });
  }

  function syncProtagonistForm() {
    var p = S.state.play.protagonist;
    var nameEl = el('playHeroName');
    var genderEl = el('playHeroGender');
    var stageEl = el('playRelationStage');
    if (nameEl) nameEl.value = p.name || '';
    if (genderEl) genderEl.value = p.gender || 'male';
    if (stageEl) stageEl.value = S.state.play.relationStage || '姐姐主场';
    renderStagePills();
  }

  function renderCharPreview() {
    var box = el('playCharPreview');
    var side = el('playSideProfile');
    var card = S.state.play.card;
    var empty = '<p class="play-load-hint">请先加载爱风月 JSON 角色卡。</p>';
    if (!card) {
      if (box) box.innerHTML = empty;
      if (side) side.innerHTML = empty;
      return;
    }
    var npc = getNpc(card);
    var rc = card.role_card_config || {};
    var ps = rc.protagonist_setting || {};
    var html =
      '<div class="play-char-card">' +
      '<h3>' + esc((npc && npc.name) || 'NPC') + '</h3>' +
      '<div class="play-char-meta">' + esc((npc && npc.age) || '') + '岁 · ' + esc((npc && npc.occupation) || '') + ' · ' + esc((npc && npc.gender) || '女') + '</div>' +
      '<div class="play-char-field"><label>外貌</label><div class="play-char-readonly">' + esc((npc && npc.appearance) || '') + '</div></div>' +
      '<div class="play-char-field"><label>性格</label><div class="play-char-readonly">' + esc((npc && npc.personality) || '') + '</div></div>' +
      '<div class="play-char-field"><label>背景</label><div class="play-char-readonly">' + esc((npc && npc.background_setting) || '') + '</div></div>' +
      '<div class="play-char-field"><label>语气</label><div class="play-char-readonly">' + esc((npc && npc.tone) || '') + '</div></div>' +
      '</div>';
    var sideHtml =
      html +
      '<div class="play-char-card">' +
      '<h3>主角（玩家）</h3>' +
      '<div class="play-char-readonly">' + esc(ps.setting || '由玩家设定姓名与性别') + '</div>' +
      '</div>' +
      '<div class="play-char-card">' +
      '<h3>世界观</h3>' +
      '<div class="play-char-readonly">' + esc((rc.worldview_setting && rc.worldview_setting.era_background) || card.summary || '') + '</div>' +
      '</div>' +
      '<div class="play-char-card">' +
      '<h3>关系阶段说明</h3>' +
      '<div class="play-char-readonly">姐姐主场 → 暗涌暧昧 → 边界试探 → 意外破防 → 尺寸震撼 → 尊严瓦解 → 彻底臣服</div>' +
      '</div>';
    if (box) box.innerHTML = html;
    if (side) side.innerHTML = sideHtml;
  }

  function renderStagePills() {
    var box = el('playStagePills');
    if (!box) return;
    var stages = ['姐姐主场', '暗涌暧昧', '边界试探', '意外破防', '尺寸震撼', '尊严瓦解', '彻底臣服'];
    var cur = S.state.play.relationStage || '姐姐主场';
    box.innerHTML = stages
      .map(function (s) {
        return '<span class="play-stage-pill' + (s === cur ? ' current' : '') + '">' + esc(s) + '</span>';
      })
      .join('');
  }

  function renderSettingsPanel() {
    var card = S.state.play.card;
    var summaryEl = el('playCardSummary');
    if (summaryEl) summaryEl.textContent = (card && card.summary) || '未加载角色卡';
    renderStagePills();
    syncProtagonistForm();
  }

  function setPlayStatus(text, kind) {
    var bar = el('playStatusBar');
    if (!bar) return;
    bar.textContent = text || '';
    bar.className = 'play-status-bar' + (kind ? ' ' + kind : '');
  }

  function setPlayPane(pane) {
    S.state.play.pane = pane;
    document.querySelectorAll('.play-nav-btn').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-play-pane') === pane);
    });
    document.querySelectorAll('.play-pane').forEach(function (p) {
      p.classList.toggle('active', p.getAttribute('data-play-pane') === pane);
    });
    var titles = { landing: '游戏 & 介绍', chat: '剧情对话', settings: '人物设定' };
    var sub = { landing: '塔防热身 · 世界观介绍', chat: '林晚秋 · ' + (S.state.play.relationStage || '姐姐主场'), settings: '主角与关系阶段' };
    var t = el('playMainTitle');
    var s = el('playMainSub');
    if (t) t.textContent = titles[pane] || '';
    if (s) s.textContent = sub[pane] || '';
    if (pane === 'landing') renderLanding();
    savePlayState();
  }

  function renderLanding() {
    var frame = el('playLandingFrame');
    var empty = el('playLandingEmpty');
    var card = S.state.play.card;
    if (!frame) return;
    if (!card || !card.description) {
      frame.hidden = true;
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;
    frame.hidden = false;
    var doc =
      '<!DOCTYPE html><html><head><meta charset="UTF-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<style>body{margin:0;padding:0;overflow-x:hidden;}</style></head><body>' +
      card.description +
      '</body></html>';
    frame.srcdoc = doc;
  }

  function updateCardUi() {
    var card = S.state.play.card;
    var nameEl = el('playCardName');
    if (nameEl) nameEl.textContent = (card && card.name) || '未加载';
    renderCharPreview();
    renderSettingsPanel();
    renderSuggestions();
    renderLanding();
    if (card && card.opening_statement && !S.state.play.messages.length) {
      S.state.play.messages.push({ role: 'system', content: card.opening_statement });
      renderMessages();
    }
  }

  S.loadPlayCard = function (card, sourceLabel) {
    if (!isAifengyue(card)) {
      setPlayStatus('不是爱风月格式（缺少 role_card_config）', 'error');
      return false;
    }
    S.state.play.card = card;
    S.state.play.loadedFrom = sourceLabel || '导入';
    S.state.play.cardRef = { name: card.name, at: Date.now() };
    updateCardUi();
    setPlayStatus('已加载：' + (card.name || '未命名'), 'ok');
    savePlayState();
    return true;
  };

  S.tryLoadWorkspacePlayCard = async function () {
    if (!S.localFs || !S.localFs.enabled) return false;
    var slugs = [];
    if (S.projectSlug) slugs.push(S.projectSlug());
    if (slugs.indexOf('我的姐姐') < 0) slugs.push('我的姐姐');
    var files = [DEFAULT_CARD_PATH, '我的姐姐-aifengyue-import.json'];
    for (var si = 0; si < slugs.length; si++) {
      var slug = slugs[si];
      var tryFiles = files.concat([slug + '-aifengyue-import.json']);
      for (var i = 0; i < tryFiles.length; i++) {
        try {
          var url =
            S.localFsBase() +
            '/api/projects/' +
            encodeURIComponent(slug) +
            '/file?name=' +
            encodeURIComponent(tryFiles[i]);
          var res = await fetch(url);
          if (!res.ok) continue;
          var data = await res.json();
          var card = typeof data.content === 'string' ? JSON.parse(data.content) : data;
          if (isAifengyue(card)) {
            S.loadPlayCard(card, 'workspace:' + slug + '/' + tryFiles[i]);
            return true;
          }
        } catch (_) {}
      }
    }
    return false;
  };

  S.importAifengyueFile = function (file, onDone) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var card = JSON.parse(reader.result);
        S.loadPlayCard(card, file.name);
        if (onDone) onDone(null);
      } catch (err) {
        if (onDone) onDone(err);
      }
    };
    reader.readAsText(file);
  };

  S.playSendMessage = async function (overrideText) {
    var card = S.state.play.card;
    if (!card) {
      setPlayStatus('请先加载角色卡 JSON', 'error');
      return;
    }
    var api = S.state.api || {};
    if (!api.apiKey || !api.baseUrl) {
      setPlayStatus('请先在右上角 ⚙ 设置中填写 API 地址与密钥', 'error');
      return;
    }
  var input = el('playChatInput');
    var text = (overrideText != null ? overrideText : (input && input.value) || '').trim();
    if (!text) return;

    var patch = parseProtagonistFromText(text);
    if (patch.name || patch.gender) applyProtagonistPatch(patch);

    if (input && overrideText == null) input.value = '';
    setPlayPane('chat');

    S.state.play.messages.push({ role: 'user', content: text });
    S.state.play.messages.push({ role: 'assistant', content: '', streaming: true });
    renderMessages();
    setPlayStatus('生成中…');

    var btnSend = el('playBtnSend');
    var btnStop = el('playBtnStop');
    if (btnSend) btnSend.disabled = true;
    if (btnStop) btnStop.disabled = false;

    var assistantIdx = S.state.play.messages.length - 1;
    var acc = '';
    var ctrl = new AbortController();
    S.state.play.abortCtrl = ctrl;

    try {
      var model = api.model || api.modelManual || 'gpt-4o-mini';
      await S.streamOpenAiChat(
        api.baseUrl,
        api.apiKey,
        {
          model: model,
          messages: buildApiMessages(),
          max_tokens: api.maxTokens || 4096
        },
        function (chunk, done) {
          if (chunk) acc += chunk;
          S.state.play.messages[assistantIdx].content = acc;
          S.state.play.messages[assistantIdx].streaming = !done;
          renderMessages();
          if (done) {
            var stage = detectRelationStage(acc);
            if (stage) {
              S.state.play.relationStage = stage;
              renderSettingsPanel();
              var sub = el('playMainSub');
              if (sub && S.state.play.pane === 'chat') {
                sub.textContent = '林晚秋 · ' + stage;
              }
            }
            savePlayState();
          }
        },
        ctrl.signal
      );
      setPlayStatus('就绪', 'ok');
    } catch (err) {
      if (err && err.name === 'AbortError') {
        setPlayStatus('已停止', '');
      } else {
        setPlayStatus((err && err.message) || '请求失败', 'error');
      }
      if (!acc) S.state.play.messages.pop();
      else S.state.play.messages[assistantIdx].streaming = false;
      renderMessages();
      savePlayState();
    } finally {
      if (btnSend) btnSend.disabled = false;
      if (btnStop) btnStop.disabled = true;
      S.state.play.abortCtrl = null;
    }
  };

  S.playStopGeneration = function () {
    if (S.state.play.abortCtrl) S.state.play.abortCtrl.abort();
  };

  S.playClearChat = function () {
    S.state.play.messages = [];
    var card = S.state.play.card;
    if (card && card.opening_statement) {
      S.state.play.messages.push({ role: 'system', content: card.opening_statement });
    }
    savePlayState();
    renderMessages();
    setPlayStatus('对话已清空', '');
  };

  S.initPlayMode = function () {
    if (!S.state.play) {
      S.state.play = loadPlayState();
      S.state.play.card = null;
    }

    document.querySelectorAll('.play-nav-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setPlayPane(btn.getAttribute('data-play-pane'));
      });
    });

    var heroName = el('playHeroName');
    var heroGender = el('playHeroGender');
    var relationStage = el('playRelationStage');
    if (heroName) {
      heroName.addEventListener('change', function () {
        S.state.play.protagonist.name = heroName.value.trim();
        savePlayState();
      });
    }
    if (heroGender) {
      heroGender.addEventListener('change', function () {
        S.state.play.protagonist.gender = heroGender.value;
        savePlayState();
      });
    }
    if (relationStage) {
      relationStage.addEventListener('change', function () {
        S.state.play.relationStage = relationStage.value;
        renderStagePills();
        savePlayState();
      });
    }

    var btnSend = el('playBtnSend');
    var btnStop = el('playBtnStop');
    var btnClear = el('playBtnClear');
    var btnLoad = el('playBtnLoadCard');
    var btnEnterChat = el('playBtnEnterChat');
    var btnOpenApi = el('playBtnOpenApi');
    var input = el('playChatInput');
    var importPlay = el('importPlayJson');

    if (btnSend) btnSend.addEventListener('click', function () { S.playSendMessage(); });
    if (btnStop) btnStop.addEventListener('click', S.playStopGeneration);
    if (btnClear) btnClear.addEventListener('click', S.playClearChat);
    if (btnLoad) {
      btnLoad.addEventListener('click', loadWs);
    }
    document.querySelectorAll('.play-btn-load-ws').forEach(function (b) {
      b.addEventListener('click', loadWs);
    });
    function loadWs() {
      S.tryLoadWorkspacePlayCard().then(function (ok) {
        if (!ok) setPlayStatus('工作区未找到爱风月 JSON，请手动导入', 'error');
      });
    }
    if (btnEnterChat) btnEnterChat.addEventListener('click', function () { setPlayPane('chat'); });
    if (btnOpenApi) {
      btnOpenApi.addEventListener('click', function () {
        var overlay = el('settingsOverlay');
        if (overlay) overlay.hidden = false;
      });
    }
    if (input) {
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          S.playSendMessage();
        }
      });
    }
    if (importPlay) {
      importPlay.addEventListener('change', function (e) {
        var file = e.target.files && e.target.files[0];
        if (!file) return;
        S.importAifengyueFile(file, function (err) {
          if (err) setPlayStatus('导入失败：' + err.message, 'error');
          e.target.value = '';
        });
      });
    }

    syncProtagonistForm();
    renderMessages();
    setPlayPane(S.state.play.pane || 'landing');

    S.tryLoadWorkspacePlayCard().then(function (ok) {
      if (!ok) setPlayStatus('点击「加载工作区卡片」或导入爱风月 JSON', '');
    });
  };

  var origSetAppView = S.setAppView;
  S.setAppView = function (view) {
    if (origSetAppView) origSetAppView(view);
    if (view === 'play' && S.state.play && S.state.play.card) {
      renderLanding();
      renderMessages();
    }
  };
})(window.DzmmStudio);
