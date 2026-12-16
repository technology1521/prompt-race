// Convert two fixed columns from one local Promptfoo JSONL export. Node.js 22+.
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

class InputError extends Error {}
function requireValue(ok, message) {
  if (!ok) throw new InputError(message);
}
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const index = value => Number.isSafeInteger(value) && value >= 0;
const label = value => typeof value === 'string' && !!value.trim() && value.isWellFormed();

// JSON.parse keeps the last duplicate. After it validates the syntax, visit
// whole quoted strings so braces and escaped quotes inside answers are inert.
function parse(text, where) {
  let value;
  try { value = JSON.parse(text); }
  catch { throw new InputError(where + ' has invalid JSON'); }
  const stack = [];
  for (const [token, colon] of text.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|[{}]/g)) {
    if (token === '{') stack.push(new Set());
    else if (token === '}') stack.pop();
    else if (colon) {
      const name = JSON.parse(token.slice(0, -colon.length));
      requireValue(!stack.at(-1).has(name), where + ' has duplicate JSON keys');
      stack.at(-1).add(name);
    }
  }
  return value;
}

export function convert(text, mapText, before, after) {
  requireValue(index(before) && index(after) && before !== after, 'Choose two distinct nonnegative promptIdx values');
  const cases = parse(mapText, 'Mapping');
  requireValue(Array.isArray(cases) && cases.length, 'Supply a nonempty mapping array');
  const ids = new Set(), records = new Map();
  for (const item of cases) {
    requireValue(object(item) && Object.keys(item).length === 2 && index(item.testIdx) && label(item.id) &&
      item.id === item.id.trim() && !/[\u0000-\u001f\u007f]/.test(item.id), 'Invalid testIdx or id in mapping');
    requireValue(!records.has(item.testIdx) && !ids.has(item.id), 'Duplicate testIdx or id in mapping');
    ids.add(item.id);
    records.set(item.testIdx, new Map());
  }

  const columns = new Map(), repeats = new Set();
  let batch;
  for (const [n, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const where = 'Line ' + (n + 1);
    const row = parse(line, where);
    requireValue(object(row) && index(row.testIdx) && index(row.promptIdx), where + ' needs integer testIdx and promptIdx');
    const { testIdx, promptIdx, response, provider, promptId, evaluationId, evalId, repeatGroupId } = row;
    const cells = records.get(testIdx);
    requireValue(cells, where + ' has an unmapped testIdx');
    requireValue(!cells.has(promptIdx), where + ' repeats a testIdx and promptIdx pair');
    requireValue(object(response) && typeof response.output === 'string' && response.output.isWellFormed(),
      where + ' needs text in response.output');
    // An assertion failure can still have a usable answer. A runtime error cannot.
    requireValue([undefined, 0, 1].includes(row.failureReason) && response.error == null &&
      (row.error == null || row.failureReason === 1), where + ' has a result error');
    requireValue((row.repeatIndex === undefined || row.repeatIndex === 0) &&
      !['trial','trialIndex','trialIdx','repeatIdx'].some(key => Object.hasOwn(row, key)),
      where + ' has a repeated or ambiguous trial');
    if (repeatGroupId !== undefined) {
      const group = JSON.stringify([promptIdx, repeatGroupId]);
      requireValue(label(repeatGroupId) && !repeats.has(group), where + ' has an invalid or repeated trial group');
      repeats.add(group);
    }
    const identity = evaluationId ?? evalId;
    requireValue((evaluationId === undefined || label(evaluationId)) && (evalId === undefined || label(evalId)) &&
      (evaluationId === undefined || evalId === undefined || evaluationId === evalId), where + ' has an invalid batch');
    batch ??= identity ?? '';
    requireValue(batch === (identity ?? ''), where + ' has a different or missing batch');
    requireValue((provider === undefined || (object(provider) && label(provider.id) &&
      (provider.label === undefined || label(provider.label)))) && (promptId === undefined || label(promptId)),
      where + ' has invalid provider or prompt identity');
    const signature = JSON.stringify([provider?.id, provider?.label, promptId]);
    requireValue(!columns.has(promptIdx) || columns.get(promptIdx) === signature,
      where + ' changes provider or prompt within a column');
    columns.set(promptIdx, signature);
    cells.set(promptIdx, response.output);
  }
  return [before, after].map(column => cases.map(({ testIdx, id }) => {
    const cells = records.get(testIdx);
    requireValue(cells.has(column), 'Missing selected cell at testIdx ' + testIdx + ', promptIdx ' + column);
    return JSON.stringify({ id, output: cells.get(column) }) + '\n';
  }).join(''));
}

function read(file) {
  requireValue(statSync(file).isFile(), 'Expected a regular file');
  return new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    const [source, mapping, a, b, output] = args;
    requireValue(args.length === 5 && [a, b].every(s => /^(0|[1-9]\d*)$/.test(s)),
      'Usage: node convert.mjs results.jsonl ids.json 0 1 runs');
    const [first, second] = convert(read(source), read(mapping), Number(a), Number(b));
    mkdirSync(output);
    writeFileSync(join(output, 'before.jsonl'), first, { flag: 'wx' });
    writeFileSync(join(output, 'after.jsonl'), second, { flag: 'wx' });
  } catch (error) {
    // Parser and filesystem errors can contain raw text and full paths.
    console.error(error instanceof InputError ? error.message :
      error.code === 'EEXIST' ? 'Choose a new output directory' :
      'Check UTF-8, input files and the new output directory');
    process.exitCode = 2;
  }
}
