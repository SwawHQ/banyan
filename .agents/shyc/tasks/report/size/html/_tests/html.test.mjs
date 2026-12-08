import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const cli = fileURLToPath(new URL('../../../../_cli/main.mjs',import.meta.url));
const parent = path.join(fs.realpathSync.native(os.tmpdir()),'swaw','shycomet','html-size');
const page = '<html><head><link rel="canonical" href="https://example.test/"></head><body>'+'x'.repeat(22000)+'</body></html>';
let site;

before(() => {
  fs.mkdirSync(parent,{recursive:true});
  site = fs.mkdtempSync(path.join(parent,'site-'));
  fs.mkdirSync(path.join(site,'public'));
  fs.writeFileSync(path.join(site,'public','index.html'),page);
});

after(() => {
  if (!site) return;
  assert.equal(path.dirname(fs.realpathSync.native(site)),parent);
  fs.rmSync(site,{recursive:true,force:true});
});

function report(...args) {
  const result = spawnSync(process.execPath,[cli,'report/size/html',...args],{
    cwd:site,encoding:'utf8',timeout:15000,windowsHide:true
  });
  assert.ifError(result.error);
  return result;
}

test('size reporting accepts a page larger than repository budgets',() => {
  const result = report('public');
  assert.equal(result.status,0,result.stderr);
  assert.ok(result.stdout.includes('index.html\traw='+Buffer.byteLength(page)+'\t'));
});

test('report accepts both top forms and rejects invalid arguments',() => {
  for (const args of [['--top','1'],['--top=1']]) {
    const result = report(...args);
    assert.equal(result.status,0,result.stderr);
    assert.match(result.stdout,/1 pages; top 1\b/);
  }
  for (const args of [['--top'],['--top','0'],['--top','2x'],['--top=1.5'],['--top','9007199254740992'],['public','other'],['--check']]) {
    assert.equal(report(...args).status,1,args.join(' '));
  }
});
