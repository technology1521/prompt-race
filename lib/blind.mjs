// Shared by the browser report and the Node tests. IDs are opaque strings.
const reviewFormat = 'prompt-race/blind-v1';
const reviewChoices = ['left', 'right', 'tie', 'skip'];

function checkReview(condition, problem = 'badReview') {
  if (!condition) throw new Error(problem);
}

// Shuffle a balanced set of sides over sorted IDs. Only this session's seed
// controls assignment. Revisiting, translating or reordering JSONL cannot flip it.
function sides(count, seed) {
  let x = seed;
  function random() {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  }
  const first = random() < 0.5 ? 0 : 1;
  const order = Array.from({ length: count }, (_, i) => (i + first) % 2 ? 'A' : 'B');
  for (let i = count - 1; i > 0; --i) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export function newReview(a, b, suite = null, seed = crypto.getRandomValues(new Uint32Array(1))[0] || 1) {
  checkReview(Number.isInteger(seed) && seed >= 1 && seed <= 4294967295);
  const prompts = new Map(suite?.cases.map(row => [row.id, row.prompt]));
  const ids = [...a.byId.keys()].sort();
  checkReview(ids.length && ids.length <= 5000 && ids.length === b.byId.size &&
    ids.every(id => b.byId.has(id)) && (!suite || (prompts.size === ids.length && ids.every(id => prompts.has(id)))),
    'unpairedReview');
  const layout = sides(ids.length, seed);
  const rows = ids.map((id, i) => {
    const one = a.byId.get(id), two = b.byId.get(id);
    const questions = [one.prompt, two.prompt, prompts.get(id)].filter(p => p !== undefined);
    checkReview(questions.every(p => p === questions[0]), 'differentPrompt');
    return { id, prompt: questions[0] ?? '', A: one.output, B: two.output,
      left: layout[i], choice: null, note: '' };
  });
  return { format: reviewFormat, runs: [a.name, b.name], seed, revealed: false, index: 0, rows };
}

export function reviewWinner(row) {
  if (row.choice === 'left') return row.left;
  if (row.choice === 'right') return row.left === 'A' ? 'B' : 'A';
  return row.choice;
}

export function reviewCounts(session) {
  const counts = { A: 0, B: 0, tie: 0, skip: 0, pending: 0 };
  for (const row of session.rows) counts[reviewWinner(row) ?? 'pending']++;
  return counts;
}

export function reviewVote(session, choice) {
  checkReview(!session.revealed && reviewChoices.includes(choice));
  session.rows[session.index].choice = choice;
  for (let i = 1; i < session.rows.length; i++) {
    const next = (session.index + i) % session.rows.length;
    if (session.rows[next].choice === null) {
      session.index = next;
      break;
    }
  }
}

export function revealReview(session) {
  checkReview(!reviewCounts(session).pending, 'unfinishedReview');
  session.revealed = true;
}

// A checksum catches accidental edits, not intentional changes by someone
// who can recompute it. Exports carry their own answers, never an external join.
async function checksum(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
}

export async function saveReview(session) {
  const { format, runs, seed, revealed, index } = session;
  const rows = session.rows.map(row => revealed ? { ...row, winner: reviewWinner(row) } : { ...row });
  const data = { format, runs, seed, revealed, index, rows };
  if (revealed) data.totals = reviewCounts(session);
  const sha256 = await checksum(data);
  return JSON.stringify({ ...data, sha256 }, null, 2) + '\n';
}

export async function loadReview(text) {
  const { sha256, ...data } = JSON.parse(text.replace(/^\uFEFF/, ''));
  const { format, runs, seed, revealed, index, rows } = data;
  checkReview(format === reviewFormat && Array.isArray(runs) && runs.length === 2 &&
    runs.every(name => typeof name === 'string' && name.trim() && !/[\u0000-\u001f\u007f]/.test(name)) &&
    typeof revealed === 'boolean' && Number.isInteger(seed) && seed >= 1 && seed <= 4294967295 &&
    Array.isArray(rows) && rows.length > 0 && rows.length <= 5000 &&
    Number.isInteger(index) && index >= 0 && index < rows.length);
  checkReview(sha256 === await checksum(data));
  const order = sides(rows.length, seed);
  const result = rows.map((row, i) => {
    const { id, prompt, A, B, left, choice, note } = row;
    checkReview(typeof id === 'string' && id.trim() && !/[\u0000-\u001f\u007f]/.test(id) &&
      (!i || rows[i - 1].id < id) && typeof prompt === 'string' && typeof A === 'string' &&
      typeof B === 'string' && typeof note === 'string' && note.length <= 1000 &&
      left === order[i] && (reviewChoices.includes(choice) || (!revealed && choice === null)));
    if (revealed) checkReview(row.winner === reviewWinner(row));
    return { id, prompt, A, B, left, choice, note };
  });
  const session = { format, runs, seed, revealed, index, rows: result };
  if (revealed) checkReview(JSON.stringify(data.totals) === JSON.stringify(reviewCounts(session)));
  return session;
}

// Only four bounded integers and a language choice can reach the shareable files.
// Recount votes instead of trusting totals in an imported object or reading the DOM.
export function reviewSummary(session, lang = 'en') {
  checkReview(session?.revealed === true, 'unfinishedReview');
  checkReview(lang === 'en' || lang === 'zh');
  const total = session.rows.length;
  checkReview(total > 0 && total <= 5000);
  const { A, B, tie, skip, pending } = reviewCounts(session);
  const values = [A, B, tie, skip];
  checkReview(!pending && values.every(Number.isSafeInteger) && A + B + tie + skip === total, 'unfinishedReview');
  return summaryFiles(values, lang === 'zh');
}

function summaryFiles(values, zh) {
  checkReview(Array.isArray(values) && values.length === 4 && values.every(n => Number.isInteger(n) && n >= 0));
  const total = values.reduce((sum, n) => sum + n, 0);
  checkReview(total > 0 && total <= 5000);
  const title = zh ? '盲评结果' : 'Blind review';
  const totalLabel = zh ? '总题数' : 'Total cases';
  const column = zh ? '题数 / 总题数' : 'Count / all cases';
  const labels = zh ? ['A 胜出', 'B 胜出', '平局', '跳过'] : ['A wins', 'B wins', 'Ties', 'Skipped'];
  const fractions = values.map(n => n + ' / ' + total);
  const markdown = [
    '| ' + title + ' | ' + column + ' |',
    '| --- | ---: |',
    ...labels.map((label, i) => '| ' + label + ' | ' + fractions[i] + ' |'),
    '| ' + totalLabel + ' | ' + total + ' |'
  ].join('\n') + '\n';
  const ink = '#192d2b', paper = '#fffcf2', muted = '#4c6059', mint = '#9bf0ce';
  const colors = ['#12705d', '#654db4', '#b36c25', '#627275'];
  const accessible = labels.map((label, i) => label + ' ' + fractions[i]).join(', ');
  const lines = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="570" viewBox="0 0 1200 570" role="img" aria-label="' + title + ', ' + accessible + '">',
    '<rect width="1200" height="570" rx="28" fill="' + ink + '"/>',
    '<rect x="12" y="131" width="1176" height="427" rx="18" fill="' + paper + '"/>'
  ];
  function text(x, y, size, value, fill, anchor = 'start', weight = 700) {
    lines.push('<text x="' + x + '" y="' + y + '" font-size="' + size + '" fill="' + fill +
      '" font-family="Segoe UI, Helvetica Neue, Microsoft YaHei, sans-serif" font-weight="' + weight +
      '" text-anchor="' + anchor + '">' + value + '</text>');
  }
  text(54, 85, 59, title, paper);
  text(971, 79, 35, totalLabel, mint, 'end', 600);
  text(1147, 86, 56, total, paper, 'end');
  for (const [i, value] of values.entries()) {
    const y = 178 + i * 86;
    text(58, y + 33, 40, labels[i], ink);
    lines.push('<rect x="292" y="' + y + '" width="555" height="36" rx="6" fill="#e2e6dd"/>');
    if (value) {
      const width = Number((555 * value / total).toFixed(3));
      lines.push('<rect x="292" y="' + y + '" width="' + width + '" height="36" rx="6" fill="' + colors[i] + '"/>');
    }
    text(1146, y + 33, 42, fractions[i], ink, 'end');
  }
  text(58, 525, 30, zh ? '每题只计一次，分母包含平局和跳过。' : 'All cases count once, including ties and skips.', muted, 'start', 600);
  lines.push('</svg>');
  return { svg: lines.join('\n') + '\n', markdown };
}
