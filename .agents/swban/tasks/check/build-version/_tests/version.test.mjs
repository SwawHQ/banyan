import {test} from 'node:test';
import {outputFixture} from '../../_shared/_tests/output-fixture.mjs';
import fs from 'node:fs';
import path from 'node:path';

test('build version checks compare the rendered version with the content-version JSON',t => {
  const {directory,write,check} = outputFixture(t,new URL('../entry.mjs',import.meta.url));
  const html = '<html><head><link rel=canonical href="https://example.test/"></head><body></body></html>';
  write('index.html',html.replace('</body>','<time data-site-build-version title=v20261008120000 datetime=2026-10-08T12:00:00Z>v20261008120000</time></body>'));
  write('sw.js','const versionURL = "/sw-version.json";');
  write('sw-version.json',JSON.stringify('v20261008120000'));
  check();
  write('sw-version.json',JSON.stringify('v20261008130000'));
  check(/sw-version\.json.*does not match/);
  write('sw-version.json','{broken');
  check(/Invalid sw-version\.json/);
  for(const value of [{version:'v20261008120000'},['v20261008120000'],null,1,true,'',' v20261008120000','v\ninvalid','v'.repeat(129)]) {
    write('sw-version.json',JSON.stringify(value));
    check(/Invalid sw-version\.json/);
  }
  fs.unlinkSync(path.join(directory,'sw-version.json'));
  check();
  const index=path.join(directory,'index.html');
  fs.writeFileSync(index,fs.readFileSync(index,'utf8').replace('</body>','<script src="/js/sw-manager.enable.fixture.js"></script></body>'));
  check(/sw-version\.json must be published/);
  write('sw-version.json',JSON.stringify('v20261008120000'));
  check();
  fs.writeFileSync(index,fs.readFileSync(index,'utf8').replace('>v20261008120000</time>','>v-wrong</time>'));
  check(/displayed version.*does not match/);
});
