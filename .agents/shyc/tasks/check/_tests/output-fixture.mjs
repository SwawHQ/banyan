import {before,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {skillRoot} from '../../_shared/tools/manifest.mjs';

const parent = path.join(fs.realpathSync.native(os.tmpdir()),'swaw/shycomet/check-tests');
let site;

function environment() {
  return {...process.env,HUGO_CACHEDIR:path.join(site,'cache'),HUGO_RESOURCEDIR:path.join(site,'resources')};
}
function write(root,name,text) {
  const file = path.join(root,name); fs.mkdirSync(path.dirname(file),{recursive:true}); fs.writeFileSync(file,text);
}
function cli(command,args=[],cwd=site) {
  const result = spawnSync(process.execPath,[path.join(skillRoot,'tasks/_cli/main.mjs'),command,...args],{cwd,env:environment(),encoding:'utf8',timeout:15000});
  assert.ifError(result.error); return result;
}
function output(name,text) {
  const root = path.join(site,name);
  fs.cpSync(path.join(site,'public'),root,{recursive:true});
  if (text !== undefined) write(root,'index.html',text);
  return root;
}
function checked(command,directory,pattern) {
  const result = cli(command,[directory]);
  assert.equal(result.status,1,result.stdout+result.stderr);
  assert.match(result.stderr,pattern);
}
before(() => {
  fs.mkdirSync(parent,{recursive:true});
  site = fs.mkdtempSync(path.join(parent,'site-'));
  write(site,'hugo.toml','baseURL = "https://example.test/"\n[params.media.responsive_images]\nwidths = [600]\n');
  write(site,'content/_index.md','---\ntitle: Home\nparams: {share_image: false}\n---\n');
  write(site,'public/index.html','<html lang=en data-navigation=\'{"columns":{},"home":"/","resources":"","default":""}\'><head><title>Home</title><meta name=description content="Home description"><link rel=canonical href="https://example.test/"></head><body><h1>Home</h1><script src="/js/main.0123456789abcdef.js"></script></body></html>');
  write(site,'public/js/main.0123456789abcdef.js','void 0;');
  write(site,'public/robots.txt','User-agent: *\nSitemap: https://example.test/sitemap.xml');
  write(site,'public/sitemap.xml','<urlset><url><loc>https://example.test/</loc></url></urlset>');
});
after(() => {
  if (site) {
    assert.equal(path.dirname(fs.realpathSync.native(site)),parent);
    fs.rmSync(site,{recursive:true,force:true});
  }
});

export {site,cli,write,output,checked};
