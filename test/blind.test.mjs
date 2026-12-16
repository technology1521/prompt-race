import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseRun, parseSuite } from '../lib/evaluate.mjs';
import { newReview, reviewVote, reviewWinner, reviewCounts, revealReview, saveReview, loadReview } from '../lib/blind.mjs';

const example = id => readFileSync(new URL('../examples/judge-' + id + '.jsonl', import.meta.url), 'utf8');
const run = (items, name = 'run') => parseRun(items.map(item => JSON.stringify(item)).join('\n'), name, null, true);
const sample = (seed = 25136) => newReview(parseRun(example('a'), 'Alder', null, true),
  parseRun(example('b'), 'Birch', null, true), null, seed);

test('the four-case demo joins reordered runs by opaque IDs and balances positions', () => {
  const review = sample();
  assert.equal(review.rows.length, 4);
  const [first, second, third, fourth] = review.rows;
  assert.match(first.A, /Friday/);
  assert.match(first.B, /next week/);
  assert.match(second.A, /guaranteed/);
  assert.match(third.B, /末班/);
  assert.equal(fourth.A, fourth.B);
  assert.equal(review.rows.filter(row => row.left === 'A').length, 2);
  const reverse = id => example(id).trim().split('\n').reverse().join('\n');
  const reordered = newReview(parseRun(reverse('a'), 'Alder', null, true),
    parseRun(reverse('b'), 'Birch', null, true), null, review.seed);
  assert.deepEqual(reordered, review);
  assert.notDeepEqual(sample(83479).rows.map(row => row.left), review.rows.map(row => row.left));
});

test('one case and odd-sized batches keep both runs within one left position', () => {
  for (const n of [1, 3, 9, 4999, 5000]) {
    const a = run(Array.from({ length: n }, (_, i) => ({ id: String(i), output: 'yes' })), 'a');
    const b = { ...a, name: 'b' };
    const review = newReview(a, b);
    const leftCount = review.rows.filter(row => row.left === 'A').length;
    assert.ok(Math.abs(leftCount * 2 - n) <= 1);
  }
});

test('empty answers and Unicode survive a checkpoint with no metric, check or unrelated run data', async () => {
  const literal = '</script> & 🫐\r\n';
  const a = run([{ id: '__proto__', output: '' }, { id: 'é', output: literal, costUsd: 25 }], 'Alpha');
  const b = run([{ id: 'é', output: 'e\u0301', latencyMs: 45 }, { id: '__proto__', output: '✨' }], 'Beta');
  const suite = parseSuite(JSON.stringify({ name: 'Review', cases: [
    { id: 'é', prompt: '说明', checks: [{ contains: 'secret-check' }] },
    { id: '__proto__', prompt: 'Reply', checks: [{ equals: '' }] }
  ] }));
  const session = newReview(a, b, suite);
  session.rows[0].note = '空白 1\n✓';
  reviewVote(session, 'skip');
  const file = await saveReview(session);
  assert.doesNotMatch(file, /secret-check|latencyMs|costUsd|"winner"|"totals"/);
  const restored = await loadReview('\uFEFF' + file);
  assert.deepEqual(restored, session);
  assert.equal(restored.rows[0].A, '');
  assert.equal(restored.rows[1].A, literal);
  assert.equal(restored.rows[1].prompt, '说明');
  assert.equal(restored.index, 1);
  assert.deepEqual(reviewCounts(restored), { A: 0, B: 0, tie: 0, skip: 1, pending: 1 });
});

test('blind mode requires matching IDs, unique records and agreeing prompts', () => {
  const row = { id: 'é', prompt: 'Same prompt', output: 'ok' };
  const a = run([row], 'a');
  const b = run([{ id: 'é', output: 'also ok' }], 'b');
  assert.equal(newReview(a, b).rows[0].prompt, row.prompt);
  assert.throws(() => run([row, row]), /duplicate/);
  assert.throws(() => run([{ ...row, prompt: '' }]), /prompt/);
  assert.throws(() => parseRun(JSON.stringify(row), 'a'), /unknown field/);
  assert.throws(() => newReview(a, run([])), /unpairedReview/);
  assert.throws(() => newReview(a, run([{ ...row, id: 'e\u0301' }])), /unpairedReview/);
  assert.throws(() => newReview(a, b, { cases: [row, { ...row, id: 'extra' }] }), /unpairedReview/);
  assert.throws(() => newReview(a, run([{ ...row, prompt: 'Other' }])), /differentPrompt/);
  assert.throws(() => newReview(a, b, { cases: [{ ...row, prompt: 'Other' }] }), /differentPrompt/);
});

test('votes can be revised up to reveal, which locks decisions and records winners by run', async () => {
  const session = sample();
  assert.throws(() => revealReview(session), /unfinishedReview/);
  assert.throws(() => reviewVote(session, 'A'), /badReview/);
  const [first, second] = session.rows;
  reviewVote(session, 'left');
  assert.equal(reviewWinner(first), first.left);
  reviewVote(session, 'right');
  assert.notEqual(reviewWinner(second), second.left);
  reviewVote(session, 'tie');
  session.index = 0;
  reviewVote(session, 'right');
  assert.equal(session.index, 3);
  assert.equal(reviewCounts(session).pending, 1);
  reviewVote(session, 'skip');
  revealReview(session);
  assert.throws(() => reviewVote(session, 'left'), /badReview/);
  const file = await saveReview(session);
  const result = JSON.parse(file);
  const winners = [first, second].map(row => row.left === 'A' ? 'B' : 'A');
  const aWins = winners.filter(key => key === 'A').length;
  assert.deepEqual(result.rows.map(row => row.winner), [...winners, 'tie', 'skip']);
  assert.deepEqual(result.totals, { A: aWins, B: 2 - aWins, tie: 1, skip: 1, pending: 0 });
  assert.deepEqual(await loadReview(file), session);
  assert.equal(await saveReview(await loadReview(file)), file);
});

test('restoration detects a modified answer and rejects inconsistent layouts, IDs and totals', async () => {
  const session = sample();
  for (const choice of ['left', 'right', 'tie', 'skip']) reviewVote(session, choice);
  revealReview(session);
  const file = await saveReview(session);
  await assert.rejects(loadReview(file.replace('Friday', 'Monday')), /badReview/);
  await assert.rejects(loadReview('{}'), /badReview/);
  for (const mutate of [
    s => { s.rows[0].left = s.rows[0].left === 'A' ? 'B' : 'A'; },
    s => { s.rows[1].id = s.rows[0].id; },
    s => { s.rows[1].choice = null; },
    s => { s.rows[0].winner = 'skip'; },
    s => { s.rows[0].note = 'x'.repeat(1001); },
    s => { s.totals.A++; },
    s => { s.index = s.rows.length; },
    s => { s.seed = 0; }
  ]) {
    const { sha256, ...data } = JSON.parse(file);
    mutate(data);
    const hash = createHash('sha256').update(JSON.stringify(data)).digest('hex');
    assert.notEqual(hash, sha256);
    await assert.rejects(loadReview(JSON.stringify({ ...data, sha256: hash })), /badReview/);
  }
});
