import assert from 'node:assert/strict';
import { showsTabRow } from '../src/tabRow.ts';

// The task names each report {tab}~{job}~{stage}~{attempt}~{file}.
const report = (tab, file = 'index.html') => `${tab}~build~__default~1~${file}`;

test('shows the tab row for one report with its own tab name', () => {
  assert.equal(showsTabRow([report('Playwright Report')]), true);
});

test.each(['HTML-Report', 'Html-Report'])('hides the tab row for one report with the default name %s', name => {
  assert.equal(showsTabRow([report(name)]), false);
});

test('hides the tab row for one report named after its file', () => {
  assert.equal(showsTabRow([report('index.html')]), false);
});

test('hides the tab row for one report published before v1.3.0', () => {
  assert.equal(showsTabRow(['Unit Tests.build.build.1']), false);
});

test('shows the tab row for several reports', () => {
  assert.equal(showsTabRow([report('HTML-Report'), report('index.html')]), true);
});
