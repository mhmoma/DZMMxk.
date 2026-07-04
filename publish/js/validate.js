(function (S) {
  S.validateProject = function (project) {
    var errors = [];
    var warnings = [];
    var sec = project.sections || {};
    var name = (project.meta && project.meta.name || '').trim();

    if (!name) errors.push('缺少作品名称（name）');
    if (!sec.rules || !sec.rules.trim()) warnings.push('建议填写 规则.yaml（防抢话等）');
    if (!sec.opening || !sec.opening.trim()) warnings.push('建议填写 开场白.md');
    if (!sec.creatorNotes || sec.creatorNotes.trim().length < 20) {
      warnings.push('创作者注释建议不少于 20 字（上架展示）');
    }

    var hasBook = false;
    try {
      hasBook = S.buildBookConfigs(project).some(function (cfg) {
        return cfg.enabled !== false && cfg.text && String(cfg.text).trim();
      });
    } catch (err) {
      console.error('validate worldbook failed:', err.message, err.stack);
    }
    if (!hasBook) errors.push('世界书为空：请填写背景、规则或角色设定');

    if (sec.opening && /\{\{user\}\}/.test(sec.opening)) {
      warnings.push('开场白含 {{user}}，DZMM 规范建议不写用户动作/对白');
    }

  if (!project.coverDataUrl) warnings.push('未上传封面，将使用占位图');

    return { ok: errors.length === 0, errors: errors, warnings: warnings };
  };

  S.isStepDone = function (project, step) {
    var sec = project.sections;
    if (step.key === 'background') return Boolean(sec.background.trim());
    if (step.key === 'generator') return Boolean(sec.generator && sec.generator.trim());
    if (step.key === 'rules') return Boolean(sec.rules.trim());
    if (step.key === 'opening') return Boolean(sec.opening.trim());
    if (step.key === 'scenario') return Boolean(sec.scenario.trim());
    if (step.key === 'dialogue') return Boolean(sec.dialogue.trim());
    if (step.key === 'creatorNotes') return Boolean(sec.creatorNotes.trim());
    if (step.key === 'characters') {
      return project.characters.some(function (c) { return c.content.trim(); });
    }
    if (step.key === 'yaml') {
      return S.validateProject(project).ok && Boolean(sec.rules.trim());
    }
    if (step.key === 'export') return false;
    return false;
  };
})(window.DzmmStudio);
