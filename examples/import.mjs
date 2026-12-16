// Adapt this mapping to your application's saved response envelope.
// Only the fields returned here are written to the new file.
import { readFileSync, writeFileSync } from 'node:fs';

function convert(row) {
  const id = row?.case_id;
  const output = row?.response?.choices?.[0]?.message?.content;
  const latencyMs = row?.elapsed_ms;
  const costUsd = row?.billed_usd;
  if (typeof id !== 'string' || !id.trim() || typeof output !== 'string') throw Error();
  for (const value of [latencyMs, costUsd]) {
    if (value !== undefined && (!Number.isFinite(value) || value < 0)) throw Error();
  }
  return { id, output, latencyMs, costUsd };
}

try {
  const [, , from, to, ...rest] = process.argv;
  if (!from || !to || rest.length) throw Error('Usage: node examples/import.mjs INPUT.jsonl NEW.jsonl');
  const lines = readFileSync(from, 'utf8').replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  const output = [];
  const seen = new Set();
  for (const [i, line] of lines.entries()) {
    if (!line.trim()) continue;
    try {
      const record = convert(JSON.parse(line));
      if (seen.has(record.id)) throw Error();
      seen.add(record.id);
      output.push(JSON.stringify(record));
    } catch {
      throw Error('Invalid or duplicate record at line ' + (i + 1) + '. Check the mapping in convert().');
    }
  }
  if (!output.length) throw Error('No records in the input');
  writeFileSync(to, output.join('\n') + '\n', { flag: 'wx', mode: 0o600 });
  console.log('Imported ' + output.length + ' records');
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
