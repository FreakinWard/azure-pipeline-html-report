import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Windows ignores these modes on folders, and root can write to anything.
const noPermissions = process.platform === 'win32' || process.getuid() === 0;

function tempFolder() {
  const root = mkdtempSync(join(tmpdir(), 'publish-html-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function publish(root, reportDir) {
  const { stdout } = spawnSync(process.execPath, [resolve('PublishHtmlReport/index.js')], {
    cwd: root,
    encoding: 'utf8',
    env: {
      AGENT_TEMPDIRECTORY: root,
      AGENT_JOBNAME: 'Test',
      SYSTEM_STAGEDISPLAYNAME: 'Build',
      SYSTEM_STAGEATTEMPT: '1',
      INPUT_REPORTDIR: reportDir,
      INPUT_USEFILENAMETABS: 'true'
    }
  });
  return {
    attachments: [...stdout.matchAll(/task\.addattachment type=([^;]+);name=([^;]+);\](.+)/g)].map(([, type, name, path]) => ({ type, name, path: resolve(path.trim()) })),
    failed: stdout.includes('task.complete result=Failed')
  };
}

for (const folder of ['Report Files', 'Reports [QA]']) {
  test('publishes nested HTML reports from a native folder path: ' + folder, () => {
    const root = tempFolder();
    const dir = join(root, folder);
    mkdirSync(join(dir, 'nested'), { recursive: true });
    const files = [join(dir, 'index.html'), join(dir, 'nested', 'second.HTM')];
    for (const file of files) writeFileSync(file, '<p>Report</p>');
    writeFileSync(join(dir, 'ignore.txt'), 'Not a report');

    const { attachments, failed } = publish(root, dir);

    assert.equal(failed, false);
    assert.deepEqual(attachments.map(a => a.path).sort(), files.sort());
    assert.ok(attachments.every(a => a.type === 'report-html'));
    assert.deepEqual(attachments.map(a => a.name).sort(), ['index.html~test~build~1~index.html', 'second.HTM~test~build~1~second.HTM']);
  });
}

for (const input of ['file', 'folder']) {
  test(`publishes a read-only report in a read-only folder, given the ${input}`, { skip: noPermissions }, () => {
    const root = tempFolder();
    const dir = join(root, 'reports');
    const file = join(dir, 'index.html');
    mkdirSync(dir);
    writeFileSync(file, '<p>Report</p>');
    chmodSync(file, 0o444);
    chmodSync(dir, 0o555);

    const { attachments, failed } = publish(root, input === 'file' ? file : dir);
    chmodSync(dir, 0o755); // lets the folder be removed

    assert.equal(failed, false);
    assert.deepEqual(attachments.map(a => a.path), [file]);
  });

  test(`leaves the report and its folder unchanged, given the ${input}`, () => {
    const root = tempFolder();
    const file = join(root, 'index.html');
    const summary = join(root, 'summary.json');
    const report = Buffer.from('\ufeff<p>Not a full page\r\n', 'utf8');
    writeFileSync(file, report);

    publish(root, input === 'file' ? file : root);
    assert.deepEqual(readFileSync(file), report);
    assert.equal(existsSync(summary), false);

    writeFileSync(summary, '{"mine":true}');
    publish(root, input === 'file' ? file : root);
    assert.equal(readFileSync(summary, 'utf8'), '{"mine":true}');
  });
}

test('fails when a report cannot be read', { skip: noPermissions }, () => {
  const root = tempFolder();
  const file = join(root, 'index.html');
  writeFileSync(file, '<p>Report</p>');
  chmodSync(file, 0o000);

  const { attachments, failed } = publish(root, file);

  assert.equal(failed, true);
  assert.deepEqual(attachments, []);
});
