#!/usr/bin/env node
import { createRequire } from 'node:module';
import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const usage = 'node convert.mjs BATCH NEW_DIR [--plain-sse-before] [--plain-sse-after]';
const sides = ['before', 'after'];
class InputError extends Error {}

function options() {
  let args;
  try {
    args = parseArgs({ allowPositionals: true, tokens: true, options: {
      'plain-sse-before': { type: 'boolean' }, 'plain-sse-after': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' }
    } });
  } catch { throw new InputError(usage); }
  const { values, positionals, tokens } = args;
  if (values.help) return;
  const flags = tokens.filter(t => t.kind === 'option').map(t => t.name);
  if (new Set(flags).size !== flags.length || positionals.length !== 2 ||
      positionals.some(p => !p || /^(?:[\\/]{2}|[a-z][a-z0-9+.-]+:)/i.test(p))) {
    throw new InputError('Use two local paths. ' + usage);
  }
  return { batch: positionals[0], out: positionals[1], values };
}

function loadTape() {
  try {
    const tape = createRequire(import.meta.url)('../../../stream-tape/tape.js');
    if (typeof tape.parse === 'function' && Number.isSafeInteger(tape.MAX_BYTES)) return tape;
  } catch {}
  throw new InputError('Place a trusted Stream Tape checkout named stream-tape beside prompt-race.');
}

function captures(batch, side) {
  const dir = join(batch, side);
  if (!lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
    throw new InputError('Expected a regular ' + side + ' directory.');
  }
  const files = new Map();
  for (const file of readdirSync(dir, { withFileTypes: true })) {
    const match = /^([a-z0-9][a-z0-9_-]*)\.(sse|jsonl)$/.exec(file.name);
    if (!file.isFile() || !match) {
      throw new InputError(side + ' accepts only regular files named id.sse or id.jsonl.');
    }
    const [, id, format] = match;
    if (files.has(id)) throw new InputError(side + ' has two files for ' + id + '.');
    files.set(id, { path: join(dir, file.name), format });
  }
  return files;
}

// Scoring needs one identified reply, even when a captured stream can be replayed.
function oneReply(capture, label) {
  const { events, issues, segments, status } = capture;
  function reject(index, message) {
    throw new InputError(label + ' event ' + (index + 1) + ' needs ' + message + '.');
  }
  if (status !== 'complete' || issues.length || segments.length !== 1 || !segments[0].text.trim()) {
    reject(issues[0]?.index ?? events.length - 1, 'one complete, nonblank reply');
  }
  if (capture.plainSSE) {
    const lines = events[0].raw.split('\n');
    if (lines.shift() !== 'event: answer' || !lines.every(line => line.startsWith('data:'))) {
      reject(0, 'one event: answer block with literal data: lines');
    }
    if (events.length !== 2 || events[1].raw !== 'data: [DONE]') reject(1, 'data: [DONE]');
  } else {
    let reply;
    for (const [i, event] of events.entries()) {
      let row;
      try { row = JSON.parse(event.raw); } catch { reject(i, 'a JSON object'); }
      // Only flat records are allowed. Match whole strings so escaped keys
      // cannot hide an earlier role or reply id from JSON.parse.
      const names = new Set();
      for (const token of event.raw.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?/g)) {
        if (!token[1]) continue;
        const key = JSON.parse(token[0].slice(0, -token[1].length));
        if (names.has(key)) reject(i, 'unique JSON keys');
        names.add(key);
      }
      if (Object.hasOwn(row ?? {}, 't_ms') && (!Number.isSafeInteger(row.t_ms) || row.t_ms < 0)) {
        reject(i, 'a nonnegative integer t_ms');
      }
      if (typeof row?.id !== 'string' || !row.id.trim() || (i && reply !== row.id)) {
        reject(i, 'one consistent reply id');
      }
      reply = row.id;
      const last = i === events.length - 1;
      const fields = last ? ['id', 'done', 't_ms'] : ['id', 'role', 'delta', 't_ms'];
      if (Object.keys(row).some(key => !fields.includes(key)) ||
          (last ? row.done !== true : row.role !== 'assistant' || typeof row.delta !== 'string')) {
        reject(i, last ? 'a text-free done marker' : 'an assistant text delta');
      }
    }
  }
  if (!segments[0].text.isWellFormed()) throw new InputError(label + ' contains incomplete Unicode text.');
  return segments[0].text;
}

function convert(tape, file, label, plainSSE) {
  const stat = lstatSync(file.path);
  if (!stat.isFile() || stat.size > tape.MAX_BYTES) {
    throw new InputError(label + ' needs a regular file of at most 2 MiB.');
  }
  const bytes = readFileSync(file.path);
  let capture;
  try {
    const input = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    capture = tape.parse(input, { plainSSE });
  } catch {
    throw new InputError(label + ' could not be parsed. Check UTF-8, event limits and SSE mode.');
  }
  if (capture.format !== file.format || capture.plainSSE !== plainSSE) {
    throw new InputError(label + ' format or mode mismatch. Check the extension and Stream Tape version.');
  }
  if ((file.format === 'sse') !== plainSSE) {
    throw new InputError(label + ' needs JSONL deltas or an explicit plain SSE flag for this side.');
  }
  return oneReply(capture, label);
}

function main() {
  const opts = options();
  if (!opts) return console.log(usage);
  const { batch, out, values } = opts;
  const tape = loadTape();
  if (!lstatSync(batch, { throwIfNoEntry: false })?.isDirectory()) {
    throw new InputError('Supply one local batch directory with before and after.');
  }
  const [before, after] = sides.map(side => captures(batch, side));
  const ids = [...before.keys()].sort();
  if (!ids.length || ids.length !== after.size || ids.some(id => !after.has(id))) {
    throw new InputError('before and after must contain the same nonempty set of case IDs.');
  }
  const runs = [before, after].map((files, i) => ids.map(id => {
    const side = sides[i];
    const output = convert(tape, files.get(id), side + '/' + id, Boolean(values['plain-sse-' + side]));
    return JSON.stringify({ id, output }) + '\n';
  }).join(''));

  // Finish validating both runs before creating anything. Never reuse an old run.
  try { mkdirSync(out, { mode: 0o700 }); }
  catch { throw new InputError('Choose a new directory inside an existing writable folder.'); }
  for (const [i, side] of sides.entries()) {
    writeFileSync(join(out, side + '.jsonl'), runs[i], { flag: 'wx', mode: 0o600 });
  }
  console.log('Wrote before.jsonl and after.jsonl for ' + ids.length + ' paired cases.');
}

try { main(); }
catch (error) {
  console.error(error instanceof InputError ? error.message : 'File operation failed. Discard any partial output.');
  process.exitCode = 2;
}
