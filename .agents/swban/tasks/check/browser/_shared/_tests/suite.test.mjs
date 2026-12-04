import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {work,source,skill,site,suite,output,write} from './browser-fixture.mjs';

test('scenario suites use prepared Chromium, isolated contexts and reports without site dependencies',{timeout:30000},()=>{
  const out=path.join(work,'suite-reports'),result=suite({out,trace:true});
  assert.equal(result.status,0,result.stdout+result.stderr);
  const report=JSON.parse(fs.readFileSync(path.join(out,'report.json'),'utf8'));
  assert.equal(report.browser,'chromium');assert.ok(report.browserVersion);
  assert.deepEqual(report.totals,{passed:2,failed:0,skipped:1});assert.equal(report.scenarios[1].details.isolated,true);
  assert.ok(fs.statSync(path.join(out,'first/trace.zip')).size>0);
  assert.equal(fs.existsSync(path.join(site,'package.json')),false);assert.equal(fs.existsSync(path.join(site,'node_modules')),false);
});
test('scenario launch options affect real Chromium independently and retain suite traces',{timeout:30000},()=>{
  const out=path.join(work,'suite-bfcache'),result=suite({out,customLaunch:true,trace:true});
  assert.equal(result.status,0,result.stdout+result.stderr);
  const report=JSON.parse(fs.readFileSync(path.join(out,'report.json'),'utf8'));
  assert.deepEqual(report.totals,{passed:3,failed:0,skipped:1});
  assert.equal(report.scenarios.at(-1).details.userAgent,'SwbanLaunchFixture');
  assert.ok(fs.statSync(path.join(out,'bfcache/trace.zip')).size>0);
});

test('scenario suites continue after failures and timeouts, retaining diagnostics',{timeout:30000},()=>{
  const out=path.join(work,'suite-failures'),result=suite({out,fail:true,timeout:true,trace:true});
  assert.equal(result.status,1,result.stdout+result.stderr);
  const report=JSON.parse(fs.readFileSync(path.join(out,'report.json'),'utf8'));
  assert.deepEqual(report.totals,{passed:2,failed:2,skipped:1});
  assert.equal(report.scenarios[1].details.phase,'second');assert.match(report.scenarios[2].message,/timed out after 100ms/);
  assert.equal(report.scenarios.at(-1).details.continued,true);
  assert.ok(fs.statSync(path.join(out,'second/failure.png')).size>0);
  assert.ok(fs.statSync(path.join(out,'second/trace.zip')).size>0);
});

test('scenario suites switch upgrade documents and generated headers together',{timeout:30000},()=>{
  const next=output('suite-next');write(next,'main.js','document.title="Second build";');write(next,'_headers','/*\n  Cache-Control: no-cache\n');
  const out=path.join(work,'suite-upgrade'),result=suite({out,only:['upgrade','first'],upgradePair:{fromDir:path.join(site,'public'),toDir:next}});
  assert.equal(result.status,0,result.stdout+result.stderr);
  const report=JSON.parse(fs.readFileSync(path.join(out,'report.json'),'utf8'));
  assert.deepEqual(report.scenarios.map(item=>item.id),['first','upgrade']);assert.equal(report.scenarios[1].details.switched,true);
  assert.deepEqual(report.totals,{passed:2,failed:0,skipped:0});
});

test('scenario suites reject unknown, duplicate and unsafe IDs before loading browsers',()=>{
  const modules=path.join(skill,'tasks/_shared/browser/node_modules');fs.unlinkSync(modules);
  try {
    for(const [options,message] of [[{only:['absent']},/Unknown browser scenario/],[{empty:true},/requires explicit scenarios/],
      [{badId:true},/plain directory names/],[{duplicate:true},/must be unique/]]){
      const out=path.join(work,'suite-invalid'),result=suite({...options,out});
      assert.equal(result.status,1,result.stdout+result.stderr);assert.match(result.stderr,message);assert.equal(fs.existsSync(out),false);
    }
  }finally{fs.symlinkSync(path.join(source,'tasks/_shared/browser/node_modules'),modules,'junction');}
});

test('scenario reports cannot modify published builds through direct or linked paths',()=>{
  const linked=path.join(work,'suite-linked-build');fs.symlinkSync(path.join(site,'public'),linked,'junction');
  for(const out of [path.join(site,'public','reports'),path.join(linked,'reports')]){
    const result=suite({out});assert.equal(result.status,1,result.stdout+result.stderr);assert.match(result.stderr,/outside the published build/);
    assert.equal(fs.existsSync(out),false);
  }
});

test('WebKit suites run without Chromium installed and record their actual engine',{timeout:30000},()=>{
  const cache=path.join(skill,'.tools/browser');fs.unlinkSync(cache);fs.mkdirSync(cache);
  try {
    for(const name of fs.readdirSync(path.join(source,'.tools/browser')).filter(name=>name.startsWith('webkit-')))
      fs.symlinkSync(path.join(source,'.tools/browser',name),path.join(cache,name),'junction');
    const out=path.join(work,'suite-webkit'),result=suite({out,webkit:true,only:['first','second']});
    assert.equal(result.status,0,result.stdout+result.stderr);
    const report=JSON.parse(fs.readFileSync(path.join(out,'report.json'),'utf8'));
    assert.equal(report.browser,'webkit');assert.ok(report.browserVersion);assert.deepEqual(report.totals,{passed:2,failed:0,skipped:0});
  }finally{fs.rmSync(cache,{recursive:true,force:true});fs.symlinkSync(path.join(source,'.tools/browser'),cache,'junction');}
});

test('suite browser launch failures close the server and leave no reports',()=>{
  const out=path.join(work,'suite-launch-failure'),result=suite({out,launchFailure:true});
  assert.equal(result.status,1,result.stdout+result.stderr);assert.match(result.stderr,/Fixture launch failed/);
  assert.equal(fs.existsSync(out),false);
});
