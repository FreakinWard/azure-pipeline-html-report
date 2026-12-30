import assert from 'node:assert/strict';
import { checkRun, newestNode, planVersions, toJunit } from './checks.mjs';

const plan = { last: '1.3.1', next: '1.3.2', liveVersion: '1.3.1' };
const log = (version, node) => `2026-12-29T14:10:21.1Z Task         : Publish Html Report Dev\n2026-12-29T14:10:21.1Z Version      : ${version}\n2026-12-29T14:10:21.8Z ##[debug][Host] Node path: C:\\agent\\externals\\${node}\\bin\\node.exe\n`;
const single = { tab: 'Single windows-latest', html: '<h1>Single file on windows-latest</h1>' };
const folder = [{ tab: 'first.html', html: '<h1>First on windows-latest</h1>' }, { tab: 'second.html', html: '<h1>Second on windows-latest</h1>' }];
const windowsRun = { os: 'Windows', result: 'succeeded', version: '1.3.2400', node: 24, logs: [log('1.3.2400', 'node24')], reports: [single, ...folder] };
const linuxRun = {
  ...windowsRun,
  os: 'Linux',
  reports: [
    { tab: 'Single ubuntu-latest', html: '<h1>Single file on ubuntu-latest</h1>' },
    { tab: 'first.html', html: '<h1>First on ubuntu-latest</h1>' },
    { tab: 'second.html', html: '<h1>Second on ubuntu-latest</h1>' },
    { tab: 'Read-only', html: '<h1>Read-only on ubuntu-latest</h1>' },
  ],
};
const failures = run => checkRun(run).filter(c => c.error).map(c => c.name);

// Azure finds no results in the report when tests are not in a suite.
describe('Release checks', () => {
  test('a new version goes to prod, and dev is described as its pre-release', () => {
    assert.deepEqual(planVersions(plan), { prodVersion: '1.3.2', devDescription: 'Pre-release of 1.3.2', isNewVersion: true });
  });
  test('commits that need no release skip prod', () => {
    assert.deepEqual(planVersions({ ...plan, next: null }), { prodVersion: '1.3.1', devDescription: 'No release due since 1.3.1', isNewVersion: false });
  });
  test('a version that is live but not tagged yet is finished', () => {
    assert.equal(planVersions({ ...plan, liveVersion: '1.3.2' }).isNewVersion, true);
  });
  test('the last tag must match the Marketplace', () => {
    assert.throws(() => planVersions({ ...plan, liveVersion: '1.3.0' }), /last release tag is v1.3.1/);
  });
  test('the newest Node handler is the one expected to run', () => {
    assert.equal(newestNode({ Node10: {}, Node20_1: {}, Node24: {} }), 24);
    assert.equal(newestNode({ Node10: {}, Node16: {}, Node20_1: {} }), 20);
  });
  test('a good run passes every check', () => {
    assert.deepEqual(failures(windowsRun), []);
    assert.deepEqual(failures(linuxRun), []);
  });
  test('a missing read-only report fails on Linux', () => {
    assert.deepEqual(failures({ ...linuxRun, reports: linuxRun.reports.slice(0, 3) }), ['Report "Read-only" has its content']);
  });
  test('an older Node version fails', () => {
    assert.deepEqual(failures({ ...windowsRun, logs: [log('1.3.2400', 'node20_1')] }), ['Ran on Node 24 or newer']);
  });
  test('an outdated extension fails', () => {
    assert.deepEqual(failures({ ...windowsRun, logs: [log('1.3.1', 'node24')] }), ['Ran version 1.3.2400']);
  });
  test('a missing or empty report fails', () => {
    assert.deepEqual(failures({ ...windowsRun, reports: folder }), ['Report "Single windows-latest" has its content']);
    assert.deepEqual(failures({ ...windowsRun, reports: [{ ...single, html: '' }, ...folder] }), ['Report "Single windows-latest" has its content']);
  });
  test('an empty folder report on Windows fails', () => {
    assert.deepEqual(failures({ ...windowsRun, reports: [single] }), ['Report "first.html" has its content', 'Report "second.html" has its content']);
  });
  test('a run with no task logs fails', () => {
    assert.equal(failures({ ...windowsRun, logs: [] }).length, 2);
  });
  test('failures are written to the test results', () => {
    assert.match(toJunit('E2E', [{ name: 'a "b"', error: 'x < y' }]), /failures="1"[\s\S]*name="a &quot;b&quot;"><failure message="x &lt; y"/);
  });
});
