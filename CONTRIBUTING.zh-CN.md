# 复现一次对比
[English](CONTRIBUTING.md)

如果两条回答配错了行、某条规则的评分出乎意料，或重开盲评后结果发生变化，先用虚构文本复现，再[提交问题](https://github.com/technology1521/prompt-race/issues/new?template=comparison.md)。中英文都可以。

**浏览器对比**　打开下载好的 `docs/index.html`，选择「对比 JSONL」。在 A 区粘贴下面两行。

```jsonl
{"id":"ferry","output":"Pier 6"}
{"id":"tea","output":"Tea"}
```

在 B 区粘贴下面两行，点击「对比」。

```jsonl
{"id":"tea","output":"Tea\n"}
{"id":"ferry","output":"Pier 6"}
```

预期只有 `tea` 发生变化。打开空白字符标记，多出的换行会显示为 **LF**。试着交换行序或只改一个字符，找出引发问题的最小改动。纯文本对比只显示差异。

**规则评分**　用 Node.js 22 或更新版本，在仓库根目录逐条执行。

```sh
node race.mjs examples/check-the-checks/weak.json examples/check-the-checks/baseline.jsonl examples/check-the-checks/wrong.jsonl
node race.mjs examples/check-the-checks/strong.json examples/check-the-checks/baseline.jsonl examples/check-the-checks/wrong.jsonl
```

第一条命令让三条错误回答全部通过，退出码为 0。第二条发现三个错误，退出码为 1。反馈时写出能复现问题的最小规则和虚构回答。若涉及 [Promptfoo 转换脚本](examples/promptfoo/README.zh-CN.md)，只需给出能触发问题的虚构行列序号、映射 ID 和回答。

**发布之前**　逐行确认内容可以公开。请略去真实导出文件、内部网址、本地路径、工作提示词、盲评存档和报告。截图即使隐藏了文件名，也可能显示回答正文。

**提交代码**　附上能重现问题的样例并运行 `node --test`。修改网页或演示数据时，请先用 `npm run sample` 更新离线报告。改动界面文字后请检查中英文显示。
