import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {inspectPreflight} from '../preflight.mjs';
import {inspectLayouts} from '../layouts.mjs';
import {inspectShortcodes} from '../shortcodes.mjs';
import {inspectCustom} from '../custom.mjs';

function makeFixture(t) {
  const dir=path.join(os.tmpdir(),'swaw/banyan/upgrade-preflight-tests');
  fs.mkdirSync(dir,{recursive:true});
  const root=fs.mkdtempSync(path.join(dir,'pf-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const target=path.join(root,'target'), site=path.join(root,'site');
  function write(base,name,content) {
    const file=path.join(base,name);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,content);
  }
  write(target,'module/archetypes/shortcodes.toml','[icon]\npositional = ["name"]\n');
  write(target,'module/archetypes/page-default.md','---\nlayout: page-default\n---');
  write(target,'module/layouts/baseof.html','<html></html>');
  write(target,'module/layouts/_shortcodes/icon.html','<i></i>');
  write(site,'hugo.toml','');
  return {target,site,write};
}

test('preflight reports no attention items for a clean standard site and notes extra paths',t=>{
  const {target,site,write}=makeFixture(t);
  write(site,'go.mod','module example.org/site\nrequire github.com/SwawHQ/banyan/module v0.1.0\n');
  write(site,'content/articles/post/index.md','---\ntitle: Post\n---\n');
  write(site,'static/CNAME','example.org');
  const result=inspectPreflight(target,site,{targetVersion:'0.2.0'});
  assert.equal(result.paths.starter,target);
  assert.equal(result.paths.moduleDir,path.join(target,'module'));
  assert.deepEqual(result.attention,[]);
  assert.deepEqual(result.extraTopLevel,['static/']);
});

test('preflight lists local module edits, local replace, downgrades, and shadowed layouts or shortcodes under attention',t=>{
  const {target,site,write}=makeFixture(t);
  write(site,'go.mod','module example.org/site\nrequire github.com/SwawHQ/banyan/module v0.9.0\nreplace (\n github.com/SwawHQ/banyan/module => ./module\n)\n');
  write(site,'_vendor/modules.txt','');
  write(site,'module/go.mod','module github.com/SwawHQ/banyan/module\n');
  write(site,'hugo.work','go 1.24\n');
  write(site,'layouts/baseof.html','<html>custom</html>');
  write(site,'layouts/_shortcodes/icon.html','<span>custom</span>');
  const result=inspectPreflight(target,site,{targetVersion:'0.2.0'});
  const codes=result.attention.map(item=>item.code);
  assert.ok(codes.includes('theme-source-directory'));
  assert.ok(codes.includes('hugo-work'));
  const replaceItem=result.attention.find(item=>item.code==='local-replace');
  assert.equal(replaceItem.replacement,'./module');
  assert.match(replaceItem.message,/After saving the Git baseline and creating the upgrade branch in step01/);
  assert.ok(replaceItem.message.includes("swban upgrade/version/current '"+site+"'"));
  assert.ok(result.attention.some(item=>item.path==='_vendor/'));
  assert.ok(!codes.includes('downgrade'));
  assert.ok(codes.includes('shadowed-module-layouts'));
  assert.ok(codes.includes('shadowed-shortcodes'));
});

test('preflight reports existing managed tools, custom swban tasks, and other skills',t=>{
  const {target,site,write}=makeFixture(t);
  write(target,'.agents/swban/tasks/build/entry.mjs','');
  write(site,'content/articles/post/index.md','---\ntitle: Post\n---\n');
  write(site,'swban','');
  write(site,'.agents/swban/tasks/build/entry.mjs','');
  write(site,'.agents/swban/tasks/site_check/entry.mjs','');
  write(site,'.agents/skills/swaw-banyan/SKILL.md','');
  write(site,'.agents/skills/swaw-clouds/SKILL.md','');
  const baselineRoot=path.join(site,'..','old-official');
  write(baselineRoot,'.agents/swban/tasks/dev/build/entry.mjs','official\n');
  write(site,'.agents/swban/tasks/dev/build/entry.mjs','official\r\n');
  write(baselineRoot,'.agents/swban/tasks/dev/check/entry.mjs','official');
  write(site,'.agents/swban/tasks/dev/check/entry.mjs','modified');
  write(site,'.agents/swban/tasks/dev/extra/entry.mjs','custom');
  write(site,'.agents/swban/tasks/new/entry.mjs','site');
  write(target,'.agents/swban/tasks/new/entry.mjs','upstream');
  const pending=inspectPreflight(target,site).agents.unverifiedTasks;
  assert.ok(pending.includes('.agents/swban/tasks/new/entry.mjs'));
  assert.ok(!pending.includes('.agents/swban/tasks/build/entry.mjs'));
  const result=inspectPreflight(target,site,{targetVersion:'0.2.0',baselineRoot});
  assert.deepEqual(result.agents.willOverwrite,['swban','.agents/swban/','.agents/skills/swaw-banyan/']);
  assert.deepEqual(result.agents.customTasks,['.agents/swban/tasks/dev/check/entry.mjs','.agents/swban/tasks/dev/extra/','.agents/swban/tasks/new/entry.mjs','.agents/swban/tasks/site_check/']);
  assert.deepEqual(result.agents.unverifiedTasks,[]);
  assert.deepEqual(result.agents.otherSkills,['.agents/skills/swaw-clouds/']);
  assert.ok(result.attention.some(item=>item.code==='custom-swban-tasks'));
  assert.ok(result.notes.some(item=>item.code==='tools-will-overwrite'));
  assert.ok(result.notes.some(item=>item.code==='other-skills'));
});

test('task inventories skip installed dependencies at every depth',t=>{
  const {site,target,write}=makeFixture(t);
  const baselineRoot=path.join(site,'..','official');
  write(baselineRoot,'pack.toml','include=[".agents/swban/"]\nrelease_exclude=[]');
  const browser='.agents/swban/tasks/_shared/browser/';
  for (const root of [site,target,baselineRoot]) write(root,browser+'runtime.mjs','official');
  write(site,browser+'node_modules/playwright/index.js','installed');
  for (const root of [target,baselineRoot]) write(root,browser+'node_modules/other/index.js','installed');
  write(site,browser+'local.mjs','custom');
  const pending=inspectPreflight(target,site).agents;
  assert.deepEqual(pending.unverifiedTasks,[browser+'local.mjs']);
  const checked=inspectPreflight(target,site,{baselineRoot}).agents;
  assert.deepEqual(checked.customTasks,[browser+'local.mjs']);
  assert.deepEqual(checked.restoredTasks,[]);
  assert.deepEqual(checked.retiredTasks,[]);
});

test('sync reports missing files shipped in both releases',t=>{
  const {site,target,write}=makeFixture(t);
  const baseline=path.join(site,'..','official'), tasks='.agents/swban/tasks/';
  write(baseline,'pack.toml','include=[".agents/swban/"]\nrelease_exclude=[".agents/swban/tasks/dev/"]');
  for (const task of ['removed','kept','retired','dev']) write(baseline,tasks+task+'/entry.mjs','old');
  for (const task of ['removed','kept','added','dev']) write(target,tasks+task+'/entry.mjs','new');
  write(site,tasks+'kept/entry.mjs','old');
  write(site,tasks+'retired/entry.mjs','old');
  const result=inspectPreflight(target,site,{baselineRoot:baseline});
  assert.deepEqual(result.agents.retiredTasks,[tasks+'retired/entry.mjs']);
  assert.deepEqual(result.agents.restoredTasks,[tasks+'removed/entry.mjs']);
  assert.deepEqual(result.attention.find(row=>row.code==='restored-swban-tasks').paths,result.agents.restoredTasks);
  assert.deepEqual(inspectPreflight(target,site).agents.restoredTasks,[]);
});

test('reports a file at the task root and continues the preflight',t=>{
  const {site,target,write}=makeFixture(t);
  const root='.agents/swban/tasks', baselineRoot=path.join(site,'..','official');
  write(site,root,'custom');
  write(site,'extras/note.md','Note');
  write(baselineRoot,'pack.toml','include=[".agents/swban/"]\nrelease_exclude=[]');
  for (const dir of [target,baselineRoot]) write(dir,root+'/build/entry.mjs','official');
  for (const options of [{},{baselineRoot}]) {
    const result=inspectPreflight(target,site,options);
    assert.deepEqual(result.agents.conflictingTasks,[root]);
    assert.deepEqual(result.agents.restoredTasks,[]);
    assert.ok(result.extraTopLevel.includes('extras/'));
  }
});

test('reports blocking task paths in either direction with or without a baseline',t=>{
  const {site,target,write}=makeFixture(t);
  const baseline=path.join(site,'..','official'),tasks='.agents/swban/tasks/';
  write(baseline,'pack.toml','include=[".agents/swban/"]\nrelease_exclude=[]');
  for (const root of [site,baseline]) {
    write(root,tasks+'a','old');
    write(root,tasks+'b/entry.mjs','old');
  }
  write(target,tasks+'a/entry.mjs','new');
  write(target,tasks+'b','new');
  for (const baselineRoot of [undefined,baseline]) {
    const {agents,attention}=inspectPreflight(target,site,{baselineRoot});
    assert.deepEqual(agents.conflictingTasks,[tasks+'a',tasks+'b/']);
    assert.deepEqual(attention.find(item=>item.code==='conflicting-swban-task-paths').paths,agents.conflictingTasks);
    assert.deepEqual(agents.retiredTasks,[]);
  }
});

test('preflight flags imported content alongside local pages',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'content/home/index.md','Home');
  write(site,'hugo.toml','[[module.imports]]\npath="example.org/docs"\n[[module.imports.mounts]]\nsource="posts"\ntarget="content/articles"');
  const {notes}=inspectPreflight(target,site);
  assert.ok(notes.some(item=>item.code==='content-source' && item.message.includes('example.org/docs (posts → content/articles)')));
  assert.ok(!notes.some(item=>item.code==='no-markdown-found'));
});

