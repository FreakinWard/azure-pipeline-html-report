const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { test } = require('node:test');

for (const folder of ['Report Files', 'Reports [QA]']) {
  test('publishes nested HTML reports from a native folder path: ' + folder, t => {
    const root = mkdtempSync(join(tmpdir(), 'publish-html-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const dir = join(root, folder);
    mkdirSync(join(dir, 'nested'), { recursive: true });
    const files = [join(dir, 'index.html'), join(dir, 'nested', 'second.HTM')];
    for (const file of files) writeFileSync(file, '<p>Report</p>');
    writeFileSync(join(dir, 'ignore.txt'), 'Not a report');

    const output = execFileSync(process.execPath, [require.resolve('../PublishHtmlReport/index.js')], {
      cwd: root,
      encoding: 'utf8',
      env: {
        AGENT_TEMPDIRECTORY: root,
        AGENT_JOBNAME: 'Test',
        SYSTEM_STAGEDISPLAYNAME: 'Build',
        SYSTEM_STAGEATTEMPT: '1',
        INPUT_REPORTDIR: dir,
        INPUT_USEFILENAMETABS: 'true'
      }
    });

    const reports = JSON.parse(readFileSync(join(dir, 'summary.json'), 'utf8'));
    assert.deepEqual(reports.map(report => resolve(report.path)).sort(), files.sort());
    for (const report of reports) {
      assert.ok(output.includes('task.addattachment type=report-html;name=' + report.name + ';]' + report.path));
    }
  });
}
