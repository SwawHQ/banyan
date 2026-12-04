import {test} from 'node:test';
import {outputFixture} from '../../../_shared/_tests/output-fixture.mjs';
import assert from 'node:assert/strict';
import {breadcrumbRows} from '../inspect.mjs';

test('breadcrumb checks count merged navigation anchors and reject legacy slot markers',t => {
  const {write,check} = outputFixture(t,new URL('../entry.mjs',import.meta.url));
  const html = '<html data-navigation=\'{"columns":{},"home":"/","resources":"","default":""}\'><head><link rel=canonical href="https://example.test/"></head><body></body></html>';
  const nav = '<nav class="slot breadcrumb-navigation" data-slot=breadcrumb aria-label=Breadcrumb><div class=page-column><a href=/one/>One</a><div><a href=/two/>Two</a></div></div></nav>';
  const text = html.replace('</body>',nav+'<a href=/outside/>Outside</a></body>');
  const row = breadcrumbRows([{text}])[0];
  assert.equal(row.breadcrumbAnchorCount,2);
  assert.deepEqual(row.breadcrumbPrefetchIssues,[]);
  write('index.html',text);
  check();
  for (const slot of ['data-prefetch-slot','data-prefetch-slot=crumb']) {
    const broken = text.replace('href=/one/', 'href=/one/ '+slot);
    const fault = breadcrumbRows([{text:broken}])[0];
    assert.equal(fault.breadcrumbAnchorCount,2);
    assert.equal(fault.breadcrumbPrefetchIssues.length,1);
    assert.equal(fault.breadcrumbPrefetchIssues[0].href,'/one/');
    write('index.html',broken);
    check(/Breadcrumb anchor must not use/);
  }
});
