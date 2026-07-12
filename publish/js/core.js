window.DzmmStudio = window.DzmmStudio || {};
(function (S) {
  // ========== config.js ==========
  S.STORAGE_KEY = 'dzmm_studio_project_v2';
    S.API_SETTINGS_KEY = 'dzmm_studio_api_v1';
    S.ASSISTANT_NAME = 'TK';
    S.DEFAULT_ASSISTANT_RULES = [
      '你是 TK，写卡工作室里的创作助理（不是角色卡里的 {{char}}，也不是恋爱陪聊）。',
      '用简洁中文沟通；改文件必须用 read/write/str_replace，聊天文字不会写入工作区。',
      '以用户每条消息为明确任务；清单（to-do.md）只是规格文档，不会自动执行——用户未说明要做什么时，先问清或请用户指定文件与目标。',
      '用户说「继续」= 在其上一轮已说明的目标范围内接着做，不要擅自切换或假设清单下一项。',
      '不要输出隐藏的模型名；不要多余免责声明。'
    ].join('\n');
  
    S.SECTIONS = [
      {
        id: 'generator', label: '生成器', type: 'text', field: 'generator',
        outFile: '生成器.yaml', bookTarget: 'character_book (before_char)',
        prompt: '撰写生成器设定（生成器卡专用），参照 写作指南/生成器.md。'
      },
      {
        id: 'background', label: '世界背景', type: 'text', field: 'background',
        outFile: '世界背景.yaml', bookTarget: 'character_book (before_char)',
        prompt: '撰写世界观与背景设定，输出 YAML 或纯文本均可。'
      },
      {
        id: 'rules', label: '写作规则', type: 'text', field: 'rules',
        outFile: '写作规则.yaml', bookTarget: 'character_book (before_char)',
        prompt: '撰写规则：防抢话、第三人称+{{user}}、放慢情节、口语化对白、多角色说明。'
      },
      {
        id: 'opening', label: '开场白', type: 'text', field: 'opening',
        outFile: '开场白.md', bookTarget: 'first_mes',
        prompt: '撰写开场白 500-800 字。禁止 {{user}} 动作或对白。'
      },
      {
        id: 'scenario', label: '当前情景', type: 'text', field: 'scenario',
        outFile: '当前情景.yaml', bookTarget: 'scenario',
        prompt: '撰写当前情景/场景（scenario）。'
      },
      {
        id: 'dialogue', label: '对话样例', type: 'text', field: 'dialogue',
        outFile: '对话样例.md', bookTarget: 'mes_example + 世界书对话补充',
        prompt: '撰写对话样例，同时进入 mes_example 与世界书「台词库」条目。'
      },
      {
        id: 'creatorNotes', label: '上架说明', type: 'text', field: 'creatorNotes',
        outFile: '上架说明.md', bookTarget: 'creator_notes',
        prompt: '撰写上架展示简介，不少于 20 字。'
      }
    ];
  
    S.DEFAULT_PROJECT = function () {
      return {
        meta: {
          name: '未命名作品',
          creator: '',
          characterVersion: '1.0',
          cardType: 'single',
          platformProfile: 'tavern',
          tags: '',
          talkativeness: '0.5'
        },
        files: {},
        sections: {
          generator: '',
          background: '',
          rules: '',
          opening: '',
          scenario: '',
          dialogue: '',
          creatorNotes: ''
        },
        characters: [],
        extraEntries: [],
        bookSettings: {},
        fields: {
          system_prompt: '',
          post_history_instructions: '',
          personality: ''
        },
        images: [],
        coverDataUrl: null
      };
    };
  
    S.DEFAULT_API = function () {
      return {
        baseUrl: 'https://api.openai.com/v1',
        apiKey: '',
        model: '',
        modelList: [],
        maxTokens: 4000,
        imageModel: 'dall-e-3',
        assistantRules: S.DEFAULT_ASSISTANT_RULES
      };
    };

    S.CHAT_STORAGE_KEY = 'dzmm_studio_chat_v1';
    S.TODO_FORM_KEY = 'dzmm_studio_todo_form_v1';
    S.PLATFORM_SNAPSHOT_KEY = 'dzmm_studio_platform_snapshots_v1';

    S.DEFAULT_TODO_FORM = function () {
      return {
        workName: '',
        platformProfile: 'tavern',
        needMvu: true,
        mvuCore: true,
        mvuStaged: false,
        mvuDynamicWorld: false,
        needStatusBar: true,
        needSystemPrompt: false,
        mvuVariables: [],
        mvuStageNotes: '',
        mvuWorldNotes: '',
        mvuStatusNotes: '',
        mvuExtraNotes: '',
        cardType: 'single',
        creator: '',
        workType: '',
        needBackground: true,
        needCharacter: true,
        needOpening: true,
        needScenario: false,
        needDialogue: true,
        writingDepth: 'standard',
        playerProfile: 'brief',
        dynamicMode: 'none',
        ruleNoUser: true,
        ruleThirdPerson: true,
        ruleSlowPace: true,
        ruleColloquial: true,
        ruleMultiChar: true,
        backgroundOutline: '',
        bgEra: '',
        bgLocation: '',
        bgDescription: '',
        bgSpecialRules: '',
        openingOutline: '',
        openingLength: '500-800字',
        scenarioOutline: '',
        dialogueScenes: '',
        creatorNotesOutline: '',
        rulesCustom: '',
        extraRequirements: '',
        characters: [{ name: '主角', role: '主角', outline: '' }]
      };
    };

    S.DEFAULT_CHAT = function () {
      return { messages: [], isGenerating: false };
    };

  // ========== state.js ==========
  var listeners = [];
    var saveTimer = null;
    var previewTimer = null;
  
    S.state = {
      project: S.DEFAULT_PROJECT(),
      api: S.DEFAULT_API(),
      todoForm: S.DEFAULT_TODO_FORM(),
      chat: S.DEFAULT_CHAT(),
      activeFile: null,
      activeImageId: null,
      pendingEditAction: null,
      dirty: false
    };
  
    S.onChange = function (fn) {
      listeners.push(fn);
    };
  
    function notify(kind) {
      listeners.forEach(function (fn) {
        try { fn(kind); } catch (err) {
          console.error('listener error:', err.message, err.stack);
        }
      });
    }
  
    S.setProject = function (project, kind) {
      S.state.project = project;
      S.state.dirty = true;
      notify(kind || 'project');
  
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () {
        S.saveProject(project);
      }, 500);
  
      clearTimeout(previewTimer);
      previewTimer = setTimeout(function () {
        notify('preview');
      }, 280);
    };
  
    S.patchMeta = function (patch) {
      var p = S.state.project;
      p.meta = Object.assign({}, p.meta, patch);
      S.setProject(p, 'meta');
    };
  
    S.patchSection = function (field, value) {
      var p = S.state.project;
      p.sections[field] = value;
      S.setProject(p, 'section');
    };
  
    S.setActiveSection = function (id) {
      S.state.activeSection = id;
      notify('nav');
    };
  
    S.getActiveCharacter = function () {
      var chars = S.state.project.characters;
      var id = S.state.activeCharacterId || (chars[0] && chars[0].id);
      return chars.find(function (c) { return c.id === id; }) || chars[0] || null;
    };
  
    S.addCharacter = function () {
      var p = S.state.project;
      var id = 'c' + Date.now();
      var n = p.characters.length;
      var slot = n === 0 ? '主角' : '角色' + n;
      p.characters.push({ id: id, slot: slot, name: slot, content: '' });
      S.state.activeCharacterId = id;
      S.state.activeSection = 'char-' + id;
      S.setProject(p, 'characters');
    };
  
    S.removeCharacter = function (id) {
      var p = S.state.project;
      if (p.characters.length <= 1) return;
      p.characters = p.characters.filter(function (c) { return c.id !== id; });
      S.state.activeCharacterId = p.characters[0].id;
      S.setProject(p, 'characters');
    };
  
    S.patchCharacter = function (id, patch) {
      var p = S.state.project;
      p.characters = p.characters.map(function (c) {
        return c.id === id ? Object.assign({}, c, patch) : c;
      });
      S.setProject(p, 'characters');
    };

  // ========== storage.js ==========
  async function kvPut(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (_) { /* ignore */ }
    }

    async function kvGet(key) {
      try {
        var raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    }
  
    S._kvGet = kvGet;
    S._kvPut = kvPut;
    S.saveProject = function (project) { return kvPut(S.STORAGE_KEY, project); };
    S.saveApiSettings = function (settings) { return kvPut(S.API_SETTINGS_KEY, settings); };
  
    S.loadApiSettings = async function () {
      var saved = await kvGet(S.API_SETTINGS_KEY);
      return S.migrateApiSettings(saved);
    };
  
    S.loadProject = async function () {
      var saved = await kvGet(S.STORAGE_KEY);
      if (!saved) saved = await kvGet('dzmm_studio_project_v1');
      if (!saved || typeof saved !== 'object') return S.DEFAULT_PROJECT();
      var base = S.DEFAULT_PROJECT();
      var merged = Object.assign({}, base, saved, {
        meta: Object.assign({}, base.meta, saved.meta || {}),
        sections: Object.assign({}, base.sections, saved.sections || {}),
        fields: Object.assign({}, base.fields, saved.fields || {}),
        bookSettings: Object.assign({}, base.bookSettings, saved.bookSettings || {}),
        images: Array.isArray(saved.images) ? saved.images : []
      });
      if (!merged.characters) merged.characters = [];
      merged.characters = merged.characters.map(function (ch, i) {
        return Object.assign({ slot: i === 0 ? '主角' : '角色' + i, name: '主角', content: '' }, ch);
      });
      if (!merged.extraEntries) merged.extraEntries = [];
      return S.migrateProjectToFiles(merged);
    };

  // ========== dialog.js ==========
  var ui = null;
    var resolver = null;
  
    function esc(s) {
      return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
    }
  
    function ensureDialog() {
      if (ui) return ui;
      var root = document.createElement('div');
      root.className = 'app-dialog-overlay';
      root.hidden = true;
      root.innerHTML =
        '<form class="app-dialog" id="appDialogBox">' +
        '<h3 id="appDialogTitle"></h3>' +
        '<p id="appDialogMessage"></p>' +
        '<input id="appDialogInput" class="app-dialog-input">' +
        '<div class="app-dialog-actions">' +
        '<button type="button" class="btn ghost" id="appDialogCancel">取消</button>' +
        '<button type="submit" class="btn primary" id="appDialogOk">确定</button>' +
        '</div></form>';
      document.body.appendChild(root);
      ui = {
        root: root,
        box: root.querySelector('#appDialogBox'),
        title: root.querySelector('#appDialogTitle'),
        message: root.querySelector('#appDialogMessage'),
        input: root.querySelector('#appDialogInput'),
        cancel: root.querySelector('#appDialogCancel'),
        ok: root.querySelector('#appDialogOk')
      };
      ui.cancel.addEventListener('click', function () { closeDialog(false); });
      ui.box.addEventListener('submit', function (e) {
        e.preventDefault();
        closeDialog(ui.input.hidden ? true : ui.input.value);
      });
      root.addEventListener('pointerdown', function (e) {
        if (e.target === root) closeDialog(false);
      });
      document.addEventListener('keydown', function (e) {
        if (!root.hidden && e.key === 'Escape') closeDialog(false);
      });
      return ui;
    }
  
    function closeDialog(value) {
      var done = resolver;
      resolver = null;
      if (ui) ui.root.hidden = true;
      if (done) done(value);
    }
  
    function openDialog(opts) {
      var d = ensureDialog();
      if (resolver) closeDialog(false);
      d.title.textContent = opts.title || '确认';
      d.message.innerHTML = esc(opts.message || '').replace(/\n/g, '<br>');
      d.input.hidden = !opts.input;
      d.input.value = opts.value || '';
      d.input.placeholder = opts.placeholder || '';
      d.cancel.hidden = !!opts.hideCancel;
      d.cancel.textContent = opts.cancelText || '取消';
      d.ok.textContent = opts.okText || '确定';
      d.root.hidden = false;
      requestAnimationFrame(function () {
        if (opts.input) d.input.focus();
        else d.ok.focus();
      });
      return new Promise(function (resolve) { resolver = resolve; });
    }
  
    S.uiAlert = function (message, title) {
      return openDialog({ title: title || '提示', message: message, hideCancel: true, okText: '知道了' });
    };
  
    S.uiConfirm = function (message, title, opts) {
      opts = opts || {};
      return openDialog({
        title: title || '确认',
        message: message,
        okText: opts.okText || '确定',
        cancelText: opts.cancelText || '取消'
      });
    };
  
    S.uiPrompt = function (message, value, opts) {
      opts = opts || {};
      return openDialog({
        title: opts.title || '输入',
        message: message,
        value: value || '',
        input: true,
        placeholder: opts.placeholder || '',
        okText: opts.okText || '确定',
        cancelText: opts.cancelText || '取消'
      });
    };
})(window.DzmmStudio);
