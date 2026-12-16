import { readFileSync } from 'node:fs';

function asset(name) {
  return readFileSync(new URL('../view/' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
}

// The data goes in an inert script. Escaping '<' keeps arbitrary outputs in that block.
export function makeReport(report, language = 'en') {
  const content = {
    language,
    css: asset('styles.css'),
    data: JSON.stringify(report).replace(/</g, '\\u003c'),
    app: asset('reader.js')
  };
  return asset('report.html').replace(/\{\{(\w+)\}\}/g, (_, field) => content[field]);
}
