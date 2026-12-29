// nextVersion.mjs [folder]   Prints {"last":"1.3.1","next":"1.3.2"}; next is null when no release is due.
// Asks semantic-release which version the commits since the last release tag make. It works on a
// temporary copy, so it needs no access to GitHub and runs on any branch.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import semanticRelease from 'semantic-release';

const repo = resolve(process.argv[2] ?? '.');
const { plugins } = JSON.parse(readFileSync(join(repo, '.releaserc.json'), 'utf8'));
const folder = mkdtempSync(join(tmpdir(), 'next-version-'));
const [remote, work] = [join(folder, 'remote.git'), join(folder, 'work')];
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
try {
  git(folder, 'init', '--quiet', '--bare', '--initial-branch=main', remote);
  git(repo, 'push', '--quiet', remote, `${git(repo, 'rev-parse', 'HEAD')}:refs/heads/main`, '--tags');
  git(folder, 'clone', '--quiet', remote, work);
  const last = git(work, 'tag', '--merged', 'HEAD', '--list', 'v*', '--sort=-version:refname').split('\n')[0].slice(1);
  if (!last) throw new Error('There is no release tag, such as v1.3.1, before this commit.');
  const { PATH, HOME } = process.env; // without the CI variables, which name another branch
  const result = await semanticRelease(
    { branches: ['main'], repositoryUrl: remote, dryRun: true, ci: false, plugins: plugins.filter(([name]) => name.endsWith('commit-analyzer')) },
    { cwd: work, env: { PATH, HOME }, stdout: process.stderr, stderr: process.stderr },
  );
  console.log(JSON.stringify({ last, next: result ? result.nextRelease.version : null }));
} finally {
  rmSync(folder, { recursive: true, force: true });
}
