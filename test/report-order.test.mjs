import assert from 'node:assert/strict';
import { sortInRunOrder } from '../src/reportOrder.ts';
import builds from './fixtures/report-order.json';

// Cut down from public builds in https://dev.azure.com/aaronward/nextjs-boilerplate
const loader = ({ timelines }) => async id => ({ records: timelines[id] });
const tabs = attachments => attachments.map(a => a.name.split(/[~.]/)[0]);

test('sorts reports by the step that published them', async () => {
  const sorted = await sortInRunOrder(builds[2314].attachments, loader(builds[2314]));
  assert.deepEqual(tabs(sorted), ['Unit Tests', 'Integration Tests', 'Build Analysis - nodejs', 'Build Analysis - edge', 'Build Analysis - client']);
});

test('puts a retried stage after earlier stages, oldest attempt first', async () => {
  const sorted = await sortInRunOrder(builds[2282].attachments, loader(builds[2282]));
  assert.deepEqual(sorted.map(a => a.name), [
    'Unit Tests.build.build.1',
    'Integration Tests.build.build.1',
    'Build Analysis - nodejs.build.build.1',
    'Build Analysis - edge.build.build.1',
    'Build Analysis - client.build.build.1',
    'E2E East-production.e2e-east.dev.1',
    'E2E East-production.e2e-east.dev.2'
  ]);
});

test('sorts jobs in order, and files from one step by name', async () => {
  const sorted = await sortInRunOrder(builds[2315].attachments, loader(builds[2315]));
  assert.deepEqual(tabs(sorted), ['Single ubuntu-latest', 'first', 'second', 'Single windows-latest']);
});

test('sorts numbers in file names by value', async () => {
  const [report] = builds[2315].attachments;
  const files = ['page10.html', 'page2.html', 'page1.html'].map(name => ({ ...report, name }));
  assert.deepEqual(tabs(await sortInRunOrder(files, loader(builds[2315]))), ['page1', 'page2', 'page10']);
});

test('puts reports with an unknown step last, in their original order', async () => {
  const unknown = ['z', 'a'].map(name => ({ name, _links: { self: { href: 'https://example.test/other' } } }));
  const sorted = await sortInRunOrder([...unknown, ...builds[2314].attachments], loader(builds[2314]));
  assert.deepEqual(tabs(sorted).slice(-2), ['z', 'a']);
  assert.equal(sorted.length, 7);
});

test('keeps every report in its original order when a timeline cannot be loaded', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  onTestFinished(() => warn.mockRestore());
  const { attachments } = builds[2314];
  assert.deepEqual(await sortInRunOrder(attachments, async () => { throw new Error('HTTP 403'); }), attachments);
  assert.deepEqual(await sortInRunOrder(attachments, async () => null), attachments);
  assert.equal(warn.mock.calls.length, 2);
});
