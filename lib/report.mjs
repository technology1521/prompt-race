import { readFileSync } from 'node:fs';

function asset(name) {
  return readFileSync(new URL('../view/' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
}

// The data goes in an inert script. Escaping '<' keeps arbitrary outputs in that block.
export function makeReport(report, language = 'en') {
  // Embed the actual CLI evaluator, so a downloaded file works with networking disabled.
  const engine = asset('../lib/evaluate.mjs').replace(/^export function /gm, 'function ');
  const blind = asset('../lib/blind.mjs').replace(/^export /gm, '');
  const samples = ['a', 'b'].map(id => asset('../examples/judge-' + id + '.jsonl'));
  const example = 'const reviewExample = ' + JSON.stringify(samples).replace(/</g, '\\u003c') + ';';
  const content = {
    language,
    checkStyle: '', checkLab: '', checkScript: '',
    css: asset('styles.css'),
    data: JSON.stringify(report).replace(/</g, '\\u003c'),
    app: [engine, blind, example, asset('blind.js'), asset('importer.js'), asset('reader.js')].join('\n')
  };
  if (report.demo) {
    const fixtures = {};
    for (const key of ['baseline', 'wrong', 'correct', 'weak', 'strong']) {
      const extension = ['weak', 'strong'].includes(key) ? '.json' : '.jsonl';
      fixtures[key] = asset('../examples/check-the-checks/' + key + extension);
    }
    content.checkStyle = '<style data-check-lab>' + asset('checks.css') + '</style>';
    content.checkLab = asset('checks.html');
    content.checkScript = '<script data-check-lab>const checkFiles = ' +
      JSON.stringify(fixtures).replace(/</g, '\\u003c') + ';\n' + asset('checks.js') + '</script>';
  }
  return asset('report.html').replace(/\{\{(\w+)\}\}/g, (_, field) => content[field]);
}