test('custom lists remaining top-level and non-standard assets paths without guessing intent',t=>{
  const {site,write}=makeFixture(t);
  write(site,'assets/site/favicon.ico','');
  write(site,'assets/deploy/settings.toml','');
  write(site,'assets/custom/extra.css','body{}');
  write(site,'static/robots.txt','');
  write(site,'.github/workflows/ci.yml','');
  write(site,'public/index.html','');
  write(site,'.agents/scripts/publish.mjs','');
  write(site,'.agents/skills/custom/SKILL.md','');
  write(site,'.agents/swban/tasks/custom/entry.mjs','');
  const result=inspectCustom(site);
  assert.deepEqual(result.extraAgents,['.agents/scripts/']);
  assert.deepEqual(result.topLevel,['.github/','public/','static/']);
  assert.deepEqual(result.extraAssets,['assets/custom/']);
  assert.equal(result.review.length,1);
});

test('unconfirmed public Markdown needs a source decision; explicit source is honored',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'public/notes.md','Notes');
  const first=inspectPreflight(target,site);
  assert.ok(first.notes.some(item=>item.code==='no-markdown-found'));
  assert.ok(first.extraTopLevel.includes('public/'));
  assert.ok(!first.notes.some(item=>item.code==='banyan-output-file'));
  write(site,'public/_headers',"# GENERATED FILE: edit assets/deploy/policy.toml or Banyan's deployment templates.\n");
  assert.ok(inspectPreflight(target,site).notes.some(item=>item.path==='public/_headers'));
  const selected=inspectPreflight(target,site,{selected:['public']});
  assert.ok(!selected.notes.some(item=>item.code==='no-markdown-found'));
  assert.deepEqual(selected.paths.contentRoots,[path.join(site,'public')]);
});

