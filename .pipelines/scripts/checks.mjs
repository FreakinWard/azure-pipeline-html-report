// Pure rules shared by the pipeline scripts, kept apart so they can be unit tested.

export function planVersions({ manifestVersion, taskVersion, liveVersion, buildId }) {
  const task = [taskVersion.Major, taskVersion.Minor, taskVersion.Patch].join('.');
  if (task !== manifestVersion) {
    throw new Error(`Versions differ: azure-devops-extension.json is ${manifestVersion}, task.json is ${task}.`);
  }
  if (compareVersions(manifestVersion, liveVersion) < 0) {
    throw new Error(`${manifestVersion} is older than ${liveVersion}, which is already on the Marketplace.`);
  }
  const [major, minor] = manifestVersion.split('.');
  return {
    prodVersion: manifestVersion,
    devVersion: `${major}.${minor}.${buildId}`, // build IDs only go up, so every dev release is newer
    isNewVersion: manifestVersion !== liveVersion,
  };
}

export function compareVersions(a, b) {
  const [x, y] = [a, b].map(v => v.split('.').map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

// "Node20_1" and "node20_1" both give 20.
const nodeMajor = name => Number(/^node(\d+)/i.exec(name)?.[1] ?? 0);

export const newestNode = execution => Math.max(...Object.keys(execution).map(nodeMajor));

const EXPECTED_REPORTS = {
  Linux: { 'Single ubuntu-latest': 'Single file on ubuntu-latest', 'first.html': 'First on ubuntu-latest', 'second.html': 'Second on ubuntu-latest' },
  Windows: { 'Single windows-latest': 'Single file on windows-latest' },
};

// Returns one { name, error } per check; error is null when it passed.
export function checkRun({ os, result, logs, reports, version, node }) {
  const check = (name, ok, error) => ({ name, error: ok ? null : error });
  const checks = [check('Test run succeeded', result === 'succeeded', `Result was ${result}.`)];

  const versions = logs.map(log => /^\S*\s*Version\s+: (\S+)/m.exec(log)?.[1] ?? 'unknown');
  checks.push(check(`Ran version ${version}`, versions.length > 0 && versions.every(v => v === version), `Ran ${versions.join(', ') || 'nothing'}.`));

  const nodes = logs.map(log => nodeMajor(/externals[\\/](node\w*)[\\/]bin/i.exec(log)?.[1] ?? ''));
  checks.push(check(`Ran on Node ${node} or newer`, nodes.length > 0 && nodes.every(n => n >= node), `Ran on Node ${nodes.join(', ') || 'unknown'}.`));

  const expected = EXPECTED_REPORTS[os];
  for (const [tab, text] of Object.entries(expected)) {
    const report = reports.find(r => r.tab === tab);
    checks.push(check(`Report "${tab}" has its content`, report?.html.includes(text), report ? 'The content is wrong or empty.' : 'The report is missing.'));
  }
  const extra = reports.filter(r => !(r.tab in expected)).map(r => r.tab);
  checks.push(check('No unexpected reports', extra.length === 0, `Also found: ${extra.join(', ')}.`));
  return checks;
}

const escape = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function toJunit(suite, checks) {
  const cases = checks.map(c => `  <testcase classname="${escape(suite)}" name="${escape(c.name)}">${c.error ? `<failure message="${escape(c.error)}"/>` : ''}</testcase>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<testsuite name="${escape(suite)}" tests="${checks.length}" failures="${checks.filter(c => c.error).length}">\n${cases.join('\n')}\n</testsuite>\n`;
}

export function toHtml(title, runUrl, checks) {
  const rows = checks.map(c => `<tr><td>${c.error ? '❌' : '✅'}</td><td>${escape(c.name)}</td><td>${escape(c.error ?? '')}</td></tr>`);
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escape(title)}</title><style>body{font-family:sans-serif}td{padding:4px 12px 4px 0}</style></head><body><h1>${escape(title)}</h1><p>Test run: ${escape(runUrl)}</p><table>${rows.join('')}</table></body></html>\n`;
}
