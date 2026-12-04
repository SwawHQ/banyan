import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {site,output,checked,cli} from './output-fixture.mjs';

test('breadcrumb and prefetch payload checks keep parsing failures and runtime pairing separate',() => {
  const html = fs.readFileSync(path.join(site,'public/index.html'),'utf8');
  const breadcrumb = output('bad breadcrumb',html.replace(/<html\b[^>]*>/,'<html data-navigation="{">'));
  checked('check/html/breadcrumb',breadcrumb,/Invalid breadcrumb payload/);
  assert.equal(cli('check/prefetch/payload',[breadcrumb]).status,0);
  const prefetch = output('bad prefetch',html.replace('</body>','<script type=application/json id=site-prefetch-data>{broken}</script></body>'));
  checked('check/prefetch/payload',prefetch,/Invalid prefetch payload/);
  assert.equal(cli('check/html/breadcrumb',[prefetch]).status,0);
  const paired = output('unpaired prefetch',html.replace('</body>','<script type=application/json id=site-prefetch-data>{"enabled":true,"modes":{"default":"moderate"},"prerender":{},"sw":{"enabled":false,"url":"/sw.js","scope":"/"}}</script></body>'));
  checked('check/prefetch/payload',paired,/Missing prefetch runtime/);
});
