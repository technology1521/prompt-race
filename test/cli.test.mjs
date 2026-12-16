import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const example = file => path.join(root, 'examples', file);
const suite = example('support.json');
const base = example('baseline.jsonl');
const candidate = example('swift.jsonl');
const run = (...args) => spawnSync(process.execPath, [path.join(root, 'race.mjs'), ...args], { encoding: 'utf8' });

function scratch(t) {
  const folder = path.join(root, 'output');
  mkdirSync(folder, { recursive: true });
  const tmp = mkdtempSync(path.join(folder, 'test-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  return file => path.join(tmp, file);
}

test('real runs default to regression detection and still produce both files', t => {
  const tmp = scratch(t);
  const html = tmp('reports/审阅.html');
  const json = tmp('reports/checks.json');
  const result = run(suite, base, candidate, '--html', html, '--json', json, '--lang', 'zh');
  assert.equal(result.status, 1);
  assert.match(result.stdout, /回归 2/);
  assert.match(readFileSync(html, 'utf8'), /<html lang="zh">/);
  assert.equal(JSON.parse(readFileSync(json, 'utf8')).blocked, true);
});

test('demo runs offline and matches the shipped HTML exactly', t => {
  const tmp = scratch(t);
  const file = tmp('demo.html');
  const result = run('demo', '--html', file);
  assert.equal(result.status, 0);
  assert.equal(readFileSync(file, 'utf8'), readFileSync(path.join(root, 'docs/index.html'), 'utf8').replace(/\r\n/g, '\n'));
  assert.match(result.stdout, /synthetic data/);
});

test('machine output is one JSON document and combines all candidate decisions', t => {
  const tmp = scratch(t);
  const unchanged = tmp('unchanged.jsonl');
  writeFileSync(unchanged, readFileSync(base));
  const result = run(suite, base, unchanged, candidate, '--json', '-');
  assert.equal(result.status, 1);
  const parsed = JSON.parse(result.stdout);
  assert.deepEqual(parsed.comparisons.map(c => c.blocked), [false, true]);
  assert.equal(run(suite, base, unchanged).status, 0);
  assert.equal(run(suite, base, unchanged, '--fail-on', 'any').status, 1);
  assert.equal(run(suite, base, candidate, '--fail-on', 'none').status, 0);
});

test('invalid arguments and malformed input exit 2 and do not echo saved output', t => {
  const tmp = scratch(t);
  const bad = tmp('broken.jsonl');
  writeFileSync(bad, '{"id":"refund-window","output":"never-print-this",}');
  const result = run(suite, base, bad);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /line 1/);
  assert.doesNotMatch(result.stderr, /never-print-this/);
  for (const options of [['--lang', 'fr'], ['--html', 'file.pdf'], ['--fail-on', 'warn'],
    ['--typo'], ['--json', '-', '--json', '-']]) assert.equal(run('demo', ...options).status, 2);
});

test('the suite is protected when a report uses the same path', t => {
  const tmp = scratch(t);
  const tempSuite = tmp('suite.json');
  const original = readFileSync(suite, 'utf8');
  writeFileSync(tempSuite, original);
  const result = run(tempSuite, base, candidate, '--json', tempSuite);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /distinct/);
  assert.equal(readFileSync(tempSuite, 'utf8'), original);
});

test('import converts saved envelopes to canonical rows and refuses to overwrite a file', t => {
  const tmp = scratch(t);
  const imported = tmp('imported.jsonl');
  const args = [example('import.mjs'), example('recordings.jsonl'), imported];
  execFileSync(process.execPath, args);
  const rows = file => readFileSync(file, 'utf8').trim().split(/\r?\n/).map(line => JSON.parse(line));
  assert.deepEqual(rows(imported), rows(candidate));
  assert.equal(spawnSync(process.execPath, args).status, 2);
  assert.equal(run(suite, candidate, imported).status, 0);
});
