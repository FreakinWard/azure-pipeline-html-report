import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { generateNotes } from '@semantic-release/release-notes-generator';

// A small repository that was released as 1.3.1 and then got these commits.
async function after(messages, tag = 'v1.3.1') {
  const repo = mkdtempSync(join(tmpdir(), 'next-version-test-'));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: repo });
  const commit = message => git('commit', '--quiet', '--allow-empty', '-m', message);
  try {
    git('init', '--quiet', '--initial-branch=work');
    cpSync('.releaserc.json', join(repo, '.releaserc.json'));
    commit('feat: first');
    if (tag) git('tag', tag);
    messages.forEach(commit);
    const { stdout } = await promisify(execFile)('node', ['.pipelines/scripts/nextVersion.mjs', repo]);
    return JSON.parse(stdout);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
}

describe('Next version', () => {
  test('a fix raises the patch', async () => assert.deepEqual(await after(['docs: a', 'fix: b']), { last: '1.3.1', next: '1.3.2' }));
  test('a feature raises the minor', async () => assert.equal((await after(['fix: a', 'feat: b'])).next, '1.4.0'));
  test('a breaking change raises the major', async () => assert.equal((await after(['feat!: a'])).next, '2.0.0'));
  test('docs, ci and chore release nothing', async () => assert.equal((await after(['docs: a', 'ci: b', 'chore: c'])).next, null));
  test('a missing release tag is an error', async () => assert.rejects(after(['fix: a'], null), /no release tag/));

  describe('Release notes', () => {
    test('list features and fixes, but not chores', async () => {
      const { plugins } = JSON.parse(readFileSync('.releaserc.json', 'utf8'));
      const [, config] = plugins.find(([name]) => name.endsWith('release-notes-generator'));
      const commits = ['feat: add tabs', 'fix: show empty reports', 'chore: update tools']
        .map((message, i) => ({ hash: String(i).repeat(40), message, committerDate: '2026-01-01' }));
      const notes = await generateNotes(config, {
        commits,
        cwd: process.cwd(),
        options: { repositoryUrl: 'https://github.com/owner/repo' },
        lastRelease: { gitTag: 'v1.3.1' },
        nextRelease: { gitTag: 'v1.4.0', version: '1.4.0' },
      });
      assert.match(notes, /compare\/v1\.3\.1\.\.\.v1\.4\.0/);
      assert.match(notes, /### Features[\s\S]*add tabs[\s\S]*### Bug Fixes[\s\S]*show empty reports/);
      assert.doesNotMatch(notes, /update tools/);
    });
  });
});
