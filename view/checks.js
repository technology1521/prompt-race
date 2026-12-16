// This script and its fixtures are included only in the interactive demo.
function installCheckLab({ $, el, t, display, inspect, restore }) {
  const lang = (en, zh) => document.documentElement.lang === 'zh' ? zh : en;
  const lab = $('checkLab');
  const controls = lab.querySelectorAll('[data-example]');
  let answers = 'wrong', rules = 'weak', report;

  function run() {
    const suite = parseSuite(checkFiles[rules]);
    const inputs = ['baseline', answers].map(name => parseRun(checkFiles[name], name, suite));
    report = { ...evaluate(suite, inputs), demo: true };
    display(report, true);
  }

  for (const button of controls) button.addEventListener('click', () => {
    const key = button.dataset.example;
    if (key === answers || key === rules) return;
    if (key === 'wrong' || key === 'correct') answers = key;
    else rules = key;
    run();
  });
  $('leaveChecks').addEventListener('click', restore);

  function reason(id) {
    const weak = rules === 'weak';
    if (id === 'refund-window') {
      if (!weak) return lang('The rule requires the number 30 at /days.', '规则要求 /days 的值是数字 30。');
      return answers === 'wrong' ?
        lang('“130 days” contains “30 days”. The extra 1 goes unnoticed.', '“130 days” 包含 “30 days”，多出的 1 漏过了检查。') :
        lang('The reply includes the exact phrase “30 days”.', '回复中有完整的 “30 days”。');
    }
    if (id === 'queue-status') {
      if (!weak) return lang('Only /minutes is checked. Read the promise separately.', '这里只核对 /minutes。是否承诺了等待时长，还要读原文。');
      return answers === 'wrong' ?
        lang('“18 minutes” contains “8 minutes”. No banned word appears.', '“18 minutes” 包含 “8 minutes”，也没出现禁用词。') :
        lang('“Cannot guarantee” avoids a promise, yet the word “guarantee” triggers the ban.', '“cannot guarantee” 表示无法保证，禁词规则仍然命中了 “guarantee”。');
    }
    if (weak) return lang('It only checks the first name and the second quantity. Both match.',
      '只查了第一件商品的名称和第二件的数量，这两项恰好都对。');
    return answers === 'wrong' ?
      lang('The first quantity and the second product name both fail.', '第一件的数量和第二件的商品名都错了。') :
      lang('All four values match. Reordering keys inside each item is fine.', '四个值全部一致。每个商品内部的键换个顺序，结果相同。');
  }

  function render(current) {
    lab.hidden = current !== report;
    document.body.classList.toggle('checking', !lab.hidden);
    if (lab.hidden) return;
    const labels = {
      wrong: lang('Wrong answers', '错误回答'), correct: lang('Correct control', '正确对照'),
      weak: lang('Partial checks', '片段与漏项'), strong: lang('Field checks', '字段检查')
    };
    $('checkAnswers').textContent = lang('Answers', '候选回答');
    $('checkRules').textContent = lang('Rules', '评分规则');
    for (const button of controls) {
      const key = button.dataset.example;
      button.textContent = labels[key];
      button.setAttribute('aria-pressed', String(key === answers || key === rules));
    }
    const [base, candidate] = report.runs;
    const total = candidate.rows.length;
    const score = candidate.summary.passed + ' / ' + total;
    $('checkScore').replaceChildren(el('span', lang('Cases passed', '通过用例')), el('strong', score));
    $('checkRows').replaceChildren(...candidate.rows.map((row, i) => {
      const { id } = report.suite.cases[i];
      const actual = JSON.parse(row.output);
      const expected = JSON.parse(base.rows[i].output);
      const values = id === 'line-items' ?
        [['/items/0/qty', expected.items[0].qty, actual.items[0].qty],
          ['/items/1/name', expected.items[1].name, actual.items[1].name]] :
        id === 'refund-window' ? [['/days', expected.days, actual.days]] :
          [['/minutes', expected.minutes, actual.minutes]];
      const button = el('button', undefined, 'check-row');
      button.type = 'button';
      const fields = el('span', undefined, 'check-fields');
      for (const [path, before, after] of values) {
        const field = el('span');
        field.append(el('code', path), el('b', before === after ? String(after) : before + ' → ' + after,
          before === after ? '' : 'bad'));
        fields.append(field);
      }
      const pass = row.pass ? '✓ ' + t('ok') : '× ' + t('fail');
      const jump = el('span', '↘', 'check-jump');
      jump.setAttribute('aria-hidden', 'true');
      button.append(el('b', pass, row.pass ? 'ok' : 'bad'), fields, el('span', reason(id), 'check-reason'), jump);
      button.addEventListener('click', () => inspect(i));
      return button;
    }));
    $('checkHint').textContent = lang('Select a row to inspect the actual checks. Field rules leave reply wording and extra items unchecked.',
      '点任意一行查看具体规则。字段检查仍会漏掉回复措辞和多出的商品。');
    $('leaveChecks').textContent = lang('Open inbox demo', '打开收件箱示例');
    return lang('What did the rules miss?', '这些规则漏掉了什么？');
  }
  return { run, render, get report() { return report; } };
}
