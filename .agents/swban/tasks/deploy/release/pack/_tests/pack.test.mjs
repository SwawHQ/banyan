import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {pack} from '../pack.mjs';
import {toolExecutable} from '../../../../_shared/tools/operations.mjs';
import {extract} from '../../../../../platform/posix/archive.mjs';

test('starter selection uses the tagged tree or the current working files',t => {
  const parent = path.join(fs.realpathSync.native(os.tmpdir()),'swaw/banyan/pack-tests');
  fs.mkdirSync(parent,{recursive:true});
  const work = fs.mkdtempSync(path.join(parent,'run-'));
  t.after(()=>fs.rmSync(work,{recursive:true,force:true}));
  const cwd = path.join(work,'repository');
  fs.mkdirSync(cwd);
  const git = args => execFileSync(toolExecutable('git'),args,{cwd,windowsHide:true});
  function write(name,text) {
    const file = path.join(cwd,name);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,text);
  }
  const manifest = 'version="1.0.0"\ninclude=["hugo.toml","go.mod","content/home/","assets/"]\nexclude=["assets/tests/"]\ndevelopment_include=["module/"]\n';
  write('pack.toml',manifest);
  write('.gitignore','*.cache\n');
  write('hugo.toml','baseURL="https://example.test/"');
  write('go.mod','module example.test/source');
  write('module/theme.toml','version="1.0.0"');
  for (const suffix of ['','.zh','.ar']) write('content/home/index'+suffix+'.md','---\ndescription: Original\n---\nOriginal body');
  write('assets/data.bin',Buffer.from([0,255,13,10]));
  write('assets/tests/case.txt','source-only');
  git(['init','-q']);
  git(['add','.']);
  git(['-c','user.name=Fixture','-c','user.email=fixture@example.test','-c','commit.gpgSign=false','commit','-qm','fixture']);
  git(['tag','v1.0.0']);
  git(['tag','v2.0.0']);
  write('pack.toml',manifest.replace('1.0.0',''));
  write('assets/data.bin','working tree');
  write('assets/新.txt','untracked');
  write('assets/local.cache','ignored');
  for (const development of [false,true]) {
    const tag = development ? undefined : 'v1.0.0';
    const out = path.join(work,development?'dev':'release');
    const archive = pack({cwd,tag,development,output:out+'.zip'});
    fs.mkdirSync(out);
    extract(archive,out,{archiveFormat:'zip',archiveRoot:''});
    const exists = name => fs.existsSync(path.join(out,name));
    assert.equal(exists('module/theme.toml'),development);
    assert.equal(exists('assets/新.txt'),development);
    assert.equal(exists('assets/tests/case.txt'),false);
    assert.equal(exists('assets/local.cache'),false);
    assert.deepEqual(fs.readFileSync(path.join(out,'assets/data.bin')),development?Buffer.from('working tree'):Buffer.from([0,255,13,10]));
    assert.ok(exists('content/first-article/index.zh.md'));
    assert.match(fs.readFileSync(path.join(out,'content/home/index.md'),'utf8'),/Welcome to my notebook/);
  }
  assert.throws(()=>pack({cwd,tag:'v2.0.0'}),/version does not match/);
});
