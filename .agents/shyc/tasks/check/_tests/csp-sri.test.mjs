import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const cli = fileURLToPath(new URL('../../_cli/main.mjs',import.meta.url));
const digest = text => createHash('sha256').update(text).digest('base64');

test('CSP and SRI reject their own defects independently',t => {
  const parent = path.join(fs.realpathSync.native(os.tmpdir()),'swaw','shycomet','csp-sri');
  fs.mkdirSync(parent,{recursive:true});
  const root = fs.mkdtempSync(path.join(parent,'output-'));
  t.after(() => {
    assert.equal(path.dirname(fs.realpathSync.native(root)),parent);
    fs.rmSync(root,{recursive:true,force:true});
  });
  function check(command,status,message) {
    const result = spawnSync(process.execPath,[cli,command,root],{
      cwd:root,encoding:'utf8',timeout:15000,windowsHide:true
    });
    assert.ifError(result.error);
    assert.equal(result.status,status,result.stdout+result.stderr);
    if (message) assert.match(result.stderr,message);
  }

  const inline = 'globalThis.fixture = true;';
  const external = 'void 0;';
  const headers = [
    ['/*',`default-src 'self'; script-src 'self' 'sha256-${digest(inline)}'`],
    ['/*.xml',"default-src 'none'; style-src 'unsafe-inline'; img-src data:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'"]
  ];
  fs.writeFileSync(path.join(root,'_headers'),headers.map(([route,value]) =>
    `${route}\n  Content-Security-Policy: ${value}`).join('\n\n'));
  fs.writeFileSync(path.join(root,'edgeone.json'),JSON.stringify({headers:headers.map(([source,value]) =>
    ({source,headers:[{key:'Content-Security-Policy',value}]}))}));
  const page = `<html><head><link rel="canonical" href="https://example.test/"></head><body><script>${inline}</script><script src="/page.js" integrity="sha256-${digest(external)}"></script></body></html>`;
  const index = path.join(root,'index.html'), script = path.join(root,'page.js');
  fs.writeFileSync(script,external);
  fs.writeFileSync(index,page.replace(inline,inline+'void 1;'));
  check('check/csp',1,/CSP does not allow final inline script/);
  check('check/sri',0);

  fs.writeFileSync(index,page);
  fs.writeFileSync(script,'changed();');
  check('check/csp',0);
  check('check/sri',1,/Script integrity differs from published bytes/);
});