test('preflight preserves nested tasks, source candidates and quoted replacements when target layouts are unavailable',t=>{
  const {target,site,write}=makeFixture(t);
  write(target,'.agents/swban/tasks/check/html/entry.mjs','');
  write(site,'.agents/swban/tasks/check/html/entry.mjs','');
  write(site,'.agents/swban/tasks/check/my-audit/entry.mjs','');
  write(site,'content/article.md','Post');
  write(site,'resources/original.md','Original');
  write(site,'temp_workspace/draft.md','Draft');
  write(site,'go.mod','module example.org/site\nreplace\tgithub.com/SwawHQ/banyan/module => "../local copy" // keep this fork\n');
  const result=inspectPreflight(target,site,{archetypesDir:null});
  assert.deepEqual(result.agents.customTasks,[]);
  assert.deepEqual(result.agents.unverifiedTasks,['.agents/swban/tasks/check/my-audit/']);
  assert.ok(result.attention.some(item=>item.code==='unverified-swban-tasks'));
  assert.deepEqual(result.extraTopLevel,['resources/','temp_workspace/']);
  assert.deepEqual(inspectCustom(site).topLevel,result.extraTopLevel);
  assert.deepEqual(result.paths.contentRoots,[path.join(site,'content')]);
  assert.ok(result.attention.some(item=>item.code==='target-layouts-unchecked'));
  assert.equal(result.attention.find(item=>item.code==='local-replace').replacement,'../local copy');
  write(site,'go.mod','replace(\n github.com/SwawHQ/banyan/module => "../other//fork (dir)"\n)\n');
  assert.equal(inspectPreflight(target,site).attention.find(item=>item.code==='local-replace').replacement,'../other//fork (dir)');
});

test('compares only the declared requirement using SemVer precedence',t=>{
  const {site,target,write}=makeFixture(t);
  const module='github.com/SwawHQ/banyan/module';
  for (const [current,goal,downgrade] of [
    ['1.2.0','1.2.0-rc.1',true],['1.2.0-rc.10','1.2.0-rc.2',true],
    ['1.2.0-rc.2','1.2.0-rc.10',false],['1.2.0-rc.1','1.2.0',false],
    ['1.2.0-rc.1','1.2.0-rc',true],['1.2.0-rc','1.2.0-1',true],
    ['1.2.0+incompatible','1.2.0',false]
  ]) {
    write(site,'go.mod','// '+module+' v9.0.0\nexclude '+module+' v8.0.0\nrequire (\n "'+module+'" v'+current+' // indirect\n)\n');
    const {attention}=inspectPreflight(target,site,{targetVersion:goal});
    assert.equal(attention.some(item=>item.code==='downgrade'),downgrade,current+' -> '+goal);
  }
});

