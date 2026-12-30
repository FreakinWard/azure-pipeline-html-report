// Packages a built checkout as a private "dev" copy of the extension. The dev copy has its
// own extension ID, task ID and task name, so it installs beside the published one.
// Usage: node .pipelines/scripts/package-dev.mjs [version] [--description <text>] [--root <checkout>] [--output <file>]
// Run `npm run build` in the checkout first. Source files are never modified.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const DEV_TASK_ID = '43a69120-5ce1-4f02-8729-83523591e68e'; // keep stable between dev releases
const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const { values, positionals } = parseArgs({ allowPositionals: true, options: { root: { type: 'string', default: repo }, output: { type: 'string' }, description: { type: 'string' } } });
const root = resolve(values.root);

for (const path of ['dist/tabContent.html', 'PublishHtmlReport/node_modules']) {
  if (!existsSync(join(root, path))) throw new Error(`Missing ${path} in ${root}. Run npm install and npm run build first.`);
}

const stage = mkdtempSync(join(tmpdir(), 'html-report-dev-'));
try {
  for (const path of ['PublishHtmlReport', 'dist', 'README.md', 'LICENSE', 'icon.png', 'azure-devops-extension.json']) {
    cpSync(join(root, path), join(stage, path), { recursive: true, verbatimSymlinks: true });
  }
  // Marketplace rejects a new extension whose icon matches an existing one.
  for (const path of ['icon.png', 'PublishHtmlReport/icon.png']) {
    cpSync(join(here, 'dev-icon.png'), join(stage, path));
  }
  const edit = (file, change) => {
    const json = JSON.parse(readFileSync(join(stage, file), 'utf8'));
    change(json);
    writeFileSync(join(stage, file), JSON.stringify(json, null, 2));
    return json;
  };

  let prodTaskId;
  let version;
  const manifest = edit('azure-devops-extension.json', m => {
    version = positionals[0] ?? m.version;
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`Version must look like 1.3.1, got ${version}`);
    prodTaskId = JSON.parse(readFileSync(join(stage, 'PublishHtmlReport/task.json'), 'utf8')).id;
    Object.assign(m, { id: `${m.id}-dev`, name: `${m.name} Dev`, public: false, version });
    if (values.description) m.description = `${values.description}, deployed ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`;
    for (const { properties } of m.contributions) {
      if (!properties?.supportsTasks) continue;
      properties.name += ' Dev';
      properties.supportsTasks = properties.supportsTasks.map(id => (id === prodTaskId ? DEV_TASK_ID : id));
    }
  });
  edit('PublishHtmlReport/task.json', t => {
    const [Major, Minor, Patch] = version.split('.');
    Object.assign(t, { id: DEV_TASK_ID, name: `${t.name}Dev`, friendlyName: `${t.friendlyName} Dev`, version: { Major, Minor, Patch } });
  });

  const vsix = values.output ? resolve(values.output) : join(repo, `${manifest.publisher}.${manifest.id}-${version}.vsix`);
  execFileSync('npx', ['--no-install', 'tfx', 'extension', 'create', '--root', stage, '--manifest-globs', 'azure-devops-extension.json', '--output-path', vsix],
    { cwd: repo, stdio: 'inherit', shell: process.platform === 'win32' });
} finally {
  rmSync(stage, { recursive: true, force: true });
}
