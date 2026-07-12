(function (S) {
  S.PATH_WRITING = '写作指南';
  S.PATH_VARIABLE = '变量指南';
  S.LEGACY_PATH_WRITING = '基础模板';
  S.LEGACY_PATH_VARIABLE = 'MVU组件包';
  S.VAR_INIT_PREFIX = '[初始变量]';
  S.VAR_UPDATE_PREFIX = '[变量更新]';

  S.OUTPUT_FILE_ALIASES = {
    '背景设定.yaml': '世界背景.yaml',
    '规则.yaml': '写作规则.yaml',
    '对话示例.md': '对话样例.md',
    '创作者注释.md': '上架说明.md',
    '生成器设定.yaml': '生成器.yaml',
    '情景.yaml': '当前情景.yaml',
    '[initvar]变量初始化.xyaml': '[初始变量]变量初始化.xyaml',
    '[mvu_update]变量更新规则.xyaml': '[变量更新]变量更新规则.xyaml',
    '[mvu_update]变量输出格式.xyaml': '[变量更新]变量输出格式.xyaml'
  };

  S.WRITING_TEMPLATE_ALIASES = {
    'Z.0.DZMM平台约束.md': '平台说明.md',
    'Z.1.背景模板.md': '世界背景.md',
    'Z.1.RPG世界观模板.md': '世界背景.md',
    'Z.2.人物模板.md': '人物设定.md',
    'Z.2.单人角色模板.md': '人物设定.md',
    'Z.2.多人角色模板.md': '人物设定.md',
    'Z.2.生成器模板.md': '生成器.md',
    'Z.3.开场白.md': '开场白.md',
    'Z.4.对话补充.md': '台词库.md',
    'Z.4.对话示例.md': '台词库.md',
    'Z.5.角色采访.md': '角色访谈.md',
    'Z.6.规则模板.md': '写作规则.md',
    'Z.6.玩家模板.md': '玩家档案.md',
    'Z.7.创作者注释.md': '上架说明.md',
    'Z.8.世界书条目.md': '世界书条目.md',
    'Z.9.分阶段角色设定_DZMM版.md': '阶段设定.md',
    'Z.10.动态世界事件_DZMM版.md': '动态世界事件.md'
  };

  S.VARIABLE_TEMPLATE_ALIASES = {
    '0.MVU系统说明.md': '变量系统说明.md',
    '1.0.变量结构设计(脚本).md': '变量结构.md',
    '1.1.变量初始化条目.md': '变量初始化.md',
    '2.变量更新规则.md': '变量更新规则.md',
    '3.1.变量列表.md': '变量列表.md',
    '3.2.变量输出格式.md': '变量输出格式.md',
    '4.1.分阶段角色设定.md': '分阶段角色.md',
    '4.2.动态世界内容.md': '动态世界.md',
    '5.html状态栏.md': '状态栏.md',
    'MVU Zod 更新说明.md': '变量系统更新说明.md'
  };

  S.canonicalOutputFile = function (name) {
    name = String(name || '').trim();
    if (!name) return '';
    if (S.OUTPUT_FILE_ALIASES[name]) return S.OUTPUT_FILE_ALIASES[name];
    if (/^角色设定_/.test(name)) return name.replace(/^角色设定_/, '人物_');
    if (/^对话补充_/.test(name)) return name.replace(/^对话补充_/, '台词库_');
    if (/^角色采访_/.test(name)) return name.replace(/^角色采访_/, '角色访谈_');
    if (/^玩家角色_/.test(name)) return '玩家档案.yaml';
    return name;
  };

  S.outputFileVariants = function (canonical) {
    canonical = S.canonicalOutputFile(canonical);
    var list = [canonical];
    Object.keys(S.OUTPUT_FILE_ALIASES).forEach(function (old) {
      if (S.OUTPUT_FILE_ALIASES[old] === canonical) list.push(old);
    });
    if (/^人物_/.test(canonical)) list.push(canonical.replace(/^人物_/, '角色设定_'));
    if (/^台词库_/.test(canonical)) list.push(canonical.replace(/^台词库_/, '对话补充_'));
    if (/^角色访谈_/.test(canonical)) list.push(canonical.replace(/^角色访谈_/, '角色采访_'));
    if (canonical === '玩家档案.yaml') list.push('玩家角色_{{user}}.yaml');
    return list.filter(function (v, i, a) { return a.indexOf(v) === i; });
  };

  S.characterOutputFile = function (name) {
    return '人物_' + ((name || '').trim() || '主角') + '.yaml';
  };

  S.isInitVarFile = function (fname) {
    return /^\[初始变量\]/i.test(fname) || /^\[initvar\]/i.test(fname);
  };

  S.isUpdateVarFile = function (fname) {
    return /^\[变量更新\]/i.test(fname) || /^\[mvu_update\]/i.test(fname);
  };

  S.canonicalWritingTemplateKey = function (key) {
    key = String(key || '');
    return S.WRITING_TEMPLATE_ALIASES[key] || key;
  };

  S.canonicalVariableTemplateKey = function (key) {
    key = String(key || '');
    return S.VARIABLE_TEMPLATE_ALIASES[key] || key;
  };

  S.isVirtualTemplatePath = function (p) {
    p = String(p || '');
    return p.indexOf(S.PATH_WRITING + '/') === 0
      || p.indexOf(S.PATH_VARIABLE + '/') === 0
      || p.indexOf(S.LEGACY_PATH_WRITING + '/') === 0
      || p.indexOf(S.LEGACY_PATH_VARIABLE + '/') === 0;
  };

  S.parseVirtualTemplatePath = function (p) {
    p = String(p || '');
    var key = '';
    var kind = '';
    if (p.indexOf(S.PATH_WRITING + '/') === 0) {
      kind = 'writing';
      key = p.slice((S.PATH_WRITING + '/').length);
    } else if (p.indexOf(S.LEGACY_PATH_WRITING + '/') === 0) {
      kind = 'writing';
      key = p.slice((S.LEGACY_PATH_WRITING + '/').length);
    } else if (p.indexOf(S.PATH_VARIABLE + '/') === 0) {
      kind = 'variable';
      key = p.slice((S.PATH_VARIABLE + '/').length);
    } else if (p.indexOf(S.LEGACY_PATH_VARIABLE + '/') === 0) {
      kind = 'variable';
      key = p.slice((S.LEGACY_PATH_VARIABLE + '/').length);
    }
    if (!key) return null;
    if (kind === 'writing') key = S.canonicalWritingTemplateKey(key);
    else key = S.canonicalVariableTemplateKey(key);
    return { kind: kind, key: key };
  };

  S.readVirtualTemplate = function (p) {
    var parsed = S.parseVirtualTemplatePath(p);
    if (!parsed) return '';
    if (parsed.kind === 'writing' && S.getBuiltinTemplate) return S.getBuiltinTemplate(parsed.key) || '';
    if (parsed.kind === 'variable' && S.getMvuTemplate) return S.getMvuTemplate(parsed.key) || '';
    return '';
  };

  S.bootstrapNamingAliases = function () {
    Object.keys(S.WRITING_TEMPLATE_ALIASES).forEach(function (oldKey) {
      var newKey = S.WRITING_TEMPLATE_ALIASES[oldKey];
      if (S._builtinTemplates && S._builtinTemplates[oldKey] && !S._builtinTemplates[newKey]) {
        S._builtinTemplates[newKey] = S._builtinTemplates[oldKey];
      }
    });
    Object.keys(S.VARIABLE_TEMPLATE_ALIASES).forEach(function (oldKey) {
      var newKey = S.VARIABLE_TEMPLATE_ALIASES[oldKey];
      if (S._mvuTemplates && S._mvuTemplates[oldKey] && !S._mvuTemplates[newKey]) {
        S._mvuTemplates[newKey] = S._mvuTemplates[oldKey];
      }
    });
  };
})(window.DzmmStudio);
