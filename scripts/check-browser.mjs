// Optional maintainer check. Supply a local Playwright installation and optionally Chromium.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.argv[2] || 'playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const output = process.env.PROMPT_RACE_BROWSER_OUTPUT || path.join(root, 'output/playwright');
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.argv[3] || undefined, headless: true });
try {
  const context = await browser.newContext({ offline: true, acceptDownloads: true,
    viewport: { width: 1380, height: 930 } });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: Object.freeze({ writeText: async () => {} }) });
    Object.defineProperty(Document.prototype, 'execCommand', { value: () => false });
    for (const type of ['copy', 'cut', 'paste']) addEventListener(type, e => e.preventDefault(), true);
  });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (!request.url().startsWith('file:')) requests.push(request.url());
  });
  page.setDefaultTimeout(3500);
  const $ = selector => page.locator(selector);
  const text = selector => $(selector).innerText();
  const screen = name => page.screenshot({ path: path.join(output, name + '.png'), fullPage: true });
  await page.goto(pathToFileURL(path.join(root, 'docs/index.html')).href);
  assert.equal(await text('h1'), 'Support inbox');
  assert.deepEqual(await $('mark').allTextContents(), ['30', '14']);
  await screen('preview');
  await $('#next').click();
  assert.equal(await text('h3'), 'ticket-routing');
  assert.match(await text('#detail'), /Got "normal"/);
  await $('#language').click();
  await $('#filter').selectOption('improved');
  assert.equal(await $('.row').count(), 2);
  assert.equal(await text('h3'), 'name-accents');
  await $('#find').fill('周末');
  assert.equal(await text('h3'), '配送时间');
  assert.equal(await text('.status'), '改善');
  await $('#find').fill('no-match-9876');
  assert.equal(await $('.row').count(), 0);
  assert.match(await text('#detail'), /没有匹配/);
  await $('#run').selectOption('1');
  await $('#track button').last().click();
  assert.equal(await text('h3'), 'escalation');
  assert.match(await text('#detail'), /没有保存/);
  assert.match(await text('#stats'), /6\/8/);
  assert.match(await text('#stats'), /—/);
  await $('#run').selectOption('0');
  await $('#track button').first().click();
  for (const width of [1380, 1024, 961, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 820 });
    for (const lang of ['zh', 'en']) {
      if (await $('html').getAttribute('lang') !== lang) await $('#language').click();
      const scrollWidth = await $('html').evaluate(node => node.scrollWidth);
      assert.ok(scrollWidth <= width + 1, lang + ' viewport ' + width + ', page ' + scrollWidth);
      if (width === 390 && lang === 'zh') await screen('mobile');
    }
  }
  const upload = (key, data, name = 'same.jsonl') =>
    $('[data-slot="' + key + '"] input').setInputFiles({
      name, mimeType: 'text/plain', buffer: Buffer.from(data)
    });
  const download = async id => {
    const pending = page.waitForEvent('download');
    await $(id).click();
    const file = await pending;
    const target = path.join(output, file.suggestedFilename());
    await file.saveAs(target);
    return target;
  };
  const enter = async () => {
    await $('#openFiles').focus();
    await page.keyboard.press('Enter');
    assert.ok(await $('#importer').isVisible());
  };
  const fieldError = async (pattern, key) => {
    await $('#compareFiles').click();
    assert.match(await text('#importError'), pattern);
    assert.equal(await $(':focus').getAttribute('id'), key);
    assert.equal(await $('#' + key).getAttribute('aria-invalid'), 'true');
  };
  const row = (id, value) => JSON.stringify({ id, output: value });
  const literal = '旧记录-只留在第一份文件-9876 </script><span> & $&';
  const old = [row('x', literal), row('🫐', ''), row('a', 'A only')].join('\r\n');
  const fresh = [row('🫐', ''), row('x', 'new'), row('b', 'B only')].join('\n');
  await $('#language').click();
  await enter();
  await fieldError(/至少提供/, 'before');
  await $('#before').fill(old);
  await $('#after').fill(row('x', 'new') + '\n\ninvalid');
  await fieldError(/B 第 3 行.*JSON/, 'after');
  assert.equal(await $('#after').evaluate(field => field.value.slice(field.selectionStart, field.selectionEnd)), 'invalid');
  await $('#after').fill(fresh + '\n' + row('x', 'duplicate'));
  await fieldError(/B 第 4 行.*重复/, 'after');
  await upload('after', Buffer.from([0x80, 0xff]));
  await $('#afterNote.bad').waitFor();
  await fieldError(/UTF-8/, 'after');
  await upload('after', Buffer.alloc(5 * 1024 * 1024 + 1));
  await fieldError(/5 MiB/, 'after');
  const many = Array.from({ length: 5001 }, (_, i) => row(String(i), 'a')).join('\n');
  await upload('after', many);
  await page.waitForFunction(() => document.querySelector('#afterNote').textContent.includes('5001'));
  await fieldError(/5,000/, 'after');
  await $('#after').fill(fresh);
  await $('#rulesPanel summary').click();
  await $('#rules').fill('{"name":"Bad","cases":[]}');
  await fieldError(/用例/, 'rules');
  await $('#rules').fill('');
  await $('#rulesPanel summary').click();
  await screen('import-mobile');
  await $('#after').press('Control+Enter');
  assert.equal(await text('#suite'), '回答变化');
  assert.equal(await text('#score'), '有记录');
  assert.match(await text('#legend'), /1 有变化.*2 缺失.*1 相同/s);
  assert.match(await text('#stats'), /3 \/ 4/);
  assert.equal(await $('.rule-grid').count(), 0);
  assert.equal(await $('.answer p').first().textContent(), literal);
  await $('#filter').selectOption('missing');
  assert.equal(await $('.row').count(), 2);
  await $('#filter').selectOption('all');
  const first = await download('#saveHtml');
  const source = readFileSync(first, 'utf8');
  assert.equal(source.includes('Support inbox'), false);
  assert.equal(source.includes('</script><span>'), false);
  await page.goto(pathToFileURL(first).href);
  assert.equal(await text('#suite'), '回答变化');
  assert.equal(await $('.answer p').first().textContent(), literal);
  await $('#language').click();
  await enter();
  await $('#fillExample').click();
  await screen('import-mobile-example');
  await $('#compareFiles').click();
  assert.equal(await text('#suite'), 'Output changes');
  await $('#resetReport').click();
  assert.equal(await $('.answer p').first().textContent(), literal);
  await enter();
  assert.equal(await $('#before').inputValue(), '');
  await page.keyboard.press('Escape');
  assert.equal(await $('#importer').isVisible(), false);
  await page.setViewportSize({ width: 1380, height: 930 });
  await enter();
  const fixture = name => path.join(root, 'examples', name);
  const input = name => readFileSync(fixture(name), 'utf8');
  await upload('before', input('baseline.jsonl'), 'baseline.jsonl');
  await $('#after').evaluate((field, data) => {
    const dt = new DataTransfer();
    dt.items.add(new File([data], 'swift.jsonl', { type: 'text/plain' }));
    field.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, input('swift.jsonl'));
  await $('#rulesPanel summary').click();
  await upload('rules', input('support.json'), 'support.json');
  await page.waitForFunction(() => document.querySelector('#rules').value && document.querySelector('#after').value);
  await screen('import');
  await $('#compareFiles').click();
  assert.equal(await $('#decision').textContent(), 'Gate blocked');
  assert.match(await text('#legend'), /2 Regressed/);
  const json = JSON.parse(readFileSync(await download('#saveJson'), 'utf8'));
  const expected = execFileSync(process.execPath, [path.join(root, 'race.mjs'), fixture('support.json'),
    fixture('baseline.jsonl'), fixture('swift.jsonl'), '--json', '-', '--fail-on', 'none'], { encoding: 'utf8' });
  const reference = JSON.parse(expected);
  assert.deepEqual(json.runs, reference.runs);
  assert.deepEqual(json.suite, reference.suite);
  assert.deepEqual(json.comparisons[0].states, reference.comparisons[0].states);
  assert.equal(json.blocked, true);
  const second = await download('#saveHtml');
  assert.equal(readFileSync(second, 'utf8').includes('旧记录-只留在第一份文件-9876'), false);
  await page.goto(pathToFileURL(second).href);
  await page.reload();
  assert.equal(await text('#suite'), 'Support inbox');
  assert.equal(await $('#decision').textContent(), 'Gate blocked');
  assert.deepEqual(await $('mark').allTextContents(), ['30', '14']);
  await enter();
  await $('#fillExample').click();
  for (const width of [1380, 1024, 961, 768, 640, 390, 320]) {
    await page.setViewportSize({ width, height: 820 });
    for (const lang of ['zh', 'en']) {
      if (await $('html').getAttribute('lang') !== lang) {
        await page.keyboard.press('Escape');
        await $('#language').click();
        await enter();
      }
      const ok = await $('#importer').evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth + 1);
      assert.ok(ok, lang + ' importer ' + width);
    }
  }
  await $('#clearFiles').click();
  await upload('before', old);
  await upload('after', fresh);
  await page.waitForFunction(() => document.querySelector('#after').value);
  await $('#compareFiles').click();
  assert.match(await text('#stats'), /A · same/);
  assert.match(await text('#stats'), /B · same/);
  assert.ok(await $('html').evaluate(node => node.scrollWidth <= window.innerWidth + 1));
  await enter();
  await $('#clearFiles').click();
  await upload('before', many.split('\n').slice(0, 5000).join('\n'));
  await page.waitForFunction(() => document.querySelector('#beforeNote').textContent.includes('5000'));
  await $('#after').fill(row('1', 'a'));
  await $('#compareFiles').click();
  assert.equal(await $('.row').count(), 5000);
  assert.equal(await $('#track').isVisible(), false);
  await $('#find').fill('4999');
  assert.equal(await $('.row').count(), 1);
  assert.equal(await text('h3'), '4999');
  await $('#resetReport').click();
  assert.equal(await text('#suite'), 'Support inbox');
  // Check blind voting in a standalone HTML download, then restore into a fresh demo tab.
  await page.setViewportSize({ width: 1280, height: 970 });
  if (await $('html').getAttribute('lang') !== 'en') await $('#language').click();
  await $('#openBlind').click();
  await $('#before').fill(row('id', 'x'));
  await $('#after').fill(row('other', 'y'));
  await fieldError(/same IDs/, 'after');
  const question = (prompt, output) => JSON.stringify({ id: '01-hidden-id', output, prompt, costUsd: 99 });
  await $('#before').fill(question('Question', 'old'));
  await $('#after').fill(question('Mismatch', 'new'));
  await fieldError(/prompt differs/, 'after');
  const sampleA = readFileSync(fixture('judge-a.jsonl'), 'utf8').trim().split('\n');
  const sampleB = readFileSync(fixture('judge-b.jsonl'), 'utf8').trim().split('\n');
  await upload('before', [question('Question', literal), ...sampleA].join('\n'), 'private-baseline.jsonl');
  await upload('after', [...sampleB, question('Question', '')].join('\n'), 'private-candidate.jsonl');
  await page.waitForFunction(() => document.querySelector('#afterNote').textContent.includes('private-candidate'));
  await page.keyboard.press('Control+Enter');
  await $('#judge').waitFor();
  assert.ok(await $('main').isHidden());
  assert.ok(await $('#reviewReveal').isDisabled());
  assert.ok(await $('#reviewShare').isHidden());
  assert.ok(await $('#shareSvg').isDisabled() && await $('#shareMarkdown').isDisabled());
  assert.match(await text('#reviewCount'), /0 \/ 5/);
  const outputs = () => $('#judge .review-output p').allTextContents();
  const firstPair = await outputs();
  const hideNames = async () => {
    const hidden = /private-baseline|private-candidate|01-hidden-id|refund-window|Support inbox|99|swift/;
    assert.doesNotMatch(await page.title(), hidden);
    assert.doesNotMatch(await text('body'), hidden);
    assert.doesNotMatch(await $('#judge').ariaSnapshot(), hidden);
  };
  await hideNames();
  await $('#reviewNote').fill('备注 1');
  await page.keyboard.press('2');
  assert.equal(await $('#reviewNote').inputValue(), '备注 12');
  assert.match(await text('#reviewCount'), /0 \/ 5/);
  await $('[data-vote=left]').click();
  assert.deepEqual((await outputs()).sort(), ['Empty string', literal].sort());
  await page.keyboard.press('ArrowLeft');
  assert.deepEqual(await outputs(), firstPair);
  await page.keyboard.press('2');
  await $('#reviewLanguage').click();
  assert.match(await text('#reviewCount'), /已评 1 \/ 5/);
  await hideNames();
  const partial = await download('#reviewSave');
  const checkpoint = JSON.parse(readFileSync(partial, 'utf8'));
  assert.equal(checkpoint.rows[0].choice, 'right');
  assert.equal(checkpoint.rows[0].note, '备注 12');
  assert.equal(checkpoint.index, 1);
  assert.equal(checkpoint.revealed, false);
  await $('#reviewClose').click();
  assert.equal(await text('h1'), 'Support inbox');

  const demoURL = pathToFileURL(path.join(root, 'docs/index.html')).href;
  await page.goto(demoURL);
  await $('#openBlind').click();
  await $('#before').fill(row('unrelated', 'keep this draft'));
  await $('#reviewFile').setInputFiles({ name: 'changed.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...checkpoint, index: 0 })) });
  await page.waitForFunction(() => document.querySelector('#importError').textContent.includes('Invalid'));
  assert.equal(await $('#before').inputValue(), row('unrelated', 'keep this draft'));
  await $('#reviewFile').setInputFiles(partial);
  await $('#judge').waitFor();
  await hideNames();
  assert.deepEqual((await outputs()).sort(), ['Empty string', literal].sort());
  await $('#reviewPrev').click();
  assert.deepEqual(await outputs(), firstPair);
  assert.equal(await $('#reviewNote').inputValue(), '备注 12');
  assert.equal(await $('[data-vote=right]').getAttribute('aria-pressed'), 'true');
  await $('#reviewNext').click();
  for (const key of ['3', '4', '1', '3']) await page.keyboard.press(key);
  assert.ok(await $('#reviewReveal').isEnabled());
  assert.ok(await $('#reviewShare').isHidden());
  await hideNames();
  let discarded = false;
  page.once('dialog', async prompt => {
    discarded = prompt.type() === 'confirm';
    await prompt.dismiss();
  });
  await page.keyboard.press('Escape');
  assert.ok(discarded);
  assert.ok(await $('#judge').isVisible());
  await $('#reviewReveal').click();
  assert.match(await text('#reviewTotals'), /private-baseline/);
  assert.match(await text('#reviewTotals'), /private-candidate/);
  assert.ok(await $('#voteButtons').isHidden());
  assert.ok(await $('#reviewShare').isVisible());
  const summary = async () => {
    const svg = readFileSync(await download('#shareSvg'), 'utf8');
    const md = readFileSync(await download('#shareMarkdown'), 'utf8');
    assert.doesNotMatch(svg + md, /private-|01-hidden-id|备注 12|旧记录|Alder|Birch|<metadata|sha256|\.jsonl/);
    assert.equal((md.match(/\/ 5/g) || []).length, 4);
    return { svg, md };
  };
  const shared = await summary();
  assert.match(shared.md, /Skipped \| 1 \/ 5/);
  let warned = false;
  page.once('dialog', async prompt => {
    warned = prompt.type() === 'confirm';
    await prompt.dismiss();
  });
  await $('#reviewClose').click();
  assert.ok(warned, 'A statistics download must not mark the review as saved');
  await $('#reviewJump').selectOption({ index: 0 });
  assert.ok(await $('#reviewNote').evaluate(el => el.readOnly));
  await page.keyboard.press('4');
  const results = await download('#reviewSave');
  const report = JSON.parse(readFileSync(results, 'utf8'));
  assert.deepEqual(report.rows.map(x => x.choice), ['right', 'tie', 'skip', 'left', 'tie']);
  assert.equal(report.totals.A + report.totals.B, 2);
  assert.equal(report.totals.tie, 2);
  assert.equal(report.totals.skip, 1);
  assert.equal(report.rows[0].winner, report.rows[0].left === 'A' ? 'B' : 'A');
  await $('#reviewClose').click();
  await $('#openBlind').click();
  await $('#reviewFile').setInputFiles(results);
  await $('#judge').waitFor();
  assert.equal(await text('#reviewTitle'), 'Review results');
  assert.deepEqual(await summary(), shared);
  await $('#reviewLanguage').click();
  assert.match((await summary()).md, /跳过 \| 1 \/ 5/);
  for (const width of [320, 375, 640, 641, 760, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    assert.ok(await $('#judge').evaluate(n => n.scrollWidth <= n.clientWidth + 1));
  }
  await $('#reviewLanguage').click();
  assert.ok(await $('#reviewReveal').isHidden());
  assert.deepEqual(await outputs(), firstPair);
  await screen('blind-results');
  await $('#reviewClose').click();
  await $('#openBlind').click();
  await $('#playBlind').click();
  assert.match(await text('#reviewCount'), /0 \/ 4/);
  assert.doesNotMatch(await text('body'), /Alder|Birch|private-baseline|keep this draft/);
  await $('#reviewClose').click();
  await page.goto(demoURL + '#blind');
  await $('#judge').waitFor();
  assert.match(await text('#reviewCount'), /0 \/ 4/);
  for (const width of [1380, 1024, 768, 640, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const lang of ['en', 'zh']) {
      if (await $('html').getAttribute('lang') !== lang) await $('#reviewLanguage').click();
      const fits = await $('#judge').evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth + 1);
      assert.ok(fits, lang + ' blind review ' + width);
      assert.equal(await text('#labelLeft'), width <= 640 ? lang === 'zh' ? '上方' : 'Top' :
        lang === 'zh' ? '左侧' : 'Left');
      if (width === 1380 && lang === 'en') await screen('blind-review');
      if (width === 390 && lang === 'zh') await screen('blind-mobile');
    }
  }
  await $('#reviewClose').click();
  await page.goto(demoURL + '#blind-zh');
  await page.reload();
  await $('#judge').waitFor();
  assert.equal(await text('#reviewTitle'), '哪一份回答更好？');
  await page.goto(demoURL + '?lang=zh');
  assert.equal(await $('html').getAttribute('lang'), 'zh');
  const whitespace = [
    ['Harbor', 'Harbor\n', 'LF'],
    ['夜航\t', '夜航', 'TAB'],
    ['in  port', 'in port', 'SP × 2'],
    ['line\r\n', 'line\n', 'CR LF'],
    ['', '\u00a0', 'NBSP'],
    ['x'.repeat(18000), 'x'.repeat(18000)+'\n', 'LF'],
    ['⚓\u200b', '⚓', 'U+200B']
  ];
  await enter();
  for (const [i, key] of ['before', 'after'].entries()) {
    await $('#'+key).fill(whitespace.map((pair, j) => row('case-'+j, pair[i])).join('\n'));
  }
  await $('#compareFiles').click();
  const visibleLabels = () => $('.answer mark[data-space]').evaluateAll(nodes => nodes.map(n => ({
    label: n.dataset.space, width: n.getBoundingClientRect().width, painted: getComputedStyle(n, '::before').content
  })));
  for (const [i, [a,b,label]] of whitespace.entries()) {
    await $('.row').nth(i).click();
    const labels = await visibleLabels();
    assert(labels.some(m => m.label === label && m.width > 8 && m.painted.includes(label)), JSON.stringify(labels));
    assert.deepEqual(await $('.answer p').allTextContents(), [a || '空字符串', b]);
    assert(await $('html').evaluate(doc => doc.scrollWidth<=innerWidth));
  }
  await $('.row').first().click();
  await $('.whitespace button').click();
  assert.equal((await visibleLabels())[0].painted,'none');
  assert.equal(await $('.answer p').last().textContent(), 'Harbor\n');
  await $('.whitespace button').click();
  const exported = JSON.parse(readFileSync(await download('#saveJson'),'utf8'));
  for (const [i,pair] of whitespace.entries()) {
    assert.deepEqual(exported.runs.map(run => run.rows[i].output),pair.slice(0,2));
  }
  const saved = await download('#saveHtml');
  await page.goto(pathToFileURL(saved).href);
  assert.equal(await $('html').getAttribute('lang'), 'zh');
  assert.equal((await visibleLabels())[0].label,'LF');
  await page.setViewportSize({width:1180,height:870});
  await $('#language').click();
  assert.equal(await text('.whitespace button'),'Show changed whitespace');
  await screen('whitespace');
  // Only a fresh demo page can start this lab. The actual field checks and
  // candidate data should survive language changes, but never a user import.
  for (const [hash, lang] of [['checks', 'en'], ['checks-zh', 'zh']]) {
    await page.goto('about:blank');
    await page.goto(demoURL + '#' + hash);
    assert.equal(await $('html').getAttribute('lang'), lang);
    const example = key => $('[data-example="' + key + '"]');
    const checkScore = async n => {
      assert.equal(await text('#checkScore strong'), n + ' / 3');
      assert.equal(await $('.check-row > b.ok').count(), n);
    };
    await checkScore(3);
    for (const width of [320, 390, 760, 1100]) {
      await page.setViewportSize({ width, height: 850 });
      assert(await $('html').evaluate(doc => doc.scrollWidth <= innerWidth), lang + ' checks ' + width);
      if (lang === 'zh' && width === 390) await screen('checks-mobile');
    }
    await example('strong').press('Enter');
    await checkScore(0);
    assert.match(await text('#detail'), /130/);
    await $('.check-row').last().press('Space');
    assert.equal(await text('#detail h3'), 'line-items');
    assert.equal(await $('#detail .rule-grid .bad').count(), 2);
    await example('correct').press('Enter');
    await checkScore(3);
    assert.equal(await text('#detail h3'), 'line-items');
    await example('weak').press('Space');
    await checkScore(2);
    assert.match(await text('#checkRows'), /guarantee/);
    await $('#language').click();
    await checkScore(2);
    await $('#leaveChecks').click();
    assert.equal(await text('h1'), 'Support inbox');
  }
  await page.reload();
  await enter();
  await $('#before').fill(row('my-case', 'first'));
  await $('#after').fill(row('my-case', 'second'));
  await $('#compareFiles').click();
  await page.evaluate(() => { location.hash = '#checks'; });
  assert(await $('#checkLab').isHidden());
  assert.equal(await text('#detail h3'), 'my-case');
  const independent = await download('#saveHtml');
  assert.doesNotMatch(readFileSync(independent, 'utf8'), /const checkFiles|id="checkLab"|130 days|red cable/);
  await page.goto(pathToFileURL(independent).href + '#checks-zh');
  assert.equal(await text('#detail h3'), 'my-case');
  // A report whose first case still passes should open on the changed field.
  const { parseSuite, parseRun, evaluate } = await import('../lib/evaluate.mjs');
  const { makeReport } = await import('../lib/report.mjs');
  const suiteForSearch = parseSuite(input('check-the-checks/strong.json'));
  const makeRun = (name, minutes) => parseRun([
    row('refund-window', '{"days":30}'), row('queue-status', JSON.stringify({minutes})),
    row('line-items', '{"items":[{"name":"blue pencil","qty":1},{"name":"green pen","qty":2}]}')
  ].join('\n'), name, suiteForSearch);
  const pair = evaluate(suiteForSearch, [makeRun('A', 8), makeRun('B', '8')]);
  const reportPath = path.join(output, 'field-search.html');
  writeFileSync(reportPath, makeReport(pair));
  await page.goto(pathToFileURL(reportPath).href);
  assert.equal(await text('h3'), 'queue-status');
  assert.match(await text('#detail'), /Got "8"/);
  await $('#find').fill('/MINUTES = 8');
  assert.equal(await $('.row').count(), 1);
  await $('#language').click();
  assert.equal(await text('h3'), 'queue-status');
  assert.match(await text('#detail'), /实际 "8"/);
  await $('#filter').selectOption('passed');
  assert.equal(await $('.row').count(), 0);
  await $('#find').fill('/items/1/qty');
  assert.equal(await text('h3'), 'line-items');
  await $('#filter').selectOption('all');
  await $('#find').fill('/minutes');
  assert.equal(await text('h3'), 'queue-status');
  await $('#find').fill('queue-status');
  assert.equal(await $('.row').count(), 1);
  await $('#find').fill('/no-such-field');
  assert.equal(await $('.row').count(), 0);
  // A text rule may be the only occurrence of a forbidden phrase.
  const exclusionSuite = parseSuite(JSON.stringify({ name: 'Escalation', cases: [
    { id: 'case-A', prompt: 'Reply briefly', checks: [{ excludes: 'unresolved café' }] },
    { id: 'case-B', prompt: 'Second reply', checks: [{ equals: 'ok' }] }
  ] }));
  const messages = [row('case-A', 'ok'), row('case-B', 'ok')].join('\n');
  const excluded = evaluate(exclusionSuite, ['before', 'after'].map(k => parseRun(messages, k, exclusionSuite)));
  const phrasePage = path.join(output, 'phrase-search.html');
  writeFileSync(phrasePage, makeReport(excluded, 'zh'));
  await page.goto(pathToFileURL(phrasePage).href);
  await $('#find').fill('UNRESOLVED CAFE\u0301');
  assert.equal(await $('.row').count(), 1);
  assert.equal(await text('h3'), 'case-A');
  assert.match(await text('#detail'), /unresolved café/);
  await $('#find').fill('/minutes');
  assert.equal(await $('.row').count(), 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  console.log('Chromium ' + browser.version() + ' verified 12 report, 14 importer and 12 blind layouts, seven whitespace pairs, drag/drop, keyboard, validation, reset, three HTML round trips, CLI parity, offline voting, save/restore and reveal. Zero external requests.');
} finally {
  await browser.close();
}
