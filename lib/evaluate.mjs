// These values come from JSON.parse. Use the same equality in Node and in an offline HTML file.
function sameJson(first, second) {
  const pending = [[first, second]];
  while (pending.length) {
    const [a, b] = pending.pop();
    if (Object.is(a, b)) continue;
    if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length) return false;
    for (const key of keys) {
      if (!Object.hasOwn(b, key)) return false;
      pending.push([a[key], b[key]]);
    }
  }
  return true;
}

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function fields(value, allowed, at) {
  ensure(value && typeof value === 'object' && !Array.isArray(value), at + ' must be an object');
  for (const key of Object.keys(value)) {
    ensure(allowed.includes(key), at + ' contains an unknown field ' + JSON.stringify(key));
  }
}

function label(value, at) {
  ensure(typeof value === 'string' && value.trim() && !/[\u0000-\u001f\u007f]/.test(value),
    at + ' must be non-empty text on one line');
}

function json(text, at) {
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error(at + ' must be valid JSON');
  }
}

function validateRule(rule, at) {
  const kinds = ['contains', 'excludes', 'equals', 'pointer'];
  fields(rule, [...kinds, 'ignoreCase', 'is'], at);
  const ops = kinds.filter(key => Object.hasOwn(rule, key));
  ensure(ops.length === 1, at + ' needs exactly one operation');
  const key = ops[0];
  ensure(typeof rule[key] === 'string', at + '.' + key + ' must be text');
  if (key === 'pointer') {
    ensure(rule.pointer === '' || (rule.pointer.startsWith('/') && !/~(?![01])/.test(rule.pointer)),
      at + ' needs a valid JSON Pointer');
    ensure(Object.hasOwn(rule, 'is'), at + ' needs an expected value in "is"');
    ensure(!Object.hasOwn(rule, 'ignoreCase'), at + ' cannot use ignoreCase');
  } else {
    ensure(!Object.hasOwn(rule, 'is'), at + ' cannot use "is"');
    ensure(key === 'equals' || rule[key].length > 0, at + ' requires a non-empty substring');
    ensure(!Object.hasOwn(rule, 'ignoreCase') || typeof rule.ignoreCase === 'boolean',
      at + '.ignoreCase must be a boolean');
  }
}

export function parseSuite(text) {
  const suite = json(text, 'Suite');
  fields(suite, ['name', 'cases'], 'Suite');
  label(suite.name, 'Suite name');
  ensure(Array.isArray(suite.cases) && suite.cases.length, 'Supply at least one case');
  const seen = new Set();
  suite.cases.forEach((item, i) => {
    const at = 'Case ' + (i + 1);
    fields(item, ['id', 'prompt', 'checks'], at);
    label(item.id, at + '.id');
    ensure(!seen.has(item.id), at + ' has a duplicate id');
    seen.add(item.id);
    ensure(typeof item.prompt === 'string' && item.prompt.trim(), at + ' needs a prompt');
    ensure(Array.isArray(item.checks) && item.checks.length, at + ' needs checks');
    item.checks.forEach((rule, j) => validateRule(rule, at + ', check ' + (j + 1)));
  });
  return suite;
}

export function parseRun(text, name, suite, blind = false) {
  label(name, 'Run name');
  const known = suite && new Set(suite.cases.map(item => item.id));
  const byId = new Map();
  text.split(/\r\n?|\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const at = name + ' line ' + (i + 1);
    const row = json(line, at);
    fields(row, blind ? ['id', 'output', 'latencyMs', 'costUsd', 'prompt'] :
      ['id', 'output', 'latencyMs', 'costUsd'], at);
    if (blind && Object.hasOwn(row, 'prompt')) {
      ensure(typeof row.prompt === 'string' && row.prompt.trim(), at + ' needs a prompt');
    }
    if (known) ensure(known.has(row.id), at + ' has an unknown case id');
    else label(row.id, at + '.id');
    ensure(!byId.has(row.id), at + ' has a duplicate case id');
    ensure(typeof row.output === 'string', at + '.output must be text');
    for (const key of ['latencyMs', 'costUsd']) {
      if (Object.hasOwn(row, key)) {
        ensure(Number.isFinite(row[key]) && row[key] >= 0, at + '.' + key + ' must be a non-negative number');
      }
    }
    byId.set(row.id, row);
  });
  return { name, byId };
}

function lookup(root, pointer) {
  if (pointer === '') return root;
  let current = root;
  for (const token of pointer.slice(1).split('/')) {
    const key = token.replace(/~1/g, '/').replace(/~0/g, '~');
    if (!current || typeof current !== 'object') return undefined;
    if (Array.isArray(current) && !/^(0|[1-9]\d*)$/.test(key)) return undefined;
    if (!Object.hasOwn(current, key)) return undefined;
    current = current[key];
  }
  return current;
}