test('step03 reports missing, mismatched and matched site requirements',t=>{
  const {site,write}=makeFixture(t);
  const entry=fileURLToPath(new URL('../../step03_config/entry.mjs',import.meta.url));
  const goMod=fileURLToPath(new URL('../../../../../../go.mod',import.meta.url));
  const module='github.com/SwawHQ/banyan/module';
  const expected=fs.readFileSync(goMod,'utf8').split(module+' ')[1].trim().split(/\s/)[0];
  for (const [source,status,current] of [
    [null,'missing-file',null],
    ['require(\n '+module+' '+expected+'\n)','matched',expected],
    ['replace '+module+' => ../fork','missing-requirement',null],
    ['require (\n '+module+' v0.0.0 // indirect\n)','mismatch','v0.0.0'],
    ['require '+module+' '+expected,'matched',expected]
  ]) {
    if (source!==null) write(site,'go.mod','module example.org/site\n'+source+'\n');
    const report=JSON.parse(execFileSync(process.execPath,[entry,site],{encoding:'utf8'}));
    assert.equal(report.goModPresent,source!==null);
    assert.deepEqual(report.modulePin,{module,current,target:expected,status,replacements:status==='missing-requirement'?[{sourceVersion:null,target:'../fork',targetVersion:null,kind:'local'}]:[]});
  }
});

test('preflight, layouts and shortcodes use the same virtual template paths',t=>{
  const {site,target,write}=makeFixture(t);
  const config='[languages.en]\n[languages.zh]\n[outputFormats.card]\nmediaType="text/html"\n';
  write(site,'content/post.zh.md','---\nlayout: report\n---\n{{< icon >}}\n{{< card-box >}}');
  write(site,'theme/report.html','local');
  write(site,'theme/baseof.html','local');
  write(site,'theme/_shortcodes/icon.zh.html','Chinese');
  write(site,'theme/_shortcodes/card-box.card.html','Custom output');
  write(site,'layouts/_shortcodes/icon.html','unused default');
  for (const routing of ['layoutDir="theme"\n','[[module.mounts]]\nsource="theme"\ntarget="layouts"\n']) {
    write(site,'hugo.toml',routing+config);
    const layouts=inspectLayouts(target,site);
    assert.deepEqual(layouts.local.map(x=>x.name),['report']);
    const codes=inspectShortcodes(target,site);
    assert.deepEqual(codes.local,[]);
    assert.deepEqual(codes.unknown,[]);
    assert.deepEqual(codes.variants.map(x=>x.name),['card-box','icon']);
    assert.equal(codes.variants[0].templates[0].format,'card');
    assert.equal(codes.variants[1].templates[0].language,'zh');
    const {attention}=inspectPreflight(target,site);
    assert.deepEqual(attention.find(x=>x.code==='shadowed-module-layouts').files,['theme/baseof.html']);
    assert.deepEqual(attention.find(x=>x.code==='shadowed-shortcodes').files,['theme/_shortcodes/icon.zh.html']);
  }
  write(site,'hugo.toml',config+'[[module.mounts]]\nsource="single.tpl"\ntarget="layouts/_shortcodes/icon.zh.rss.xml"\n');
  write(site,'single.tpl','variant');
  const variant=inspectShortcodes(target,site).variants[0];
  assert.deepEqual(variant.templates,[{source:'single.tpl',target:'layouts/_shortcodes/icon.zh.rss.xml',language:'zh',format:'rss'}]);
});

test('filtered shortcode mounts defer only names under the affected virtual path',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'hugo.toml','[[module.mounts]]\nsource="extras"\ntarget="layouts/_shortcodes/shop"\nincludeFiles=["*.html"]\n');
  write(site,'content/post.md','---\nlayout: removed\n---\n{{< shop/sale >}} {{< unrelated >}}');
  const codes=inspectShortcodes(target,site);
  assert.deepEqual(codes.unverified.map(x=>x.name),['shop/sale']);
  assert.deepEqual(codes.unknown.map(x=>x.name),['unrelated']);
  assert.ok(codes.review.some(message=>message.includes('extras')));
  assert.deepEqual(inspectLayouts(target,site).unknown.map(x=>x.name),['removed']);
  assert.ok(inspectPreflight(target,site).attention.some(x=>x.code==='site-layouts-unchecked'));
});

