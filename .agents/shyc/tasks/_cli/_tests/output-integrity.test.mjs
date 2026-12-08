import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {installCliFixture} from './fixture.mjs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {resolveBinding} from '../../_shared/tools/bindings.mjs';

const temporaryRoot = path.join(fs.realpathSync.native(os.tmpdir()),'swaw','shycomet','output-integrity');
let work,skill,site;
const hash = body => createHash('sha256').update(body).digest('base64');
const inline = 'globalThis.fixture = true;';
const external = 'void 0;';
const xmlPolicy = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'";

function write(root,name,body) {
  const file = path.join(root,name);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,body);
}
function cli(command,args=[]) {
  const result = spawnSync(process.execPath,[path.join(skill,'tasks/_cli/main.mjs'),command,...args],{
    cwd:site,env:{...process.env,HUGO_CACHEDIR:path.join(work,'cache'),HUGO_RESOURCEDIR:path.join(work,'resources')},encoding:'utf8',timeout:15000
  });
  assert.ifError(result.error);
  return result;
}
function snapshot(root) {
  return fs.readdirSync(root,{recursive:true}).sort().flatMap(name => {
    const file = path.join(root,name);
    return fs.statSync(file).isFile() ? [[name,hash(fs.readFileSync(file))]] : [];
  });
}

before(() => {
  fs.mkdirSync(temporaryRoot,{recursive:true});
  work = fs.mkdtempSync(path.join(temporaryRoot,'shycomet-tasks-'));
  skill = path.join(work,'skill with spaces 树');
  site = path.join(work,'caller site');
  fs.mkdirSync(skill);
  fs.mkdirSync(site);
  const tools = Object.fromEntries(['git','go','hugo'].map(name => [name,{...resolveBinding(name),source:'path'}]));
  installCliFixture(skill,tools);
  write(site,'hugo.toml','baseURL="https://example.test/"\n');
  const policy = `default-src 'self'; script-src 'self' 'sha256-${hash(inline)}'`;
  const headers = [['/*',policy],['/*.xml',xmlPolicy]];
  write(site,'public/_headers',headers.map(([route,value]) => `${route}\n  Content-Security-Policy: ${value}`).join('\n\n'));
  write(site,'public/edgeone.json',JSON.stringify({headers:headers.map(([source,value]) => ({
    source,headers:[{key:'Content-Security-Policy',value}]
  }))}));
  write(site,'public/js/site-status/page.0123456789abcdef.js',external);
  write(site,'public/css/page.0123456789abcdef.css','body{color:black}');
  write(site,'public/sitemap.xml','<urlset><url><loc>https://example.test/</loc></url></urlset>');
  write(site,'public/robots.txt','User-agent: *\nSitemap: https://example.test/sitemap.xml');
  write(site,'public/llms.txt','# Fixture\nCanonical site: https://example.test/\nSitemap: https://example.test/sitemap.xml\n## Pages\n- [Home](<https://example.test/>)');
  write(site,'public/index.html',`<!doctype html><html lang=en><head><title>Fixture</title><meta name=description content="Fixture home"><link rel=canonical href="https://example.test/"><link rel=stylesheet href="/css/page.0123456789abcdef.css"></head><body><h1>Fixture</h1><time data-site-build-version title=v20261008120000 datetime=2026-10-08T12:00:00Z>v20261008120000</time><script>${inline}</script><script src="/js/site-status/page.0123456789abcdef.js" integrity="sha256-${hash(external)}"></script></body></html>`);
  write(site,'assets/deploy/external-resources.toml','resources = []');
});

after(() => {
  if (!work) return;
  assert.equal(path.dirname(work),temporaryRoot);
  assert.ok(path.basename(work).startsWith('shycomet-tasks-'));
  fs.rmSync(work,{recursive:true,force:true});
});

test('task execution leaves published output and tool bindings unchanged',() => {
  const files = snapshot(path.join(site,'public'));
  const bindings = snapshot(path.join(skill,'.tools'));
  for (const command of ['check/csp','check/sri','check/html/metadata','check/html/headings','check/html/jsonld','check/html/scripts','check/html/styles','check/html/breadcrumb','check/sitemap','check/robots','check/llms','check/build-version','check/prefetch/payload','check/prefetch/rules','check/img/icons','check/img/share','check/img/responsive','report/size/html','report/size/js','report/size/assets','report/payload/breadcrumb','report/payload/prefetch','sync/resources']) {
    const result = cli(command);
    assert.equal(result.status,0,result.stdout + result.stderr);
  }
  assert.deepEqual(snapshot(path.join(site,'public')),files);
  assert.deepEqual(snapshot(path.join(skill,'.tools')),bindings);
});
