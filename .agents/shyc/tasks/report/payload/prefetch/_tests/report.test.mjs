import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('prefetch cost reports omit retired URL counts and retain bytes and rule counts', t => {
  const parent = path.join(os.tmpdir(),'swaw/shycomet/prefetch-report-tests');
  fs.mkdirSync(parent,{recursive:true});
  const root = fs.mkdtempSync(path.join(parent,'run-'));
  t.after(() => fs.rmSync(root,{recursive:true,force:true}));
  const entry = fileURLToPath(new URL('../entry.mjs',import.meta.url));
  function report(body) {
    fs.writeFileSync(path.join(root,'index.html'),'<html><body>'+body+'</body></html>');
    return execFileSync(process.execPath,[entry,root],{encoding:'utf8',timeout:15000});
  }
  const empty = report('');
  assert.match(empty,/Total bytes\t0/);
  assert.doesNotMatch(empty,/Unique URLs/);
  const payload = JSON.stringify({enabled:true,modes:{default:'moderate','folder/root':'off'},
    prerender:{default:'off','folder/tail':'moderate'},sw:{enabled:false,url:'/sw.js',scope:'/'}});
  const configured = report('<script id=site-prefetch-data type=application/json>'+payload+'</script>');
  assert.match(configured,new RegExp('Total bytes\\t'+Buffer.byteLength(payload)+'(?:\\r?\\n|$)'));
  assert.match(configured,/index.html\tbytes=\d+\trules=1\tprerender=1/);
  assert.doesNotMatch(configured,/Unique URLs/);
});
