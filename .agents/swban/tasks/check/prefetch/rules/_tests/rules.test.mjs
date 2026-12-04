import {test} from 'node:test';
import {outputFixture} from '../../../_shared/_tests/output-fixture.mjs';

const rules = JSON.stringify({prefetch:[{source:'document',where:{and:[{selector_matches:'html[data-prefetch-native-ready] a'},{selector_matches:'html[data-prefetch-ready] a:has(> .item-icon > svg.icon-folder)'},{href_matches:'/*',relative_to:'document'}]},eagerness:'eager'}]});

test('shared inline rules checks cover disabled, accepted, invalid JSON and missing native gate',t => {
  const {write,check} = outputFixture(t,new URL('../entry.mjs',import.meta.url));
  const html = '<html><head><link rel=canonical href="https://example.test/"></head><body></body></html>';
  write('index.html',html);
  write('_headers','/*\n  Cache-Control: no-cache');
  write('edgeone.json',JSON.stringify({headers:[{source:'/*',headers:[]}]}));

  const put=value=>write('index.html',html.replace('</body>','<script id=site-speculation-rules type=speculationrules>'+value+'</script></body>'));
  check();
  put(rules);check();
  put('{broken');check(/Invalid speculation rules JSON/);
  put(JSON.stringify({prefetch:[{source:'document',where:{and:[{selector_matches:'a'}]},eagerness:'moderate'}]}));
  check(/Invalid shared document rules/);
  put(rules);write('_headers','/*\n  Speculation-Rules: "/wrong.json"');
  check(/must not also/);
});
