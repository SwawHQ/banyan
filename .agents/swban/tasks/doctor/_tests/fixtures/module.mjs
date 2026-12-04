import {before,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {zip} from '../../../_shared/tools/_tests/fixtures/zip.mjs';
import {readRelease} from '../../../_shared/banyan.mjs';
import {readBindings,resolveBinding,writeBindings} from '../../../_shared/tools/bindings.mjs';
import {toolExecutable} from '../../../_shared/tools/operations.mjs';
import {hugoEnvironment} from '../../../base/hugo/run.mjs';

import {skillRoot as skill} from '../../../_shared/tools/manifest.mjs';

let entry;
const release = readRelease(), expected = 'v'+release.version;
const different = expected === 'v0.2.0' ? 'v0.3.0' : 'v0.2.0';
const parent = path.join(fs.realpathSync.native(os.tmpdir()),'swaw','banyan','module-tests');
let work,sequence = 0,previous;
function write(file,value) { fs.mkdirSync(path.dirname(file),{recursive:true}); fs.writeFileSync(file,value); }
function proxyModule(module,version) {
  const escaped = module.replace(/[A-Z]/g,char => '!'+char.toLowerCase());
  const prefix = path.join(work,'proxy',escaped,'@v',version);
  const mod = `module ${module}\n\ngo 1.18\n`;
  write(prefix+'.mod',mod);
  write(prefix+'.info',JSON.stringify({Version:version,Time:'2026-01-01T00:00:00Z'}));
  write(prefix+'.zip',zip([
    {name:`${module}@${version}/go.mod`,bytes:Buffer.from(mod)},
    {name:`${module}@${version}/layouts/index.html`,bytes:Buffer.from('fixture')}
  ]));
}
function site({version=expected,replacement='',imported=true,disabled=false}={}) {
  const root = path.join(work,'site '+(++sequence));
  write(path.join(root,'hugo.toml'),'baseURL = "https://example.test/"\n'+(imported
    ? `[[module.imports]]\npath = "${release.module}"\ndisable = ${disabled}\n` : ''));
  write(path.join(root,'go.mod'),`module example.test/site\n\ngo 1.18\n\nrequire ${release.module} ${version}\n`+
    (replacement ? `replace ${release.module} => ${replacement}\n` : ''));
  return root;
}
function themeSite({version=release.version,name='banyan',themesDir='themes',linkTarget}={}) {
  const root=path.join(work,'theme site '+(++sequence)),directory=path.join(root,themesDir,name);
  write(path.join(root,'hugo.toml'),'baseURL="https://example.test/"\ntheme='+JSON.stringify(name)+'\nthemesDir='+JSON.stringify(themesDir)+'\n');
  if(linkTarget) {
    fs.mkdirSync(path.dirname(directory),{recursive:true});
    fs.symlinkSync(linkTarget,directory,process.platform==='win32'?'junction':'dir');
  } else {
    write(path.join(directory,'theme.toml'),'name="banyan"\n'+(version===null?'':'version='+JSON.stringify(version)+'\n'));
    write(path.join(directory,'layouts/home.html'),'Theme fixture');
  }
  return {root,directory};
}
function cli(root,args=[]) {
  const result = spawnSync(process.execPath,[entry,...args],{cwd:root,env:{...process.env,PATH:""},encoding:'utf8',timeout:30000});
  assert.ifError(result.error);
  return result;
}
function hugo(root,args) {
  const result = spawnSync(toolExecutable('hugo'),args,{cwd:root,env:hugoEnvironment(),encoding:'utf8',timeout:30000});
  assert.ifError(result.error);
  assert.equal(result.status,0,result.stdout+result.stderr);
  return result.stdout;
}
before(() => {
  fs.mkdirSync(parent,{recursive:true});
  work = fs.mkdtempSync(path.join(parent,'banyan-module-'));
  const installed=path.join(work,'skill');
  fs.cpSync(skill,installed,{recursive:true,filter:file=>!file.split(path.sep).some(part=>['.tools','node_modules'].includes(part))});
  fs.cpSync(path.join(skill,'node_modules'),path.join(installed,'node_modules'),{recursive:true});
  const runtime='node',record=readBindings();
  const tools=Object.fromEntries(['git','go','hugo'].map(name=>[name,{...resolveBinding(name,record),source:'path'}]));
  tools[runtime]={...resolveBinding(runtime,record),source:'path',path:process.execPath,version:process.versions.node};
  writeBindings({schema:record.schema,runtime,tools},path.join(installed,'.tools'));
  entry=path.join(installed,'tasks/doctor/entry.mjs');
  const settings = {HUGO_CACHEDIR:path.join(work,'cache'),HUGO_RESOURCEDIR:path.join(work,'resources'),
    HUGO_MODULE_PROXY:pathToFileURL(path.join(work,'proxy')).href,GOSUMDB:'off',
    GOPRIVATE:'',GONOPROXY:'',GONOSUMDB:'',GIT_OPTIONAL_LOCKS:'0'};
  previous = Object.fromEntries(Object.keys(settings).map(key => [key,process.env[key]]));
  Object.assign(process.env,settings);
  for (const version of [expected,different]) proxyModule(release.module,version);
  proxyModule('example.test/fork/module',expected);
});
after(() => {
  for (const [key,value] of Object.entries(previous ?? {})) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  if (work) {
    assert.equal(path.dirname(fs.realpathSync.native(work)),parent);
    assert.ok(path.basename(work).startsWith('banyan-module-'));
    fs.rmSync(work,{recursive:true,force:true});
  }
});

export {release,expected,different,work,write,site,themeSite,cli,hugo};
