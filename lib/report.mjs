import { readFileSync } from 'node:fs';

function asset(name) {
  return readFileSync(new URL('../view/' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
}

// The data goes in an inert script. Escaping '<' keeps arbitrary outputs in that block.
export function makeReport(report, language = 'en') {
  // Embed the actual CLI evaluator, so a downloaded file works with networking disabled.
  const engine = asset('../lib/evaluate.mjs').replace(/^export function /gm, 'function ');
  const content = {
    language,
    css: asset('styles.css'),
    data: JSON.stringify(report).replace(/</g, '\\u003c'),
    app: [engine, asset('importer.js'), asset('reader.js')].join('\n')
  };
  return asset('report.html').replace(/\{\{(\w+)\}\}/g, (_, field) => content[field]);
}
