import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {inspectSettings,inspectTools} from '../settings.mjs';

function fixture(t) {
  const dir=path.join(os.tmpdir(),'swaw/banyan/upgrade-inspect-tests');
  fs.mkdirSync(dir,{recursive:true});
  const root=fs.mkdtempSync(path.join(dir,'settings-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const site=path.join(root,'site'),target=path.join(root,'target');
  function write(directory,name,content) {
    const file=path.join(directory,name);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,content);
  }
  fs.mkdirSync(site);
  write(target,'hugo.toml','baseURL="https://example.org/"\ntimeZone="UTC"\n[languages.en]\nlabel="English"\nlocale="en-US"\n');
  write(target,'i18n/en.toml','welcome="Welcome"\ninfo="About"\n');
  return {site,target,write,inspect:()=>inspectSettings(target,site)};
}
test('preserves custom values, compares dictionary by language ID, and excludes disabled languages',t=>{
  const {inspect,site,write}=fixture(t);
  write(site,'hugo.toml','baseurl="https://old.test"\ncustom_setting=true\ndisableLanguages=["en"]\n[languages.en]\nlabel="English"\n[languages.fr]\nlabel="Français"\nlocale="fr-FR"\n[languages.de]\ndisabled=true\n[[languages.de.module.mounts]]\nsource="translations"\ntarget="i18n"\n');
  write(site,'i18n/fr.toml','welcome="Bienvenue"\ncustom="local"\n');
  const {config,languages,dictionaries}=inspect();
  assert.deepEqual(config.missingKeys,['timeZone']);
  assert.deepEqual(config.differentKeys,['baseURL']);
  assert.ok(config.customKeys.includes('custom_setting'));
  assert.deepEqual(languages,['fr']);
  assert.equal(dictionaries[0].file,'i18n/fr.toml');
  assert.deepEqual(dictionaries[0].missingKeys,['info']);
  assert.deepEqual(dictionaries[0].customKeys,['custom']);
  assert.ok(!JSON.stringify(config).includes('old.test'));
});
test('reports absent, alternate and invalid configurations without inventing a language',t=>{
  const {inspect,site,write}=fixture(t);
  assert.equal(inspect().config.status,'missing');
  write(site,'hugo.toml','bad=');
  assert.equal(inspect().config.status,'unreadable');
  write(site,'config/_default/languages.toml','[de]');
  assert.equal(inspect().config.status,'review');
  assert.deepEqual(inspect().languages,[]);
});
test('uses the monolingual default and flags alternate or mounted dictionaries for review',t=>{
  const {inspect,site,write}=fixture(t);
  write(site,'hugo.toml','defaultContentLanguage="it"');
  assert.deepEqual(inspect().languages,['it']);
  assert.equal(inspect().dictionaries[0].status,'missing');
  write(site,'i18n/it.yaml','info: ciao');
  assert.equal(inspect().dictionaries[0].status,'review');
  write(site,'hugo.toml','[[module.mounts]]\nsource="translations"\ntarget="i18n"');
  assert.deepEqual(inspect().dictionaries,[]);
  assert.ok(inspect().review.some(line=>line.includes('mounts')));
});
test('defers imported translations for affected languages only',t=>{
  const {inspect,site,write}=fixture(t);
  write(site,'hugo.toml',[
    '[languages.en]','[languages.fr]','[languages.de]','disabled=true',
    '[[module.imports]]','path="example.org/dictionary"','[[module.imports.mounts]]',
    'source="translations"','target="i18n"','lang="fr"',
    '[[module.imports]]','path="example.org/unused"','disable=true',
    '[[module.imports.mounts]]','source="translations"','target="i18n"',
    '[[languages.de.module.imports]]','path="example.org/german"',
    '[[languages.de.module.imports.mounts]]','source="translations"','target="i18n"'
  ].join('\n'));
  const {dictionaries,review}=inspect();
  assert.deepEqual(dictionaries.map(item=>item.file),['i18n/en.toml']);
  assert.deepEqual(review,['Check fr translations from themes or Module imports: example.org/dictionary.']);
});
test('checks theme and default Module dictionaries before reporting missing translations',t=>{
  const {inspect,site,write}=fixture(t);
  const standard='module.imports=[{path="github.com/SwawHQ/banyan/module"},{path="unused",disable=true},{path="config-only",noMounts=true}]';
  for (const theme of ['"custom"','["custom"]']) {
    write(site,'hugo.toml',[standard,'[languages.en]','[languages.fr]','theme='+theme].join('\n'));
    const {dictionaries,review}=inspect();
    assert.deepEqual(dictionaries.map(item=>[item.file,item.status]),[['i18n/en.toml','missing']]);
    assert.deepEqual(review,['Check fr translations from themes or Module imports: custom.']);
  }
  write(site,'hugo.toml','module.imports=[{path="example.org/translations"}]');
  const {dictionaries,review}=inspect();
  assert.deepEqual(dictionaries,[]);
  assert.deepEqual(review,['Check en translations from themes or Module imports: example.org/translations.']);
});
test('reports present and missing site tool files',t=>{
  const {site,write}=fixture(t);
  write(site,'swban','');
  write(site,'.gitattributes','swban text eol=lf\n');
  const tools=inspectTools(site);
  assert.deepEqual(tools.present,['swban','.gitattributes']);
  assert.ok(tools.missing.includes('swban.cmd'));
  assert.ok(tools.missing.includes('.agents/swban'));
});
