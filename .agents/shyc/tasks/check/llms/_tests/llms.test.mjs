import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const entry = fileURLToPath(new URL('../entry.mjs',import.meta.url));
let work;
before(() => {
  const parent = path.join(os.tmpdir(),'swaw/shycomet/llms-tests');
  fs.mkdirSync(parent,{recursive:true});
  work = fs.mkdtempSync(path.join(parent,'run-'));
});
after(() => { if (work) fs.rmSync(work,{recursive:true,force:true}); });

function write(directory,name,text) {
  const file = path.join(directory,name);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,text);
}

function output(name) {
  const directory = path.join(work,name);
  write(directory,'index.html','<h1>Home</h1>');
  write(directory,'sitemap.xml',sitemapText(['https://example.test/']));
  return directory;
}

function run(directory) {
  const result = spawnSync(process.execPath,[entry,directory],{cwd:work,encoding:'utf8',timeout:15000});
  assert.ifError(result.error);
  return result;
}

function expectFailure(directory,pattern) {
  const result = run(directory);
  assert.equal(result.status,1,result.stdout+result.stderr);
  assert.match(result.stderr,pattern);
}

function llmsText(siteURL,sitemapURL,urls) {
  return '# Fixture\nCanonical site: '+siteURL+'\nSitemap: '+sitemapURL+'\n\n## Pages\n'+urls.map(url=>'- [Guide \\[one\\]](<'+url+'>): A \\[literal\\]\\(description\\).').join('\n');
}
function sitemapText(urls,index=false) {
  const root=index?'sitemapindex':'urlset',entry=index?'sitemap':'url';
  return '<'+root+'>'+urls.map(url=>'<'+entry+'><loc>'+url.replaceAll('&','&amp;')+'</loc></'+entry+'>').join('')+'</'+root+'>';
}

test('LLMS compares sitemap coverage with escaped Markdown and a site subpath',()=>{
  const directory=output('llms subpath'),siteURL='https://example.test/base/';
  const urls=[siteURL,siteURL+'guide(one)/'];
  write(directory,'guide(one)/index.html','<h1>Guide</h1>');
  write(directory,'sitemap.xml',sitemapText(urls));
  write(directory,'llms.txt',llmsText(siteURL,siteURL+'sitemap.xml',urls));
  const result=run(directory);
  assert.equal(result.status,0,result.stdout+result.stderr);
  write(directory,'llms.txt',llmsText(siteURL,siteURL+'sitemap.xml',[...urls,urls[1]]));
  expectFailure(directory,/duplicate link/);
  write(directory,'llms.txt',llmsText(siteURL,siteURL+'sitemap.xml',[urls[0]]));
  expectFailure(directory,/missing a sitemap link.*guide\(one\)/);
  write(directory,'extra/index.html','<h1>Extra</h1>');
  write(directory,'llms.txt',llmsText(siteURL,siteURL+'sitemap.xml',[...urls,siteURL+'extra/']));
  expectFailure(directory,/extra link absent from its sitemap/);
  write(directory,'llms.txt',llmsText(siteURL,siteURL+'sitemap.xml',[...urls,siteURL+'missing/']));
  expectFailure(directory,/missing local file.*missing/);
  write(directory,'llms.txt',llmsText(siteURL,siteURL+'sitemap.xml',[...urls,'https://elsewhere.test/']));
  expectFailure(directory,/outside Canonical site/);
});

test('LLMS permits cross-group page references and rejects repeats within a group',()=>{
  const directory=output('llms groups'),siteURL='https://example.test/';
  const urls=[siteURL,siteURL+'guide/'];
  write(directory,'guide/index.html','<h1>Guide</h1>');
  write(directory,'sitemap.xml',sitemapText(urls));
  const valid=llmsText(siteURL,siteURL+'sitemap.xml',urls);
  const reference='- [Reference](<'+urls[1]+'>)';
  for(const heading of ['## Other','## Pages','## Pages ##']) {
    write(directory,'llms.txt',valid+'\n\n'+heading+'\n'+reference);
    const result=run(directory);
    assert.equal(result.status,0,result.stdout+result.stderr);
  }
  write(directory,'llms.txt',valid+'\n\n### Other\n'+reference);
  expectFailure(directory,/duplicate link in its group/);
  write(directory,'llms.txt',valid+'\n\n## Other\n'+reference+'\n'+reference);
  expectFailure(directory,/duplicate link in its group/);
  write(directory,'llms.txt',valid.replace('\n\n## Pages\n','\n\n')+'\n'+reference);
  expectFailure(directory,/duplicate link in its group/);
});

