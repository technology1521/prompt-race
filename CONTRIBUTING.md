# Reproduce a comparison
[简体中文](CONTRIBUTING.zh-CN.md)

If two answers appear on the wrong row, a check gives a surprising result, or a review changes on reopen, first try to reproduce it with invented text. [Open a report](https://github.com/technology1521/prompt-race/issues/new?template=comparison.md) in English or Chinese.

**In the browser** open the downloaded `docs/index.html` and select **Compare JSONL**. Paste this in A.

```jsonl
{"id":"ferry","output":"Pier 6"}
{"id":"tea","output":"Tea"}
```

Paste this in B, then choose **Compare**.

```jsonl
{"id":"tea","output":"Tea\n"}
{"id":"ferry","output":"Pier 6"}
```

Only `tea` should change. Its extra line break appears as **LF** with whitespace labels on. Reorder the lines or change one character to isolate your case. A text comparison shows differences without grading them.

**For a scoring issue** run these commands separately from the project root with Node.js 22 or newer.

```sh
node race.mjs examples/check-the-checks/weak.json examples/check-the-checks/baseline.jsonl examples/check-the-checks/wrong.jsonl
node race.mjs examples/check-the-checks/strong.json examples/check-the-checks/baseline.jsonl examples/check-the-checks/wrong.jsonl
```

The first accepts three incorrect answers and exits 0. The second catches all three and exits 1. Report the smallest check and invented answer that produce the surprise. For the [Promptfoo converter](examples/promptfoo/), include just the synthetic cell indices, mapped IDs and text needed to reproduce the problem.

**Before posting**, read every line as public text. Leave out real exports, links to internal services, paths, prompts from work, review files and saved reports. A screenshot can show an answer even if the filename is hidden.

**For patches**, include a failing example and run `node --test`. After editing the viewer or its demo data, refresh the standalone report with `npm run sample` first. Check both languages if visible text changes.
