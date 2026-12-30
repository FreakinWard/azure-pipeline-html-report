import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

for (const folder of ['Report Files', 'Reports [QA]']) {
  test('publishes nested HTML reports from a native folder path: ' + folder, () => {
    const root = mkdtempSync(join(tmpdir(), 'publish-html-'));
    onTestFinished(() => rmSync(root, { recursive: true, force: true }));
    const dir = join(root, folder);
    mkdirSync(join(dir, 'nested'), { recursive: true });
    const files = [join(dir, 'index.html'), join(dir, 'nested', 'second.HTM')];
    for (const file of files) writeFileSync(file, '<p>Report</p>');
    writeFileSync(join(dir, 'ignore.txt'), 'Not a report');

    const output = execFileSync(process.execPath, [resolve('PublishHtmlReport/index.js')], {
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
