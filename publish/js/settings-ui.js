(function (S) {
  function getEl(id) { return document.getElementById(id); }

  S.initSettings = function () {
    var overlay = getEl('settingsOverlay');
    var openBtn = getEl('btnSettings');
    var closeBtn = getEl('btnSettingsClose');

    if (openBtn && overlay) {
      openBtn.addEventListener('click', function () {
        overlay.hidden = false;
        S.renderModelSelect();
        S.toggleApiFields();
        if (S.state.api.mode === 'dzmm') S.loadDzmmModelsForUi();
      });
    }
    if (closeBtn && overlay) {
      closeBtn.addEventListener('click', function () { overlay.hidden = true; });
    }
    if (overlay) {
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) overlay.hidden = true;
      });
    }

    var maxEl = getEl('apiMaxTokens');
    if (maxEl) {
      maxEl.value = S.state.api.maxTokens || 4000;
      maxEl.addEventListener('change', function () {
        S.state.api.maxTokens = parseInt(maxEl.value, 10) || 4000;
        S.persistApiSettings();
      });
    }

    var rulesEl = getEl('assistantRules');
    if (rulesEl) {
      rulesEl.value = S.state.api.assistantRules || S.DEFAULT_ASSISTANT_RULES || '';
      rulesEl.addEventListener('input', function () {
        S.state.api.assistantRules = rulesEl.value;
        clearTimeout(S._assistantRulesTimer);
        S._assistantRulesTimer = setTimeout(S.persistApiSettings, 350);
      });
      rulesEl.addEventListener('change', function () {
        S.state.api.assistantRules = rulesEl.value;
        S.persistApiSettings();
      });
    }
  };

  S.setSettingsStatus = function (text, isError) {
    var st = getEl('settingsStatus');
    if (!st) return;
    st.textContent = text;
    st.className = 'settings-status' + (isError ? ' error' : '');
  };
})(window.DzmmStudio);
