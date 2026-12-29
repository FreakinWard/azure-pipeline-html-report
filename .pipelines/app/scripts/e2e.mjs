// Runs the installed dev extension in a separate pipeline run and checks what it did.
// e2e.mjs --os <Linux|Windows> --version <x.y.z> --pipeline <name>
// e2e.mjs --os <Linux|Windows> --version <x.y.z> --run <id>     Only checks an existing run.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { checkRun, newestNode, toHtml, toJunit } from './checks.mjs';

const DEV_TASK_ID = '43a69120-5ce1-4f02-8729-83523591e68e'; // same as in scripts/package-dev.mjs
const { SYSTEM_COLLECTIONURI: org, SYSTEM_TEAMPROJECT: project, SYSTEM_ACCESSTOKEN: token, BUILD_SOURCEBRANCH: branch } = process.env;
const { values: { os, version, pipeline, run: existingRun } } = parseArgs({
  options: { os: { type: 'string' }, version: { type: 'string' }, pipeline: { type: 'string' }, run: { type: 'string' } },
});
const projectApi = `${org}${encodeURIComponent(project)}/_apis`;

async function call(url, { body, text = false } = {}) {
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: text ? 'text/plain' : 'application/json',
      'X-TFS-FedAuthRedirect': 'Suppress',
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
  if (!response.ok || response.status === 203) {
    throw new Error(`${body ? 'POST' : 'GET'} ${url} returned HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
  }
  return text ? response.text() : response.json();
}

async function until(what, minutes, attempt) {
  for (const deadline = Date.now() + minutes * 60_000; Date.now() < deadline; await sleep(10_000)) {
    const value = await attempt();
    if (value) return value;
    console.log(`Waiting: ${what}`);
  }
  throw new Error(`Gave up after ${minutes} minutes waiting: ${what}`);
}

async function startRun() {
  await until(`${version} to be installed in the organization`, 20, async () => {
    const { value } = await call(`${org}_apis/distributedtask/tasks/${DEV_TASK_ID}?allversions=true&api-version=7.1`);
    return value.some(({ version: v }) => `${v.major}.${v.minor}.${v.patch}` === version);
  });
  const { value: [definition] } = await call(`${projectApi}/build/definitions?name=${encodeURIComponent(pipeline)}&api-version=7.1`);
  if (!definition) throw new Error(`There is no pipeline named ${pipeline}.`);
  const run = await call(`${projectApi}/pipelines/${definition.id}/runs?api-version=7.1`, {
    body: {
      resources: { repositories: { self: { refName: branch } } },
      templateParameters: { vmImage: { Linux: 'ubuntu-latest', Windows: 'windows-latest' }[os] },
    },
  });
  return run.id;
}

let runUrl = `${org}${encodeURIComponent(project)}/_build`;
async function testRun() {
  const id = existingRun ?? await startRun();
  runUrl = `${org}${encodeURIComponent(project)}/_build/results?buildId=${id}`;
  console.log(`Test run: ${runUrl}`);
  const { result } = await until('the test run to finish', 20, async () => {
    const build = await call(`${projectApi}/build/builds/${id}?api-version=7.1`);
    return build.status === 'completed' && build;
  });

  const { records } = await call(`${projectApi}/build/builds/${id}/timeline?api-version=7.1`);
  const tasks = records.filter(r => r.task?.id === DEV_TASK_ID && r.log && r.result !== 'skipped');
  const logs = await Promise.all(tasks.map(t => call(t.log.url, { text: true })));
  const { value: attachments } = await call(`${projectApi}/build/builds/${id}/attachments/report-html?api-version=7.1`);
  const reports = await Promise.all(attachments.map(async a => ({ tab: a.name.split('~')[0], html: await call(a._links.self.href, { text: true }) })));

  const node = newestNode(JSON.parse(readFileSync('PublishHtmlReport/task.json', 'utf8')).execution);
  return checkRun({ os, result, logs, reports, version, node });
}

// A test that cannot start is reported as a failure too.
const checks = await testRun().catch(error => [{ name: 'Test run finished and could be checked', error: error.message }]);
const title = `E2E ${os}`;
mkdirSync('e2e-results', { recursive: true });
writeFileSync('e2e-results/junit.xml', toJunit(title, checks));
writeFileSync('e2e-results/index.html', toHtml(title, runUrl, checks));
for (const c of checks) console.log(`${c.error ? 'FAIL' : 'ok  '} ${c.name}${c.error ? `: ${c.error}` : ''}`);
if (checks.some(c => c.error)) process.exitCode = 1;
