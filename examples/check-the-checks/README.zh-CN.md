# 三条都答错，为什么得了 3/3？

[English](README.md) · [直接打开互动示例](https://technology1521.github.io/prompt-race/#checks-zh)

[错误回答](wrong.jsonl)把退货期写成了 130 天，把等待时间写成了 18 分钟，还把一支蓝铅笔写成了 99 支，第二件商品换成了红色线缆。两套规则检查完全相同的虚构回答。

用 Node.js 22 或更新版本，在 `examples/check-the-checks/` 目录运行下面两条命令。无需安装依赖。

```sh
node ../../race.mjs weak.json baseline.jsonl wrong.jsonl
node ../../race.mjs strong.json baseline.jsonl wrong.jsonl
```

再运行 `node days.mjs`。这个[小程序](days.mjs)将回复里的天数从 0 改到 365，每次同时替换数字字段和正文。片段检查放过了 30、130、230 和 330。字段检查只通过 30。这组结果只针对这个固定句式。

将两条命令末尾的 `wrong.jsonl` 换成 [correct.jsonl](correct.jsonl)，再试一次。对照组保留了[基线](baseline.jsonl)的数值，调整了措辞和 JSON 键的顺序。

| 候选回答 | [弱规则](weak.json) | [字段规则](strong.json) |
| --- | --- | --- |
| 错误回答 | 3/3，退出 0 | 0/3，退出 1 |
| 正确对照 | 2/3，退出 1 | 3/3，退出 0 |

- `130 days` 包含 `30 days`，`18 minutes` 也包含 `8 minutes`。原有的两项商品检查只看第一件的名称和第二件的数量。
- 正确对照里的 `cannot guarantee` 明确表示无法保证，但排除词 `guarantee` 仍会命中。
- 字段规则按类型核对 `/days`、`/minutes` 以及前两件商品的名称和数量。它不会检查额外商品，也无法判断 `reply` 是否与数字一致。自由文本仍需复核。

文件模式默认使用 `--fail-on regression`。原先通过的检查变成失败，或任一侧缺少用例时退出 1。其余正常比较退出 0，参数、输入或读写出错退出 2。改用 `--fail-on any` 也无法补上规则漏查的字段。