test('mdown pages retain the official archetype when a layout override needs confirmation',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'content/post.mdown','---\nlayout: page-default\n---\n{{< retired >}}');
  assert.ok(!inspectPreflight(target,site).notes.some(note=>note.code==='no-markdown-found'));
  assert.deepEqual(inspectShortcodes(target,site).unknown[0].files,['content/post.mdown']);
  for (const [mount,category] of [['layouts','unverified'],['layouts/_markup','known'],['layouts/_shortcodes','known']]) {
    write(site,'hugo.toml','module.mounts=[{source="custom",target="'+mount+'",files=["*.html"]}]');
    const result=inspectLayouts(target,site);
    assert.equal(result[category].length,1);
    assert.equal(result[category][0].archetype,path.join(target,'module/archetypes/page-default.md'));
    assert.deepEqual(result[category][0].files,['content/post.mdown']);
  }
});

test('incomplete template sources preserve local matches and defer unresolved names',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'content/post.md','---\nlayout: theme-page\n---\n{{< theme-box >}} {{< local-box >}}');
  write(site,'layouts/_shortcodes/local-box.html','Local');
  for (const config of ['theme=["custom"]','module.imports=[{path="example.org/custom"}]']) {
    write(site,'hugo.toml',config);
    assert.deepEqual(inspectLayouts(target,site).unverified.map(x=>x.name),['theme-page']);
    const codes=inspectShortcodes(target,site);
    assert.deepEqual(codes.unverified.map(x=>x.name),['theme-box']);
    assert.deepEqual(codes.local.map(x=>x.name),['local-box']);
  }
  write(site,'hugo.toml','module.imports=[{path="github.com/SwawHQ/banyan/module"},{path="example.org/custom",disable=true},{path="cfg",noMounts=true},{path="styles",mounts=[{source="css",target="assets/css"}]}]');
  assert.deepEqual(inspectLayouts(target,site).unknown.map(x=>x.name),['theme-page']);
  assert.deepEqual(inspectShortcodes(target,site).unknown.map(x=>x.name),['theme-box']);
  write(site,'hugo.toml','module.imports=[{path="widgets",mounts=[{source="widgets",target="layouts/_shortcodes"}]}]');
  assert.deepEqual(inspectLayouts(target,site).unknown.map(x=>x.name),['theme-page']);
  assert.deepEqual(inspectShortcodes(target,site).unverified.map(x=>x.name),['theme-box']);
  assert.deepEqual(inspectLayouts(target,site,null).unverified.map(x=>x.name),['theme-page']);
  const codes=inspectShortcodes(target,site,null);
  assert.deepEqual(codes.unknown,[]);
  assert.deepEqual(codes.unverified.map(x=>x.name),['theme-box']);
  assert.deepEqual(codes.local.map(x=>x.name),['local-box']);
});

test('upgrade rejects the starter itself and any ancestor as the old site',async ()=>{
  const {resolveUpgradeTarget}=await import('../target.mjs');
  const starter=fileURLToPath(new URL('../../../../../../',import.meta.url));
  for (const site of [starter,path.join(starter,'content'),path.resolve(starter,'..'),path.resolve(starter,'../..')])
    await assert.rejects(resolveUpgradeTarget([site]),/Place the target starter outside the existing site/);
});

test('an unpacked starter and the existing site must occupy separate directories',async t=>{
  const {site,target}=makeFixture(t);
  const {checkUpgradeDirectories}=await import('../target.mjs');
  const sample=path.join(target,'content','example');
  fs.mkdirSync(sample,{recursive:true});
  assert.equal(fs.existsSync(path.join(target,'.git')),false);
  assert.throws(()=>checkUpgradeDirectories(target,sample),/existing site outside the target starter/);
  assert.doesNotThrow(()=>checkUpgradeDirectories(target,site));
});

test('watch settings preserve pages and selecting a filtered mount never widens its scope',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'docs/sub/post.md','---\nlayout: legacy\n---');
  const mount='source="docs", target="content"';
  write(site,'hugo.toml','module.mounts=[{'+mount+', disableWatch=true}]');
  assert.equal(inspectLayouts(target,site).scannedFiles,1);
  for (const rule of ['includeFiles="*.md"','excludeFiles="sub/**"','files=["! sub/**"]']) {
    write(site,'hugo.toml','module.mounts=[{'+mount+', '+rule+'}]');
    for (const selected of [[],['docs'],['docs/sub'],['.']]) {
      const report=inspectLayouts(target,site,undefined,selected);
      assert.equal(report.scannedFiles,0);
      assert.ok(report.review.some(message=>message.includes('Check content mount docs')));
    }
  }
});

