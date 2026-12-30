// marketplace.mjs versions --build-id <id>   Sets devVersion, prodVersion and isNewVersion.
// marketplace.mjs publish --vsix <file> [--expect <version>]   Publishes, then waits until it is accepted.
// publish signs in with the Azure identity of the AzureCLI task, so there is no stored token.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { planVersions } from './checks.mjs';

const MARKETPLACE = '499b84ac-1321-427f-aa17-267ca6975798'; // Azure DevOps and Marketplace resource ID
const { values, positionals: [command] } = parseArgs({
  allowPositionals: true,
  options: { 'build-id': { type: 'string' }, vsix: { type: 'string' }, expect: { type: 'string' } },
});
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));

async function liveVersion({ publisher, id }) {
  const response = await fetch('https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery?api-version=7.1-preview.1', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filters: [{ criteria: [{ filterType: 7, value: `${publisher}.${id}` }] }], flags: 914 }),
  });
  if (!response.ok) throw new Error(`Marketplace lookup failed: HTTP ${response.status}`);
  const version = (await response.json()).results[0]?.extensions[0]?.versions[0]?.version;
  if (!version) throw new Error(`${publisher}.${id} was not found on the Marketplace.`);
  return version;
}

function tfx(args, { quiet = false } = {}) {
  const token = execFileSync('az', ['account', 'get-access-token', '--resource', MARKETPLACE, '--query', 'accessToken', '-o', 'tsv'], { encoding: 'utf8' }).trim();
  const run = spawnSync('npx', ['--no-install', 'tfx', 'extension', ...args, '--no-prompt', '--auth-type', 'pat', '--token', token], {
    encoding: 'utf8',
    stdio: ['ignore', quiet ? 'pipe' : 'inherit', quiet ? 'pipe' : 'inherit'],
  });
  // Never put the arguments in an error: they include the token.
  if (run.error) throw new Error(`tfx ${args[0]} could not start: ${run.error.code}`);
  return run;
}

// The ID the Members page asks for. Only the identity itself can look it up.
function memberId() {
  const url = 'https://app.vssps.visualstudio.com/_apis/profile/profiles/me';
  return execFileSync('az', ['rest', '-u', url, '--resource', MARKETPLACE, '--query', 'id', '-o', 'tsv'], { encoding: 'utf8' }).trim();
}

async function versions() {
  const manifest = readJson('azure-devops-extension.json');
  const commits = JSON.parse(execFileSync('node', ['.pipelines/scripts/nextVersion.mjs'], { encoding: 'utf8' }));
  const plan = planVersions({
    ...commits,
    liveVersion: await liveVersion(manifest),
    buildId: values['build-id'],
  });
  for (const [name, value] of Object.entries(plan)) {
    console.log(`${name}: ${value}`);
    console.log(`##vso[task.setvariable variable=${name};isOutput=true]${value}`);
  }
}

async function publish() {
  const manifest = execFileSync('unzip', ['-p', values.vsix, 'extension.vsixmanifest'], { encoding: 'utf8' });
  const identity = /<Identity [^>]*>/.exec(manifest)[0];
  const [id, version, publisher] = ['Id', 'Version', 'Publisher'].map(name => new RegExp(` ${name}="([^"]+)"`).exec(identity)[1]);
  if (values.expect && values.expect !== version) throw new Error(`The package is ${version}, but the commits make ${values.expect}.`);
  const target = ['--publisher', publisher, '--extension-id', id];

  const shown = tfx(['show', ...target, '--json'], { quiet: true });
  if (shown.status !== 0) {
    throw new Error(`This identity cannot read ${publisher}.${id}. On the publisher's Members page, add ${memberId()} as a Contributor.\n${shown.stderr}`);
  }
  if (JSON.parse(shown.stdout).versions.some(v => v.version === version)) {
    console.log(`${id} ${version} is already published.`); // a re-run of this stage
  } else if (tfx(['publish', '--vsix', values.vsix, '--no-wait-validation']).status !== 0) {
    throw new Error(`Publishing ${id} ${version} failed; see the output above.`);
  }

  for (let attempt = 0; attempt < 80; attempt += 1) {
    const { stdout, stderr } = tfx(['isvalid', ...target, '--version', version, '--json'], { quiet: true });
    let status;
    try { ({ status } = JSON.parse(stdout)); } catch { status = `no answer: ${stderr.trim().split('\n')[0]}`; }
    console.log(`${id} ${version}: ${status}`);
    if (status === 'success') return;
    if (status === 'error') throw new Error(`The Marketplace rejected ${id} ${version}:\n${stdout}`);
    await sleep(15_000);
  }
  throw new Error(`The Marketplace had not accepted ${id} ${version} after 20 minutes.`);
}

const commands = { versions, publish };
if (!commands[command]) throw new Error(`Use one of: ${Object.keys(commands).join(', ')}`);
await commands[command]();
