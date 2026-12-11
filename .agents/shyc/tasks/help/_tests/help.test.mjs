import {test,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {catalog,help,taskHelp,systemLanguage} from '../run.mjs';

const parent=path.join(fs.realpathSync.native(os.tmpdir()),'swaw','shycomet','help');
fs.mkdirSync(parent,{recursive:true});
let work,root;
function document(command,{entry=false,en=command,zh='中文 '+command,usage='shyc '+command}={}) {
  const dir=path.join(root,command);
  fs.mkdirSync(dir,{recursive:true});
  if (entry) fs.writeFileSync(path.join(dir,'entry.mjs'),'throw new Error("Help must not execute entries");');
  fs.writeFileSync(path.join(dir,'help.en.txt'),usage+'  #'+en+'\n\nEnglish details\n');
  fs.writeFileSync(path.join(dir,'help.zh.txt'),usage+'  #'+zh+'\n\n完整中文说明\n');
}
const names=text=>text.split('\n').map(line=>line.split(/\s+#/)[0].trim());
function coldHelp(args,language) {
  const windows=process.platform==='win32';
  const script=fileURLToPath(new URL('../../../platform/'+(windows?'windows/help.ps1':'posix/help.sh'),import.meta.url));
  const executable=windows?path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'):'/bin/sh';
  const prefix=windows?['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File']:[];
  const env={...process.env,PATH:windows?'':'/usr/bin:/bin'};
  if(windows)env.PSModulePath=path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/Modules');
  const result=spawnSync(executable,[...prefix,script,language,root,...args],{cwd:work,env,encoding:'utf8',timeout:10000,windowsHide:true});
  assert.ifError(result.error);return result;
}
beforeEach(()=>{
  work=fs.mkdtempSync(path.join(parent,'shycomet-help-'));
  root=path.join(work,'tasks');
  document('alpha');document('alpha/first',{entry:true});
  document('alpha/nested');document('alpha/nested/deep',{entry:true});
  document('help',{entry:true});document('solo',{entry:true});
  document('upgrade/git',{usage:'shyc help upgrade/git'});
  fs.mkdirSync(path.join(root,'_shared'),{recursive:true});
  fs.writeFileSync(path.join(root,'_shared/helper.mjs'),'throw new Error("Support module must not load");');
  fs.mkdirSync(path.join(root,'unused/entry.mjs'),{recursive:true});
});
afterEach(()=>{
  assert.equal(path.dirname(work),parent);
  assert.ok(path.basename(work).startsWith('shycomet-help-'));
  fs.rmSync(work,{recursive:true,force:true});
});

test('lists include command ancestors, use cumulative depth and align flat paths',()=>{
  assert.deepEqual(names(help(['1'],'en',root)),['alpha/','help','solo']);
  const two=help(['2'],'en',root);
  assert.deepEqual(names(two),['alpha/','alpha/first','alpha/nested/','help','solo']);
  assert.equal(new Set(two.split('\n').map(line=>line.indexOf('#'))).size,1);
  assert.ok(names(help(['3'],'en',root)).includes('alpha/nested/deep'));
  assert.deepEqual(names(help(['9'],'en',root)),['alpha/','alpha/first','alpha/nested/','alpha/nested/deep','help','solo']);
  assert.equal(help(['1'],undefined,root),help(['1'],systemLanguage(),root));
});

test('path depth is relative, keeps full paths and excludes siblings and the path itself',()=>{
  document('alpha/nested/deep/last',{entry:true});document('alphabet',{entry:true});
  for(const language of ['en','zh']) {
    assert.deepEqual(names(help(['alpha','1'],language,root)),['alpha/first','alpha/nested/']);
    const two=help(['alpha','2'],language,root);
    assert.deepEqual(names(two),['alpha/first','alpha/nested/','alpha/nested/deep']);
    assert.equal(new Set(two.split('\n').map(line=>line.indexOf('#'))).size,1);
    assert.ok(two.includes(language==='zh'?'中文 alpha/first':'#alpha/first'));
    assert.deepEqual(names(help(['alpha/nested','1'],language,root)),['alpha/nested/deep']);
    assert.deepEqual(names(help(['alpha/nested','3'],language,root)),['alpha/nested/deep','alpha/nested/deep/last']);
    assert.equal(help(['solo','2'],language,root),'');
  }
});

test('categories have a slash, executable parents do not, and listed paths can be queried',()=>{
  document('solo/child',{entry:true});
  for(const language of ['en','zh']) {
    const listed=names(help(['2'],language,root));
    assert.ok(listed.includes('alpha/'));assert.ok(listed.includes('solo'));
    assert.ok(listed.includes('solo/child'));assert.ok(!listed.includes('solo/'));
    for(const command of listed) assert.equal(help([command],language,root),taskHelp(command.replace(/\/$/,''),language,root));
    assert.equal(help(['alpha/','2'],language,root),help(['alpha','2'],language,root));
    assert.equal(help(['alpha/nested/','3'],language,root),help(['alpha/nested','3'],language,root));
    assert.equal(help(['solo/','1'],language,root),help(['solo','1'],language,root));
  }
});

test('bare help shows the selected home page without scanning other commands',()=>{
  fs.unlinkSync(path.join(root,'solo/help.en.txt'));
  for (const language of ['en','zh']) {
    assert.equal(help([],language,root),taskHelp('help',language,root));
    assert.doesNotMatch(help([],language,root),/alpha|solo/);
  }
  assert.match(help([],'en',root),/English details/);
  assert.match(help([],'zh',root),/完整中文说明/);
  assert.equal(help([],undefined,root),help([],systemLanguage(),root));
  assert.throws(()=>help(['9'],'en',root),/missing_help:solo/);
});

test('detailed help reads the requested language and category children without running code',()=>{
  assert.match(help(['alpha/first'],'zh',root),/完整中文说明/);
  assert.doesNotMatch(help(['alpha/first'],'zh',root),/English details/);
  const group=help(['alpha'],'en',root);
  assert.match(group,/alpha\/first/);assert.match(group,/alpha\/nested/);
  assert.doesNotMatch(group,/alpha\/nested\/deep/);
  assert.throws(()=>help(['--help'],'zh',root),/unknown_help/);
  assert.match(taskHelp('solo','en',root),/English details/);
});

test('help-only topics render by path and stay out of executable command lists',()=>{
  for(const language of ['en','zh']) {
    const topic=help(['upgrade/git'],language,root);
    assert.ok(topic.startsWith('shyc help upgrade/git  #'));
    assert.ok(topic.includes(language==='zh'?'完整中文说明':'English details'));
    assert.equal(help(['upgrade/git/'],language,root),topic);
    assert.doesNotMatch(help(['9'],language,root),/upgrade/);
    assert.throws(()=>help(['upgrade/git','1'],language,root),/unknown_help:upgrade\/git/);
  }
  assert.equal(fs.existsSync(path.join(root,'upgrade/git/entry.mjs')),false);
});

test('bad arguments and missing help files fail explicitly',()=>{
  for (const args of [['0'],['9007199254740992'],['1','2'],['-L2'],['../outside'],['alpha\\first'],['/alpha'],['absent'],[''],
    ['alpha','0'],['alpha','-1'],['alpha','2.5'],['alpha','9007199254740992'],['alpha',''],['alpha','two'],
    ['alpha','2','3'],['--help','2'],['../outside','2'],['absent','2'],['unused','2'],
    ['alpha//'],['alpha//','2'],['alpha//nested/','2'],['/','1'],['1/'],['1/','2']]) {
    assert.throws(()=>help(args,'en',root));
  }
  fs.unlinkSync(path.join(root,'solo/help.en.txt'));assert.throws(()=>catalog(root),/missing_help:solo/);
});

test('invalid TXT headers report the file in warm and cold help',()=>{
  for(const language of ['en','zh']) {
    const file=path.join(root,'help','help.'+language+'.txt'),valid=fs.readFileSync(file,'utf8');
    for(const text of ['', 'shyc help #one space\n', '  #missing usage\n','shyc help  #   \n','\uFEFFshyc help  #BOM\n','shyc help  #CRLF\r\n']) {
      fs.writeFileSync(file,text);
      assert.throws(()=>help([],language,root),error=>error.message.includes(file));
      const result=coldHelp([],language);assert.equal(result.status,1,result.stdout);assert.ok(result.stderr.includes(file),result.stderr);
    }
    fs.writeFileSync(file,valid);
  }
});

test('directory links cannot expose help outside the task root',()=>{
  const outside=path.join(work,'outside');fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside,'entry.mjs'),'throw new Error("outside");');
  fs.symlinkSync(outside,path.join(root,'linked'),process.platform==='win32'?'junction':'dir');
  assert.ok(!catalog(root).some(item=>item.path==='linked'));
  assert.throws(()=>taskHelp('linked','en',root),/unknown_help:linked/);
  assert.throws(()=>help(['linked','2'],'en',root),/unknown_help:linked/);
  assert.throws(()=>help(['linked/','2'],'en',root),/unknown_help:linked/);
});

test('shipped metadata covers every command and every ancestor in both languages',()=>{
  const installed=fileURLToPath(new URL('../../',import.meta.url));
  const items=catalog(installed),actual=new Set(items.map(item=>item.path)),expected=new Set();
  function visit(dir,parts=[]) {
    for(const entry of fs.readdirSync(dir,{withFileTypes:true})) {
      if(entry.name==='node_modules'||entry.isSymbolicLink())continue;
      if(entry.isDirectory())visit(path.join(dir,entry.name),[...parts,entry.name]);
      else if(entry.name==='entry.mjs')for(let depth=1;depth<=parts.length;depth++)expected.add(parts.slice(0,depth).join('/'));
    }
  }
  visit(installed);
  assert.deepEqual([...actual].sort(),[...expected].sort());
  for(const item of items)for(const language of ['en','zh'])assert.ok(item.document[language].summary.length);
});

test('language entry points accept scoped depth and reject help flags',()=>{
  for(const language of ['en','zh']) {
    const entry=fileURLToPath(new URL('../'+language+'/entry.mjs',import.meta.url));
    const run=args=>spawnSync(process.execPath,[entry,...args],{cwd:work,encoding:'utf8',timeout:10000,windowsHide:true});
    const scoped=run(['check/','2']);assert.equal(scoped.status,0,scoped.stderr);
    assert.ok(names(scoped.stdout.trimEnd()).includes('check/http/cache'));
    assert.ok(names(scoped.stdout.trimEnd()).every(name=>name.startsWith('check/')&&name.replace(/\/$/,'').split('/').length<=3));
    const flag=run(['--help']);assert.equal(flag.status,1);
    const invalid=run(['--help','2']);assert.equal(invalid.status,1);
    assert.match(invalid.stderr,/invalid_help_arguments/);
  }
});

test('native cold help matches JS without preparing a runtime',{timeout:60000},()=>{
  for(const language of ['en','zh'])for(const args of [[],['1'],['2'],['3'],['alpha'],['alpha/first'],
    ['alpha','1'],['alpha','2'],['alpha/nested','3'],['solo','2'],
    ['alpha/'],['alpha/first/'],['alpha/','1'],['alpha/nested/','3'],['upgrade/git'],['upgrade/git/']]) {
    const result=coldHelp(args,language);assert.equal(result.status,0,result.stderr);
    assert.equal(result.stdout,help(args,language,root)+'\n');
  }
  for(const args of [['--help'],['0'],['9007199254740992'],['1','2'],['../outside'],['alpha','0'],['alpha','two'],
    ['alpha','2','3'],['--help','2'],['../outside','2'],['absent','2'],['alpha//','2'],['upgrade/git','1']]) {
    assert.equal(coldHelp(args,'en').status,1);
  }
  assert.equal(fs.existsSync(path.join(work,'.tools')),false);
});

function dispatch(args,cold) {
  const skill=fileURLToPath(new URL('../../../',import.meta.url));
  const windows=process.platform==='win32';
  const executable=!cold?process.execPath:windows?path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'):'/bin/sh';
  const prefix=!cold?[path.join(skill,'tasks/_cli/main.mjs')]:windows
    ?['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(skill,'platform/windows/bootstrap.ps1')]
    :[path.join(skill,'platform',process.platform==='darwin'?'mac':'linux','bootstrap.sh')];
  const result=spawnSync(executable,[...prefix,...args],{cwd:work,encoding:'utf8',timeout:10000,windowsHide:true});
  assert.ifError(result.error);
  return result;
}

test('help aliases render the same command, category and root help in both dispatchers',()=>{
  for(const cold of [false,true]) {
    for(const command of ['dev','dev/lan','dev/sw','dev/build','build','server','server/lan','server/pagefind.off','check','help/zh']) {
      const expected=dispatch(['help',command],cold);
      assert.equal(expected.status,0,expected.stderr);
      const result=dispatch([command+'/help'],cold);
      assert.equal(result.status,0,result.stderr);
      assert.equal(result.stdout,command==='help/zh'?taskHelp(command,'zh')+'\n':expected.stdout);
      for(const flag of ['--help','-h']) {
        const invalid=dispatch([command,flag],cold);
        assert.equal(invalid.status,1);
        assert.equal(invalid.stdout,'');
        assert.ok(invalid.stderr.includes('shyc '+command+'/help'),invalid.stderr);
      }
    }
    const home=dispatch(['help'],cold);
    const listed=names(dispatch(['help','1'],cold).stdout).find(name=>name==='check/');
    assert.equal(listed,'check/');
    const category=dispatch(['help',listed],cold);
    assert.equal(category.status,0,category.stderr);
    for(const flag of ['-h','--help']) {
      const result=dispatch([listed,flag],cold);
      assert.equal(result.status,1);
      assert.ok(result.stderr.includes('shyc check/help'),result.stderr);
    }
    assert.equal(dispatch(['check//','--help'],cold).status,1);
    const separated=dispatch([listed,'/help'],cold);
    assert.equal(separated.status,1);
    assert.equal(separated.stdout,home.stdout);
    for(const args of [[],['-h'],['--help']]) {
      const result=dispatch(args,cold);
      assert.equal(result.status,0,result.stderr);
      assert.equal(result.stdout,home.stdout);
    }
    const slash=dispatch(['/help'],cold);
    assert.equal(slash.status,1);assert.match(slash.stderr,/unknown_command:\/help/);
    assert.equal(slash.stdout,home.stdout);
    assert.equal(dispatch(['base/hugo/help'],cold).stdout,dispatch(['help','base/hugo'],cold).stdout);
    const unknown=dispatch(['missing/help'],cold);
    assert.equal(unknown.status,1);assert.match(unknown.stderr,/unknown_command:missing/);
    assert.equal(unknown.stdout,home.stdout);
  }
});

test('removed runtime and cloud commands fail in JS and cold bootstrap',()=>{
  const commands=['base/uv','base/uv/check','base/uv/ensure','base/uv/python','base/uv/python/check','base/uv/python/ensure',
    'deploy/auth/setup','deploy/cloudflare/cli','deploy/cloudflare/wrangler','deploy/tencent/cli'];
  for(const command of commands) for(const cold of process.platform==='win32'?[false,true]:[false]) {
    const result=dispatch([command,'--help'],cold);
    assert.ifError(result.error);assert.equal(result.status,1);
    assert.ok(result.stderr.includes('unknown_command:'+command),result.stderr);
  }
});
