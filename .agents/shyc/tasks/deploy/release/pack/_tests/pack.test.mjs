import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {parseToml,parseFrontMatter,splitFrontMatter} from '../../../../_shared/parsers.mjs';
import {articleSources,prepareStarter} from '../starter.mjs';
import {pack} from '../pack.mjs';
import {fileURLToPath} from 'node:url';
import {toolExecutable} from '../../../../_shared/tools/operations.mjs';
import {extract} from '../../../../../platform/posix/archive.mjs';

test('starter selection uses the tagged tree or the current working files',t => {
  const parent = path.join(fs.realpathSync.native(os.tmpdir()),'swaw/shycomet/pack-tests');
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
  const manifest = 'include=["hugo.toml","go.mod","content/home/","assets/",".agents/shyc/"]\nrelease_exclude=["assets/tests/",".agents/shyc/tasks/dev/"]\ndevelopment_include=["module/"]\n[welcome]\n"content/home/index.md"="Welcome to my notebook."\n[readme]\n"README.en.md"="docs/start.md"\n';
  write('docs/start.md','---\ntitle: Start\n---\nTagged guide');
  write('pack.toml',manifest);
  write('.gitignore','*.cache\n');
  write('hugo.toml','baseURL="https://example.test/"');
  write('go.mod','module example.test/source');
  write('module/theme.toml','version="1.0.0"');
  for (const suffix of ['','.zh','.ar']) write('content/home/index'+suffix+'.md','---\ndescription: Original\n---\nOriginal body');
  write('assets/data.bin',Buffer.from([0,255,13,10]));
  write('assets/tests/case.txt','source-only');
  write('.agents/shyc/tasks/dev/entry.mjs','');
  write('.agents/shyc/tasks/dev/test/entry.mjs','');
  for (const lang of ['en','zh']) {
    write('.agents/shyc/tasks/help/help.'+lang+'.txt','shyc help  #Help\nshyc dev  #Development\nshyc server  #Preview\n');
  }
  git(['init','-q']);
  git(['add','.']);
  git(['-c','user.name=Fixture','-c','user.email=fixture@example.test','-c','commit.gpgSign=false','commit','-qm','fixture']);
  git(['tag','v1.0.0']);
  write('pack.toml',manifest+'# local edit\n');
  write('docs/start.md','---\ntitle: Start\n---\nWorking guide');
  write('assets/data.bin','working tree');
  write('assets/新.txt','untracked');
  write('assets/local.cache','ignored');
  for (const development of [false,true]) {
    const tag = development ? undefined : 'v1.0.0';
    const out = path.join(work,development?'dev':'release');
    const cli = fileURLToPath(new URL('../../../../_cli/main.mjs',import.meta.url));
    const args = development ? ['deploy/release/pack/dev'] : ['deploy/release/pack',tag];
    const archive = !development ? pack({cwd,tag,output:out+'.zip'}) : execFileSync(process.execPath,[cli,...args,'--output',out+'.zip'],{cwd,encoding:'utf8'}).trimEnd();
    fs.mkdirSync(out);
    extract(archive,out,{archiveFormat:'zip',archiveRoot:''});
    const exists = name => fs.existsSync(path.join(out,name));
    assert.equal(exists('module/theme.toml'),development);
    assert.equal(exists('.agents/shyc/tasks/dev/test/entry.mjs'),development);
    for (const lang of ['en','zh']) {
      const name = '.agents/shyc/tasks/help/help.'+lang+'.txt';
      const source = development ? fs.readFileSync(path.join(cwd,name)) : git(['show',tag+':'+name]);
      assert.deepEqual(fs.readFileSync(path.join(out,name)),source);
    }
    assert.equal(exists('assets/新.txt'),development);
    assert.equal(exists('assets/tests/case.txt'),development);
    assert.equal(exists('assets/local.cache'),false);
    assert.deepEqual(fs.readFileSync(path.join(out,'assets/data.bin')),development?Buffer.from('working tree'):Buffer.from([0,255,13,10]));
    assert.equal(exists('docs/start.md'),false);
    assert.equal(fs.readFileSync(path.join(out,'README.en.md'),'utf8'),'# Start\n\n'+(development?'Working':'Tagged')+' guide\n');
    assert.equal(exists('content/first-article'),false);
    assert.match(fs.readFileSync(path.join(out,'content/home/index.md'),'utf8'),/Welcome to my notebook/);
  }
  write('shyc','changed');
  assert.throws(()=>pack({cwd,tag:'v1.0.0'}),/local changes/);
  git(['add','shyc']);
  assert.throws(()=>pack({cwd,tag:'v1.0.0'}),/local changes/);
  git(['-c','user.name=Fixture','-c','user.email=fixture@example.test','-c','commit.gpgSign=false','commit','-qm','next']);
  assert.throws(()=>pack({cwd,tag:'v1.0.0'}),/Check out v1.0.0/);
});

test('the project manifest prepares the starter with the SW off and other deployment settings unchanged',()=>{
  const root=fileURLToPath(new URL('../../../../../../../',import.meta.url));
  const manifest=parseToml(fs.readFileSync(path.join(root,'pack.toml'),'utf8'));
  const deploy='assets/deploy/settings.toml';
  const files=new Map();
  for (const name of [deploy,...Object.keys(manifest.toml),...Object.keys(manifest.go_module),
    ...Object.keys(manifest.welcome),...articleSources(manifest)]) {
    files.set(name,{name,bytes:fs.readFileSync(path.join(root,name))});
  }
  prepareStarter(files,manifest,()=>false);
  const read=name=>files.get(name).bytes.toString('utf8');
  const expected=parseToml(fs.readFileSync(path.join(root,deploy),'utf8'));
  expected.sw.mode='off';
  assert.deepEqual(parseToml(read(deploy)),expected);
  assert.ok(read(deploy).includes('https://shycomet.com/zh/p/offline-access/'));
  const config=parseToml(read('hugo.toml'));
  assert.equal(config.baseURL,'https://example.org/');
  assert.equal(config.params.content_source,undefined);
  assert.match(read('go.mod'),/^module example\.org\/my-site/m);
  for (const [name,welcome] of Object.entries(manifest.welcome)) {
    assert.equal(parseFrontMatter(read(name)).description,welcome);
    assert.equal(splitFrontMatter(read(name)).body.trim(),welcome);
  }
  const languages=Object.keys(parseToml(fs.readFileSync(path.join(root,'hugo.toml'),'utf8')).languages);
  assert.deepEqual(Object.keys(manifest.readme).sort(),languages.map(lang=>'README.'+lang+'.md').sort());
  for (const [name,source] of Object.entries(manifest.readme)) {
    assert.equal(files.has(source),false);
    assert.match(read(name),/^# /);
    assert.doesNotMatch(read(name),/\]\(\/(?!\/)/);
  }
});
