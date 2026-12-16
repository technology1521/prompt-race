// Enumerate possible return periods with the two real Prompt Race rule sets.
import { readFileSync } from 'node:fs';
import { parseRun, parseSuite, evaluate } from '../../lib/evaluate.mjs';

function refundCase(file) {
  const suite = JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
  suite.cases = suite.cases.filter(item => item.id === 'refund-window');
  return parseSuite(JSON.stringify(suite));
}

function answer(days) {
  const reply = `Returns accepted within ${days} days.`;
  return JSON.stringify({ id: 'refund-window', output: JSON.stringify({ days, reply }) });
}

function accepted(file) {
  const suite = refundCase(file);
  const baseline = parseRun(answer(30), 'baseline', suite);
  const days = [];
  for (let n = 0; n <= 365; n++) {
    const candidate = parseRun(answer(n), 'candidate', suite);
    const report = evaluate(suite, [baseline, candidate]);
    if (report.runs[1].summary.passed === 1) days.push(n);
  }
  return days;
}

console.log(JSON.stringify({
  tested: 366, expected: 30,
  fragment: accepted('weak.json'),
  field: accepted('strong.json')
}, null, 2));
