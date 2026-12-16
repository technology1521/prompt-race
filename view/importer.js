const importLabels = {
  openFiles: ['Compare JSONL', '对比 JSONL'],
  cancel: ['Cancel', '取消'],
  local: ['Local files · Exports include the full text.', '本地数据 · 下载文件包含全部原文。'],
  saveHtml: ['Save HTML', '下载 HTML'], saveJson: ['Save JSON', '下载 JSON'],
  reset: ['Restore original', '恢复原报告'],
  format: ['Use one object per line, for example', '每行一个 JSON 对象，例如'],
  privacy: ['Drop one file on each side or paste text. Files stay in this tab. Up to 5 MiB per input.',
    '分别拖入文件或粘贴文本。数据只在此页面处理，每份输入最多 5 MiB。'],
  before: ['A · Baseline', 'A · 基线组'], after: ['B · Candidate', 'B · 候选组'],
  rulesTitle: ['Add optional checks', '添加用例规则（可选）'],
  rulesLabel: ['Suite · JSON', '用例 · JSON'],
  pick: ['Choose file', '选择文件'], example: ['Try example', '填入示例'],
  clearFiles: ['Clear', '清空'], compareFiles: ['Compare →', '开始对比 →'],
  plain: ['Match by ID and show exact text changes. Add a suite to test for regressions.',
    '按 ID 对齐，逐字比较回答。添加用例规则后可检查回归。'],
  checked: ['Use the suite to check for regressions and missing answers.',
    '使用用例规则检查回归与缺失的回答。'],
  reading: ['Reading…', '正在读取…'], fileFail: ['Cannot read this file as UTF-8.', '无法按 UTF-8 读取文件。'],
  size: ['Use a file or text up to 5 MiB.', '文件或粘贴内容不能超过 5 MiB。'],
  many: ['Drop one file in each box.', '每个输入框一次只放一个文件。'],
  emptyFile: ['Supply at least one record.', '请至少提供一条记录。'],
  limit: ['Use the CLI for more than 5,000 case IDs.', '超过 5,000 个用例 ID 时请使用命令行。'],
  rows: ['records', '条记录'], row: ['record', '条记录'],
  paste: ['Drop or paste JSONL', '拖入或粘贴 JSONL'],
  changed: ['Changed', '有变化'], identical: ['Identical', '相同'],
  present: ['Present', '有记录'], textTitle: ['Output changes', '回答变化'],
  textMode: ['Text comparison', '文本对比'], sameText: ['Exact text match', '文本完全一致'],
  reviewText: ['Review the two outputs. Add checks to score them.', '当前仅比较两份回答。如需判定对错，请添加用例规则。'],
  changedOnly: ['Text differs. A change alone does not indicate a regression.', '回答文本有变化。仅凭差异无法判断是否回归。'],
  noDetails: ['Highlighting is unavailable for this pair. Full outputs appear below.', '本组暂不支持逐词高亮，下方保留完整原文。'],
  exported: ['Download requested. Review the text before sharing.', '已请求下载。分享前请核对文件中的原文。'],
  exportFail: ['Could not prepare this report. Try a smaller input.', '无法生成报告，请尝试缩小输入。'],
  compareFail: ['Could not compare these records. Check the input format.', '无法对比，请检查输入格式。'],
  exampleLabel: ['Example', '示例']
};

function explainInput(message, chinese) {
  if (!chinese) return message;
  return message
    .replace(/^Suite name/, '用例集名称').replace(/^Suite/, '用例集')
    .replace(/^Case (\d+)/, '第 $1 条用例').replace(/, check (\d+)/, '，第 $1 条检查')
    .replace(/^Supply at least one case$/, '请至少提供一条用例')
    .replace(/^Total cost exceeds the supported numeric range$/, '费用总和超出可用数值范围')
    .replace(/^(A|B) line (\d+)/, '$1 第 $2 行')
    .replace(' must be valid JSON', ' 的 JSON 格式有误')
    .replace(' must be an object', ' 必须是对象')
    .replace(' contains an unknown field ', ' 出现未知字段 ')
    .replace(' must be non-empty text on one line', ' 必须是非空单行字符串')
    .replace(' must be text', ' 必须是字符串')
    .replace(' must be a boolean', ' 必须是布尔值')
    .replace(' has an unknown case id', ' 的 ID 不在用例集中')
    .replace(' has a duplicate case id', ' 的 ID 重复')
    .replace(' has a duplicate id', ' 的 ID 重复')
    .replace(' must be a non-negative number', ' 必须是非负数')
    .replace(' needs exactly one operation', ' 需要且只能有一个操作')
    .replace(' needs a valid JSON Pointer', ' 需要有效的 JSON Pointer')
    .replace(' needs an expected value in "is"', ' 的 is 字段缺少预期值')
    .replace(' cannot use ', ' 不支持 ')
    .replace(' requires a non-empty substring', ' 需要非空的子串')
    .replace(' needs checks', ' 需要至少一个检查项')
    .replace(' needs a prompt', ' 需要非空提示词');
}

