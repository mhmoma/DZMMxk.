const fs = require('fs');
const path = require('path');

const jsDir = path.join(__dirname, '../publish/js');

const bundles = [
  {
    out: 'core.js',
    sources: ['namespace.js', 'config.js', 'state.js', 'storage.js', 'dialog.js'],
  },
  {
    out: 'templates.js',
    sources: [
      'btmpl-registry.js',
      'btmpl-z0-z1.js',
      'btmpl-z2.js',
      'btmpl-z3-z7.js',
      'btmpl-z8.js',
      'templates.js',
      'writing-quality.js',
    ],
  },
  {
    out: 'card.js',
    sources: ['assembler-entry.js', 'assembler.js', 'yaml-build.js', 'validate.js', 'workflow.js'],
  },
  {
    out: 'export.js',
    sources: ['png-embed.js', 'zip-export.js', 'export.js', 'download-ui.js'],
  },
  {
    out: 'project.js',
    sources: ['project-files.js', 'book-settings.js', 'workspace.js', 'ws-guard.js', 'workspace-context.js'],
  },
  {
    out: 'todo.js',
    sources: ['todo-config.js', 'todo-form.js', 'todo-build.js', 'todo-book.js'],
  },
  {
    out: 'chat-core.js',
    sources: ['chat-agent.js', 'chat-tools.js', 'tool-controller.js', 'pending-edit.js'],
  },
  {
    out: 'chat-runtime.js',
    sources: ['chat-agent-loop.js', 'chat-send.js', 'chat-ui.js', 'tool-log.js'],
  },
  {
    out: 'task.js',
    sources: [
      'task-flow.js',
      'task-checklist.js',
      'task-checklist-collapse.js',
      'task-autofill.js',
      'task-state.js',
    ],
  },
  {
    out: 'editor.js',
    sources: ['editor.js', 'editor-highlight.js', 'preview.js', 'workspace-actions.js'],
  },
  {
    out: 'api.js',
    sources: ['openai-api.js', 'dzmm-api.js', 'api-ui.js', 'settings-ui.js'],
  },
  {
    out: 'media.js',
    sources: ['image-assets.js', 'draw-tool.js'],
  },
  {
    out: 'mobile.js',
    sources: ['mobile-nav.js'],
  },
];

const scriptOrder = [
  'core.js',
  'templates.js',
  'card.js',
  'export.js',
  'project.js',
  'todo.js',
  'chat-core.js',
  'chat-runtime.js',
  'task.js',
  'editor.js',
  'api.js',
  'media.js',
  'mobile.js',
  'app.js',
];

function extractIifeBody(content) {
  const trimmed = content.replace(/^\uFEFF/, '').trim();
  const match = trimmed.match(/^\(function\s*\(\s*S\s*\)\s*\{([\s\S]*)\}\s*\)\s*\(\s*window\.DzmmStudio\s*\)\s*;?\s*$/);
  if (match) return match[1].trim();
  return trimmed;
}

function mergeBundle(bundle) {
  const parts = bundle.sources.map((name) => {
    const filePath = path.join(jsDir, name);
    if (!fs.existsSync(filePath)) {
      throw new Error('Missing source: ' + name);
    }
    const body = extractIifeBody(fs.readFileSync(filePath, 'utf8'));
    return '  // ========== ' + name + ' ==========\n' + body.split('\n').map((line) => '  ' + line).join('\n');
  });
  let merged = '(function (S) {\n' + parts.join('\n\n') + '\n})(window.DzmmStudio);\n';
  if (bundle.out === 'core.js') {
    const withoutNamespace = parts.filter((p) => !p.includes('namespace.js'));
    merged =
      'window.DzmmStudio = window.DzmmStudio || {};\n' +
      '(function (S) {\n' +
      withoutNamespace.join('\n\n') +
      '\n})(window.DzmmStudio);\n';
  }
  return merged;
}

const allSources = new Set();
const outputs = new Set();

for (const bundle of bundles) {
  outputs.add(bundle.out);
  bundle.sources.forEach((s) => allSources.add(s));
}

// Write merged files to temp first, then swap
const tempDir = path.join(jsDir, '_merge_tmp');
fs.mkdirSync(tempDir, { recursive: true });

for (const bundle of bundles) {
  const merged = mergeBundle(bundle);
  fs.writeFileSync(path.join(tempDir, bundle.out), merged, 'utf8');
  console.log('merged', bundle.out, '<-', bundle.sources.join(', '));
}

// Move merged files into jsDir
for (const bundle of bundles) {
  const dest = path.join(jsDir, bundle.out);
  fs.copyFileSync(path.join(tempDir, bundle.out), dest);
}

fs.rmSync(tempDir, { recursive: true, force: true });

// Delete old source files (not app.js, not output bundles)
const toDelete = [...allSources].filter((name) => !outputs.has(name));
for (const name of toDelete) {
  const filePath = path.join(jsDir, name);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
    console.log('deleted', name);
  }
}

// Update index.html
const htmlPath = path.join(__dirname, '../publish/index.html');
let html = fs.readFileSync(htmlPath, 'utf8');
const scriptBlock = scriptOrder.map((f) => '  <script src="./js/' + f + '"></script>').join('\n');
html = html.replace(
  /  <script src="\.\/js\/[^"]+"><\/script>(\r?\n  <script src="\.\/js\/[^"]+"><\/script>)*/,
  scriptBlock
);
fs.writeFileSync(htmlPath, html, 'utf8');
console.log('updated index.html');
