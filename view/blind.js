const blindLabels = {
  blind: ['Blind review', '盲评'], startBlind: ['Start review →', '开始盲评 →'],
  playBlind: ['Try 4 cases', '试评 4 题'], restoreBlind: ['Open review JSON', '打开盲评 JSON'],
  blindStrategy: ['Match the same IDs in both runs. Optional prompt text must agree. A suite can supply prompts. Its checks are hidden.',
    '两组 ID 必须完全一致。可在记录中附上 prompt，或用用例集提供提示词。同一题的提示词须一致，评审时隐藏检查项。'],
  unpairedReview: ['Use exactly the same IDs in both runs and any suite.', '两组回答和用例集（如有）的 ID 必须完全一致。'],
  differentPrompt: ['A prompt differs for the same ID. Check both runs and any suite.', '相同 ID 的提示词不一致，请核对两组回答和用例集。'],
  badReview: ['Invalid or edited review. Open the original review JSON, up to 48 MiB.',
    '盲评文件无效或已被修改。请打开原始盲评 JSON，大小不超过 48 MiB。'],
  blindLimit: ['Use up to 5,000 cases per review.', '每次盲评最多 5,000 题。'],
  blindTitle: ['Which answer is better?', '哪一份回答更好？'],
  blindIntro: ['Sides are shuffled for each case. Pick once to advance. You can revise any vote before revealing.',
    '每题随机排列两份回答。选择后自动前进，揭晓前可以返回修改。'],
  blindDone: ['Review results', '盲评结果'],
  blindLocked: ['Votes are locked. Select any case to check the pairing and your notes.',
    '投票已锁定。选择任一题可查看回答来源和评审备注。'],
  blindSaved: ['Save progress JSON', '保存进度 JSON'], blindReport: ['Save full JSON', '保存完整 JSON'],
  shareTitle: ['Share the counts', '分享统计'],
  shareHint: ['A/B counts, ties and skips only. Save the full JSON separately to reopen this review.',
    '摘要只含 A、B 的胜场、平局、跳过和总题数。需要重新打开时，请另存完整 JSON。'],
  shareSvg: ['Save SVG', '下载 SVG'], shareMarkdown: ['Save Markdown', '下载 Markdown'],
  shareDone: ['Summary download requested.', '已请求下载统计摘要。'],
  shareError: ['Unable to prepare this summary.', '无法生成统计摘要。'],
  blindPrivacy: ['Review JSON includes both names, prompts, answers and notes. Save it before closing this tab.',
    '盲评 JSON 含两组名称、提示词、回答和备注。关闭页面前请保存。'],
  blindExportFail: ['Unable to save. Open this page over HTTPS or as a local file in a browser with Web Crypto.',
    '无法保存。请使用支持 Web Crypto 的浏览器，通过 HTTPS 或本地文件打开。'],
  blindDiscard: ['Close and discard unsaved review changes?', '关闭并放弃未保存的盲评更改吗？'],
  blindQuit: ['Close', '关闭'], blindCase: ['Case', '题目'], blindVoted: ['Reviewed', '已评'],
  blindReveal: ['Lock & reveal', '锁定并揭晓'],
  blindNotes: ['Notes (optional)', '备注（可选）'], blindPending: ['No vote yet', '尚未选择'],
  blindLeft: ['Left', '左侧'], blindRight: ['Right', '右侧'],
  blindTop: ['Top', '上方'], blindBottom: ['Bottom', '下方'],
  top: ['Prefer top', '上方更好'], bottom: ['Prefer bottom', '下方更好'],
  left: ['Prefer left', '左侧更好'], right: ['Prefer right', '右侧更好'],
  tie: ['Tie', '平局'], skip: ['Skip', '跳过'], blindWin: ['Winner', '胜出'],
  blindKeys: ['Keys 1–4 vote · ← → navigate', '按 1–4 投票 · ← → 切题'],
  blindReady: ['All cases reviewed. Check your votes or lock and reveal.', '已评完全部题目。可检查投票或锁定并揭晓。']
};

