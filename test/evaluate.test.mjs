import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSuite, parseRun, evaluate, compareText } from '../lib/evaluate.mjs';
import { makeReport } from '../lib/report.mjs';

const one = checks => parseSuite(JSON.stringify({ name: 'Review', cases: [{ id: 'a', prompt: 'Answer', checks }] }));
const run = (suite, name, output) => parseRun(
  output === undefined ? '' : JSON.stringify({ id: 'a', output }), name, suite);
function compare(checks, before, after, gate) {
  const suite = one(checks);
  return evaluate(suite, [run(suite, 'before', before), run(suite, 'after', after)], gate);
}
const sample = name => readFileSync(new URL('../examples/' + name, import.meta.url), 'utf8');
const fixture = parseSuite(sample('support.json'));

test('text-only review joins both directions by id and never assigns pass or fail', () => {
  const left = parseRun('{"id":"甲","output":"Café","costUsd":0}\n{"id":"乙","output":""}\n{"id":"丙","output":"?","latencyMs":0}', 'A');
  const right = parseRun('{"id":"乙","output":""}\n{"id":"甲","output":"Cafe\\u0301"}\n{"id":"丁","output":"?"}', 'B');
  const result = compareText(left, right);
  assert.deepEqual(result.suite.cases.map(c => c.id), ['甲', '乙', '丙', '丁']);
  assert.deepEqual(result.comparisons[0].states, ['changed', 'identical', 'missing', 'missing']);
  assert.deepEqual(result.runs[0].summary, { present: 3, missing: 1, costUsd: 0, costCount: 1, p95Ms: 0, latencyCount: 1 });
  assert.equal(result.runs[1].summary.costUsd, null);
  assert.equal(result.runs[0].rows[3].output, null);
  assert.equal('pass' in result.runs[0].rows[0], false);
  assert.equal(result.blocked, false);
});

test('suite-free JSONL still validates ids, output and duplicate records', () => {
  for (const id of [undefined, null, '', '   ', 1, 'x\ny']) {
    assert.throws(() => parseRun(JSON.stringify({ id, output: 'ok' }), 'A'), /line 1/);
  }
  const row = '{"id":"x","output":"?"}';
  assert.throws(() => parseRun(row + '\n\n' + row, 'B'), /line 3.*duplicate/);
  assert.throws(() => parseRun('{"id":"x","output":false}', 'A'), /output/);
});

test('the shared JSON comparator preserves object, array, key and number semantics', () => {
  const rules = [{ pointer: '', is: { a: [0, { x: null }], b: [] } }];
  const good = '{"b":[],"a":[0,{"x":null}]}';
  for (const bad of ['{"b":{},"a":[0,{"x":null}]}', '{"a":[-0,{"x":null}],"b":[]}', '{"a":[0,{"y":null}],"b":[]}']) {
    assert.equal(compare(rules, good, bad).blocked, true);
  }
});

test('a flat aggregate score can conceal two regressions and two fixes', () => {
  const input = ['baseline', 'swift', 'careful'].map(name => parseRun(sample(name + '.jsonl'), name, fixture));
  const result = evaluate(fixture, input);
  assert.equal(result.blocked, true);
  assert.deepEqual(result.runs.map(r => r.summary.passed), [6, 6, 7]);
  assert.deepEqual(result.comparisons[0].counts, { regression: 2, improved: 2, missing: 0, passed: 4, failed: 0 });
  assert.deepEqual(result.runs[2].summary, {
    passed: 7, missing: 1, p95Ms: 1424, latencyCount: 6, costUsd: null, costCount: 0
  });
});

test('any lost check wins over simultaneous gains within a failing case', () => {
  const result = compare([{ contains: 'red' }, { contains: 'blue' }], 'red', 'blue');
  assert.equal(result.comparisons[0].states[0], 'regression');
  assert.deepEqual(result.runs.map(r => r.summary.passed), [0, 0]);
  assert.ok(result.blocked);
});

test('a partial improvement still fails the strict gate', () => {
  const rules = [{ contains: 'red' }, { contains: 'blue' }];
  assert.equal(compare(rules, 'gray', 'red').blocked, false);
  const strict = compare(rules, 'gray', 'red', 'any');
  assert.equal(strict.comparisons[0].states[0], 'improved');
  assert.equal(strict.blocked, true);
  assert.equal(compare(rules, 'gray', 'green').comparisons[0].states[0], 'failed');
  assert.equal(compare(rules, 'gray', 'red blue', 'any').blocked, false);
});

test('a missing baseline or candidate blocks both gates, while empty output is present', () => {
  for (const [left, right] of [[undefined, 'ok'], ['ok', undefined], [undefined, undefined]]) {
    for (const gate of ['any', 'regression', 'none']) {
      const result = compare([{ contains: 'ok' }], left, right, gate);
      assert.equal(result.comparisons[0].states[0], 'missing');
      assert.equal(result.blocked, gate !== 'none');
    }
  }
  assert.equal(compare([{ equals: '' }], '', '', 'any').blocked, false);
});

