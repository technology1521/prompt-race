import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { convert } from './convert.mjs';

const file = name => fileURLToPath(new URL(name, import.meta.url));
const source = readFileSync(file('results.jsonl'), 'utf8');
const mapping = readFileSync(file('ids.json'), 'utf8');
const rows = source.trim().split('\n').map(line => JSON.parse(line));
const lines = records => records.map(record => JSON.stringify(record)).join('\n');
const run = (records, a = 0, b = 1) => convert(lines(records), mapping, a, b);

test('shuffled columns align by mapping and preserve only id and output', () => {
  const decorated = rows.map(row => ({ ...row, id: 'internal', metadata: { note: 'omit' },
    prompt: { raw: 'omit' }, latencyMs: 500, gradingResult: null, evaluationId: 'batch-7' }));
  const result = run(decorated);
  assert.deepEqual(run([...rows].reverse(), 1, 0), [...result].reverse());
  for (const column of [0, 1]) {
    const actual = result[column].trim().split('\n').map(line => JSON.parse(line));
    const expected = JSON.parse(mapping).map(({ testIdx, id }) => ({
      id, output: rows.find(r => r.testIdx === testIdx && r.promptIdx === column).response.output
    }));
    assert.deepEqual(actual, expected);
  }
});

test('choose non-adjacent columns and keep exact response text, even after an assertion failure', () => {
  const output = ' \t猫\n{"same":"}:","same":2}\r\n ';
  const extra = rows.filter(r => !r.promptIdx).map((r, i) => ({
    ...r, promptIdx: 7, success: false, failureReason: 1, error: 'assertion failed',
    response: { output: i ? output : '' }
  }));
  const [first] = run([...rows, ...extra], 7, 0);
  assert.deepEqual(first.trim().split('\n').map(line => JSON.parse(line).output), [output, '', output]);
});

test('reject missing, duplicate, unmapped or ambiguous cells', () => {
  assert.throws(() => run(rows, 0, 0), /distinct/);
  assert.throws(() => run(rows.slice(1)), /Missing/);
  assert.throws(() => run([...rows, rows[0]]), /repeats/);
  for (const [patch, expected] of [
    [{ testIdx: 55 }, /unmapped/], [{ promptIdx: '0' }, /integer/], [{ testIdx: -1 }, /integer/],
    [{ response: null }, /text/], [{ response: { output: 0 } }, /text/],
    [{ response: { output: { text: 'x' } } }, /text/], [{ failureReason: 2 }, /error/],
    [{ response: { output: '', error: 'failed' } }, /error/], [{ error: 'failed' }, /error/],
    [{ provider: { id: 'other' } }, /provider/], [{ provider: undefined }, /provider/],
    [{ promptId: 'other' }, /prompt/], [{ evaluationId: 'other' }, /batch/],
    [{ trialIndex: 0 }, /trial/], [{ repeatIndex: 1 }, /trial/]
  ]) assert.throws(() => run([{ ...rows[0], ...patch }, ...rows.slice(1)]), expected);
  assert.throws(() => run(rows.map(r => ({ ...r, repeatGroupId: 'one' }))), /group/);
});

test('reject duplicate keys, including escaped spellings, and broken mappings', () => {
  assert.throws(() => convert(source.replace('"testIdx"', '"test\\u0049dx":1,"testIdx"'), mapping, 0, 1), /duplicate JSON/);
  assert.throws(() => convert(source.replace('"output"', '"output":1,"output"'), mapping, 0, 1), /duplicate JSON/);
  assert.throws(() => convert(source, mapping.replace('"id"', '"id":"x","id"'), 0, 1), /duplicate JSON/);
  assert.throws(() => convert(source, mapping.replace('line-items', 'refund-window'), 0, 1), /Duplicate/);
  assert.throws(() => convert(source, mapping.replace(': 2', ': 1'), 0, 1), /Duplicate/);
  assert.throws(() => convert(source, mapping.replace('line-items', ' '), 0, 1), /Invalid/);
  assert.throws(() => convert(source + '\n{', mapping, 0, 1), /invalid JSON/);
});

test('CLI checks before writing, never overwrites, and keeps raw data and paths out of diagnostics', t => {
  const temp = mkdtempSync(join(tmpdir(), 'prompt-race-column-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const input = join(temp, 'fixture-name.jsonl'), out = join(temp, 'pair');
  const cli = () => spawnSync(process.execPath, [file('convert.mjs'), input, file('ids.json'), '0', '1', out],
    { encoding: 'utf8', windowsHide: true });
  for (const invalid of ['{"private-marker"', Buffer.from([255]), source.trim().split('\n').slice(1).join('\n')]) {
    writeFileSync(input, invalid);
    const p = cli();
    assert.equal(p.status, 2);
    assert.equal(p.stdout, '');
    assert(!p.stderr.includes(temp));
    assert.doesNotMatch(p.stderr, /private-marker|fixture-name/);
    assert(!existsSync(out));
  }
  writeFileSync(input, '\uFEFF' + source.replace(/\r?\n/g, '\r\n'));
  assert.equal(cli().status, 0);
  const [left, right] = run(rows);
  assert.equal(readFileSync(join(out, 'before.jsonl'), 'utf8'), left);
  assert.equal(readFileSync(join(out, 'after.jsonl'), 'utf8'), right);
  writeFileSync(join(out, 'before.jsonl'), 'untouched');
  assert.equal(cli().status, 2);
  assert.equal(readFileSync(join(out, 'before.jsonl'), 'utf8'), 'untouched');
});

test('the real CLI blocks a regression on a tied score and both reports agree', t => {
  const temp = mkdtempSync(join(tmpdir(), 'prompt-race-recheck-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const out = join(temp, 'runs');
  const execute = (...args) => {
    const p = spawnSync(process.execPath, args, { encoding: 'utf8', windowsHide: true });
    assert.ifError(p.error);
    assert.equal(p.stderr, '');
    return p;
  };
  assert.equal(execute(file('convert.mjs'), file('results.jsonl'), file('ids.json'), '0', '1', out).status, 0);
  const html = join(out, 'report.html');
  const report = execute(file('../../race.mjs'), file('../check-the-checks/strong.json'),
    join(out, 'before.jsonl'), join(out, 'after.jsonl'), '--html', html, '--json', '-');
  assert.equal(report.status, 1);
  const data = JSON.parse(report.stdout);
  assert.equal(data.blocked, true);
  assert.deepEqual(data.runs.map(x => x.summary.passed), [2, 2]);
  assert.deepEqual(data.suite.cases.map((item, i) => [item.id, data.comparisons[0].states[i]]), [
    ['refund-window', 'regression'], ['queue-status', 'passed'], ['line-items', 'improved']
  ]);
  const embedded = readFileSync(html, 'utf8').match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/);
  assert.ok(embedded);
  assert.deepEqual(JSON.parse(embedded[1]), data);
});
