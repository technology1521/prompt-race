(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const original = JSON.parse($('data').textContent);
  const cleanPage = document.documentElement.cloneNode(true);
  cleanPage.querySelector('#data').textContent = '';
  cleanPage.querySelectorAll('[data-check-lab]').forEach(node => node.remove());
  let report, suite, runs, comparisons, gate, demo, baseline, textMode;
  const dictionary = {
    ...importLabels,
    ...blindLabels,
    edition: ['Offline evaluation', '离线评测'], sample: ['Synthetic demo', '模拟数据'],
    compare: ['Compare against', '选择候选组'], run: ['Run', '运行组'], score: ['Passed', '通过'],
    p95: ['p95 latency', 'p95 时延'], cost: ['Cost · USD', '费用 · 美元'],
    review: ['Case review', '逐题审阅'], regression: ['Regressed', '回归'], improved: ['Improved', '改善'],
    missing: ['Missing', '缺失'], passed: ['Both pass', '均通过'], failed: ['Still failing', '仍失败'],
    all: ['All cases', '所有用例'], search: ['Find a case', '搜索用例'], filter: ['Filter cases', '筛选用例'],
    candidates: ['candidates', '个候选组'], cases: ['cases', '条用例'], baseline: ['base', '基线'],
    empty: ['No matches. Try another filter or search.', '没有匹配的结果，请调整筛选条件或搜索词。'],
    previous: ['Previous case', '上一题'], next: ['Next case', '下一题'],
    contains: ['Contains', '包含'], excludes: ['Excludes', '不含'], equals: ['Equals', '等于'],
    ignore: ['ignore case', '忽略大小写'], checks: ['Checks', '检查项'], actual: ['Got', '实际'],
    info: ['Report only', '仅报告'], pass: ['Gate passed', '检查通过'], block: ['Gate blocked', '检查未通过'],
    absent: ['Path absent', '路径缺失'], invalidJson: ['Invalid JSON', 'JSON 无效'],
    spaces: ['Show changed whitespace', '标出变化的空白字符'],
    marks: ['SP space · TAB tab · LF line feed · CR carriage return', 'SP 空格 · TAB 制表符 · LF 换行 · CR 回车'],
    unavailable: ['No saved answer', '没有保存的回答'], blank: ['Empty string', '空字符串'],
    coverage: ['A dash means no data. Fractions below metrics show partial coverage.', '横线表示没有数据，指标下方的分数表示部分用例有记录。'],
    focus: ['Inspect', '查看'], ok: ['Pass', '通过'], fail: ['Fail', '失败'], root: ['Root', '根节点'],
    unchanged: ['Showing', '显示'], compared: ['Selected candidate', '当前候选组'],
    single: ['candidate', '个候选组'], oneCase: ['case', '条用例']
  };
  const requested = new URLSearchParams(location.search).get('lang');
  let chinese = ['en','zh'].includes(requested) ? requested === 'zh' : document.documentElement.lang === 'zh';
  let showWhitespace = true;
  let choice = 0;
  let selected = 0;
  let active = [];
  let ruleText = [];
  const t = key => dictionary[key][chinese ? 1 : 0];
  const el = (tag, content, cls) => {
    const element = document.createElement(tag);
    if (content !== undefined) element.textContent = content;
    if (cls) element.className = cls;
    return element;
  };
  const btn = (label, title, listener, style) => {
    const b = el('button', label, style);
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.addEventListener('click', listener);
    return b;
  };
  const pad = i => String(i + 1).padStart(2, '0');
  const normalize = value => value.normalize('NFC').toLowerCase();
  const money = value => '$' + value;
  let groups;

  function translate() {
    document.documentElement.lang = chinese ? 'zh' : 'en';
    document.querySelectorAll('[data-i18n]').forEach(n => { n.textContent = t(n.dataset.i18n); });
    $('language').textContent = chinese ? 'English' : '中文';
    $('sample').hidden = !demo;
    $('projectLink').hidden = !demo;
    const title = checkLab?.render(report) || (textMode ? t('textTitle') : suite.name);
    document.title = title + ' · Prompt Race';
    $('suite').textContent = title;
    $('score').textContent = t(textMode ? 'present' : 'score');
    $('kicker').textContent = suite.cases.length + ' ' + t(suite.cases.length === 1 ? 'oneCase' : 'cases') + '  /  ' +
      comparisons.length + ' ' + t(comparisons.length === 1 ? 'single' : 'candidates');
    $('find').placeholder = t('search');
    $('find').setAttribute('aria-label', t('search'));
    $('find').title = textMode ? t('search') : (chinese ?
      '搜索用例、提示词、回答或规则，例如 /minutes' :
      'Search cases, prompts, answers or checks such as /minutes');
    $('filter').setAttribute('aria-label', t('filter'));
    $('list').setAttribute('aria-label', t('review'));
    $('coverage').textContent = t('coverage');
    $('gate').textContent = textMode ? t('textMode') : t('compared') + '  ·  --fail-on ' + gate;
    updateImport();
    const filter = $('filter').value || 'all';
    $('filter').replaceChildren(...['all', ...groups].map(key => new Option(t(key), key)));
    $('filter').value = filter;
    refresh();
  }

  function metric(value, count, format) {
    const cell = el('td', value === null ? '—' : format(value));
    if (count > 0 && count !== suite.cases.length) cell.append(el('small', count + '/' + suite.cases.length));
    return cell;
  }

  function drawSummary() {
    const comp = comparisons[choice];
    const candidate = runs[choice + 1];
    const decision = gate === 'none' ? 'info' : comp.blocked ? 'block' : 'pass';
    $('decision').className = 'micro ' + decision;
    $('decision').textContent = t(textMode ? 'textMode' : decision);
    const rows = [baseline, candidate].map(({ summary: s, name }, index) => {
      const row = el('tr');
      const run = el('td');
      run.append(el('span', '', 'run-mark'), name);
      if (!index) run.append(el('small', t('baseline')));
      row.append(run, el('td', (textMode ? s.present : s.passed) + ' / ' + suite.cases.length),
        metric(s.p95Ms, s.latencyCount, v => v + ' ms'), metric(s.costUsd, s.costCount, money));
      return row;
    });
    $('stats').replaceChildren(...rows);
    $('legend').replaceChildren(...groups.filter(key => comp.counts[key])
      .map(key => el('span', comp.counts[key] + ' ' + t(key), key)));
    const track = $('track');
    track.replaceChildren();
    track.hidden = suite.cases.length > 40;
    if (track.hidden) return;
    comp.states.forEach((state, i) => {
      const title = t('focus') + ' ' + suite.cases[i].id + ' · ' + t(state);
      const tab = btn(suite.cases.length > 12 ? '' : pad(i), title, () => {
        $('filter').value = 'all';
        $('find').value = '';
        selected = i;
        updateCases();
        focusDetail();
      }, state);
      tab.dataset.index = i;
      track.append(tab);
    });
  }

  function focusDetail() {
    const heading = $('detail').querySelector('h3');
    if (!heading) return;
    heading.focus({ preventScroll: true });
    if (window.innerWidth < 961 || heading.getBoundingClientRect().bottom > innerHeight - 140) {
      $('detail').scrollIntoView({ block: 'start' });
    }
  }

  function updateCases() {
    const { states } = comparisons[choice];
    const filter = $('filter').value;
    const term = normalize($('find').value.trim());
    active = [];
    const list = document.createDocumentFragment();
    suite.cases.forEach(({ id, prompt }, i) => {
      const state = states[i];
      if (filter !== 'all' && state !== filter) return;
      if (term && !ruleText[i].some(value => value.includes(term)) &&
        ![id, prompt, baseline.rows[i].output, runs[choice + 1].rows[i].output]
          .some(text => text && normalize(text).includes(term))) return;
      active.push(i);
      const b = el('button', undefined, 'row ' + state);
      b.type = 'button';
      b.dataset.index = i;
      b.append(el('i', pad(i)), el('b', id), el('span', t(state)));
      b.addEventListener('click', () => {
        selected = i;
        drawCase();
        if (window.innerWidth < 961) focusDetail();
      });
      list.append(b);
    });
    $('visible').textContent = t('unchanged') + ' ' + active.length + ' / ' + suite.cases.length;
    if (!active.includes(selected)) selected = active[0] ?? -1;
    $('list').replaceChildren(list);
    drawCase();
  }

  // A generated label makes changed whitespace visible without replacing the text.
  const invisible = /^[\s\u200B-\u200D\u2060]+$/u;
  const names = { ' ': 'SP', '\t': 'TAB', '\r': 'CR', '\n': 'LF', '\u00A0': 'NBSP' };
  function markChange(value) {
    const mark = el('mark', value);
    if (!invisible.test(value)) return mark;
    const tags = [];
    for (const match of value.matchAll(/(.)\1*/gsu)) {
      const char = match[1];
      const tag = names[char] || 'U+' + char.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
      const count = match[0].length / char.length;
      tags.push(tag + (count > 1 ? ' × ' + count : ''));
    }
    mark.dataset.space = tags.join(' ');
    return mark;
  }
  // A long common prefix can put even a one-character edit above the LCS limit.
  function whitespaceFallback(left, right) {
    let start = 0, a = left.length, b = right.length;
    while (start < a && start < b && left[start] === right[start]) start++;
    while (a > start && b > start && left[a - 1] === right[b - 1]) { a--; b--; }
    const change = (value, end) => {
      const edit = value.slice(start, end);
      if (!edit || edit.length > 16000 || !invisible.test(edit)) return [value];
      return [value.slice(0, start), markChange(edit), value.slice(end)];
    };
    return [change(left, a), change(right, b)];
  }

  // Align words by their longest common subsequence. Bound memory on long responses.
  function diff(left, right) {
    if (left === null || right === null || left === right) return [[left], [right]];
    const segments = text => Array.from(new Intl.Segmenter('en', { granularity: 'word' }).segment(text), s => s.segment);
    if (!left || !right || !Intl.Segmenter || left.length + right.length > 16000) return whitespaceFallback(left, right);
    const a = segments(left);
    const b = segments(right);
    if (a.length * b.length > 450000) return whitespaceFallback(left, right);
    const grid = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
    for (let i = a.length - 1; i >= 0; i--) {
      for (let j = b.length - 1; j >= 0; j--) {
        grid[i][j] = a[i] === b[j] ? 1 + grid[i + 1][j + 1] : Math.max(grid[i + 1][j], grid[i][j + 1]);
      }
    }
    const old = [];
    const fresh = [];
    let i = 0, j = 0;
    while (i < a.length || j < b.length) {
      if (a[i] === b[j]) {
        old.push(a[i++]);
        fresh.push(b[j++]);
      } else if (j === b.length || (i < a.length && grid[i + 1][j] >= grid[i][j + 1])) {
        old.push(markChange(a[i++]));
      } else {
        fresh.push(markChange(b[j++]));
      }
    }
    return [old, fresh];
  }

  function answer(run, content) {
    const row = run.rows[selected];
    const card = el('section', undefined, 'answer');
    const head = el('div', undefined, 'pair-head');
    const metrics = [];
    if (row.latencyMs !== undefined) metrics.push(row.latencyMs + ' ms');
    if (row.costUsd !== undefined) metrics.push(money(row.costUsd));
    head.append(el('b', run.name));
    if (row.output === null) head.append(el('strong', t('missing'), 'bad'));
    else if (!textMode) head.append(el('strong', row.pass ? '✓ ' + t('ok') : '× ' + t('fail'), row.pass ? 'ok' : 'bad'));
    const body = el('p');
    body.dir = 'auto';
    if (!row.output) body.append(el('em', row.output === null ? t('unavailable') : t('blank')));
    else body.append(...content);
    card.append(head, body);
    if (metrics.length) card.append(el('div', metrics.join('  ·  '), 'footline'));
    return card;
  }

  function ruleValue(rule) {
    return rule.pointer + ' = ' + JSON.stringify(rule.is);
  }

  function searchableCheck(rule) {
    if ('pointer' in rule) return normalize(ruleValue(rule));
    return normalize(rule.equals ?? rule.contains ?? rule.excludes);
  }

  function describe(rule) {
    const node = el('code');
    if ('pointer' in rule) node.textContent = (rule.pointer ? '' : t('root')) + ruleValue(rule);
    else {
      const kind = ['equals', 'contains', 'excludes'].find(k => k in rule);
      node.append(el('b', t(kind)), JSON.stringify(rule[kind]));
      if (rule.ignoreCase) node.append(el('small', t('ignore')));
    }
    return node;
  }

  function result(check) {
    const node = el('div', check.pass ? '✓ ' + t('ok') : '× ' + t('fail'), check.pass ? 'ok' : 'bad');
    if (check.error) node.append(el('small', t(check.error)));
    if (!check.pass && Object.hasOwn(check, 'actual')) node.append(el('small', t('actual') + ' ' + JSON.stringify(check.actual)));
    return node;
  }

  function drawCase(focus = '') {
    document.querySelectorAll('[data-index]').forEach(n => {
      n.setAttribute('aria-current', String(Number(n.dataset.index) === selected));
    });
    const container = $('detail');
    container.replaceChildren();
    if (selected === -1) {
      container.append(el('p', t('empty'), 'empty'));
      return;
    }
    const state = comparisons[choice].states[selected];
    const item = suite.cases[selected];
    const candidate = runs[choice + 1];
    const head = el('div', undefined, 'case-head');
    const title = el('h3', item.id);
    title.tabIndex = -1;
    head.append(title, el('span', t(state), 'status ' + state));
    const controls = el('div', undefined, 'controls');
    for (const [dir, offset, arrow] of [['previous', -1, '←'], ['next', 1, '→']]) {
      const target = active[active.indexOf(selected) + offset];
      const b = btn(arrow, t(dir), () => {
        selected = target;
        drawCase(dir);
        const row = $('list').querySelector('[aria-current="true"]');
        if (row) {
          const list = $('list');
          const offset = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
          if (offset < 0 || offset + row.offsetHeight > list.clientHeight) list.scrollTop += offset;
        }
      });
      b.id = dir;
      b.disabled = target === undefined;
      controls.append(b);
    }
    head.append(controls);
    const prompt = el('p', item.prompt, 'prompt');
    prompt.dir = 'auto';
    const pair = el('div', undefined, 'pair');
    const [before, after] = diff(baseline.rows[selected].output, candidate.rows[selected].output);
    pair.append(answer(baseline, before), answer(candidate, after));
    const left = baseline.rows[selected].output;
    const right = candidate.rows[selected].output;
    const unmarked = left && right && left !== right && !pair.querySelector('mark');
    if (textMode) prompt.textContent = t(state === 'identical' ? 'sameText' :
      state === 'changed' ? 'changedOnly' : 'reviewText');
    if (unmarked) prompt.append(' ', el('em', t('noDetails')));
    const headers = el('div', undefined, 'rule-grid cap');
    headers.append(el('span', t('checks')), el('span', baseline.name), el('span', candidate.name));
    container.append(head, prompt);
    if (pair.querySelector('[data-space]')) {
      const note = el('div', undefined, 'whitespace');
      const toggle = el('button', t('spaces'));
      toggle.type = 'button';
      const refreshMarks = () => {
        pair.classList.toggle('reveal-spaces', showWhitespace);
        toggle.setAttribute('aria-pressed', String(showWhitespace));
        for (const mark of pair.querySelectorAll('[data-space]')) {
          if (showWhitespace) mark.setAttribute('aria-label', mark.dataset.space);
          else mark.removeAttribute('aria-label');
        }
      };
      toggle.addEventListener('click', () => {
        showWhitespace = !showWhitespace;
        refreshMarks();
      });
      refreshMarks();
      note.append(toggle, el('span', t('marks')));
      container.append(note);
    }
    container.append(pair);
    if (!textMode) container.append(headers);
    item.checks.forEach((rule, j) => {
      const row = el('div', undefined, 'rule-grid');
      row.append(describe(rule), result(baseline.rows[selected].checks[j]), result(candidate.rows[selected].checks[j]));
      container.append(row);
    });
    if (focus) ($(focus).disabled ? title : $(focus)).focus({ preventScroll: true });
  }

  function refresh() {
    drawSummary();
    updateCases();
  }

  function display(next, initial = false) {
    report = next;
    ({ suite, runs, comparisons, gate, demo } = report);
    baseline = runs[0];
    textMode = report.mode === 'text';
    groups = textMode ? ['changed', 'missing', 'identical'] :
      ['regression', 'improved', 'missing', 'failed', 'passed'];
    choice = 0;
    const checking = checkLab?.report === next;
    ruleText = suite.cases.map(item => item.checks.map(searchableCheck));
    if (!checking) {
      const firstRegression = demo || textMode ? -1 : comparisons[choice].states.indexOf('regression');
      selected = Math.max(0, firstRegression);
    } else if (selected < 0) selected = 0;
    $('run').replaceChildren(...comparisons.map(({ name }, i) => new Option(name, String(i))));
    $('run').disabled = comparisons.length < 2;
    $('filter').replaceChildren();
    $('find').value = '';
    $('session').hidden = next === original || checking;
    $('saveNote').textContent = '';
    translate();
    if (!initial) {
      $('suite').focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }

  const blindUI = installBlind({ $, el, t, toggleLanguage });
  const updateImport = installImporter({ $, t, current: () => report, display, blindUI,
    restore: () => display(original), cleanPage });
  $('run').addEventListener('change', () => {
    choice = Number($('run').value);
    refresh();
  });
  function toggleLanguage() {
    chinese = !chinese;
    translate();
  }
  $('language').addEventListener('click', toggleLanguage);
  $('filter').addEventListener('change', updateCases);
  $('find').addEventListener('input', updateCases);
  function openLinkedExample() {
    if (!demo || document.querySelector('dialog[open]')) return;
    if (!['#blind', '#blind-zh'].includes(location.hash)) return;
    if (location.hash === '#blind-zh' && !chinese) toggleLanguage();
    blindUI.example();
  }
  let checkLab;
  if (original.demo && $('checkLab') && ['#checks', '#checks-zh'].includes(location.hash)) {
    chinese = location.hash === '#checks-zh';
    checkLab = installCheckLab({ $, el, t, display, restore: () => display(original),
      inspect: i => $('track').children[i].click() });
    checkLab.run();
  } else display(original, true);
  window.addEventListener('hashchange', openLinkedExample);
  openLinkedExample();
})();