test('enabled languages inherit content roots and explicit content mounts take precedence',t=>{
  const {site,target,write}=makeFixture(t);
  for (const dir of ['content','shared','english','chinese','archive'])
    write(site,dir+'/post.md','---\nlayout: '+dir+'\n---');
  const languages='disableLanguages=["fr"]\n[languages.fr]\ncontentDir="archive"\n[languages.de]\ndisabled=true\ncontentDir="archive"\n[languages.en]\ncontentDir="english"\n[languages.zh]\n';
  for (const [config,names] of [
    [languages+'contentDir="chinese"',['chinese','english']],
    [languages,['content','english']],
    ['contentDir="shared"\n'+languages,['english','shared']],
    ['module.mounts=[{source="shared",target="content"}]\n'+languages,['shared']]
  ]) {
    write(site,'hugo.toml',config);
    assert.deepEqual(inspectLayouts(target,site).unknown.map(item=>item.name),names);
  }
});

test('partial shortcode scans retain earlier calls and report the opening line',t=>{
  const {site,target,write}=makeFixture(t);
  for (const [file,broken] of [['comment','{{</*'],['quote','{{< icon "oops'],['tag','{{< icon']])
    write(site,'content/'+file+'.md','---\r\ntitle: test\r\n---\r\n{{< icon >}}\r\n'+broken);
  write(site,'content/ok.md','{{< icon >}}');
  const report=inspectShortcodes(target,site);
  assert.equal(report.scannedFiles,1);
  assert.equal(report.known[0].count,4);
  for (const [file,reason] of [['comment','comment'],['quote','argument quote'],['tag','tag']])
    assert.ok(report.review.includes('Shortcode scan stopped at content/'+file+'.md:5 (unclosed shortcode '+reason+').'));
});

test('shared content excludes disabled translations by mounted filename',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'hugo.toml','disableLanguages=["zh"]\nmodule.mounts=[{source="docs",target="content"},{source="single.md",target="content/hidden.zh.md"}]\n[languages.en]\n[languages.zh]\n[languages.fr]\ndisabled=true');
  for (const file of ['docs/page.md','docs/page.zh.md','docs/page.fr.md','single.md'])
    write(site,file,'---\nlayout: legacy\n---\n{{< legacy >}}');
  assert.deepEqual(inspectLayouts(target,site).unknown[0].files,['docs/page.md']);
  assert.deepEqual(inspectShortcodes(target,site).unknown[0].files,['docs/page.md']);
});

test('preflight distinguishes versioned Module replacements from local directories',t=>{
  const {site,target,write}=makeFixture(t);
  const mod='github.com/SwawHQ/banyan/module';
  write(site,'go.mod',['replace (',mod+' => ./fallback',mod+' v0.1.0 => ../old',mod+' v0.2.0 => '+mod+' v0.3.0',')','require '+mod+' v0.2.0'].join('\n'));
  const rules=inspectPreflight(target,site).attention.filter(item=>item.code.endsWith('-replace'));
  const downgrade=goal=>inspectPreflight(target,site,{targetVersion:goal}).attention.find(item=>item.code==='downgrade');
  assert.equal(downgrade('0.2.1').current,'0.3.0');
  write(site,'go.mod','require '+mod+' v0.4.0\nreplace '+mod+' => '+mod+' v0.1.0\n');
  assert.equal(downgrade('0.2.0'),undefined);
  assert.equal(rules.length,1);
  assert.equal(rules[0].code,'module-replace');
  assert.ok(rules[0].message.includes(mod+'@v0.2.0 with '+mod+'@v0.3.0'));
});

test('ignoreFiles applies to automatic and selected sources',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'content/archive/post.md','---\nlayout: retired\n---\n{{< retired >}}');
  write(site,'content/post.md','---\nlayout: live\n---\n{{< live >}}');
  write(site,'hugo.toml','ignoreFiles=["archive/"]');
  for (const selected of [[],['content'],['content/archive']]) {
    const expected=selected[0]==='content/archive'?[]:['live'];
    assert.deepEqual(inspectLayouts(target,site,undefined,selected).unknown.map(x=>x.name),expected);
    assert.deepEqual(inspectShortcodes(target,site,undefined,selected).unknown.map(x=>x.name),expected);
  }
  write(site,'hugo.toml','ignoreFiles=["(?i)archive/"]');
  const report=inspectLayouts(target,site,undefined,['content']);
  assert.deepEqual(report.unknown,[]);
  assert.ok(report.review.some(note=>note.includes('ignoreFiles')));
});

test('disabled template variants do not supply active shortcodes or layouts',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'content/post.en.md','---\nlayout: retired\n---\nBefore {{< retired >}} {{< shared >}}');
  write(site,'layouts/retired.fr.html','layout');
  write(site,'layouts/_shortcodes/retired.fr.html','fr');
  write(site,'layouts/_shortcodes/shared.fr.html','fr');
  write(site,'layouts/_shortcodes/shared.html','all');
  for (const config of ['[languages.en]\n[languages.fr]\ndisabled=true','disableLanguages=["fr"]\n[languages.en]\n[languages.fr]']) {
    write(site,'hugo.toml',config);
    const report=inspectShortcodes(target,site);
    assert.deepEqual(report.unknown.map(x=>x.name),['retired']);
    assert.deepEqual(report.variants,[]);
    assert.deepEqual(report.local[0].templates.map(x=>x.source),['layouts/_shortcodes/shared.html']);
    assert.deepEqual(inspectLayouts(target,site).unknown.map(x=>x.name),['retired']);
  }
});