test('LLMS verifies every sitemap language index without requiring a root LLMS file',()=>{
  const directory=output('llms languages'),siteURL='https://example.test/base/';
  const languages=['en','zh'];
  write(directory,'sitemap.xml',sitemapText(languages.map(language=>siteURL+language+'/sitemap.xml'),true));
  for(const language of languages) {
    const home=siteURL+language+'/';
    write(directory,language+'/index.html','<h1>Language home</h1>');
    write(directory,language+'/sitemap.xml',sitemapText([home]));
    write(directory,language+'/llms.txt',llmsText(siteURL,home+'sitemap.xml',[home]));
  }
  const directoryText=llmsText(siteURL,siteURL+'sitemap.xml',languages.map(language=>siteURL+language+'/llms.txt'));
  write(directory,'llms.txt',directoryText);
  let result=run(directory);
  assert.equal(result.status,0,result.stdout+result.stderr);
  fs.unlinkSync(path.join(directory,'llms.txt'));
  result=run(directory);
  assert.equal(result.status,0,result.stdout+result.stderr);
  write(directory,'llms.txt',directoryText.replace(siteURL+'zh/llms.txt',siteURL+'en/llms.txt'));
  expectFailure(directory,/duplicate link/);
  expectFailure(directory,/missing a sitemap link.*zh\/llms\.txt/);
  write(directory,'llms.txt',directoryText);
  fs.unlinkSync(path.join(directory,'zh/llms.txt'));
  expectFailure(directory,/missing its language llms\.txt.*zh\/sitemap\.xml/);
  write(directory,'zh/llms.txt',llmsText(siteURL,siteURL+'en/sitemap.xml',[siteURL+'en/']));
  expectFailure(directory,/multiple llms\.txt files for one language sitemap/);
  expectFailure(directory,/missing its language llms\.txt.*zh\/sitemap\.xml/);
  write(directory,'zh/llms.txt',llmsText(siteURL,siteURL+'zh/sitemap.xml',[siteURL+'zh/']));
  fs.unlinkSync(path.join(directory,'en/llms.txt'));
  const rootCatalog=llmsText(siteURL,siteURL+'en/sitemap.xml',[siteURL+'en/',siteURL+'zh/llms.txt']);
  write(directory,'llms.txt',rootCatalog);
  result=run(directory);
  assert.equal(result.status,0,result.stdout+result.stderr);
  write(directory,'llms.txt',rootCatalog+'\n- [中文](<'+siteURL+'zh/llms.txt>)');
  expectFailure(directory,/duplicate link.*zh\/llms\.txt/);
  write(directory,'llms.txt',rootCatalog+'\n\n## Other\n- [中文](<'+siteURL+'zh/llms.txt>)');
  expectFailure(directory,/duplicate link to a language index.*zh\/llms\.txt/);
});

test('LLMS rejects invalid metadata, malformed XML and Markdown links',()=>{
  const directory=output('llms invalid'),siteURL='https://example.test/';
  const valid=llmsText(siteURL,siteURL+'sitemap.xml',[siteURL]);
  for(const [text,pattern] of [
    [valid.replace('Canonical site: '+siteURL,'Canonical site: invalid'),/Canonical site is not a valid absolute/],
    [valid.replace('Canonical site: '+siteURL+'\n',''),/missing a Canonical site/],
    [valid.replace('Sitemap: '+siteURL+'sitemap.xml','Sitemap: /sitemap.xml'),/Sitemap is not a valid absolute/],
    [valid.replace('Sitemap: '+siteURL+'sitemap.xml\n',''),/missing a Sitemap line/],
    [valid.replace('<'+siteURL+'>','<http://[invalid>'),/link is not a valid absolute/],
    [valid.replace('>):',':'),/malformed Markdown link/],
    [valid.replace('<'+siteURL+'>','<'+siteURL+'%2e%2e%2fescape/>'),/invalid output reference/]
  ]) {
    write(directory,'llms.txt',text);
    expectFailure(directory,pattern);
  }
  write(directory,'llms.txt',valid);
  write(directory,'sitemap.xml','<urlset><url><loc>'+siteURL+'</loc></url>');
  expectFailure(directory,/Invalid sitemap XML/);
  write(directory,'sitemap.xml','<urlset><url><loc>invalid</loc></url></urlset>');
  expectFailure(directory,/loc is not a valid absolute/);
  write(directory,'sitemap.xml','<urlset><url></url></urlset>');
  expectFailure(directory,/entry without one loc/);
  fs.unlinkSync(path.join(directory,'sitemap.xml'));
  expectFailure(directory,/Missing sitemap file/);
  fs.unlinkSync(path.join(directory,'llms.txt'));
  expectFailure(directory,/Missing llms\.txt/);
});
