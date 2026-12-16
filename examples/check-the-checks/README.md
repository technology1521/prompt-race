# Three wrong answers scored 3/3

[简体中文](README.zh-CN.md) · [Open the interactive comparison](https://technology1521.github.io/prompt-race/#checks)

The [wrong answers](wrong.jsonl) offer 130 days for returns, quote an 18-minute wait and replace one blue pencil and two green pens with 99 pencils and two red cables. Both suites check the same fictional answers.

Run these commands in `examples/check-the-checks/` with Node.js 22 or later. No packages are required.

```sh
node ../../race.mjs weak.json baseline.jsonl wrong.jsonl
node ../../race.mjs strong.json baseline.jsonl wrong.jsonl
```

Run `node days.mjs` to [try every whole number from 0 to 365](days.mjs). Each trial changes the number in the JSON field and in the sentence. The fragment accepts 30, 130, 230 and 330. The field check accepts only 30. These results apply to this sentence pattern.

Replace `wrong.jsonl` with [correct.jsonl](correct.jsonl) in both commands. This control keeps the [baseline](baseline.jsonl) values and changes the wording and JSON key order.

| Candidate | [Weak checks](weak.json) | [Field checks](strong.json) |
| --- | --- | --- |
| Wrong answers | 3/3, exit 0 | 0/3, exit 1 |
| Correct control | 2/3, exit 1 | 3/3, exit 0 |

- `130 days` contains `30 days`. Likewise, `18 minutes` contains `8 minutes`. The weak item checks cover only the first name and the second quantity.
- The control says `cannot guarantee` to avoid making a promise. The exclusion still matches `guarantee`.
- Field checks compare both value and type for `/days`, `/minutes` and the names and quantities of the first two items. They ignore extra items and cannot tell whether `reply` agrees with the numbers. Review the wording separately.

File comparisons default to `--fail-on regression`. A lost check or a case missing on either side gives exit 1. Other valid comparisons exit 0. Bad arguments, input or file errors give exit 2. Even `--fail-on any` can miss an error when the rules leave a field unchecked.
