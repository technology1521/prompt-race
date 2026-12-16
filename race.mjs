#!/usr/bin/env node
import { readFileSync, writeFileSync, realpathSync, statSync, renameSync, unlinkSync, mkdirSync } from 'node:fs';
import { parseArgs, stripVTControlCharacters } from 'node:util';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSuite, parseRun, evaluate } from './lib/evaluate.mjs';
import { makeReport } from './lib/report.mjs';

const usage = 'Prompt Race  ·  offline LLM regression checks\n\n' +
  '  node race.mjs demo [options]\n' +
  '  node race.mjs SUITE.json BASE.jsonl CANDIDATE.jsonl [MORE.jsonl ...] [options]\n\n' +
  '  --html FILE      Write an interactive, self-contained report\n' +
  '  --json FILE      Write all checks and outputs as JSON (use - for stdout)\n' +
  '  --fail-on MODE   regression (default), any, none (demo default)\n' +
  '  --lang LANG      en (default) or zh for summary and initial HTML view\n' +
  '  --help, -h       Show this help\n\n' +
  'Exit status: 0 clear or informational, 1 gate blocked, 2 invalid input or I/O error.\n' +
  'Reports contain prompts and saved answers. Existing report files are replaced.';

function command(args) {
  const parsed = parseArgs({
    args, allowPositionals: true, tokens: true, options: {
      html: { type: 'string' }, json: { type: 'string' }, lang: { type: 'string' },
      'fail-on': { type: 'string' }, help: { type: 'boolean', short: 'h' }
    }
  });
  const { values, positionals, tokens } = parsed;
  if (values.help) return { help: true };
  const options = tokens.filter(token => token.kind === 'option').map(token => token.name);
  if (new Set(options).size !== options.length) throw Error('Do not repeat an option');
  if (values.html === '-' || values.html === '' || values.json === '') throw Error('Supply an output filename');
  if (values.html && path.extname(values.html).toLowerCase() !== '.html') throw Error('Use an .html filename');
  if (values.json && values.json !== '-' && path.extname(values.json).toLowerCase() !== '.json') {
    throw Error('Use a .json filename or - for stdout');
  }
  const lang = values.lang ?? 'en';
  if (!['en', 'zh'].includes(lang)) throw Error('Choose --lang en or zh');
  const demo = positionals[0] === 'demo';
  if (demo ? positionals.length !== 1 : positionals.length < 3) throw Error(usage);
  const inputs = demo ? ['support.json', 'baseline.jsonl', 'swift.jsonl', 'careful.jsonl']
    .map(file => fileURLToPath(new URL('./examples/' + file, import.meta.url))) : positionals;
  return { ...values, inputs, lang, demo, gate: values['fail-on'] ?? (demo ? 'none' : 'regression') };
}

function key(file) {
  const canonical = path.resolve(realpathSync(path.dirname(file)), path.basename(file));
  return process.platform === 'win32' ? canonical.toLowerCase() : canonical;
}

function identity(file) {
  const stats = statSync(file, { throwIfNoEntry: false, bigint: true });
  if (!stats) return;
  if (!stats.isFile()) throw Error('Expected a regular file at ' + file);
  return String(stats.dev) + '/' + stats.ino;
}

function checkDestinations({ inputs, html, json }) {
  const paths = new Set(inputs.map(key));
  const ids = new Set(inputs.map(identity).filter(Boolean));
  for (const file of [html, json === '-' ? undefined : json].filter(Boolean)) {
    mkdirSync(path.dirname(file), { recursive: true });
    const id = identity(file);
    if (paths.has(key(file)) || (id && ids.has(id))) throw Error('Reports and inputs need distinct paths');
    paths.add(key(file));
    if (id) ids.add(id);
  }
}

function save(file, contents) {
  const temp = path.join(path.dirname(file), '.race-' + randomUUID());
  writeFileSync(temp, contents, { flag: 'wx', mode: 0o600 });
  try {
    renameSync(temp, file);
  } catch (error) {
    unlinkSync(temp);
    throw error;
  }
}

function summary(report, lang) {
  const zh = lang === 'zh';
  const count = report.suite.cases.length;
  const metrics = (value, n, unit) => {
    if (value === null) return '—';
    return (unit === '$' ? '$' + value : value + ' ms') + (n < count ? ' (' + n + '/' + count + ')' : '');
  };
  const lines = ['Prompt Race  /  ' + report.suite.name +
    (report.demo ? (zh ? '  ·  模拟数据' : '  ·  synthetic data') : '')];
  for (const [i, { name, summary: s }] of report.runs.entries()) {
    lines.push('', (i ? '  ' : '• ') + name + '   ' + s.passed + '/' + count + (zh ? ' 通过' : ' passed') +
      '   p95 ' + metrics(s.p95Ms, s.latencyCount, 'ms') +
      (zh ? '   已记录费用 ' : '   recorded cost ') + metrics(s.costUsd, s.costCount, '$'));
    if (!i) continue;
    const comparison = report.comparisons[i - 1];
    const c = comparison.counts;
    lines.push('  ' + (zh ? '回归 ' : 'Regressed ') + c.regression +
      (zh ? '  ·  改善 ' : '  ·  Improved ') + c.improved +
      (zh ? '  ·  缺失 ' : '  ·  Missing ') + c.missing +
      (zh ? '  ·  仍未通过 ' : '  ·  Still failing ') + c.failed);
    comparison.states.forEach((state, j) => {
      const row = report.runs[i].rows[j];
      if (state === 'missing' || !row.pass) {
        lines.push('    ' + (zh ? { missing: '缺失', regression: '回归', failed: '失败', improved: '部分改善' }[state] : state) +
          '  ' + report.suite.cases[j].id);
      }
    });
  }
  const decision = report.gate === 'none' ? (zh ? '仅报告' : 'INFO') :
    report.blocked ? (zh ? '阻止合并' : 'BLOCK') : (zh ? '通过' : 'PASS');
  lines.push('', decision + '  /  --fail-on ' + report.gate);
  return lines.join('\n');
}

function main() {
  const opt = command(process.argv.slice(2));
  if (opt.help) return console.log(usage);
  const [file, ...runs] = opt.inputs;
  const suite = parseSuite(readFileSync(file, 'utf8'));
  const inputs = runs.map(f => parseRun(readFileSync(f, 'utf8'), path.parse(f).name, suite));
  const result = { ...evaluate(suite, inputs, opt.gate), demo: opt.demo };
  checkDestinations(opt);
  if (opt.html) save(opt.html, makeReport(result, opt.lang));
  if (opt.json === '-') console.log(JSON.stringify(result));
  else {
    if (opt.json) save(opt.json, JSON.stringify(result, null, 2) + '\n');
    console.log(summary(result, opt.lang));
  }
  process.exitCode = result.blocked ? 1 : 0;
}

try {
  main();
} catch (error) {
  console.error('Prompt Race · ' + stripVTControlCharacters(error.message));
  process.exitCode = 2;
}