test('disabled language template sources leave active pages verified',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'hugo.toml','disableLanguages=["de"]\n[languages.en]\n[languages.fr]\ndisabled=true\nlayoutDir="old"\n[languages.de]\ntheme="custom"');
  write(site,'content/post.md','---\nlayout: page-default\n---\n{{< icon >}}');
  assert.deepEqual(inspectLayouts(target,site).known.map(x=>x.name),['page-default']);
  assert.deepEqual(inspectShortcodes(target,site).known.map(x=>x.name),['icon']);
});

test('mount order determines the visible page even when only the lower mount is selected',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'hugo.toml','module.mounts=[{source="overlay",target="content"},{source="content",target="content"}]');
  for (const dir of ['overlay','content'])
    write(site,dir+'/post.md','---\nlayout: '+dir+'\n---\n{{< '+dir+' >}}');
  for (const [selected,names] of [[[],['overlay']],[['content','overlay'],['overlay']],[['content'],[]]]) {
    assert.deepEqual(inspectLayouts(target,site,undefined,selected).unknown.map(x=>x.name),names);
    assert.deepEqual(inspectShortcodes(target,site,undefined,selected).unknown.map(x=>x.name),names);
  }
});

test('layout overlays retain the first template at each virtual path',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'content/page.md','---\nlayout: report\n---\n{{< icon >}}');
  for (const source of ['first','second']) {
    write(site,source+'/report.html',source);
    write(site,source+'/_shortcodes/icon.html',source);
  }
  for (const [a,b] of [['first','second'],['second','first']]) {
    write(site,'hugo.toml','module.mounts=[{source="'+a+'",target="layouts/"},{source="'+b+'",target="layouts"}]');
    assert.equal(inspectLayouts(target,site).local[0].source,a+'/report.html');
    assert.deepEqual(inspectShortcodes(target,site).local[0].templates.map(t=>t.source),[a+'/_shortcodes/icon.html']);
    assert.deepEqual(inspectPreflight(target,site).attention.find(x=>x.code==='shadowed-shortcodes').files,[a+'/_shortcodes/icon.html']);
  }
});

test('equivalent content mount targets preserve top-level sections and priority',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'docs/articles/_index.md','---\ntitle: Articles\n---');
  write(site,'other/articles/_index.md','---\nlayout: shadowed\n---');
  for (const dest of ['content','content/','content//./']) {
    write(site,'hugo.toml','module.mounts=[{source="docs",target="'+dest+'"},{source="other",target="content"}]');
    const result=inspectLayouts(target,site);
    assert.deepEqual(result.missingTopLevelSectionLayout,['docs/articles/_index.md']);
    assert.equal(result.scannedFiles,1);
  }
});

test('a higher filtered mount defers only overlapping lower pages',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'hugo.toml','module.mounts=[{source="overlay",target="content",files=["post.md"]},{source="docs",target="content"}]');
  for (const file of ['docs/post.md','overlay/post.md','docs/keep.md'])
    write(site,file,'---\nlayout: legacy\n---\n{{< legacy >}}');
  for (const selected of [[],['docs']]) {
    const report=inspectLayouts(target,site,undefined,selected);
    assert.deepEqual(report.unknown[0].files,['docs/keep.md']);
    assert.ok(report.review.some(note=>note.includes('overlay/post.md may override docs/post.md')));
    assert.deepEqual(inspectShortcodes(target,site,undefined,selected).unknown[0].files,['docs/keep.md']);
  }
});

test('malformed disableLanguages leaves independent upgrade checks available',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'hugo.toml','disableLanguages="fr"');
  write(site,'content/post.md','---\nlayout: legacy\n---\n{{< legacy >}}');
  write(site,'static/robots.txt','');
  assert.ok(inspectPreflight(target,site).extraTopLevel.includes('static/'));
  for (const inspect of [inspectLayouts,inspectShortcodes]) {
    const report=inspect(target,site,undefined,['content']);
    assert.equal(report.scannedFiles,1);
    assert.ok(report.review.some(note=>note.includes('disableLanguages')));
  }
});

