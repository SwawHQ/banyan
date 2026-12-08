import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {readRelease,parseRelease,moduleFromGraph,assess,inspect} from '../../_shared/shycomet.mjs';
import {release,expected,different,work,write,site,themeSite,cli,hugo} from './fixtures/module.mjs';

test('release metadata rejects invalid versions and duplicates and accepts a prerelease',() => {
  const root = path.join(work,'metadata');
  for (const body of ['metadata:\n  version: 0.1\n  module: x/module',
    'metadata:\n  version: "v0.1.0"\n  module: x/module',
    'metadata:\n  version: "0.1.0"\n  version: "0.2.0"\n  module: x/module']) {
    assert.throws(() => parseRelease('---\n'+body+'\n---\n'));
  }
  write(path.join(root,'package.json'),JSON.stringify({version:'1.0.0-rc.1',shycometModule:'example.test/module'}));
  assert.equal(readRelease(root).version,'1.0.0-rc.1');
});

test('real Hugo resolves a pinned version and CLI reports matching versions',() => {
  const root = site(), result = inspect(root);
  assert.equal(result.state,'matched');
  assert.equal(result.module.version,expected);
  const command = cli(root);
  assert.equal(command.status,0,command.stdout+command.stderr);
  assert.match(command.stdout,/site\.shycomet: matched/);
});

test('theme configuration resolves both a versioned Module and a local theme directory',()=>{
  const remote=site({imported:false});
  write(path.join(remote,'hugo.toml'),'baseURL="https://example.test/"\ntheme='+JSON.stringify(release.module)+'\n');
  assert.equal(inspect(remote).state,'matched');
  for(const options of [{},{name:'renamed',themesDir:'theme sources'}]) {
    const {root,directory}=themeSite(options),result=inspect(root);
    assert.equal(result.state,'matched');assert.equal(result.module.kind,'theme');
    assert.equal(result.module.directory,fs.realpathSync(directory));
    assert.equal(cli(root).status,0);
    assert.equal(fs.existsSync(path.join(root,'go.mod')),false);
  }
});

test('theme directory versions detect mismatch and missing metadata without changing the theme',()=>{
  const {root,directory}=themeSite({version:different.slice(1)}),file=path.join(directory,'theme.toml');
  const before=fs.readFileSync(file,'utf8');
  const result=inspect(root);
  const command=cli(root);
  assert.equal(result.state,'mismatch');assert.equal(command.status,1);
  assert.match(command.stderr,/https:\/\/github.com\/SwawHQ\/shycomet\/releases/);
  assert.ok(command.stderr.includes('/archive/refs/tags/'+expected+'.zip'));
  assert.equal(fs.readFileSync(file,'utf8'),before);
  const missing=themeSite({version:null}).root;
  assert.equal(inspect(missing).state,'unverified');assert.equal(cli(missing).status,1);
  const malformed=themeSite({version:'not-a-version'}).root;
  assert.throws(()=>inspect(malformed),/Invalid ShyComet theme version/);
  assert.equal(cli(malformed).status,1);
});

test('duplicate ShyComet themes fail',()=>{
  const {root}=themeSite();
  write(path.join(root,'themes/another/theme.toml'),'name="shycomet"\nversion='+JSON.stringify(release.version)+'\n');
  write(path.join(root,'hugo.toml'),'baseURL="https://example.test/"\ntheme=["shycomet","another"]\n');
  assert.throws(()=>inspect(root),/multiple ShyComet themes/);
});

test('mismatch fails without changing the requested dependency',() => {
  const root = site({version:different}), mod = fs.readFileSync(path.join(root,'go.mod'),'utf8');
  const command = cli(work,[root]);
  assert.equal(command.status,1,command.stdout+command.stderr);
  assert.ok(command.stderr.includes(different));
  assert.ok(command.stderr.includes(expected));
  assert.ok(command.stderr.includes('shyc base/hugo mod get '+release.module+'@'+expected));
  assert.equal(fs.readFileSync(path.join(root,'go.mod'),'utf8'),mod);
});

test('remote replacements use the effective version and reject another module identity',() => {
  const root = site({replacement:`${release.module} ${different}`});
  assert.equal(inspect(root).module.version,different);
  assert.equal(inspect(root).state,'mismatch');
  const fork = inspect(site({replacement:`example.test/fork/module ${expected}`}));
  assert.equal(fork.module.path,'example.test/fork/module');
  assert.equal(fork.state,'mismatch');
});

test('actual hugo mod vendor remains authoritative after go.mod changes',() => {
  const root = site();
  hugo(root,['mod','vendor','--noBuildLock']);
  const mod = path.join(root,'go.mod');
  write(mod,fs.readFileSync(mod,'utf8').replace(expected,different));
  const result = inspect(root);
  assert.equal(result.module.vendored,true);
  assert.equal(result.module.version,expected);
  assert.equal(result.state,'matched');
  const list = path.join(root,'_vendor/modules.txt');
  write(list,fs.readFileSync(list,'utf8').replace(expected,different));
  assert.equal(inspect(root).state,'mismatch');
  const command=cli(root);assert.equal(command.status,1);
  assert.match(command.stderr,/shyc base\/hugo mod vendor/);
});

test('another local Module copy is unverified',() => {
  const local = path.join(work,'module with spaces @ local');
  write(path.join(local,'go.mod'),`module ${release.module}\ngo 1.18\n`);
  const external = site({replacement:JSON.stringify(local.replaceAll('\\','/'))});
  assert.equal(inspect(external).state,'unverified');
  assert.equal(cli(external).status,1);
});

test('missing or disabled imports do not pass based on go.mod alone',() => {
  for (const root of [site({imported:false}),site({disabled:true})]) {
    assert.equal(inspect(root).state,'missing');
    assert.equal(cli(root).status,1);
  }
});

test('help works without a site; bad arguments and resolution errors fail',() => {
  for (const flag of ['--help','-h']) {
    const result = cli(work,[flag]);
    assert.equal(result.status,1);
    assert.match(result.stderr,/shyc doctor\/help/);
  }
  assert.equal(cli(work,['--unknown']).status,1);
  assert.equal(cli(work,['one','two']).status,1);
  const broken = site({replacement:'./does-not-exist'});
  const failure = cli(broken);
  assert.equal(failure.status,1);
  assert.doesNotMatch(failure.stdout,/site\.shycomet: matched/);
});

test('unversioned, pseudo-version and conflicting graph entries cannot masquerade as release pairs',() => {
  const local = moduleFromGraph(`site ${release.module}@${expected} => C:\\dev\\module@v0.1.0`,release.module);
  assert.equal(local.directory,'C:\\dev\\module@v0.1.0');
  for (const suffix of ['', '@v0.0.0-20260101000000-abcdefabcdef']) {
    assert.equal(assess(moduleFromGraph('site '+release.module+suffix,release.module),release).state,'mismatch');
  }
  assert.throws(() => moduleFromGraph(`site ${release.module}@${expected}\nsite ${release.module}@${different}`,release.module),/multiple/);
});
