import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseRun } from '../lib/evaluate.mjs';
import { newReview, reviewVote, revealReview, reviewCounts, reviewSummary, saveReview, loadReview } from '../lib/blind.mjs';

const sample = id => readFileSync(new URL('../examples/judge-' + id + '.jsonl', import.meta.url), 'utf8');
const pair = (seed = 138) => newReview(parseRun(sample('a'), 'Alder', null, true),
  parseRun(sample('b'), 'Birch', null, true), null, seed);
function vote(session, result) {
  const row = session.rows[session.index];
  const side = row.left === result ? 'left' : 'right';
  reviewVote(session, ['A', 'B'].includes(result) ? side : result);
}

test('no summary until every vote is in and the reviewer explicitly reveals', async () => {
  const review = pair();
  assert.throws(() => reviewSummary(review), /unfinishedReview/);
  for (const result of ['A', 'B', 'skip', 'tie']) vote(review, result);
  const restored = await loadReview(await saveReview(review));
  assert.throws(() => reviewSummary(restored), /unfinishedReview/);
  revealReview(restored);
  const before = await saveReview(restored);
  const summary = reviewSummary(restored);
  assert.equal(await saveReview(restored), before);
  assert.deepEqual(reviewSummary(await loadReview(before)), summary);
  assert.throws(() => reviewSummary({ ...restored, rows: [] }));
  assert.throws(() => reviewSummary({ ...restored, rows: [{ choice: null }] }));
  assert.throws(() => reviewSummary(restored, '<text>stolen</text>'));
});

test('the four choices from the walkthrough reproduce both README images', () => {
  for (const seed of [13, 543123, 3945815252]) {
    const review = pair(seed);
    const [delivery, refund, , last] = review.rows;
    assert.match(delivery.A, /Friday/);
    assert.match(refund.B, /request a return/);
    assert.equal(last.A, last.B);
    for (const result of ['A', 'B', 'skip', 'tie']) vote(review, result);
    revealReview(review);
    assert.deepEqual(reviewCounts(review), { A: 1, B: 1, tie: 1, skip: 1, pending: 0 });
    for (const lang of ['en', 'zh']) {
      const { svg, markdown } = reviewSummary(review, lang);
      assert.equal(svg, readFileSync(new URL('../docs/summary-' + lang + '.svg', import.meta.url), 'utf8').replaceAll('\r\n', '\n'));
      assert.equal((markdown.match(/1 \/ 4/g) || []).length, 4);
      assert(markdown.includes(lang === 'zh' ? '总题数' : 'Total cases'));
    }
  }
});

test('different names, IDs, input content, seeds, order and notes leave identical bytes for equal counts', async () => {
  const privateReview = (label, seed) => {
    const run = n => parseRun([1, 2, 3, 4].map(i => JSON.stringify({
      id: label + '-id-' + i, output: label + '-answer-' + n + '<metadata>injected</metadata>',
      prompt: label + '-private-prompt'
    })).join('\n'), label + '/model-' + n + '.jsonl', null, true);
    const review = newReview(run('one'), run('two'), null, seed);
    for (const row of review.rows) row.note = label + ' | [note](file:///sensitive) <!-- hidden -->';
    return review;
  };
  const a = privateReview('秘密', 4126302);
  const b = privateReview('private', 4021231);
  for (const result of ['A', 'A', 'B', 'skip']) vote(a, result);
  for (const result of ['skip', 'B', 'A', 'A']) vote(b, result);
  revealReview(a);
  revealReview(b);
  const full = JSON.parse(await saveReview(a));
  assert(full.rows[0].note.includes('秘密'));
  a.totals = { A: 'do not trust supplied totals' };
  for (const lang of ['en', 'zh']) {
    const summary = reviewSummary(a, lang);
    assert.deepEqual(summary, reviewSummary(b, lang));
    const text = summary.svg + summary.markdown;
    assert.doesNotMatch(text, /秘密|private|model-|note|file:|4126302|4021231|sha256|[0-9a-f]{64}|<!--|metadata|<script|href=|data-| id=/i);
    assert.equal(text.includes(full.sha256), false);
    assert.match(summary.markdown, /2 \/ 4/);
    assert.match(summary.markdown, /0 \/ 4/);
    assert(summary.markdown.trim().split('\n').every(line => line.startsWith('|') && line.endsWith('|')));
  }
});

test('all skipped, all tied, a single case and maximum counts keep the full denominator', () => {
  for (const [choice, total] of [['skip', 4], ['tie', 1], ['left', 5000], ['right', 5000], ['tie', 5000], ['skip', 5000]]) {
    const rows = Array.from({ length: total }, () => ({ left: 'A', choice }));
    const session = { revealed: true, rows };
    const { svg, markdown } = reviewSummary(session);
    const key = { left: 'A wins', right: 'B wins', tie: 'Ties', skip: 'Skipped' }[choice];
    assert.ok(markdown.includes('| ' + key + ' | ' + total + ' / ' + total + ' |'));
    assert.equal((markdown.match(new RegExp('\\| 0 / ' + total + ' \\|', 'g')) || []).length, 3);
    assert.ok(svg.includes('>' + total + ' / ' + total + '</text>'));
    assert.doesNotMatch(svg + markdown, /NaN|Infinity|undefined|\/ 0\b|%/);
    assert.throws(() => reviewSummary({ revealed: true, rows: Array(5001).fill(rows[0]) }));
  }
});
