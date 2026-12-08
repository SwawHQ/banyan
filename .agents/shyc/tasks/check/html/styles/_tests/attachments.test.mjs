import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('stylesheet checks allow CSS attachments and retain stylesheet contracts', t => {
  const parent = path.join(os.tmpdir(),'swaw/shycomet/style-tests');
  fs.mkdirSync(parent,{recursive:true});
  const root = fs.mkdtempSync(path.join(parent,'run-'));
  t.after(() => fs.rmSync(root,{recursive:true,force:true}));

  const entry = fileURLToPath(new URL('../entry.mjs',import.meta.url));
  function check() {
    const result = spawnSync(process.execPath,[entry,root],{encoding:'utf8',timeout:15000});
    assert.ifError(result.error);
    return result;
  }
  const stylesheet = 'css/page.'+'a'.repeat(32)+'.min.'+'b'.repeat(64)+'.css';
  function writePage(extraLink = '') {
    fs.writeFileSync(path.join(root,'index.html'),
      '<html><head><link rel=canonical href="https://example.test/"><link rel=stylesheet href="/'+stylesheet+'">'+extraLink+
      '</head><body><a href="/downloads/example.css" download>Download CSS example</a></body></html>');
  }
  fs.mkdirSync(path.join(root,'css'));
  fs.mkdirSync(path.join(root,'downloads'));
  fs.writeFileSync(path.join(root,stylesheet),'body{}');
  fs.writeFileSync(path.join(root,'downloads/example.css'),'h1{color:red}');
  writePage();
  const valid = check();
  assert.equal(valid.status,0,valid.stderr);

  fs.unlinkSync(path.join(root,stylesheet));
  const missing = check();
  assert.equal(missing.status,1);
  assert.match(missing.stderr,/Missing stylesheet asset/);
  fs.writeFileSync(path.join(root,stylesheet),'body{}');
  for (const name of ['article-core','unknown']) {
    fs.writeFileSync(path.join(root,'css',name+'.css'),'body{}');
    writePage('<link rel=stylesheet href="/css/'+name+'.css">');
    const unexpected = check();
    assert.equal(unexpected.status,1);
    assert.match(unexpected.stderr,/unexpected stylesheet families/);
  }
});
