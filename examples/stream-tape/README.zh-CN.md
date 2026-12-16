# 把已保存的流式回答交给 Prompt Race 评分

[English](README.md)

两次回答都说预计等候八分钟，客户端收到的值却从数字 `8` 变成了字符串 `"8"`。这组合成样本展示了同一句话如何因为 JSON 字段类型变化而未通过检查。

需要 Node.js 22 及以上版本，以及支持纯文本 SSE 的可信 [Stream Tape](https://github.com/technology1521/stream-tape/tree/v1.5.0) 源码。把 `stream-tape/` 和 `prompt-race/` 放在同一目录下。只有执行转换命令才会加载本地 `stream-tape/tape.js`，无需安装依赖或调用接口。

如果下载了 [v1.5.0 源码包](https://github.com/technology1521/stream-tape/archive/refs/tags/v1.5.0.zip)，解压后请把文件夹改名为 `stream-tape`。每条 JSONL 记录的键名必须唯一，可选的 `t_ms` 必须是非负的安全整数。

在 `prompt-race/examples/stream-tape/` 目录依次执行两条命令。

```sh
node convert.mjs batch output --plain-sse-after
node ../../race.mjs ../check-the-checks/strong.json output/before.jsonl output/after.jsonl --html output/report.html --json output/report.json
```

转换成功返回 **0**，评分命令按预期返回 **1**。打开 `output/report.html`，报告会选中 **02 · queue-status**。搜索 `/minutes` 可只保留这条用例。在“检查项”中查看实际值 `"8"` 两边的引号。[评分规则](../check-the-checks/strong.json) 要求 `/minutes` 是数字 `8`。基线通过 3/3，候选通过 2/3。再次演示时，把两条命令中的 `output` 都换成新的目录名。

## 换成自己的录制文件

- 把同一批次的两组录制分别放进同一目录的 `before/` 和 `after/`，个人数据请放在仓库外。两侧的用例 ID 集合必须相同且非空。每个用例只放一个普通文件，命名为 `<id>.sse` 或 `<id>.jsonl`。ID 由小写英文字母、数字、短横线和下划线组成，首字符必须是字母或数字。两侧扩展名可以不同。评分规则也要使用相同 ID。同名配对无法核实文件是否确实来自同一批次。
- 默认只接收[基线示例](batch/before/queue-status.jsonl)中的 JSONL 格式。每条增量只含 `id`、`role` 和字符串 `delta`。同一文件的回复 `id` 必须是相同的非空白字符串，角色必须是 `assistant`。最后一条只含相同的 `id` 和 `done` 为 `true` 的标记。每行都可附带 `t_ms`，评分时忽略。候选列表、工具消息、提前停止标记、快照和其他扩展字段都会被拒绝。
- 纯文本 SSE 需指定 `--plain-sse-before`、`--plain-sse-after` 或同时指定两者。每个选项对**该侧全部文件**生效。参见[候选示例](batch/after/queue-status.sse)。先用一个 `event: answer` 事件和一行或多行 `data:` 保存回答，再用单独的 `data: [DONE]` 事件结束。数据提供方须确认事件里只有最终正文。即使正文看起来像 JSON，也会原样保留，请勿把协议消息标成回答。
- 每个文件只保存一次完整且非空白的回答。使用 UTF-8，上限为 2 MiB 和 12,000 个事件。每个 SSE 事件都以空行结束。Stream Tape 必须报告完成、零问题且仅有一段正文。转换器拒绝未完成的流和解析器标出的歧义。其他格式可直接用 Stream Tape 查看。
- 转换器先校验两侧，再写入文件。所有回答暂存于内存。输出目录必须尚未创建，且父目录已存在。返回 **2** 时请检查输入或读写问题，丢弃可能残留的输出。成功时生成的两份 JSONL 按 ID 排序，每行只有 `id` 和 `output`。流时间戳不会用来推算延迟。输出包含回答，报告还包含提示词，请妥善保管。
