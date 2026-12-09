import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {installCliFixture} from './fixture.mjs';

let work,skill,site;
before(() => {
  const parent = path.join(fs.realpathSync.native(os.tmpdir()),'swaw/shycomet/dispatch-tests');
  fs.mkdirSync(parent,{recursive:true});
  work = fs.mkdtempSync(path.join(parent,'run-'));
  skill = path.join(work,'shyc with spaces 树');
  site = path.join(work,'caller site');
  fs.mkdirSync(site);
  installCliFixture(skill);
});
after(() => { if (work) fs.rmSync(work,{recursive:true,force:true}); });

function write(root,name,body) {
  const file = path.join(root,name);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,body);
}
function cli(command,args=[],options={}) {
  const result = spawnSync(process.execPath,[path.join(skill,'tasks/_cli/main.mjs'),command,...args],{
    cwd:site,encoding:'utf8',timeout:15000,...options
  });
  assert.ifError(result.error);
  return result;
}

test('task directories are the route; selected engine preserves arguments, streams, cwd and exit code',() => {
  write(skill,'tasks/probe/nested/entry.mjs',`import fs from 'node:fs';
    console.log(JSON.stringify({args:process.argv.slice(2),cwd:process.cwd(),engine:process.execPath,input:fs.readFileSync(0,'utf8')}));
    console.error('task stderr'); process.exitCode=19;`);
  const args = ['', 'space value', '树', 'quote"value', 'trailing\\'];
  const result = cli('probe/nested',args,{input:'task stdin'});
  assert.equal(result.status,19);
  assert.equal(result.stderr.trim(),'task stderr');
  const data = JSON.parse(result.stdout);
  assert.deepEqual(data.args,args);
  assert.equal(fs.realpathSync(data.cwd),fs.realpathSync(site));
  assert.equal(fs.realpathSync(data.engine),fs.realpathSync(process.execPath));
  assert.equal(data.input,'task stdin');
});

test('output tasks reject duplicate directories and missing output',() => {
  for (const command of ['check/csp','check/sri','check/html/metadata','report/size/html','report/size/assets']) {
    const duplicate = cli(command,['public','extra']);
    assert.equal(duplicate.status,1,command);
    assert.match(duplicate.stderr,/Expected one output directory/);

    const missing = cli(command,['missing-output']);
    assert.equal(missing.status,1,command);
    const message = command === 'check/csp' ? /no platform output/ : /missing-output/;
    assert.match(missing.stderr,message);
  }
});

test('only entry.mjs creates a task; underscore prefixes do not hide tasks',() => {
  write(skill,'tasks/_private/helper.mjs','throw new Error("must not run");');
  write(skill,'tasks/js-only/entry.js','throw new Error("must not run");');
  for (const name of ['check','_private','js-only']) {
    const result = cli(name);
    assert.equal(result.status,1);
    assert.match(result.stderr,/unknown_command:/);
  }
  write(skill,'tasks/_named/entry.mjs','console.log("underscore entry");');
  assert.equal(cli('_named').stdout.trim(),'underscore entry');
  write(skill,'tasks/probe.webkit/entry.mjs','console.log("explicit WebKit entry");');
  assert.equal(cli('probe.webkit').stdout.trim(),'explicit WebKit entry');
});

test('routing cannot leave the tasks directory through traversal or a directory link',() => {
  const outside = path.join(work,'outside');
  write(outside,'entry.mjs','console.log("escaped");');
  fs.symlinkSync(outside,path.join(skill,'tasks/linked'),process.platform === 'win32' ? 'junction' : 'dir');
  try {
    for (const name of ['../outside','check/../html','check\\html','/check/html','linked','probe..webkit','probe.webkit.','probe/.webkit','probe//webkit']) {
      const result = cli(name);
      assert.equal(result.status,1);
      assert.match(result.stderr,/unknown_command:/);
      assert.doesNotMatch(result.stdout,/escaped/);
    }
  } finally { fs.unlinkSync(path.join(skill,'tasks/linked')); }
});
