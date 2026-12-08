import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {resolveBinding} from '../../_shared/tools/bindings.mjs';
import {hugoEnvironment} from '../../base/hugo/run.mjs';
import {installCliFixture} from './fixture.mjs';

test('every declared task exposes help before consulting output, content or tools; parent and retired routes stay absent',{timeout:60000},t => {
  const parent = path.join(fs.realpathSync.native(os.tmpdir()),'swaw/shycomet/task-help');
  fs.mkdirSync(parent,{recursive:true});
  const work = fs.mkdtempSync(path.join(parent,'run-'));
  t.after(() => fs.rmSync(work,{recursive:true,force:true}));
  const skill = path.join(work,'shyc');
  const tools = Object.fromEntries(['hugo','git','go'].map(name => [name,{...resolveBinding(name),source:'path'}]));
  installCliFixture(skill,tools);
  const tasksRoot = path.join(skill,'tasks');
  const env = hugoEnvironment({...process.env,HUGO_CACHEDIR:path.join(work,'cache'),HUGO_RESOURCEDIR:path.join(work,'resources')});
  function run(file,args) {
    const result = spawnSync(process.execPath,[file,...args],{cwd:work,env,encoding:'utf8',timeout:15000,windowsHide:true});
    assert.ok(!result.error,args.join(' ')+' '+file+' '+result.error);
    return result;
  }
  const cli = command => run(path.join(tasksRoot,'_cli/main.mjs'),[command]);
  const commands = fs.readdirSync(tasksRoot,{recursive:true}).filter(name => path.basename(name) === 'entry.mjs').map(name => path.dirname(name).split(path.sep).join('/'));
  for (const command of commands.filter(command=>command!=='help'&&!/^(?:base\/(?:bun|node|git|gh|go|hugo|pagefind)(?:\/(?:npm|npx))?)$/.test(command))) {
    const result=cli(command+'/help');
    assert.equal(result.status,0,result.stderr);
    assert.ok(result.stdout.includes('shyc '+command),'Help must identify its task: '+command);
    const invalid = run(path.join(tasksRoot,command,'entry.mjs'),['--unknown']);
    assert.equal(invalid.status,1,command);
  }
  for (const command of ['check/html','report/html','report/assets','check/http','check/img','check/content','check/browser/settings','check/html/budget','check/browser/pwa/activate','check/browser/pwa/cancel','check/browser/pwa/error','check/browser/pwa/timeout','sync/edgeone','deploy/edgeone/sync','deploy/edgeone','deploy/edgeone/build']) {
    const result = cli(command); assert.equal(result.status,1); assert.match(result.stderr,/unknown_command:/);
  }
});