function downloadText(data, filename, type) {
  const url = URL.createObjectURL(new Blob([data], { type: type + ';charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function installImporter({ $, t, current, display, restore, cleanPage, blindUI }) {
  const dialog = $('importer');
  const limit = 5 * 1024 * 1024;
  const cards = Array.from(dialog.querySelectorAll('.file-card'));
  const slots = cards.map(card => {
    const key = card.dataset.slot;
    return {
      key, card, text: $(key), input: card.querySelector('input'), picker: card.querySelector('button'),
      note: card.querySelector('.file-note'), name: '', generation: 0, busy: false, error: ''
    };
  });
  let formError = null, blind = false, version = 0, loading = false;
  function update() {
    let hasText = false;
    for (const slot of slots) {
      const { key, text, name, busy, note, picker } = slot;
      hasText ||= Boolean(text.value);
      picker.setAttribute('aria-label', t(key === 'rules' ? 'rulesLabel' : key) + ' · ' + t('pick'));
      text.placeholder = key === 'rules' ?
        '{"name":"Test","cases":[{"id":"a","prompt":"Greet","checks":[{"contains":"Hello"}]}]}' : t('paste');
      const count = key === 'rules' ? 0 : text.value.split('\n').filter(line => line.trim()).length;
      const caption = count ? count + ' ' + t(count === 1 ? 'row' : 'rows') : '';
      note.textContent = busy ? t('reading') : [name, caption].filter(Boolean).join(' · ');
      if (slot.error) note.textContent = t(slot.error);
      note.classList.toggle('bad', Boolean(slot.error));
      text.setAttribute('aria-invalid', String(Boolean(slot.error || formError?.slot === slot)));
    }
    const busy = loading || slots.some(slot => slot.busy);
    $('compareFiles').disabled = busy;
    $('fillExample').hidden = blind || hasText || busy;
    $('blindTools').hidden = !blind;
    $('playBlind').disabled = $('restoreBlind').disabled = busy;
    $('compareFiles').textContent = t(blind ? 'startBlind' : 'compareFiles');
    $('importTitle').textContent = t(blind ? 'blind' : 'openFiles');
    $('strategy').textContent = t(blind ? 'blindStrategy' : $('rules').value.trim() ? 'checked' : 'plain');
    $('importError').textContent = loading ? t('reading') : formError ? formError.message : '';
  }

  function cancelRestore() {
    version++;
    loading = false;
  }

  function resetSlot(slot, value = '') {
    slot.generation++;
    slot.text.value = value;
    slot.input.value = '';
    slot.error = slot.name = '';
    slot.busy = false;
    formError = null;
  }

  function clear() {
    cancelRestore();
    slots.forEach(slot => resetSlot(slot));
    $('rulesPanel').open = false;
    update();
  }

  function flag(slot, message, line) {
    if (slot.key === 'rules') $('rulesPanel').open = true;
    formError = { slot, message };
    update();
    slot.text.focus();
    if (line) {
      const lines = slot.text.value.split('\n');
      const start = lines.slice(0, line - 1).reduce((acc, item) => acc + item.length + 1, 0);
      slot.text.setSelectionRange(start, start + lines[line - 1].length);
    }
  }

  async function read(slot, files) {
    if (!files.length) return;
    cancelRestore();
    const file = files[0];
    const generation = ++slot.generation;
    formError = null;
    slot.busy = true;
    slot.error = '';
    update();
    try {
      if (files.length !== 1) throw Error('many');
      if (file.size > limit) throw Error('size');
      const source = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      if (slot.generation !== generation) return;
      if (!source.trim()) throw Error('emptyFile');
      slot.text.value = source;
      slot.name = file.name;
    } catch (error) {
      if (slot.generation !== generation) return;
      slot.error = ['many', 'size', 'emptyFile'].includes(error.message) ? error.message : 'fileFail';
    } finally {
      if (slot.generation === generation) {
        slot.busy = false;
        update();
      }
    }
  }

  for (const slot of slots) {
    slot.text.setAttribute('aria-describedby', 'importError ' + slot.key + 'Note');
    slot.note.id = slot.key + 'Note';
    slot.picker.addEventListener('click', () => slot.input.click());
    slot.input.addEventListener('change', () => {
      read(slot, [...slot.input.files]);
      slot.input.value = '';
    });
    slot.text.addEventListener('input', () => {
      cancelRestore();
      slot.generation++;
      slot.busy = false;
      slot.name = slot.error = '';
      formError = null;
      update();
    });
    slot.card.addEventListener('dragover', e => {
      if (!e.dataTransfer.types.includes('Files')) return;
      e.preventDefault();
      slot.card.classList.add('drag');
    });
    slot.card.addEventListener('dragleave', () => slot.card.classList.remove('drag'));
    slot.card.addEventListener('drop', e => {
      if (!e.dataTransfer.files.length) return;
      e.preventDefault();
      slot.card.classList.remove('drag');
      read(slot, [...e.dataTransfer.files]);
    });
  }

  function compare() {
    if (loading || slots.some(slot => slot.busy)) return;
    let active = slots[0];
    try {
      for (const slot of slots) {
        active = slot;
        const value = slot.text.value;
        if (slot.error) return flag(slot, t(slot.error));
        if (slot.key !== 'rules' && !value.trim()) return flag(slot, t('emptyFile'));
        if (value.length > limit || new Blob([value]).size > limit) return flag(slot, t('size'));
      }
      active = slots[2];
      const suite = active.text.value.trim() ? parseSuite(active.text.value) : null;
      if (suite?.cases.length > 5000) return flag(active, t(blind ? 'blindLimit' : 'limit'));
      const inputs = slots.slice(0, 2).map((slot, i) => {
        active = slot;
        const parsed = parseRun(slot.text.value, i ? 'B' : 'A', suite, blind);
        const stem = slot.name.replace(/\.[^.]*$/, '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
        parsed.name = stem || (i ? 'B' : 'A');
        return parsed;
      });
      if (inputs[0].name === inputs[1].name) {
        inputs.forEach((run, i) => { run.name = (i ? 'B · ' : 'A · ') + run.name; });
      }
      const ids = new Set([...inputs[0].byId.keys(), ...inputs[1].byId.keys()]);
      if (ids.size > 5000) return flag(active, t(blind ? 'blindLimit' : 'limit'));
      if (blind) {
        const session = newReview(...inputs, suite);
        dialog.close();
        blindUI.start(session);
        return;
      }
      const result = suite ? { ...evaluate(suite, inputs), demo: false } : compareText(...inputs);
      display(result);
      dialog.close();
      $('suite').focus({ preventScroll: true });
    } catch (error) {
      if (['differentPrompt', 'unpairedReview'].includes(error.message)) return flag(active, t(error.message));
      const message = error instanceof RangeError ? t('compareFail') :
        explainInput(error.message, document.documentElement.lang === 'zh');
      flag(active, message, Number(error.message.match(/^[AB] line (\d+)/)?.[1]));
    }
  }

  function save(html) {
    try {
      const payload = JSON.stringify(current());
      let data = payload + '\n';
      if (html) {
        // Always copy the pristine shell. Never include the editor, prior data, or a live DOM snapshot.
        const root = cleanPage.cloneNode(true);
        root.lang = document.documentElement.lang;
        root.querySelector('#data').textContent = payload.replace(/</g, '\\u003c');
        data = '<!doctype html>\n' + root.outerHTML + '\n';
      }
      const type = html ? 'text/html' : 'application/json';
      downloadText(data, 'prompt-race.' + (html ? 'html' : 'json'), type);
      $('saveNote').textContent = t('exported');
    } catch {
      $('saveNote').textContent = t('exportFail');
    }
  }

  function openEditor(useBlind) {
    cancelRestore();
    blind = useBlind;
    formError = null;
    update();
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  $('openFiles').addEventListener('click', () => openEditor(false));
  $('openBlind').addEventListener('click', () => openEditor(true));
  $('playBlind').addEventListener('click', () => {
    dialog.close();
    blindUI.example();
  });
  $('restoreBlind').addEventListener('click', () => $('reviewFile').click());
  $('reviewFile').addEventListener('change', async event => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file || !blind || !dialog.open) return;
    const request = ++version;
    loading = true;
    formError = null;
    update();
    try {
      if (file.size > 48 * 1024 * 1024) throw Error('badReview');
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      const session = await loadReview(text);
      if (request !== version || !dialog.open) return;
      dialog.close();
      blindUI.start(session);
    } catch {
      if (request === version) formError = { message: t('badReview') };
    } finally {
      if (request === version) {
        loading = false;
        update();
      }
    }
  });
  $('closeFiles').addEventListener('click', () => dialog.close());
  $('clearFiles').addEventListener('click', () => {
    clear();
    $('before').focus();
  });
  $('fillExample').addEventListener('click', () => {
    const sample = output => JSON.stringify({ id: 'returns', output }) + '\n' +
      JSON.stringify({ id: 'café', output: 'Café ☕' });
    resetSlot(slots[0], sample('Return within 30 days.'));
    resetSlot(slots[1], sample('Return within 14 days.'));
    slots[0].name = t('exampleLabel') + ' A';
    slots[1].name = t('exampleLabel') + ' B';
    update();
    $('compareFiles').focus();
  });
  $('compareFiles').addEventListener('click', compare);
  dialog.addEventListener('keydown', e => {
    if (!e.isComposing && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      compare();
    }
  });
  $('resetReport').addEventListener('click', () => {
    clear();
    restore();
  });
  $('saveHtml').addEventListener('click', () => save(true));
  $('saveJson').addEventListener('click', () => save(false));
  return update;
}
