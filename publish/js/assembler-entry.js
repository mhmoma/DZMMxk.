(function (S) {
  S.createEntryTemplate = function () {
    return {
      keys: [],
      secondary_keys: [],
      constant: true,
      selective: true,
      use_regex: true,
      extensions: {
        position: 0,
        exclude_recursion: false,
        display_index: 0,
        probability: 100,
        useProbability: true,
        depth: 4,
        selectiveLogic: 0,
        outlet_name: '',
        group: '',
        group_override: false,
        group_weight: 100,
        prevent_recursion: false,
        delay_until_recursion: false,
        scan_depth: null,
        match_whole_words: null,
        use_group_scoring: false,
        case_sensitive: null,
        automation_id: '',
        vectorized: false,
        sticky: 0,
        cooldown: 0,
        delay: 0,
        match_persona_description: false,
        match_character_description: false,
        match_character_personality: false,
        match_character_depth_prompt: false,
        match_scenario: false,
        match_creator_notes: false,
        triggers: [],
        ignore_budget: false,
        role: 0
      }
    };
  };

  S.convertPosition = function (positionStr) {
    var map = {
      before_char: 0,
      after_char: 1,
      before_em: 5,
      after_em: 6,
      before_an: 2,
      after_an: 3,
      at_depth: 4
    };
    return map[positionStr] !== undefined ? map[positionStr] : 0;
  };

  S.buildBookEntry = function (cfg, index, contentText) {
    var hasKeys = cfg.keys && cfg.keys.length > 0;
    var entry = S.createEntryTemplate();
    entry.id = index;
    entry.comment = cfg.comment;
    entry.content = contentText || '';
    entry.enabled = cfg.enabled !== false;
    entry.position = cfg.position || 'after_char';
    entry.insertion_order = cfg.insertion_order !== undefined ? cfg.insertion_order : 100;
    entry.extensions.position = S.convertPosition(entry.position);
    entry.extensions.display_index = index;
    entry.extensions.depth = cfg.depth !== undefined ? cfg.depth : 4;
    entry.extensions.role = cfg.role !== undefined ? cfg.role : 0;
    if (hasKeys) {
      entry.keys = cfg.keys;
      entry.constant = false;
      entry.selective = true;
      entry.use_regex = cfg.use_regex !== false;
    } else {
      entry.keys = [];
      entry.constant = cfg.constant !== false;
      entry.selective = cfg.selective !== false;
      entry.use_regex = cfg.use_regex !== false;
      entry.extensions.useProbability = true;
      entry.extensions.selectiveLogic = cfg.selectiveLogic || 0;
    }
    return entry;
  };
})(window.DzmmStudio);