function checkRow(row, rules) {
  if (!row) return { output: null, pass: false, checks: rules.map(() => ({ pass: false, error: 'missing' })) };
  let root;
  if (rules.some(rule => 'pointer' in rule)) {
    try { root = JSON.parse(row.output); } catch { /* A malformed answer fails its JSON checks. */ }
  }
  const normalized = row.output.normalize('NFC');
  const checks = rules.map(rule => {
    if ('pointer' in rule) {
      if (root === undefined) return { pass: false, error: 'invalidJson' };
      const actual = lookup(root, rule.pointer);
      if (actual === undefined) return { pass: false, error: 'absent' };
      return { pass: sameJson(actual, rule.is), actual };
    }
    const op = ['equals', 'contains', 'excludes'].find(k => k in rule);
    let answer = normalized;
    let expected = rule[op].normalize('NFC');
    if (rule.ignoreCase) {
      answer = answer.toLowerCase();
      expected = expected.toLowerCase();
    }
    const pass = op === 'equals' ? answer === expected :
      op === 'contains' ? answer.includes(expected) : !answer.includes(expected);
    return { pass };
  });
  const { output, costUsd, latencyMs } = row;
  return { output, costUsd, latencyMs, checks, pass: checks.every(check => check.pass) };
}

function summarize(rows) {
  const latency = rows.map(row => row.latencyMs).filter(Number.isFinite).sort((a, b) => a - b);
  const costs = rows.map(row => row.costUsd).filter(Number.isFinite);
  const sum = costs.reduce((acc, value) => acc + value, 0);
  ensure(Number.isFinite(sum), 'Total cost exceeds the supported numeric range');
  return {
    passed: rows.filter(row => row.pass).length,
    missing: rows.filter(row => row.output === null).length,
    p95Ms: latency.length ? latency[Math.ceil(latency.length * 0.95) - 1] : null,
    latencyCount: latency.length,
    costUsd: costs.length ? Number(sum.toPrecision(15)) : null,
    costCount: costs.length
  };
}

function compareCase(base, next) {
  if (base.output === null || next.output === null) return 'missing';
  if (base.checks.some((check, i) => check.pass && !next.checks[i].pass)) return 'regression';
  if (base.checks.some((check, i) => !check.pass && next.checks[i].pass)) return 'improved';
  return next.pass ? 'passed' : 'failed';
}

export function evaluate(suite, inputs, gate = 'regression') {
  ensure(['regression', 'any', 'none'].includes(gate), 'Choose --fail-on regression, any or none');
  ensure(inputs.length >= 2, 'Supply a baseline and at least one candidate');
  ensure(new Set(inputs.map(run => run.name)).size === inputs.length, 'Use a unique filename stem for each run');
  const runs = inputs.map(({ name, byId }) => {
    const rows = suite.cases.map(item => checkRow(byId.get(item.id), item.checks));
    return { name, summary: summarize(rows), rows };
  });
  const [base, ...others] = runs;
  const comparisons = others.map(run => {
    const states = run.rows.map((row, i) => compareCase(base.rows[i], row));
    const counts = { regression: 0, improved: 0, missing: 0, passed: 0, failed: 0 };
    for (const state of states) counts[state]++;
    const blocked = gate !== 'none' && (counts.missing > 0 ||
      (gate === 'regression' ? counts.regression > 0 : run.summary.passed < run.rows.length));
    return { name: run.name, counts, states, blocked };
  });
  return { version: 1, suite, runs, comparisons, gate, blocked: comparisons.some(item => item.blocked) };
}

// With no declared expectations, a change is evidence for review, not a failed check.
export function compareText(before, after) {
  const ids = [...new Set([...before.byId.keys(), ...after.byId.keys()])];
  ensure(ids.length > 0, 'Supply at least one case');
  const cases = ids.map(id => ({ id, prompt: '', checks: [] }));
  const runs = [before, after].map(({ name, byId }) => {
    const rows = ids.map(id => {
      const item = byId.get(id);
      return item ? { output: item.output, latencyMs: item.latencyMs, costUsd: item.costUsd } : { output: null };
    });
    const summary = summarize(rows);
    delete summary.passed;
    summary.present = rows.length - summary.missing;
    return { name, summary, rows };
  });
  const counts = { changed: 0, identical: 0, missing: 0 };
  const states = ids.map((id, index) => {
    const a = runs[0].rows[index].output;
    const b = runs[1].rows[index].output;
    const state = a === null || b === null ? 'missing' : a === b ? 'identical' : 'changed';
    counts[state]++;
    return state;
  });
  return {
    version: 1, mode: 'text', demo: false, gate: 'none', blocked: false,
    suite: { name: 'Output changes', cases }, runs,
    comparisons: [{ name: after.name, counts, states, blocked: false }]
  };
}
