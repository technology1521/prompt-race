# Turn saved streams into a Prompt Race comparison

[简体中文](README.zh-CN.md)

The estimated wait stays at eight minutes. One client receives `8` and the next receives `"8"`. This synthetic batch shows how a JSON type change can break a check even when the sentence reads the same.

Use Node.js 22+ and a trusted copy of [Stream Tape](https://github.com/technology1521/stream-tape/tree/v1.5.0) with plain SSE support. Place `stream-tape/` beside `prompt-race/`. The converter loads the local `stream-tape/tape.js` only when you run it. No package install or API call is needed.

When using [the v1.5.0 source ZIP](https://github.com/technology1521/stream-tape/archive/refs/tags/v1.5.0.zip), rename its extracted folder to `stream-tape`. Keep the folder names exactly as shown. Each JSONL record uses unique keys. Optional `t_ms` values must be nonnegative safe integers.

From `prompt-race/examples/stream-tape/`, run these commands in order.

```sh
node convert.mjs batch output --plain-sse-after
node ../../race.mjs ../check-the-checks/strong.json output/before.jsonl output/after.jsonl --html output/report.html --json output/report.json
```

The converter exits **0**. Prompt Race exits **1** on purpose. Open `output/report.html` on **02 · queue-status**. Enter `/minutes` in the search box to keep just this case. Look for the quotes around `"8"` under **Checks**. The [suite](../check-the-checks/strong.json) expects the number `8` at `/minutes`. The baseline passes 3/3 and the candidate passes 2/3. To repeat the example, choose a new output directory in both commands.

## Use your own captures

- Put one batch in a local directory with `before/` and `after/`. Keep your own data outside the checkout. Both sides must have the same nonempty set of case IDs. Use a regular file named `<id>.sse` or `<id>.jsonl` per case. IDs start with a lowercase ASCII letter or digit and may also contain `-` and `_`. The extensions can differ between sides. Use the same IDs in your suite. Pairing by name cannot verify batch provenance.
- Default mode accepts one deliberately narrow JSONL format. See [the baseline](batch/before/queue-status.jsonl). Each delta has only `id` (the same nonblank reply ID throughout that file), `role` set to `assistant`, and a string `delta`. End with only that same `id` and `done` set to `true`. An optional `t_ms` on any line is ignored. No candidate lists, tool messages, finish events, snapshots or extra fields are accepted.
- For literal SSE use `--plain-sse-before`, `--plain-sse-after`, or both. Each flag applies to the **entire side**. See [the candidate](batch/after/queue-status.sse). Require one `event: answer` block with one or more `data:` lines, followed by a separate `data: [DONE]` block. The producer must guarantee that the answer block contains just the final text. Its contents are preserved even if they look like JSON. Never label a protocol envelope as an answer.
- Supply one complete, nonblank reply per file, encoded in UTF-8, up to 2 MiB and 12,000 events. Terminate SSE events with blank lines. Stream Tape must mark each capture complete, with zero issues and one text segment. The converter rejects partial streams and reported ambiguities. Use Stream Tape directly to inspect captures in other formats.
- The converter checks both sides before writing. It holds the answers in memory and requires a fresh directory under an existing parent. On exit **2**, correct the input or I/O problem and discard any partial output. A successful run writes sorted JSONL rows containing only `id` and `output`. Stream timestamps never become latency measurements. Keep generated files private because they contain the recovered answers and reports also contain prompts.
