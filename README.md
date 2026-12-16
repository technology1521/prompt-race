# Prompt Race

**[Compare JSONL](https://technology1521.github.io/prompt-race/)** · **[Try a blind review](https://technology1521.github.io/prompt-race/#blind)** · [简体中文](README.zh-CN.md) · [Offline HTML](https://github.com/technology1521/prompt-race/releases/latest/download/prompt-race-demo.html) · [Download ZIP](https://github.com/technology1521/prompt-race/archive/refs/heads/main.zip) · [Input examples](examples/)

**Two runs scored 6/8. One of them quietly cut the refund window from 30 days to 14.**

Prompt Race compares saved LLM answers check by check. Find the exact case that broke after a prompt edit, model update or gateway change. Review the words that changed, the rule that failed, and any latency or cost you recorded.

![The offline diff highlights the 30-day promise changing to 14 days, even as both runs score 6/8](docs/preview.png)

**[How did three wrong answers get 3/3?](https://technology1521.github.io/prompt-race/#checks)** `130 days` contains `30 days`. Switch to **Field checks** and rescore the same answers. [Run the experiment locally](examples/check-the-checks/)

## Compare two files in your browser

Open [docs/index.html](docs/index.html) after downloading the project. This single HTML file works offline. Select **Compare JSONL** and try **Try example → Compare**, or use your own saved answers.

1. Drop a baseline into **A** and a candidate into **B**, or paste one JSON object per line. For a quick test, use `{"id":"a","output":"30 days"}` on the left and `{"id":"a","output":"14 days"}` on the right.
2. Select **Compare** or press **Ctrl/⌘ + Enter**. Rows align by exact ID. Review changed, identical and missing answers, including IDs present only in B. This mode compares the decoded strings exactly, including Unicode spelling and whitespace. It assigns no score.
3. For pass/fail checks, open **Add optional checks** and supply a suite such as [support.json](examples/support.json) with the matching [baseline](examples/baseline.jsonl) and [candidate](examples/swift.jsonl). This uses the CLI's default regression policy.
4. **Save HTML** keeps an interactive offline report. **Save JSON** exports the full comparison, including rows hidden by filters. Both contain the current text. **Restore original** clears the import and returns to the report you opened.

Files stay in your browser. The importer accepts two nonempty UTF-8 runs, with up to 5 MiB per input and 5,000 distinct case IDs in total. A format error highlights the affected line. **Esc** closes the editor and retains your draft in this tab. **Clear** empties the draft. Use the CLI for larger suites or multiple candidates.

For a small comparison, try `{"id":"water","output":"Harbor"}` in A and `{"id":"water","output":"Harbor\n"}` in B. The **LF** label marks the extra newline. Toggle **Show changed whitespace** to read the original answer. A space appears as **SP**, a tab as **TAB** and a carriage return as **CR**. Labels are visual aids. Saved JSON keeps each original string. Very large edits can fall back to plain text.

## Pick a favorite before you see the names

[Review four sample pairs](https://technology1521.github.io/prompt-race/#blind) or choose **Blind review → Try 4 cases** in the offline report. In one pair a courier promises Friday delivery. Which answer would you send to a customer?

![A question and two shuffled answers with four voting options in the offline viewer](docs/blind.png)

1. For your own review, open **Blind review** and load two JSONL files such as [judge-a](examples/judge-a.jsonl) and [judge-b](examples/judge-b.jsonl). Use the same unique IDs in both files. Order can differ. In this mode each row can include a `prompt` string, for example `{"id":"a","prompt":"When?","output":"Friday."}`. An optional suite can supply prompts for the same IDs. All supplied prompts for an ID must match exactly.
2. Choose **Start review**. For each pair, add an optional note, then pick **Prefer left**, **Prefer right**, **Tie** or **Skip** with buttons or keys **1–4**. The next unreviewed pair opens automatically. Use **← / →** or the case list to revise a decision. The viewer balances left and right positions across the batch and keeps them fixed throughout the session.
3. **Save progress JSON** downloads a complete JSON file. Resume with **Blind review → Open review JSON**. This restores the saved pairs, position, votes and notes independently of any files currently in the editor. Nothing is automatically saved between visits.
4. After every pair has a decision, **Lock & reveal** shows the original names, wins, ties and skips. **Save full JSON** adds the winning run for each case and the totals. Reopen the results to audit any vote. Ties and skips give neither run a win.

The voting screen hides file names, case IDs, metrics and checks. Remove any identifying text from the prompts and answers yourself. Review files contain both names, the text, side assignments and notes in plain text. Their SHA-256 checksum catches accidental edits. Anyone with the file can read or change it. Use a browser with Web Crypto over HTTPS or a local file. Each review accepts up to 5,000 pairs, 5 MiB per input, and up to 48 MiB when reopening a review JSON.

### Share the counts without the answers

[Try the four pairs](https://technology1521.github.io/prompt-race/#blind) or [follow the walkthrough](https://technology1521.github.io/notes/blind-review/). Choose by wording because each pair can switch sides.

1. Choose the answer that keeps Friday delivery.
2. Choose the answer that allows a return request within 30 days without guaranteeing a refund.
3. Skip the ferry announcement.
4. Mark the identical summaries as a tie, then choose **Lock & reveal**.

![Blind review of four cases. A and B each win once, one case ties and one is skipped.](docs/summary-en.svg)

Under **Share the counts**, use **Save SVG** for a README image or **Save Markdown** for a table. To embed the image, place it next to your README and add `![Blind review results](./blind-summary.svg)`. Switch languages before downloading to change the labels.

A and B refer to the original input slots. Each count uses **all four cases** as its denominator. A and B each won 1/4, one case tied and one was skipped. The denominator stays the same even if every case is skipped.

Only the totals and fixed labels appear in these two files. They omit names, filenames, IDs, prompts, answers, notes, side assignments, seeds and checksums. Counts can still reveal individual votes in a small review. Keep the **full JSON** private to reopen the review or audit individual decisions. The summary cannot restore it.

## Try the CLI

In the built-in report, switch from **swift** to **careful** to see an unanswered case and incomplete latency coverage. The examples use synthetic data.

With Node.js 22 or newer, generate a fresh report from the repository root. No install, credentials, network or model calls are needed.

```sh
node race.mjs demo --html report.html
```

The demo lists regressions and exits 0 by default. Run `node race.mjs demo --fail-on regression` separately to get exit 1 for the same regressions. File comparisons use this policy by default.

Open `report.html`. Use the colored case strip to jump to a change. Scored reports open on the first regression in the first comparison, or the first case if none regressed. Search prompts, case IDs, either answer, a text check or a JSON rule such as `/minutes = 8`. The language switch changes the interface and leaves your saved text intact.

## Compare your runs

Write a UTF-8 suite such as `cases.local.json`. Each case has one unique string ID, a prompt for the reviewer and at least one check.

```json
{
  "name": "Returns",
  "cases": [
    {
      "id": "window",
      "prompt": "Explain the 30-day return window.",
      "checks": [
        { "contains": "30 days" },
        { "excludes": "guaranteed", "ignoreCase": true }
      ]
    },
    {
      "id": "route",
      "prompt": "Route a duplicate charge to billing. Answer in JSON.",
      "checks": [
        { "pointer": "/labels/0", "is": "billing" }
      ]
    }
  ]
}
```

Save one JSON object per line in each run file. **The output is always a string**, even when the model returned serialized JSON. A missing line and an empty answer are different. Omit unknown latency and cost fields.

`old.local.jsonl`

```jsonl
{"id":"window","output":"Return your order within 30 days.","latencyMs":580,"costUsd":0.002}
{"id":"route","output":"{\"labels\":[\"billing\"]}"}
```

`new.local.jsonl`

```jsonl
{"id":"window","output":"Return your order within 14 days.","latencyMs":410}
{"id":"route","output":"{\"labels\":[\"billing\"]}"}
```

```sh
node race.mjs cases.local.json old.local.jsonl new.local.jsonl --html report.html --json report.json
```

This example writes both reports and exits **1** because `window` lost a check. Add more candidate files after the first one. Each compares to the same baseline. Give each file a distinct name excluding the last extension. Records are joined by exact ID in suite order. Duplicate or unknown IDs and extra fields fail validation.

### Import an existing log

Already have a Promptfoo JSONL export? [Recheck two columns offline](examples/promptfoo/). The example aligns six shuffled results by test index. Both columns score 2/3, but one changed the return policy from 30 to 130 days.

Working with saved streams? [Convert a pair of capture folders](examples/stream-tape/) using Stream Tape. Both answers say eight minutes, but the value changed from `8` to `"8"`. The example catches a change a human reviewer could easily miss. [Try both values in a pickup display](https://technology1521.github.io/notes/eight-minutes/).

If `See[1].` turns into `See.`, [switch between three senders and two readers](https://technology1521.github.io/notes/missing-citation/) before scoring. If a transcript joins two replies, [compare their original events](https://technology1521.github.io/stream-tape/#sample=split&event=2&lang=en).

The [adapter](examples/import.mjs) reads [saved envelopes](examples/recordings.jsonl) and takes text from `response.choices[0].message.content`. Edit `convert()` to match your own format. The destination must be a new file.

```sh
node examples/import.mjs examples/recordings.jsonl imported.local.jsonl
node race.mjs examples/support.json examples/baseline.jsonl imported.local.jsonl --fail-on none --html report.html
```

To compare two gateways, capture one response per case per gateway in your own application. Keep the inputs and sampling settings comparable. Export elapsed milliseconds and billed US dollars only if your application recorded them.

## Checks and CI behavior

| Check | Meaning |
| --- | --- |
| `{"contains":"周末"}` | Include the literal substring. |
| `{"excludes":"FREE","ignoreCase":true}` | Reject the substring after lowercasing. |
| `{"equals":"Café 🥐"}` | Match the entire answer, including whitespace. |
| `{"pointer":"/items/0/qty","is":2}` | Parse JSON and compare a value with its type. The string `"2"` fails. |

Text checks use Unicode NFC. Optional `ignoreCase` uses JavaScript lowercase conversion. JSON checks compare parsed values exactly, ignoring object key order and preserving array order. Use an empty pointer for the root, `~1` for a slash and `~0` for a tilde in a key. The entire answer must parse as JSON. Markdown fences will fail JSON checks.

| Option | When the command exits 1 |
| --- | --- |
| `--fail-on regression` · default for files | A previously passing check fails, or either side is missing a case. |
| `--fail-on any` | A candidate fails any check, or either side is missing a case. |
| `--fail-on none` · default for demo | Never. The report still lists failures. |

**Exit 0** means the selected policy cleared or is informational. **Exit 2** means invalid input, invalid options or a file error. A failing gate still produces reports. Existing report files are replaced.

Each case needs every check to pass. The report prioritizes missing data, then a lost check, then a gained check. An improvement may still fail another check. The HTML shows the selected candidate's gate. The process exits 1 when any candidate blocks.

Use this command as a CI step with your own saved files. `--json -` writes just the JSON document to standard output. Use `--lang zh` for the Chinese summary and initial report view.

```sh
node race.mjs cases.local.json old.local.jsonl new.local.jsonl --html output/review.html --json output/review.json
```

## What the numbers mean

- Latency uses nearest-rank p95 over supplied `latencyMs` values. Cost sums supplied `costUsd` values. Partial metrics show coverage. A dash means no measurements. JSON uses `null` for missing aggregates. Cost uses floating-point arithmetic and is intended for comparisons.
- Prompts and answers are included in HTML and JSON. Review them before sharing. Use sanitized fixtures for public reports.
- Checks cover only your stated rules. A single observation per case cannot measure sampling variance. Big suites are held in memory. Word highlighting uses the browser’s `Intl.Segmenter` when available, up to 16,000 combined UTF-16 units and 450,000 word pairs. Larger answers still display in full.

## Development

[Report a reproducible mismatch](CONTRIBUTING.md) using a pair of made-up answers. The guide includes expected CLI results and a short browser check.

```sh
node --test
node race.mjs --help
```

Regenerate the sample after changing the viewer or fixtures with `npm run sample`. The tests compare the shipped report with a fresh render. For optional browser checks, run `node scripts/check-browser.mjs` with Playwright already installed, or pass its absolute module directory and an optional Chromium executable path. Screenshots go to `output/playwright/`.

[MIT](LICENSE) · [technology1521](https://github.com/technology1521) · [More offline tools](https://technology1521.github.io/)