test('text checks preserve whitespace and normalize Unicode for Chinese, accents and emoji', () => {
  const rules = [{ contains: '咖啡' }, { contains: 'CAFÉ', ignoreCase: true },
    { excludes: 'FREE', ignoreCase: true }, { equals: '咖啡 Café ☕' }];
  const good = '咖啡 Cafe\u0301 ☕';
  const result = compare(rules, good, good + ' Free');
  assert.equal(result.runs[0].rows[0].pass, true);
  assert.deepEqual(result.runs[1].rows[0].checks.map(c => c.pass), [true, true, false, false]);
  assert.ok(compare([{ equals: 'ok' }], 'ok', 'ok ').blocked);
});

test('JSON Pointer compares typed nested values and handles escapes, root and empty keys', () => {
  const data = { 'a/b': [{ '~1': 9 }], '': null, 书: { b: false, a: 1 } };
  const rules = [{ pointer: '/a~1b/0/~01', is: 9 }, { pointer: '/', is: null },
    { pointer: '/书', is: { a: 1, b: false } }, { pointer: '', is: data }];
  const result = compare(rules, JSON.stringify(data), JSON.stringify({ ...data, 'a/b': [{ '~1': '9' }] }));
  assert.equal(result.runs[0].rows[0].pass, true);
  assert.equal(result.runs[1].rows[0].checks[0].actual, '9');
  assert.equal(result.blocked, true);
  assert.equal(compare([{ pointer: '', is: null }], 'null', 'null').blocked, false);
});

test('JSON Pointer rejects array properties, padded indexes and inherited keys', () => {
  const rules = ['/length', '/00', '/constructor', '/map'].map(pointer => ({ pointer, is: null }));
  const result = compare(rules, '[null]', '[null]');
  assert.ok(result.runs[0].rows[0].checks.every(c => c.error === 'absent'));
  assert.equal(compare([{ pointer: '/__proto__', is: 1 }], '{}', '{"__proto__":1}').runs[1].rows[0].pass, true);
});

test('invalid JSON in an answer fails a check without aborting the run', () => {
  const result = compare([{ pointer: '/level', is: 1 }, { contains: 'level' }],
    '{"level":1}', 'level: 1');
  assert.deepEqual(result.runs[1].rows[0].checks, [{ pass: false, error: 'invalidJson' }, { pass: true }]);
});

test('p95 uses nearest rank and a recorded zero counts towards coverage', () => {
  const cases = Array.from({ length: 21 }, (_, i) => ({ id: String(i), prompt: '?', checks: [{ equals: 'a' }] }));
  const suite = parseSuite(JSON.stringify({ name: 'Quantile', cases }));
  const content = cases.map(({ id }, i) => JSON.stringify({ id, output: 'a',
    latencyMs: i === 20 ? undefined : i, costUsd: [0, 0.1, 0.2][i] })).reverse().join('\r\n');
  const result = evaluate(suite, ['a', 'b'].map(name => parseRun('\uFEFF' + content + '\r\n', name, suite)));
  assert.deepEqual(result.runs[0].summary, {
    passed: 21, missing: 0, p95Ms: 18, latencyCount: 20, costUsd: 0.3, costCount: 3
  });
});

test('run validation catches malformed records, duplicate ids, stale rows and missing outputs', () => {
  const row = { id: 'a', output: 'hi' };
  const parse = text => parseRun(text, 'input', one([{ equals: 'hi' }]));
  assert.throws(() => parse('\n\n{'), /line 3/);
  assert.throws(() => parse(JSON.stringify(row) + '\n' + JSON.stringify(row)), /duplicate/);
  for (const wrong of [{ id: 'z' }, { output: null }, { latencyMs: -1 }, { costUsd: null },
    { costUSD: 2 }, { latencyMs: '900' }, { output: undefined }]) {
    assert.throws(() => parse(JSON.stringify({ ...row, ...wrong })), /line 1/);
  }
});

test('ambiguous rules, misspellings and duplicate identifiers fail early', () => {
  for (const wrong of [{ contains: '' }, { excludes: 1 }, { equals: 'a', contains: 'b' },
    { contains: 'a', ignorecase: true }, { pointer: '/a' }, { pointer: '/~9', is: 2 },
    { pointer: 'a', is: 3 }, { pointer: '/', is: false, ignoreCase: true }, { equals: 'a', is: 1 }]) {
    assert.throws(() => one([wrong]));
  }
  assert.throws(() => one([]));
  const suite = one([{ contains: 'a' }]);
  const duplicate = run(suite, 'x', 'a');
  assert.throws(() => evaluate(suite, [duplicate, duplicate]), /unique/);
  assert.throws(() => parseSuite(JSON.stringify({ ...suite, cases: [...suite.cases, ...suite.cases] })), /duplicate/);
});

test('HTML embeds prompts and answers losslessly, including literal closing tags and template text', () => {
  const literal = '</script><span>こんにちは $& {{css}} & 🌊</span>';
  const report = compare([{ equals: literal }], literal, literal);
  const html = makeReport(report, 'zh');
  assert.match(html, /<html lang="zh">/);
  assert.equal(html.includes(literal), false);
  const payload = html.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/)[1];
  assert.equal(JSON.parse(payload).runs[0].rows[0].output, literal);
});
