# 用 Prompt Race 复核已保存的 Promptfoo 两列回答

[English](README.md)

6 条打乱顺序的合成记录，来自两个虚构提供方，共 3 道题。用同一套规则重新评分，两列都得 **2/3**。哪一道退步了？

进入 `examples/promptfoo/`，用 Node.js 22 或更高版本分别运行以下命令。全程离线，无需安装依赖或调用模型。

```sh
node convert.mjs results.jsonl ids.json 0 1 runs
node ../../race.mjs ../check-the-checks/strong.json runs/before.jsonl runs/after.jsonl --html runs/report.html
```

第一条命令新建目录，转换成功后退出码为 0。第二条写出报告，预期退出码为 **1**。打开 `runs/report.html`，会看到退款期限从 30 天变成了 130 天，商品名称得到纠正，等待时间仍然通过。即使总分持平，有一题回归也会拦下检查。

| 用例 | 第 0 列 | 第 1 列 |
| --- | --- | --- |
| refund-window | 30 天 | 130 天 |
| queue-status | 8 分钟 | 8 分钟 |
| line-items | 红色线缆 | 绿色签字笔 |

**换成自己的文件**

Git 会忽略本示例目录下的 `runs/`。处理真实数据时，建议将原始文件、映射和转换结果都放在仓库外。也可以用[离线网页](../../docs/index.html)的「对比 JSONL」打开两份结果，按需添加规则评分。

1. 使用同一次评测保存的 UTF-8 JSONL。对照这批评测展开后的测试列表，编辑 [ids.json](ids.json)，把每个 `testIdx` 明确映射到规则文件中唯一的用例 ID。数组顺序决定输出顺序。每条结果自身的 `id` 可能是结果编号，转换时会忽略。
2. 指定两个从 0 开始且不同的 `promptIdx`。第一列写入 `before.jsonl`，第二列写入 `after.jsonl`。每次请指定一个尚不存在的输出目录，再把第二条命令中的规则文件换成自己的。
3. 分享前检查两份输出。每行只保留映射的 `id` 与 `response.output` 原文，提示词、元数据、评分、路径和提供方设置都不会单独写入。**回答正文和自定义 ID 本身仍可能包含敏感内容。** Prompt Race 会重新评分，报告中也有原文。

**支持范围**

参照 [Promptfoo 0.128.0 的 JSONL 文档](https://github.com/promptfoo/promptfoo/blob/0.128.0/site/docs/configuration/outputs.md#jsonl-format)和 [EvaluateResult 字段](https://github.com/promptfoo/promptfoo/blob/0.128.0/src/types/index.ts)。本例只处理文本回答，暂不支持完整 JSON 报告、对象或数组形式的回答，以及重复试次。

- 选中的两列必须各有一条对应每个用例的记录。转换器会检查所有非空行，包括其他列。键名重复、映射缺项或 UTF-8 损坏时，会在创建文件前退出。
- 两列可以使用不同提供方。同列的提供方 ID、标签和提示词 ID 一旦出现，就必须保持一致。混用评测 ID、同一格多条结果、非零重复序号或同列试次组重复时，转换器会退出。若原始记录缺少标识，工具无法识别所有混批或人工映射错误，请勿拼接多批结果。
- 断言失败但有文本回答的记录仍可重新评分。执行报错或缺少文本会中止转换，详见[上游错误码](https://github.com/promptfoo/promptfoo/blob/0.128.0/src/types/results.ts)。空字符串可以保留。若导出时原文被占位文本替换，工具也只能比较占位文本。输入文件需能装入内存。转换出错时退出码为 2。

运行 `node --test convert.test.mjs` 可验证转换器。
