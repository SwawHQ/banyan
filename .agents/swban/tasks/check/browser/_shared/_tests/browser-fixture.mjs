import {before,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {skillRoot} from '../../../../_shared/tools/manifest.mjs';

const source = skillRoot;
const parent = path.join(fs.realpathSync.native(os.tmpdir()),'swaw/banyan/browser-tests');
const engines = [{name:'chromium',suffix:''},{name:'webkit',suffix:'.webkit'}];
let work,skill,site;
function write(root,name,text) {
  const file = path.join(root,name); fs.mkdirSync(path.dirname(file),{recursive:true}); fs.writeFileSync(file,text);
}
function cli(command,args=[],cwd=site) {
  const result = spawnSync(process.execPath,[path.join(skill,'tasks',command,'entry.mjs'),...args],{cwd,encoding:'utf8',timeout:30000});
  assert.ifError(result.error); return result;
}
function output(name) {
  const root = path.join(work,name); fs.cpSync(path.join(site,'public'),root,{recursive:true}); return root;
}
function suite(options={}) {
  const result=spawnSync(process.execPath,[path.join(site,'suite.mjs'),JSON.stringify(options)],{cwd:site,encoding:'utf8',timeout:30000});
  assert.ifError(result.error);return result;
}
before(() => {
  fs.mkdirSync(parent,{recursive:true});
  work = fs.mkdtempSync(path.join(parent,'banyan-browser-test-'));
  skill = path.join(work,'skill'); site = path.join(work,'site');
  fs.cpSync(source,skill,{recursive:true,filter:file => !path.relative(source,file).split(path.sep).some(part=>['.tools','node_modules'].includes(part))});
  const dependencies = 'tasks/_shared/browser/node_modules';
  assert.ok(fs.existsSync(path.join(source,dependencies)), 'Run swban base/browser/ensure and base/browser/ensure.webkit before browser tests.');
  fs.symlinkSync(path.join(source,dependencies),path.join(skill,dependencies),'junction');
  const runtime = 'node';
  write(skill,'.tools/bindings.json',JSON.stringify({schema:'swaw-banyan.bindings/v1',runtime,tools:{
    [runtime]:{source:'path',path:process.execPath,version:process.versions.node}
  }}));
  fs.symlinkSync(path.join(source,'.tools/browser'),path.join(skill,'.tools/browser'),'junction');
  write(site,'public/index.html','<!doctype html><html><head><title>Fixture</title><script src="/main.js"></script><script src="/js/browse/breadcrumb-entry.fixture.js"></script></head><body><main class="slot-main">Browser fixture</main></body></html>');
  write(site,'public/main.js','document.title="Loaded by JavaScript";');
  write(site,'public/preload/index.html','<!doctype html><title>Preload fixture</title><link rel="preload" href="/main.js" as="script" crossorigin="anonymous"><script src="/main.js"></script><main class="slot-main">Preload fixture</main>');
  write(site,'public/js/browse/breadcrumb-entry.fixture.js','void 0;');
  write(site,'public/_headers',"/*\n  Content-Security-Policy: default-src 'self'; script-src 'self'\n");
  const suiteModule=pathToFileURL(path.join(skill,'tasks/check/browser/_shared/suite.mjs')).href;
  const runtimeModule=pathToFileURL(path.join(skill,'tasks/_shared/browser/runtime.mjs')).href;
  write(site,'suite.mjs',[
    "import assert from 'node:assert/strict';",
    'import {runScenarioSuite} from '+JSON.stringify(suiteModule)+';',
    'import {loadWebkit} from '+JSON.stringify(runtimeModule)+';',
    'const options=JSON.parse(process.argv[2]);',
    'const first={id:"first",kind:"single",serviceWorkers:"block",async run({page,baseUrl,browser}){',
    '  await page.goto(baseUrl);assert.equal(await page.title(),"Loaded by JavaScript");',
    '  if(options.customLaunch)assert.notEqual(await page.evaluate(()=>navigator.userAgent),"SwbanLaunchFixture");',
    '  await page.evaluate(()=>localStorage.setItem("suite-probe","first"));return {title:await page.title()};}};',
    'const second={id:"second",kind:"single",serviceWorkers:"block",async run({page,baseUrl}){',
    '  await page.goto(baseUrl);assert.equal(await page.evaluate(()=>localStorage.getItem("suite-probe")),null);',
    '  if(options.fail){const error=new Error("Fixture scenario failed");error.details={phase:"second"};throw error;}return {isolated:true};}};',
    'const upgrade={id:"upgrade",kind:"upgrade",serviceWorkers:"block",async run({page,baseUrl,server,upgradePair}){',
    '  const before=await page.goto(baseUrl);assert.equal(await page.title(),"Loaded by JavaScript");',
    '  assert.ok(before.headers()["content-security-policy"]);await server.setRoot(upgradePair.toDir);',
    '  const after=await page.reload();assert.equal(await page.title(),"Second build");',
    '  assert.equal(after.headers()["cache-control"],"no-cache");assert.equal(after.headers()["content-security-policy"],undefined);',
    '  return {origin:new URL(page.url()).origin,switched:true};}};',
    'const cases=[first,second,upgrade];',
    'if(options.customLaunch)cases.push({id:"bfcache",kind:"single",serviceWorkers:"block",',
    '  launchOptions:{ignoreDefaultArgs:["--disable-back-forward-cache"],args:["--user-agent=SwbanLaunchFixture"]},async run({page,baseUrl}){',
    '  await page.goto(baseUrl);const userAgent=await page.evaluate(()=>navigator.userAgent);',
    '  assert.equal(userAgent,"SwbanLaunchFixture");return {userAgent};}});',
    'if(options.timeout){cases.splice(2,0,{id:"timeout",kind:"single",timeoutMs:100,run:()=>new Promise(()=>{})});',
    '  cases.push({id:"after",kind:"single",serviceWorkers:"block",async run({page,baseUrl}){await page.goto(baseUrl);',
    '    assert.equal(await page.title(),"Loaded by JavaScript");return {continued:true};}});}',
    'if(options.badId)cases[0].id="../escape";',
    'if(options.duplicate)cases[1].id=cases[0].id;',
    'if(options.empty)cases.length=0;',
    'const browserType=options.webkit?loadWebkit():options.launchFailure?',
    '  {name:()=>"chromium",executablePath:()=>"fixture",launch:()=>{throw new Error("Fixture launch failed");}}:undefined;',
    'await runScenarioSuite({scenarios:cases,primaryBuildDir:"public",outputDir:options.out??"reports",',
    '  onlyScenarioIds:options.only??[],trace:options.trace??false,browserType,upgradePair:options.upgradePair??null});'
  ].join('\n'));
});
after(() => {
  if (work) { assert.equal(path.dirname(work),parent); fs.rmSync(work,{recursive:true,force:true}); }
});

export {source,work,skill,site,engines,write,cli,output,suite};
