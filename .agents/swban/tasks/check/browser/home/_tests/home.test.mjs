import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {browserCommand} from '../../_shared/options.mjs';
import {parseArguments,helpFor} from '../../../../_shared/arguments.mjs';
import {source,work,skill,site,engines,write,cli,output} from '../../_shared/_tests/browser-fixture.mjs';

test('argument declarations and localized help cover the same options and defaults',() => {
  const spec = browserCommand('check/browser/home');
  assert.deepEqual(parseArguments(spec,[]),{dir:'public',headed:false,trace:false,out:false,timeout:15000});
  assert.equal(parseArguments(spec,['--timeout=1000','--headed','--out','space here','build']).dir,'build');
  for (const option of spec.options) assert.ok(helpFor(spec,'en').includes('--'+option.name));
  for (const args of [['--no-such-flag'],['--headed=false'],['--timeout','0'],['--timeout','1x'],['--out'],['a','b'],['--trace','--trace']]) {
    assert.throws(()=>parseArguments(spec,args));
  }
});
test('missing browser packages fail without installing dependencies',() => {
  const modules = path.join(skill,'tasks/_shared/browser/node_modules');
  fs.unlinkSync(modules);
  try {
    const result = cli('check/browser/home');
    assert.equal(result.status,1); assert.match(result.stderr,/base\/browser\/ensure/);
    assert.match(cli('check/browser/home.webkit').stderr,/base\/browser\/ensure\.webkit/);
    assert.equal(fs.existsSync(modules),false,'Checks must not install packages.');
  } finally { fs.symlinkSync(path.join(source,'tasks/_shared/browser/node_modules'),modules,'junction'); }
});
test('missing WebKit fails explicitly without installing or switching to Chromium',{timeout:30000},() => {
  const cache = path.join(skill,'.tools/browser');
  fs.unlinkSync(cache); fs.mkdirSync(cache);
  try {
    for (const name of fs.readdirSync(path.join(source,'.tools/browser')).filter(name=>name.startsWith('chromium-'))) {
      fs.symlinkSync(path.join(source,'.tools/browser',name),path.join(cache,name),'junction');
    }
    const before = fs.readdirSync(cache);
    const missing = cli('check/browser/home.webkit');
    assert.equal(missing.status,1); assert.match(missing.stderr,/WebKit is missing; run swban base\/browser\/ensure\.webkit/);
    assert.deepEqual(fs.readdirSync(cache),before,'Checks must not download browser files.');
    assert.equal(cli('check/browser/home').status,0,'Chromium remains usable independently.');
  } finally {
    fs.rmSync(cache,{recursive:true,force:true});
    fs.symlinkSync(path.join(source,'.tools/browser'),cache,'junction');
  }
});

for (const {name,suffix} of engines) {
  test('home uses real '+name+' without site npm and writes requested artifacts',{timeout:30000},() => {
    const before = fs.readFileSync(path.join(site,'public/index.html'));
    const result = cli('check/browser/home'+suffix,['--trace','--out',path.join(work,'reports')]);
    assert.equal(result.status,0,result.stdout+result.stderr);
    const directory = result.stdout.match(/Artifacts: (.+)/)[1].trim();
    const report = JSON.parse(fs.readFileSync(path.join(directory,'result.json'),'utf8'));
    assert.equal(report.details.title,'Loaded by JavaScript');
    assert.equal(report.browser,name);
    assert.ok(report.browserVersion);
    assert.ok(fs.statSync(path.join(directory,'trace.zip')).size>0);
    assert.ok(fs.statSync(path.join(directory,'page.png')).size>0);
    assert.deepEqual(fs.readFileSync(path.join(site,'public/index.html')),before);
    assert.equal(fs.existsSync(path.join(site,'node_modules')),false);
  });
  test(name+' home fails for JS errors and missing assets; saves failure details',{timeout:30000},() => {
    const directory = output('broken-js');
    write(directory,'main.js','throw new Error("fixture runtime failure");');
    const failed = cli('check/browser/home'+suffix,[directory,'--out',path.join(work,'failures')]);
    assert.equal(failed.status,1); assert.match(failed.stderr,/fixture runtime failure/);
    const reportDir = failed.stdout.match(/Artifacts: (.+)/)[1].trim();
    assert.ok(JSON.parse(fs.readFileSync(path.join(reportDir,'result.json'))).issues.length);
    fs.unlinkSync(path.join(directory,'main.js'));
    assert.equal(cli('check/browser/home'+suffix,[directory]).status,1);
  });
}
test('an artifact destination inside the build is rejected before writing',() => {
  const outputDir = path.join(site,'public','new-artifacts');
  assert.equal(cli('check/browser/home',['--out',outputDir]).status,1);
  assert.equal(fs.existsSync(outputDir),false);
});
