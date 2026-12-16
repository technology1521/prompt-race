import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../examples/check-the-checks/', import.meta.url));

function compare(suite, candidate, ...flags) {
  const run = spawnSync(process.execPath, [
    '../../race.mjs', suite + '.json', 'baseline.jsonl', candidate + '.jsonl', '--json', '-', ...flags
  ], { cwd, encoding: 'utf8' });
  assert.ifError(run.error);
  assert.equal(run.stderr, '');
  const report = JSON.parse(run.stdout);
  assert.equal(report.gate, flags[1] ?? 'regression');
  assert.equal(report.runs[0].summary.passed, 3);
  return {
    exit: run.status,
    passed: report.runs[1].summary.passed,
    regressions: report.suite.cases.filter((_, i) => report.comparisons[0].states[i] === 'regression').map(c => c.id)
  };
}

test('three wrong answers pass weak checks even with --fail-on any', () => {
  const clear = { exit: 0, passed: 3, regressions: [] };
  assert.deepEqual(compare('weak', 'wrong'), clear);
  assert.deepEqual(compare('weak', 'wrong', '--fail-on', 'any'), clear);
  assert.deepEqual(compare('strong', 'wrong'), {
    exit: 1, passed: 0, regressions: ['refund-window', 'queue-status', 'line-items']
  });
});

test('the same facts survive a wording change that triggers a literal exclusion', () => {
  assert.deepEqual(compare('weak', 'correct'), { exit: 1, passed: 2, regressions: ['queue-status'] });
  assert.deepEqual(compare('strong', 'correct'), { exit: 0, passed: 3, regressions: [] });
});