function installBlind({ $, el, t, toggleLanguage }) {
  const dialog = $('judge');
  const jump = $('reviewJump');
  const note = $('reviewNote');
  const buttons = [...dialog.querySelectorAll('[data-vote]')];
  const stacked = matchMedia('(max-width: 640px)');
  let session, previousTitle, revision = 0, saved = 0;

  function position(key) {
    if (!stacked.matches) return key;
    return ({ left: 'top', right: 'bottom', blindLeft: 'blindTop', blindRight: 'blindBottom' })[key] || key;
  }

  function runName(key) {
    const name = session.runs[key === 'A' ? 0 : 1];
    return key === name ? key : key + ' · ' + name;
  }

  function updateOption(i) {
    const row = session.rows[i];
    jump.options[i].textContent = t('blindCase') + ' ' + (i + 1) + ' · ' +
      t(position(row.choice || 'blindPending')) + (session.revealed ? ' · ' + row.id.slice(0, 80) : '');
  }

  function labels() {
    $('reviewLanguage').textContent = $('language').textContent;
    buttons.forEach(b => { b.querySelector('span').textContent = t(position(b.dataset.vote)); });
    jump.setAttribute('aria-label', t('blindCase'));
    document.title = t(session.revealed ? 'blindDone' : 'blind') + ' · Prompt Race';
    session.rows.forEach((_, i) => updateOption(i));
  }

  function showCase(moveFocus = false) {
    const { rows, index, revealed } = session;
    const row = rows[index];
    const counts = reviewCounts(session);
    const done = rows.length - counts.pending;
    const right = row.left === 'A' ? 'B' : 'A';
    const pending = counts.pending > 0;
    $('reviewTitle').textContent = t(revealed ? 'blindDone' : 'blindTitle');
    $('reviewIntro').textContent = t(revealed ? 'blindLocked' : pending ? 'blindIntro' : 'blindReady');
    $('reviewCount').textContent = t('blindVoted') + ' ' + done + ' / ' + rows.length;
    $('reviewProgress').max = rows.length;
    $('reviewProgress').value = done;
    $('reviewTotals').hidden = !revealed;
    $('reviewShare').hidden = !revealed;
    $('shareSvg').disabled = $('shareMarkdown').disabled = !revealed;
    $('reviewTotals').replaceChildren();
    if (revealed) {
      for (const key of ['A', 'B', 'tie', 'skip']) {
        const box = el('div');
        box.append(el('span', key === 'A' || key === 'B' ? runName(key) : t(key)), el('strong', counts[key]));
        $('reviewTotals').append(box);
      }
    }
    jump.selectedIndex = index;
    $('reviewPrev').disabled = !index;
    $('reviewNext').disabled = index === rows.length - 1;
    $('reviewPrompt').textContent = row.prompt;
    $('reviewPrompt').hidden = !row.prompt;
    const winner = reviewWinner(row);
    $('reviewStatus').textContent = revealed ? row.id + ' · ' +
      (winner === 'A' || winner === 'B' ? t('blindWin') + ' · ' + runName(winner) : t(winner)) :
      t(position(row.choice || 'blindPending'));
    for (const [side, key] of [['Left', row.left], ['Right', right]]) {
      $('label' + side).textContent = t(position('blind' + side)) + (revealed ? ' · ' + runName(key) : '');
      const answer = $('text' + side);
      answer.replaceChildren(row[key] === '' ? el('em', t('blank')) : row[key]);
      answer.scrollTop = 0;
      answer.parentNode.classList.toggle('picked', row.choice === side.toLowerCase());
    }
    note.value = row.note;
    note.readOnly = revealed;
    $('noteBox').hidden = revealed && !row.note;
    $('voteButtons').hidden = $('reviewKeys').hidden = $('reviewReveal').hidden = revealed;
    buttons.forEach(b => b.setAttribute('aria-pressed', String(row.choice === b.dataset.vote)));
    $('reviewReveal').disabled = pending;
    $('reviewSave').textContent = t(revealed ? 'blindReport' : 'blindSaved');
    if (moveFocus) {
      $('reviewTitle').focus({ preventScroll: true });
      dialog.scrollTop = 0;
    }
  }

  function start(next) {
    previousTitle = document.title;
    session = next;
    revision = saved = 0;
    jump.replaceChildren(...next.rows.map(() => new Option()));
    $('reviewNotice').textContent = '';
    $('shareNotice').textContent = '';
    labels();
    showCase();
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  function edit() {
    revision++;
    $('reviewNotice').textContent = '';
  }

  function vote(choice) {
    if (session.revealed) return;
    const i = session.index;
    reviewVote(session, choice);
    edit();
    updateOption(i);
    showCase(true);
  }

  function move(index) {
    if (index < 0 || index >= session.rows.length) return;
    session.index = index;
    showCase(true);
  }

  function finish() {
    if (saved !== revision && !confirm(t('blindDiscard'))) return;
    dialog.close();
    document.title = previousTitle;
    session = null;
    $('openBlind').focus({ preventScroll: true });
  }

  buttons.forEach(b => b.addEventListener('click', () => vote(b.dataset.vote)));
  stacked.addEventListener('change', () => {
    if (!session) return;
    labels();
    showCase();
  });
  jump.addEventListener('change', () => move(jump.selectedIndex));
  $('reviewPrev').addEventListener('click', () => move(session.index - 1));
  $('reviewNext').addEventListener('click', () => move(session.index + 1));
  note.addEventListener('input', () => {
    session.rows[session.index].note = note.value;
    edit();
  });
  $('reviewLanguage').addEventListener('click', () => {
    toggleLanguage();
    $('shareNotice').textContent = '';
    previousTitle = document.title;
    labels();
    showCase();
  });
  $('reviewReveal').addEventListener('click', () => {
    revealReview(session);
    edit();
    labels();
    showCase(true);
  });
  function share(asSvg) {
    if (!session?.revealed) return;
    try {
      const { svg, markdown } = reviewSummary(session, document.documentElement.lang);
      if (asSvg) downloadText(svg, 'blind-summary.svg', 'image/svg+xml');
      else downloadText(markdown, 'blind-summary.md', 'text/markdown');
      // A summary cannot restore a review. Keep the full JSON save state separate.
      $('shareNotice').textContent = t('shareDone');
    } catch {
      $('shareNotice').textContent = t('shareError');
    }
  }
  $('shareSvg').addEventListener('click', () => share(true));
  $('shareMarkdown').addEventListener('click', () => share(false));
  $('reviewSave').addEventListener('click', async () => {
    const current = session, at = revision, final = current.revealed;
    try {
      const data = await saveReview(current);
      if (session !== current) return;
      downloadText(data, 'prompt-race-' + (final ? 'results' : 'progress') + '.json', 'application/json');
      if (revision === at) {
        saved = at;
        $('reviewNotice').textContent = t('exported');
      }
    } catch {
      if (session === current) $('reviewNotice').textContent = t('blindExportFail');
    }
  });
  $('reviewClose').addEventListener('click', finish);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    finish();
  });
  window.addEventListener('beforeunload', event => {
    if (session && revision !== saved) {
      event.preventDefault();
      event.returnValue = true;
    }
  });
  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing ||
        event.repeat || event.target === note || event.target === jump) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      move(session.index + (event.key === 'ArrowRight' ? 1 : -1));
    } else if (/^[1-4]$/.test(event.key) && !session.revealed) {
      event.preventDefault();
      vote(reviewChoices[Number(event.key) - 1]);
    }
  });

  function example() {
    const runs = reviewExample.map((text, i) => parseRun(text, i ? 'Birch' : 'Alder', null, true));
    start(newReview(...runs));
  }
  return { start, example };
}
