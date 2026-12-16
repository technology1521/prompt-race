# Prompt Race

**[浏览器对比 JSONL](https://technology1521.github.io/prompt-race/?lang=zh)** · **[直接试评 4 题](https://technology1521.github.io/prompt-race/#blind-zh)** · [English](README.md) · [下载离线 HTML](https://github.com/technology1521/prompt-race/releases/latest/download/prompt-race-demo.html) · [下载 ZIP](https://github.com/technology1521/prompt-race/archive/refs/heads/main.zip) · [输入文件示例](examples/)

**两次评测都是 8 题通过 6 题，但其中一版把 30 天退货期写成了 14 天。**

修改提示词、切换模型或更换 API 网关后，Prompt Race 可以离线比较已保存的回答，逐条指出哪项要求失效、哪些词发生了变化。已有时延和费用记录也可以一起查看。

![两组回答的通过数相同，离线报告高亮了从 30 天变成 14 天的退货条款](docs/preview.png)

**[三条都答错，为什么得了 3/3？](https://technology1521.github.io/prompt-race/#checks-zh)** `130 days` 包含 `30 days`。点开实验，切换「字段检查」再看同一批回答。[下载源码后的复现步骤](examples/check-the-checks/README.zh-CN.md)

## 用浏览器对比两份文件

下载仓库后双击 [docs/index.html](docs/index.html)，右上角切换到「中文」。只需这一个 HTML 文件就能离线操作。点击「对比 JSONL」，可以先点「填入示例」和「开始对比」，也可以用自己的回答。

1. 在 A 区放入基线组，B 区放入候选组。支持拖放、选择文件或粘贴文本，每行一个 JSON 对象。想快速体验，可在左侧粘贴 `{"id":"a","output":"30 天"}`，右侧粘贴 `{"id":"a","output":"14 天"}`。
2. 点击「开始对比」或按 **Ctrl/⌘ + Enter**。工具按 ID 精确对齐，列出相同、有变化和缺失的回答，也会保留只在候选组出现的 ID。直接对比会逐字比较解码后的字符串，包括空白和 Unicode 编码差异，此时不评分。
3. 需要判断对错时，展开「添加用例规则」，导入[用例文件](examples/support.json)，并使用匹配的[基线组](examples/baseline.jsonl)和[候选组](examples/swift.jsonl)。此时使用命令行默认的回归检查策略。
4. 「下载 HTML」保存可交互的离线报告。「下载 JSON」保存全部逐项结果，包含被筛选隐藏的行。两者都含当前对比原文。「恢复原报告」会清空导入内容，回到打开页面时的状态。

文件只在本地浏览器处理。两组 JSONL 都要有记录，使用 UTF-8 编码。每份输入最多 5 MiB，合计最多 5,000 个不同的用例 ID。JSONL 格式错误时会选中对应行。按 **Esc** 关闭编辑器会在当前标签页保留草稿，点「清空」可清除草稿。比较更大的用例集或多组候选时可使用命令行。

试试把 `{"id":"water","output":"Harbor"}` 放进 A，把 `{"id":"water","output":"Harbor\n"}` 放进 B。末尾多出的换行会显示为 **LF**。关闭「标出变化的空白字符」可直接看原文。**SP** 表示空格，**TAB** 表示制表符，**CR** 表示回车。标记只改变显示，下载的 JSON 保留原始字符串。差异过大时可能只显示原文。

## 先选回答，再看来源

[直接试评 4 题](https://technology1521.github.io/prompt-race/#blind-zh)，或在离线页面选择「盲评 → 试评 4 题」。其中一题要求告诉顾客，包裹会在周五中午前送达。你会把哪一份回答发给顾客？

![离线盲评界面展示同一提示词下打乱左右位置的两份回答和四个投票选项](docs/blind.png)

1. 使用自己的数据时，点「盲评」，导入两份 JSONL，例如[第一组](examples/judge-a.jsonl)和[第二组](examples/judge-b.jsonl)。两组 ID 必须唯一且完全对应，行序可不同。盲评模式还接受 `prompt` 字段，例如 `{"id":"a","prompt":"什么时候到？","output":"周五。"}`。也可以提供包含相同 ID 的用例集。多个来源提供同一题的提示词时，文字必须完全一致。
2. 点「开始盲评」。每题可先写备注，再选「左侧更好」「右侧更好」「平局」或「跳过」。手机上按上下位置选择。也可以直接按 **1–4**。投票后自动跳到下一道未评题。使用 **← / →** 或题目列表可以回看、改票。两组回答出现在左侧的次数相差最多一次，同一场评审中每题的位置保持不变。
3. 「保存进度 JSON」下载完整的 JSON 文件。下次选择「盲评 → 打开盲评 JSON」，原题、左右顺序、当前位置、投票和备注会一起恢复，不会同编辑器中的另一批回答混用。关闭页面前请手动保存。
4. 每题都有选择后，点「锁定并揭晓」查看原始组名、胜场、平局和跳过数。「保存完整 JSON」会同时记录每题的胜出组和汇总数据。结果文件也能重新打开，逐题核对。平局和跳过均不计入任一方的胜场。

投票界面隐藏文件名、用例 ID、指标和检查项。如果提示词或回答里包含模型名称，请先自行去除。进度和结果文件以明文保存双方名称、原文、左右顺序和备注。SHA-256 校验用于发现误改，拿到文件的人仍可读取和修改内容。请用支持 Web Crypto 的浏览器通过 HTTPS 或本地文件打开。每场最多 5,000 题，每份输入最多 5 MiB，重新打开的盲评 JSON 最多 48 MiB。

### 只分享统计，保留评审原文

[直接试评四题](https://technology1521.github.io/prompt-race/#blind-zh)，或[跟着演示投票](https://technology1521.github.io/zh/notes/blind-review/)。每题两份回答的位置会变化，按内容选择即可。

1. 第一题选保留周五送达承诺的回答。
2. 第二题选允许在 30 天内申请退货、没有保证退款的回答。
3. 第三题是末班渡轮的提醒，选「跳过」。
4. 第四题的摘要完全相同，选「平局」，再点「锁定并揭晓」。

![四题盲评结果。A 和 B 各胜一题，一题平局，一题跳过。](docs/summary-zh.svg)

在「分享统计」里点「下载 SVG」保存 README 配图，或点「下载 Markdown」保存表格。将图片和 README 放在同一目录，用 `![盲评结果](./blind-summary.svg)` 引用图片。下载前可以切换界面语言，选择中英文标签。

A、B 对应最初导入的两组回答。分母是**全部 4 题**，A 和 B 各胜 1/4，平局和跳过各占 1/4。即使全部跳过，分母仍是总题数。

这两种摘要只包含统计数字和固定文案，省去组名、文件名、ID、提示词、回答、备注、左右顺序、随机种子和校验值。题数很少时，别人仍可能从票数推断个人选择。若需要重新打开或逐题核对，请另外保存并妥善保管含原文的**完整 JSON**。摘要无法恢复评审。

## 试用命令行

内置报告中切换候选组到 **careful**，可以看到一条缺失的回答和不完整的时延记录。示例中的回答、价格和耗时均为模拟数据。

要重新生成报告，请在仓库根目录使用 Node.js 22 或更高版本执行以下命令。全程离线，无需安装依赖或提供密钥。

```sh
node race.mjs demo --lang zh --html report.html
```

演示模式会列出回归，默认退出码为 0。单独运行 `node race.mjs demo --lang zh --fail-on regression`，相同的回归会让进程以 1 退出。用自己的文件做比较时，默认就会检查回归。

双击打开 `report.html`，点彩色编号可以跳到具体用例。评分报告打开时会选中第一组对比中第一条退步的用例。如果没有退步，显示第一条。可以搜索当前两组的回答、用例 ID、提示词、文字检查项和 `/minutes = 8` 这样的 JSON 规则。换语言只会切换界面，原始记录保持原样。

## 比较自己的回答

先把用例保存为 UTF-8 文件 `cases.local.json`。每条用例需要唯一的字符串 ID、供审阅的提示词和至少一项检查。

```json
{
  "name": "售后客服",
  "cases": [
    {
      "id": "退货期限",
      "prompt": "请说明可以在 30 天内退货。",
      "checks": [
        { "contains": "30 天" },
        { "excludes": "无条件" }
      ]
    },
    {
      "id": "工单分流",
      "prompt": "将重复扣费工单分到财务组，请返回 JSON。",
      "checks": [
        { "pointer": "/标签/0", "is": "财务" }
      ]
    }
  ]
}
```

每组结果保存为一个 JSONL 文件，每行一条记录。**output 必须是字符串**，结构化回答需要按 JSON 字符串转义。缺少整条记录与返回空字符串分别处理。未记录耗时或费用时省略对应字段。

`old.local.jsonl`

```jsonl
{"id":"退货期限","output":"您可以在 30 天内退货。","latencyMs":580,"costUsd":0.002}
{"id":"工单分流","output":"{\"标签\":[\"财务\"]}"}
```

`new.local.jsonl`

```jsonl
{"id":"退货期限","output":"您可以在 14 天内退货。","latencyMs":410}
{"id":"工单分流","output":"{\"标签\":[\"财务\"]}"}
```

```sh
node race.mjs cases.local.json old.local.jsonl new.local.jsonl --lang zh --html report.html --json report.json
```

示例会写出两份报告，因退货期限出错返回退出码 **1**。可以继续追加更多候选文件，它们都与第一组基线比较。各组文件去掉最后一个扩展名后，名称必须互不相同。工具按 ID 精确匹配，按用例顺序展示。出现重复 ID、未知 ID 或多余字段时会提示输入错误。

### 导入程序已有的日志

已有 Promptfoo 导出的 JSONL？[离线复核其中两列](examples/promptfoo/README.zh-CN.md)。示例按测试序号对齐六条乱序记录。两组都通过了 2/3，其中一组却把退货期从 30 天写成了 130 天。

如果保存的是流式回答，可以用 Stream Tape [按用例对齐两组录制](examples/stream-tape/README.zh-CN.md)。两版都说等八分钟，字段却从数字 `8` 变成字符串 `"8"`。试试哪条检查能发现这个变化。[把两种值放进叫号屏试试](https://technology1521.github.io/zh/notes/eight-minutes/)。

如果 `See[1].` 变成了 `See.`，可以先[换三种输入和两种读法](https://technology1521.github.io/zh/notes/missing-citation/)，找出脚注在哪一步丢失。怀疑两条回复拼在一起时，[打开原始事件对照](https://technology1521.github.io/stream-tape/#sample=split&event=2&lang=zh)。

[导入脚本](examples/import.mjs) 从[示例记录](examples/recordings.jsonl) 的 `response.choices[0].message.content` 读取文本。根据自己的日志格式修改 `convert()` 即可。为保护原始数据，导入脚本要求目标文件尚不存在。

```sh
node examples/import.mjs examples/recordings.jsonl imported.local.jsonl
node race.mjs examples/support.json examples/baseline.jsonl imported.local.jsonl --lang zh --fail-on none --html report.html
```

对比两个网关时，请用自己的程序为每个网关、每条用例各保存一份回答。尽量保持输入和采样参数一致。仅在程序有实际记录时填写毫秒耗时和美元费用。

## 检查规则与 CI

| 检查 | 判断方式 |
| --- | --- |
| `{"contains":"周末"}` | 必须包含指定的连续文本。 |
| `{"excludes":"FREE","ignoreCase":true}` | 转为小写后不得出现指定文本。 |
| `{"equals":"Café 🥐"}` | 整段回答匹配，包括空格和换行。 |
| `{"pointer":"/items/0/qty","is":2}` | 读取嵌套 JSON 值，比较类型和值。字符串 `"2"` 不通过。 |

文本检查统一使用 Unicode NFC。可选的 `ignoreCase` 使用 JavaScript 小写转换。JSON 检查按解析后的值精确比较，忽略对象字段顺序，保留数组顺序。空路径代表根节点，键名中的斜杠写成 `~1`，波浪号写成 `~0`。带 Markdown 代码围栏的回答无法直接解析为 JSON。

| 选项 | 返回退出码 1 的条件 |
| --- | --- |
| `--fail-on regression`，文件模式默认 | 有任意一项检查由通过变为失败，或任一组缺少记录。 |
| `--fail-on any` | 候选组有任意一项检查失败，或任一组缺少记录。 |
| `--fail-on none`，演示模式默认 | 仅生成报告，仍显示各项失败。 |

**退出码 0** 表示符合当前策略或仅生成报告。**退出码 2** 表示输入、参数或文件读写出错。退出码 1 时报告仍然可用。已有的报告文件会被替换。

一题需要全部检查都通过才算答对。状态优先级依次为缺失、回归、改善。改善的用例也可能存在其他失败项。HTML 显示当前所选候选组的检查结果。任意候选组触发失败条件时，进程都会返回 1。

把下列命令放入 CI 即可。改用 `--json -` 可以让标准输出只包含 JSON。

```sh
node race.mjs cases.local.json old.local.jsonl new.local.jsonl --lang zh --html output/review.html --json output/review.json
```

## 指标与边界

- p95 只使用已记录的 `latencyMs`，按升序取第 ⌈0.95 × 样本数⌉ 个值。费用汇总已记录的 `costUsd`。只有部分记录时会显示覆盖比例。没有记录时显示横线，JSON 汇总值为 `null`。费用采用浮点计算，适合比较。
- HTML 和 JSON 报告内含提示词及回答原文。分享前检查内容，公开报告请使用脱敏样例。
- 工具只评估明确写入的规则。每题只有一条记录，无法据此计算多次采样的波动。所有输入会加载到内存。浏览器支持 `Intl.Segmenter` 时，两段文本合计不超过 16,000 个 UTF-16 单元且分词数量乘积不超过 450,000 才逐词高亮。更长的回答仍会完整展示。

## 开发

[用两条虚构回答反馈问题](CONTRIBUTING.zh-CN.md)。指南列出了命令行的预期结果和浏览器里的复现步骤。

```sh
node --test
node race.mjs --help
```

修改报告界面或样例后运行 `npm run sample` 更新英文示例。测试会比较现有报告和新生成的文件。可选浏览器检查可在已安装 Playwright 的环境执行 `node scripts/check-browser.mjs`，也可以依次传入 Playwright 模块绝对路径和 Chromium 可执行文件路径。截图保存在 `output/playwright/`。

[MIT 许可](LICENSE) · [technology1521](https://github.com/technology1521) · [更多离线工具](https://technology1521.github.io/zh/)