test('linked template mounts defer overlapping lower layouts and shortcodes',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'content/post.md','---\nlayout: report\n---\n{{< card >}} {{< plain >}}');
  for (const dir of ['higher','lower']) {
    write(site,dir+'/report.html',dir);
    write(site,dir+'/_shortcodes/card.html',dir);
  }
  write(site,'lower/_shortcodes/plain.html','plain');
  fs.symlinkSync(path.join(site,'higher'),path.join(site,'linked'),process.platform==='win32'?'junction':'dir');
  for (const [first,second] of [['linked','lower'],['lower','linked']]) {
    write(site,'hugo.toml','module.mounts=[{source="'+first+'",target="layouts"},{source="'+second+'",target="layouts"}]');
    const uncertain=first==='linked';
    const layouts=inspectLayouts(target,site),codes=inspectShortcodes(target,site);
    assert.deepEqual(layouts.unverified.map(x=>x.name),uncertain?['report']:[]);
    assert.deepEqual(layouts.local.map(x=>x.name),uncertain?[]:['report']);
    assert.deepEqual(codes.unverified.map(x=>x.name),uncertain?['card']:[]);
    assert.deepEqual(codes.local.map(x=>x.name),uncertain?['plain']:['card','plain']);
  }
});

test('filtered template overlaps defer only lower-priority candidates',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'content/post.md','{{< card >}} {{< plain >}}');
  for (const dir of ['overlay','base']) write(site,dir+'/_shortcodes/card.html',dir);
  write(site,'base/_shortcodes/plain.html','base');
  const overlay='{source="overlay",target="layouts",files=["_shortcodes/card.html"]}';
  const base='{source="base",target="layouts"}';
  for (const [mounts,uncertain] of [[[overlay,base],true],[[base,overlay],false]]) {
    write(site,'hugo.toml','module.mounts=['+mounts.join(',')+']');
    const report=inspectShortcodes(target,site);
    assert.deepEqual(report.unverified.map(x=>x.name),uncertain?['card']:[]);
    assert.deepEqual(report.local.map(x=>x.name),uncertain?['plain']:['card','plain']);
  }
});

test('selecting a parent skips disabled language roots but keeps shared sources',t=>{
  const {site,target,write}=makeFixture(t);
  for (const dir of ['en','fr','shared']) write(site,'docs/'+dir+'/post.md','---\nlayout: '+dir+'\n---\n{{< '+dir+' >}}');
  write(site,'hugo.toml','disableLanguages=["fr","de"]\n[languages.en]\ncontentDir="docs/en"\n[languages.fr]\ncontentDir="docs/fr"\n[languages.it]\ncontentDir="docs/shared"\n[languages.de]\ncontentDir="docs/shared"');
  for (const inspect of [inspectLayouts,inspectShortcodes]) {
    assert.deepEqual(inspect(target,site,undefined,['docs']).unknown.map(x=>x.name),['en','shared']);
    assert.equal(inspect(target,site,undefined,['docs/fr']).scannedFiles,0);
  }
});

test('selected sources retain their section path in Hugo',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'hugo.toml','module.mounts=[{source="docs",target="content/guides"}]');
  write(site,'docs/_index.md','---\ntitle: Guides\n---');
  write(site,'docs/chapter/_index.md','---\ntitle: Chapter\n---');
  for (const selected of [[],['docs']])
    assert.deepEqual(inspectLayouts(target,site,undefined,selected).missingTopLevelSectionLayout,['docs/_index.md']);
  assert.deepEqual(inspectLayouts(target,site,undefined,['docs/chapter']).missingTopLevelSectionLayout,[]);
});

test('selecting a parent preserves nested directory and file mounts',t=>{
  const {site,target,write}=makeFixture(t);
  write(site,'hugo.toml','module.mounts=[{source="docs/guide",target="content/guides"},{source="docs/info.txt",target="content/info/_index.md"},{source="docs/private",target="content/private",files=["keep.md"]}]');
  for (const name of ['guide/_index.md','guide/deep/_index.md','info.txt','notes.md','private/skip.md'])
    write(site,'docs/'+name,'---\ntitle: Fixture\n---');
  const report=inspectLayouts(target,site,undefined,['docs','docs/guide']);
  assert.deepEqual(report.missingTopLevelSectionLayout.sort(),['docs/guide/_index.md','docs/info.txt']);
  assert.equal(report.scannedFiles,4);
  assert.ok(report.review.includes('Confirm the Hugo content mount targets for these pages: docs/notes.md.'));
});

test('render hooks are checked for overrides and excluded from page layout names',t=>{
  const {site,target,write}=makeFixture(t);
  write(target,'module/layouts/_markup/render-image.html','Official');
  write(site,'layouts/_markup/render-image.html','Local');
  write(site,'content/page.md','---\nlayout: render-image\n---');
  assert.deepEqual(inspectLayouts(target,site).unknown.map(item=>item.name),['render-image']);
  assert.deepEqual(inspectPreflight(target,site).attention.find(item=>item.code==='shadowed-module-layouts').files,['layouts/_markup/render-image.html']);
});
