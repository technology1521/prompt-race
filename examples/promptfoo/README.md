# Recheck two columns from a saved Promptfoo export

[简体中文](README.zh-CN.md)

Six shuffled rows, two providers, three cases. Both columns score **2/3** under the same Prompt Race rules. Which case got worse?

From `examples/promptfoo/`, use Node.js 22 or newer. The example runs offline and needs no packages or model access.

```sh
node convert.mjs results.jsonl ids.json 0 1 runs
node ../../race.mjs ../check-the-checks/strong.json runs/before.jsonl runs/after.jsonl --html runs/report.html
```

Run the commands separately. The converter creates a new directory and exits 0. The second command writes the report and exits **1** as expected. Open `runs/report.html`. Returns went from 30 to 130 days, the pen order was fixed, and the queue estimate still passed. A regression blocks the check even when the scores tie.

| Case | Column 0 | Column 1 |
| --- | --- | --- |
| refund-window | 30 days | 130 days |
| queue-status | 8 minutes | 8 minutes |
| line-items | red cable | green pen |

**Use your own file**

The sample directory `runs/` is ignored by Git here. For real data, keep the export, mapping and results outside the checkout. You can also open both converted files in the [offline viewer](../../docs/index.html) under **Compare JSONL**, then add a suite if you want scores.

1. Start with one saved UTF-8 JSONL export. Check the expanded test list from that exact evaluation. Edit [ids.json](ids.json) so each `testIdx` maps to one unique ID in your suite. The array sets the output order. A row's own `id` can identify a result, so the converter ignores it.
2. Choose two distinct zero-based `promptIdx` values. The first becomes `before.jsonl` and the second becomes `after.jsonl`. Use a fresh directory name for every conversion. Replace the rule file in the second command with your suite.
3. Review both files before sharing. The only fields are the mapped `id` and the exact text of `response.output`. Prompts, metadata, grades, paths and provider settings are never copied as separate fields. **The answer itself or an ID may contain sensitive text.** Prompt Race grades the saved answers again and includes their text in reports.

**Supported subset**

The reference is [Promptfoo 0.128.0 JSONL](https://github.com/promptfoo/promptfoo/blob/0.128.0/site/docs/configuration/outputs.md#jsonl-format) and its [EvaluateResult fields](https://github.com/promptfoo/promptfoo/blob/0.128.0/src/types/index.ts). The example data is synthetic. A full JSON report, objects or arrays in `response.output`, and repeated trials are outside this example.

- Each mapped test needs exactly one result in each selected column. All nonblank lines are validated, including extra columns. Duplicate keys, unmapped tests and invalid UTF-8 stop conversion before any files are created.
- Providers may differ across columns. Within a column, the provider ID, label and prompt ID must stay consistent when present. Mixed evaluation IDs, duplicate cells, nonzero repeat indices and repeated trial groups within a column are rejected. Without identifiers, the converter cannot detect every merged batch or a mistaken mapping. Never concatenate runs.
- A failed assertion with a saved text answer can be compared. A runtime error or missing text stops conversion. See the upstream [failure codes](https://github.com/promptfoo/promptfoo/blob/0.128.0/src/types/results.ts). Empty strings are accepted. If the exporter replaced an answer with a placeholder, only that placeholder can be compared. Inputs must fit in memory. Conversion errors exit 2.

Run `node --test convert.test.mjs` to verify the converter.
