import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {inspectLayouts} from '../layouts.mjs';

test('classifies known, local, and unknown layouts from front matter and cascade, and flags top-level sections without layout',t=>{
  const dir=path.join(os.tmpdir(),'swaw/shycomet/upgrade-layouts-tests');
  fs.mkdirSync(dir,{recursive:true});
  const root=fs.mkdtempSync(path.join(dir,'ly-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const target=path.join(root,'target'), site=path.join(root,'site');
  function write(base,name,content) {
    const file=path.join(base,name);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,content);
  }
  write(site,'hugo.toml','cascade = [{ layout = "old-global" }]\n[languages.en]\ncascade = [{ layout = "old-english" }]\n[languages.fr]\ndisabled = true\ncascade = [{ layout = "old-french" }]\n[[module.mounts]]\nsource="content"\ntarget="content"\n[[module.mounts]]\nsource="README.md"\ntarget="content/guides/_index.zh.markdown"\n');
  write(site,'README.md','---\ntitle: Guides\n---\n');
  write(target,'module/archetypes/page-root-navigation.md','---\nlayout: page-root-navigation\n---\n');
  write(target,'module/archetypes/page-article-rss.md','---\nlayout: page-article-rss\n---\n');
  write(target,'module/archetypes/page-collection-directory.md','---\nlayout: page-collection-directory\n---\n');
  write(site,'layouts/page-custom.html','<main></main>');
  write(site,'content/_index.md','---\ntitle: Site\nlayout: page-root-navigation\ncascade:\n  - target: {kind: page}\n    layout: page-article-rss\n---\n');
  write(site,'content/articles/_index.md','---\ntitle: Articles\nlayout: page-collection-directory\n---\n');
  write(site,'content/notes/_index.zh.markdown','---\ntitle: Notes\n---\n');
  write(site,'content/home/index.md','---\ntitle: Home\nlayout: page-home\n---\n');
  write(site,'content/special/index.md','---\ntitle: Special\nlayout: page-custom\n---\n');

  write(site,'content/json/_index.md',JSON.stringify({layout:'page-custom',params:{title:'brace } and "quote"'},cascade:[{Layout:'json-cascade'}]},null,2)+'\nMarkdown with {braces}.');
  write(site,'content/invalid.md','{"layout": }\nBody');
  write(site,'content/shortcode.md','{{< icon >}}\n');
  write(site,'layouts/products/catalog.html','Product catalog');
  write(site,'layouts/summary.zh.html','Chinese summary');
  write(site,'content/scoped.md','---\nlayout: catalog\ncascade:\n  - layout: summary\n---');
  write(site,'layouts/page-root-navigation.html','Local navigation');
  write(site,'layouts/feed.rss.xml','Local RSS');
  write(site,'content/feed.md','---\nlayout: feed\noutputs: [RSS]\n---');
  const result=inspectLayouts(target,site);
  assert.deepEqual(result.unverified.map(({name,templates})=>[name,templates]),[
    ['catalog',['layouts/products/catalog.html']],['feed',['layouts/feed.rss.xml']],['summary',['layouts/summary.zh.html']]
  ]);
  assert.equal(result.scannedFiles,11);
  assert.deepEqual(result.known.map(item=>item.name),['page-article-rss','page-collection-directory']);
  assert.deepEqual(result.local.map(item=>item.name),['page-custom','page-root-navigation']);
  assert.equal(result.local[1].source,'layouts/page-root-navigation.html');
  assert.equal(result.local[1].archetype,path.join(target,'module/archetypes/page-root-navigation.md'));
  assert.deepEqual(result.unknown.map(item=>item.name),['json-cascade','old-english','old-global','page-home']);
  assert.deepEqual(result.unknown.find(item=>item.name==='old-global').files,['hugo.toml']);
  assert.equal(result.local[0].count,2);
  assert.deepEqual(result.unreadable,['content/invalid.md']);
  assert.deepEqual(result.missingTopLevelSectionLayout.sort(),['README.md','content/notes/_index.zh.markdown']);
  assert.ok(result.review.some(line=>line.includes('page-home')));
  assert.ok(result.review.some(line=>line.includes('content/notes/_index.zh.markdown')));
});
