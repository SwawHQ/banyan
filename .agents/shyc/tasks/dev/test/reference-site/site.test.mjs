import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {toolExecutable} from '../../../_shared/tools/operations.mjs';
import {referenceSiteEnvironment,fixtureSiteMounts} from '../fixtures/site.mjs';
import {indexSite} from '../../../build/run.mjs';
import {verifyCspOutput} from '../../../check/csp/verify.mjs';
import {inspect as inspectSitemap} from '../../../check/sitemap/inspect.mjs';
import {inspect as inspectBuildVersion} from '../../../check/build-version/inspect.mjs';
import {inspect as inspectLlms} from '../../../check/llms/inspect.mjs';
import {inspect as inspectDelivery} from '../../../check/delivery/inspect.mjs';
import {inspect as inspectScripts} from '../../../check/html/scripts/inspect.mjs';
import {extractStartTags,extractTagAttribute,extractCanonicalHref,decodeHtmlAttribute} from '../../../_shared/html/markup.mjs';
import {extractBlocks,stripRawText} from '../../../_shared/html/blocks.mjs';
import {filesUnder,localReference} from '../../../_shared/output.mjs';
import {parseToml,parseYaml} from '../../../_shared/parsers.mjs';
import {readPages} from '../../../_shared/html/read.mjs';
import {inspectInternalLinks} from '../../../_shared/html/links.mjs';
import {discoverSite} from '../../../check/browser/site/discover.mjs';
import {createStaticSiteServer} from '../../../check/browser/_shared/server.mjs';
import {loadChromium} from '../../../_shared/browser/runtime.mjs';
import {check as checkHome} from '../../../check/browser/home/check.mjs';

const root=fileURLToPath(new URL('../../../../../../',import.meta.url)),origin='https://shycomet.com';
const languages=['en','zh','ar'],prefixes=['','zh/','ar/'],suffixes=['','.zh','.ar'];
const docSections=['docs-start','docs-content','docs-appearance','docs-publish','docs-features','docs-dev','docs-reference'];
let work,output,documentation;
before(async()=>{
  const parent=path.join(os.tmpdir(),'swaw/shycomet/reference-site-tests');
  fs.mkdirSync(parent,{recursive:true});work=fs.mkdtempSync(path.join(parent,'run-'));
  output=path.join(work,'build');
  const result=spawnSync(toolExecutable('hugo'),['--minify','--noBuildLock','--destination',output],
    {cwd:root,env:referenceSiteEnvironment(work),encoding:'utf8',timeout:60000});
  assert.ifError(result.error);assert.equal(result.status,0,result.stdout+result.stderr);
  assert.equal(await indexSite(output),0);
  documentation=[];
  for(const branch of [...docSections,'changelog'])for(const file of await filesUnder(path.join(root,'content/articles',branch))) {
    if(!file.endsWith('.md'))continue;
    const source=path.relative(root,file).replaceAll('\\','/'),section=path.basename(file).startsWith('_index');
    const fields=parseYaml(fs.readFileSync(file,'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/)[1]);
    const index=suffixes.indexOf(path.basename(file).replace(/^_?index/, '').replace(/\.md$/, ''));
    assert.notEqual(index,-1,'Unknown documentation filename: '+source);
    const language=languages[index];
    const route=section?path.posix.dirname(source).slice('content/'.length)+'/':fields.url;
    assert.ok(route,'Documentation articles declare their public URL: '+source);
    documentation.push({source,section,language,fields,href:'/'+prefixes[index]+route});
  }
});
after(()=>{if(work){assert.equal(path.basename(path.dirname(fs.realpathSync(work))),'reference-site-tests');fs.rmSync(work,{recursive:true,force:true});}});

test('functional pages keep their shortcode scripts without article metadata, chapters or BlogPosting',async()=>{
  assert.deepEqual((await inspectScripts(output)).issues,[]);
  for(const prefix of prefixes){
    const html=fs.readFileSync(path.join(output,prefix,'powered-by','index.html'),'utf8');
    const scripts=extractStartTags(html,'script').map(tag=>extractTagAttribute(tag,'src')||'');
    assert.equal(scripts.filter(src=>src.includes('/js/site-status/page.')).length,1,prefix+'powered-by loads its controller once.');
    assert.doesNotMatch(html,/document-meta|document-toc|document-aside-toggle|"@type"\s*:\s*"BlogPosting"/);
  }
});

test('the shortcode reference publishes every example as copyable text',()=>{
  const html=fs.readFileSync(path.join(output,'zh/p/shortcodes/index.html'),'utf8');
  const catalog=parseToml(fs.readFileSync(path.join(root,'module/archetypes/shortcodes.toml'),'utf8'));
  const headings=extractStartTags(html,'h2').map(tag=>extractTagAttribute(tag,'id'));
  const snippets=extractBlocks(html,'pre').map(block=>decodeHtmlAttribute(block.inner.replace(/<[^>]*>/g,'')).trim());
  for(const [name,item] of Object.entries(catalog)){
    assert.ok(headings.includes(name),name);
    assert.ok(snippets.includes(item.examples.join('\n')),name);
  }
});

test('the reference site owns its brand images',()=>{
  for(const relative of ['assets/site/favicon.ico','assets/site/favicon.link.svg','assets/site/apple-touch-icon.png','assets/site/pwa-192.png',
    'assets/site/pwa-256.png','assets/site/pwa-512.png']) {
    assert.ok(fs.existsSync(path.join(root,relative)),'Site identity file: '+relative);
    assert.equal(fs.existsSync(path.join(root,'module',relative)),false,'Identity stays outside the Module: '+relative);
  }
  const home=fs.readFileSync(path.join(output,'index.html'),'utf8');
  const manifest=extractStartTags(home,'link').find(tag=>extractTagAttribute(tag,'rel')==='manifest');
  const manifestHref=extractTagAttribute(manifest||'','href');
  assert.match(manifestHref,/^\/site\/site\.[a-f0-9]{64}\.webmanifest$/);
  assert.ok(fs.existsSync(path.join(output,manifestHref)));
  assert.deepEqual(fs.readFileSync(path.join(output,'favicon.ico')),fs.readFileSync(path.join(root,'assets/site/favicon.ico')));
  assert.equal(fs.existsSync(path.join(output,'favicon.svg')),false);
  assert.equal(fs.existsSync(path.join(root,'static')),false);
  const icon=extractStartTags(home,'link').find(tag=>extractTagAttribute(tag,'rel')==='icon');
  assert.match(extractTagAttribute(icon,'href'),/^\/site\/favicon\.link\.[a-f0-9]{64}\.svg$/);
  for(const file of [path.join(root,'assets/site/favicon.link.svg'),path.join(output,extractTagAttribute(icon,'href'))]) {
    const svg=extractStartTags(fs.readFileSync(file,'utf8'),'svg')[0];
    assert.ok(svg,file);
    for(const dimension of ['width','height'])assert.equal(extractTagAttribute(svg,dimension),'32',file+' '+dimension);
    assert.equal(extractTagAttribute(svg,'viewBox'),'0 0 9 9',file+' artwork coordinates');
  }
});

test('GitHub pages link only to the organization and its avatar',()=>{
  for(const prefix of prefixes) {
    const html=fs.readFileSync(path.join(output,prefix,'github/index.html'),'utf8');
    const main=extractBlocks(html,'main')[0].inner;
    const links=extractStartTags(main,'a');
    assert.equal(links.length,2);
    assert.ok(links.every(tag=>extractTagAttribute(tag,'href')==='https://github.com/SwawHQ'));
    const images=extractStartTags(main,'img');assert.equal(images.length,1);
    const src=extractTagAttribute(images[0],'src');
    assert.match(src,/\/site\/avatar\.github\.[a-f0-9]{64}\.svg$/);
    assert.equal(extractTagAttribute(images[0],'width'),'64');
    assert.equal(extractTagAttribute(images[0],'height'),'64');
    assert.ok(fs.existsSync(path.join(output,src)));
  }
});

test('the reference site owns its delivery data and interface translations',()=>{
  assert.deepEqual(Object.keys(parseToml(fs.readFileSync(path.join(root,'hugo.toml'),'utf8')).languages),languages);
  assert.deepEqual(fs.readdirSync(path.join(root,'i18n')).sort(),languages.map(language=>language+'.toml').sort());
  for(const relative of ['assets/deploy/settings.toml','assets/deploy/redirects.toml',...languages.map(language=>'i18n/'+language+'.toml')]) {
    assert.ok(fs.existsSync(path.join(root,relative)),'Site-owned file: '+relative);
    assert.equal(fs.existsSync(path.join(root,'module',relative)),false,'Configuration stays outside the Module: '+relative);
  }
  assert.equal(fs.existsSync(path.join(root,'data')),false);
  assert.equal(fs.existsSync(path.join(output,'deploy')),false,'Deployment inputs stay unpublished');
  assert.equal(fs.existsSync(path.join(output,'i18n')),false,'Interface dictionaries are not published as assets');
  assert.deepEqual(fs.readdirSync(path.join(output,'site')).filter(file=>/\.(?:toml|ya?ml)$/.test(file)),[],
    'Configuration sources stay unpublished, including fingerprinted copies');
  const english=parseToml(fs.readFileSync(path.join(root,'i18n/en.toml'),'utf8'));
  for(const language of languages) {
    const dictionary=parseToml(fs.readFileSync(path.join(root,'i18n',language+'.toml'),'utf8'));
    assert.deepEqual(Object.keys(dictionary),Object.keys(english),language+' must match the keys and order in i18n/en.toml');
    assert.ok(Object.keys(dictionary).every(key=>!/^((list|products)_sort_.+_(asc|desc)|products_col_name)$/.test(key)),
      'Sort fields share the two action templates and one name label.');
    for(const [key,value] of Object.entries(dictionary)) {
      assert.ok(value?.trim(),language+': '+key+' has display text');
      if(language==='ar')assert.match(value,/[\u0600-\u06ff]/,key+' has Arabic display text');
    }
    const html=fs.readFileSync(path.join(output,prefixes[languages.indexOf(language)],'p/shycomet/index.html'),'utf8');
    const body=extractStartTags(html,'body')[0],copy=JSON.parse(extractTagAttribute(body,'data-collection-sort-copy'));
    assert.deepEqual(Object.keys(copy.actions).sort(),['asc','desc'],'Sort actions use two translated templates.');
    for(const order of ['asc','desc']) {
      assert.equal(copy.actions[order],dictionary['list_sort_'+order]);
      assert.ok(copy.actions[order].includes('{field}'),'Sort templates must retain their field placeholder.');
    }
    for(const route of ['articles','articles/product-info','articles-all','products/themes','products-all']) {
      const page=fs.readFileSync(path.join(output,prefixes[languages.indexOf(language)],route,'index.html'),'utf8');
      const shared=JSON.parse(extractTagAttribute(extractStartTags(page,'body')[0],'data-collection-sort-copy'));
      assert.deepEqual(shared,copy,'Main and breadcrumb columns share one translated copy, including root collections.');
      const controls=extractStartTags(page,'a').filter(tag=>extractTagAttribute(tag,'data-sort-control')==='true');
      assert.equal(controls.length,3);
      for(const tag of controls) {
        const field=extractTagAttribute(tag,'data-sort-field'),initial=extractTagAttribute(tag,'data-sort-default-order');
        const order=extractTagAttribute(tag,'data-sort-active')==='true'?(initial==='asc'?'desc':'asc'):initial;
        const expected=shared.actions[order].replaceAll('{field}',()=>shared.fields[field]);
        assert.equal(extractTagAttribute(tag,'title'),expected,'SSR keeps the current translated action tooltip.');
        assert.equal(extractTagAttribute(tag,'aria-label'),expected,'SSR keeps the current translated accessible action.');
        assert.equal(extractTagAttribute(tag,'data-sort-title-asc'),'');
        assert.equal(extractTagAttribute(tag,'data-sort-title-desc'),'');
      }
    }
  }
});

test('the reference site owns its columns and links to its local documentation',async()=>{
  assert.equal(fs.existsSync(path.join(root,'module/content')),false,'All site content stays outside the Module');
  for(const name of ['my','rss','powered-by'])for(const suffix of suffixes)
    assert.ok(fs.existsSync(path.join(root,'content',name,'index'+suffix+'.md')),'Reference page: '+name+suffix);
  for(const name of ['appearance','language'])for(const suffix of suffixes) {
    assert.ok(fs.existsSync(path.join(root,'content',name,'_index'+suffix+'.md')),'Reference section: '+name+suffix);
    assert.equal(fs.existsSync(path.join(root,'content',name,'index'+suffix+'.md')),false,'Settings have one section source.');
  }
  assert.equal(fs.existsSync(path.join(root,'content/_res/debug/index.md')),false,'Diagnostics belong to Powered by.');
  for(const name of ['offline','powered-by.debug'])assert.equal(fs.existsSync(path.join(root,'content',name)),false,'Resource sources use the shared branch.');
  assert.equal(fs.existsSync(path.join(root,'content/discover/docs')),false);
  assert.equal(fs.existsSync(path.join(root,'content/changelog')),false);
  for(const prefix of prefixes) {
    const home=fs.readFileSync(path.join(output,prefix,'index.html'),'utf8');
    const rootLinks=extractStartTags(home,'a').filter(tag=>extractTagAttribute(tag,'data-root-href'));
    const roots=rootLinks.map(tag=>extractTagAttribute(tag,'data-root-href'));
    for(const name of ['articles','articles-all','products','products-all','about']) {
      const pathname='/'+prefix+name+'/';
      const html=fs.readFileSync(path.join(output,pathname,'index.html'),'utf8');
      assert.equal(extractCanonicalHref(html),origin+pathname);
      assert.ok(roots.includes(pathname),'Direct child pages appear without an opt-in field: '+pathname);
    }
    assert.ok(!roots.includes('/'+prefix));
    assert.ok(roots.includes('/'+prefix+'home/'));
    assert.ok(rootLinks.every(tag=>!extractTagAttribute(tag,'aria-current')));
    assert.doesNotMatch(stripRawText(home),/class=["']?reading-group|data-art=/);
    assert.ok(extractStartTags(home,'script').every(tag=>!extractTagAttribute(tag,'src').includes('/js/art-wind.')));
    const landing=fs.readFileSync(path.join(output,prefix,'home/index.html'),'utf8');
    const selected=extractStartTags(landing,'a').filter(tag=>extractTagAttribute(tag,'aria-current')==='page' && extractTagAttribute(tag,'data-root-href'));
    assert.deepEqual(selected.map(tag=>extractTagAttribute(tag,'data-root-href')),['/'+prefix+'home/']);
    assert.ok(!roots.includes('/'+prefix+'my/'));
    assert.equal(fs.existsSync(path.join(output,prefix,'my/index.html')),false);
    for(const pathname of roots)assert.ok(!pathname.includes('/_res/'),'Resource pages stay out of root navigation.');
    assert.equal(fs.existsSync(path.join(output,prefix,'_res/index.html')),false,'The resource branch has no landing page.');
    assert.equal(fs.existsSync(path.join(output,prefix,'offline/index.html')),false,'The old offline URL has no output.');
    assert.equal(fs.existsSync(path.join(output,prefix,'powered-by.debug/index.html')),false,'The old diagnostic URL has no output.');
    assert.equal(fs.existsSync(path.join(output,prefix,'_res/powered-by.debug/index.html')),false,'The renamed diagnostic URL has no output.');
    assert.equal(fs.existsSync(path.join(output,prefix,'_res/debug/index.html')),false,'Diagnostics have no standalone output.');
    for(const file of [path.join(output,prefix||'en/','sitemap.xml'),path.join(output,prefix,'llms.txt')])
      assert.ok(!fs.readFileSync(file,'utf8').includes('/_res/'),'Resource pages stay out of discovery outputs.');
    assert.equal(roots.includes('/'+prefix+'github/'),true,'GitHub is available in every enabled language.');
    for(const name of ['notes','notes-all','discover','all','catalog','catalog-all','changelog'])
      assert.equal(fs.existsSync(path.join(output,prefix,name)),false,'No retired or unconfigured column is published: '+name);
    const docs='/'+prefix+'articles/docs-start/';
    assert.ok(extractStartTags(landing,'a').some(tag=>tag.includes('data-home-art-wind-signal') && extractTagAttribute(tag,'href')===docs),'Localized homepage documentation link: '+docs);
    assert.match(landing,/data-art=(?:"wind"|wind)/);
    assert.doesNotMatch(home,/data-wall-width=/);
    assert.ok(fs.existsSync(path.join(output,docs,'index.html')));
  }
  assert.deepEqual((await inspectSitemap(output)).issues,[]);
  assert.deepEqual((await inspectLlms(output)).issues,[]);
  assert.deepEqual((await inspectDelivery(output)).issues,[]);
  verifyCspOutput(output);
});

test('documentation and release notes publish article dates, sources and feeds',()=>{
  assert.ok(documentation.some(page=>page.href==='/zh/p/getting-started/'));
  assert.ok(documentation.some(page=>page.href==='/p/v0.3.0/'));
  assert.ok(documentation.some(page=>page.href==='/zh/p/v0.3.0/'));
  assert.deepEqual([...new Set(documentation.map(page=>page.language))].sort(),[...languages].sort());
  for(const page of documentation) {
    const html=fs.readFileSync(path.join(output,page.href,'index.html'),'utf8');
    assert.equal(extractCanonicalHref(html),origin+page.href,page.source);
    assert.equal(extractTagAttribute(extractStartTags(html,'html')[0],'lang'),page.language,page.source);
    if(page.section) {
      const feed=fs.readFileSync(path.join(output,page.href,'index.xml'),'utf8');
      const sourceDirectory=path.posix.dirname(page.source)+'/';
      const expected=documentation.filter(article=>!article.section&&article.language===page.language
        &&article.source.startsWith(sourceDirectory)).map(article=>origin+article.href).sort();
      assert.deepEqual([...feed.matchAll(/<guid>([^<]+)<\/guid>/g)].map(match=>match[1]).sort(),expected,page.source+' publishes its article feed.');
      continue;
    }
    assert.ok(page.fields.date&&page.fields.lastmod,page.source+' declares publication and update dates.');
    const dates=extractStartTags(html,'time').map(tag=>extractTagAttribute(tag,'datetime'));
    assert.equal(dates.length,2,page.source+' displays both article dates.');
    assert.deepEqual(dates.map(value=>value.slice(0,10)),[page.fields.lastmod,page.fields.date].map(value=>String(value).slice(0,10)),page.source);
    const hasHeadings=extractStartTags(extractBlocks(html,'main')[0].inner).some(tag=>/^<h[23]\b/.test(tag));
    assert.equal(extractStartTags(html,'a').some(tag=>extractTagAttribute(tag,'class').split(/\s+/).includes('document-toc')),hasHeadings,page.source+' shows chapters for its headings.');
    assert.match(html,/"@type"\s*:\s*"BlogPosting"/,page.source);
    assert.equal(html.match(/"dateModified"\s*:\s*"([^"]+)"/)?.[1],dates[0],page.source);
    assert.equal(html.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1],dates[1],page.source);
    const sitemap=fs.readFileSync(path.join(output,page.language,'sitemap.xml'),'utf8');
    const entry=sitemap.match(/<url>[\s\S]*?<\/url>/g).find(value=>value.includes('<loc>'+origin+page.href+'</loc>'));
    assert.equal(Date.parse(entry?.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1]),Date.parse(dates[0]),page.source+' publishes its update date in the sitemap.');
    const resources=extractBlocks(html,'div',tag=>extractTagAttribute(tag,'class').split(/\s+/).includes('document-meta__row--resources'));
    assert.ok(resources.length>=1,page.source+' has article source information.');
    const links=resources.flatMap(row=>extractStartTags(row.html,'a')).map(tag=>extractTagAttribute(tag,'href'));
    assert.ok(links.includes('https://github.com/SwawHQ/shycomet/blob/main/'+page.source),page.source+' links to its actual ShyComet source.');
  }
  for(const prefix of prefixes) {
    const language=prefix?prefix.slice(0,-1):'en';
    const feed=fs.readFileSync(path.join(output,prefix,'index.xml'),'utf8');
    const expected=['/'+prefix+'p/shycomet/',...documentation.filter(page=>
      !page.section&&page.language===language).map(page=>page.href)];
    assert.deepEqual([...feed.matchAll(/<guid>([^<]+)<\/guid>/g)].map(match=>match[1]).sort(),
      expected.map(href=>origin+href).sort(),'Root RSS includes documentation and release notes.');
    for(const item of feed.matchAll(/<item>([\s\S]*?)<\/item>/g))
      assert.ok(Number.isFinite(Date.parse(item[1].match(/<pubDate>([^<]+)<\/pubDate>/)?.[1])),'Every RSS article has a valid publication date.');
    assert.equal(fs.existsSync(path.join(output,prefix,'articles/changelog/index.xml')),['en','zh'].includes(language),'Release notes publish a feed in each available language.');
    assert.ok(fs.existsSync(path.join(output,prefix,'articles/docs-start/index.html')),'Getting-started section: '+language);
    assert.ok(documentation.some(page=>page.href==='/'+prefix+'p/getting-started/'),'Getting-started article: '+language);
  }
});

test('published internal links and anchors resolve without retired Swaw documentation URLs',async()=>{
  const {pages}=await readPages(output),files=(await filesUnder(output)).map(file=>path.relative(output,file).replaceAll('\\','/'));
  assert.deepEqual(inspectInternalLinks(pages,{siteURL:origin+'/',files}),[]);
  for(const page of pages)for(const tag of extractStartTags(stripRawText(page.text),'a'))
    assert.doesNotMatch(extractTagAttribute(tag,'href'),/^https:\/\/swaw\.com\/(?:zh\/)?d\/shycomet\/(?:docs|changelog)\//,page.relativePath);
});

test('content links resolve pages and attachments across deployment and language prefixes',async()=>{
  const content=path.join(work,'link-content'),assets=path.join(work,'link-assets'),config=path.join(work,'links.toml');
  fs.mkdirSync(path.join(content,'link-probe'),{recursive:true});fs.mkdirSync(assets,{recursive:true});
  fs.writeFileSync(path.join(content,'link-target.md'),'---\ntitle: Link target\nurl: p/link-target/\nlayout: page-article-norss\n---\nTarget.');
  fs.writeFileSync(path.join(content,'link-probe/manual.pdf'),'Bundle attachment.');
  fs.writeFileSync(path.join(content,'link-probe/100%.pdf'),'Percent attachment.');
  fs.writeFileSync(path.join(assets,'link-global.txt'),'Global attachment.');
  fs.writeFileSync(path.join(assets,'global100%.txt'),'Global percent attachment.');
  for(const [index,basePath] of ['','base/','a%20b/','a%25b/'].entries())for(const inSubdir of [false,true]) {
    const siteURL='https://example.test/'+basePath,baseHref='/'+basePath,defaultPrefix=inSubdir?'en/':'';
    const pageHref=baseHref+defaultPrefix+'p/link-probe/',build=path.join(work,'links-build-'+index+'-'+inSubdir);
    const cases=[
      ['root','/zh/p/getting-started/?a=1&b=2#预览首页',baseHref+'zh/p/getting-started/?a=1&b=2#预览首页'],
      ['prefixed',baseHref+'zh/p/getting-started/'],['home','/',baseHref+defaultPrefix],
      ['encoded','/zh/p/a%20b/',baseHref+'zh/p/a%20b/'],['unsafe','javascript:alert(1)','#ZgotmplZ'],
      ['encoded-delimiters','/zh/p/a%23b%3Fc/?a=1#local',baseHref+'zh/p/a%23b%3Fc/?a=1#local'],
      ['https','https://example.org/guide/?a=1&b=2#local'],['network','//example.org/link-target/'],
      ['percent-https','https://example.org/100%.pdf','https://example.org/100%25.pdf'],
      ['mail','mailto:user@example.org'],['anchor','#local',pageHref+'#local'],['query','?a=1&b=2'],
      ['relative','../getting-started/#预览首页'],['page','../link-target.md?a=1&b=2#target',baseHref+defaultPrefix+'p/link-target/?a=1&b=2#target'],
      ['empty-query','../link-target.md?',baseHref+defaultPrefix+'p/link-target/?'],['empty-anchor','../link-target.md#',baseHref+defaultPrefix+'p/link-target/#'],
      ['encoded-anchor','#a%3Db',pageHref+'#a%3Db'],['state','#from=products%26tools&anchor=a%3Db',pageHref+'#from=products%26tools&anchor=a%3Db'],
      ['percent-anchor','#100%',pageHref+'#100%25'],['percent-query','?value=100%','?value=100%25'],
      ['percent-page','../link-target.md#100%',baseHref+defaultPrefix+'p/link-target/#100%25'],
      ['page-state','../link-target.md#from=products%26tools&anchor=a%3Db',baseHref+defaultPrefix+'p/link-target/#from=products%26tools&anchor=a%3Db'],
      ['bundle','manual.pdf',pageHref+'manual.pdf'],['global','link-global.txt',baseHref+'link-global.txt']
    ];
    const attachments=[
      ['percent-bundle','100%.pdf','Percent attachment.'],
      ['encoded-percent-bundle','100%25.pdf','Percent attachment.'],
      ['percent-alias','percent-download','Percent attachment.'],
      ['percent-global','global100%.txt','Global percent attachment.']
    ];
    fs.writeFileSync(path.join(content,'link-probe/index.md'),
      '---\ntitle: Link probe\nurl: p/link-probe/\nlayout: page-article-norss\n'+
      'build: {publishResources: false}\nresources:\n  - src: "100%.pdf"\n    name: percent-download\n---\n\n## Local\n\n'+
      [...cases,...attachments].map(([name,href])=>'[**MD '+name+'**]('+href+' "A & B")\n\n'+
        '{{< new-tab href='+JSON.stringify(href)+' >}}Tab '+name+'{{< /new-tab >}}').join('\n\n')+
      '\n\n[MD empty]()\n\nBefore[Word](../link-target.md)After.');
    fs.writeFileSync(config,'defaultContentLanguageInSubdir = '+inSubdir+'\n[[module.mounts]]\nsource = '+JSON.stringify(assets.replaceAll('\\','/'))+
      '\ntarget = "assets"\n'+fixtureSiteMounts+'\n[[module.mounts]]\nsource = '+JSON.stringify(content.replaceAll('\\','/'))+
      '\ntarget = "content"\n[[module.mounts]]\nsource = "content"\ntarget = "content"\n');
    const result=spawnSync(toolExecutable('hugo'),['--minify','--noBuildLock','--config','hugo.toml,'+config,
      '--baseURL',siteURL,'--destination',build],{cwd:root,env:referenceSiteEnvironment(work),encoding:'utf8',timeout:60000});
    assert.ifError(result.error);assert.equal(result.status,0,result.stdout+result.stderr);
    assert.equal(await indexSite(build),0);
    const {pages}=await readPages(build),files=(await filesUnder(build)).map(file=>path.relative(build,file).replaceAll('\\','/'));
    const discovered=await discoverSite(build);
    assert.equal(discovered.home,baseHref+defaultPrefix);
    if(index===1&&inSubdir) {
      const server=await createStaticSiteServer(build);let browser;
      try {
        await server.start();const chromium=loadChromium();browser=await chromium.launch({headless:true,executablePath:chromium.executablePath()});
        const page=await browser.newPage({serviceWorkers:'block'});
        await checkHome({page,baseUrl:server.getBaseUrl(),options:{page:discovered.home}});
        assert.equal(new URL(page.url()).pathname,baseHref+defaultPrefix);
      } finally {await browser?.close();await server.stop();}
    }
    const manifestFile=files.find(file=>/^site\/site\.[a-f0-9]+\.webmanifest$/.test(file));
    const manifest=JSON.parse(fs.readFileSync(path.join(build,manifestFile),'utf8'));
    for(const field of ['id','start_url','scope'])assert.equal(new URL(manifest[field],siteURL).pathname,baseHref,field+' follows the deployment path');
    if(!basePath)assert.deepEqual((await inspectDelivery(build)).issues,[]);
    const targets=new Set([...prefixes.flatMap(prefix=>[(prefix||defaultPrefix)+'index.html',(prefix||defaultPrefix)+'powered-by/index.html']),
      ...documentation.map(page=>(page.language==='en'?defaultPrefix:'')+page.href.slice(1)+'index.html')]);
    assert.deepEqual(inspectInternalLinks(pages.filter(page=>targets.has(page.relativePath)),{siteURL,files}),[]);
    for(const page of pages.filter(page=>targets.has(page.relativePath))) {
      const navigation=JSON.parse(extractTagAttribute(extractStartTags(page.text,'html')[0],'data-navigation'));
      for(const href of [navigation.home,navigation.resources].filter(Boolean))
        assert.ok(new URL(href,siteURL).pathname.startsWith(new URL(siteURL).pathname),'Navigation data must retain the encoded deployment prefix: '+href);
      for(const tag of extractStartTags(page.text,'a').filter(tag=>extractTagAttribute(tag,'data-root-href')))
        assert.equal(new URL(extractTagAttribute(tag,'data-root-href'),siteURL).pathname,
          new URL(extractTagAttribute(tag,'href'),siteURL).pathname,'Root selection data must match its native link.');
    }
    assert.equal(fs.readFileSync(path.join(build,defaultPrefix,'p/link-probe/manual.pdf'),'utf8'),'Bundle attachment.');
    assert.equal(fs.readFileSync(path.join(build,defaultPrefix,'p/link-probe/100%.pdf'),'utf8'),'Percent attachment.');
    assert.equal(fs.readFileSync(path.join(build,'link-global.txt'),'utf8'),'Global attachment.');
    const probe=fs.readFileSync(path.join(build,defaultPrefix,'p/link-probe/index.html'),'utf8');
    assert.match(probe,/Before<a\b[^>]*>Word<\/a>After\./,'Inline links must not insert whitespace into the text.');
    const links=new Map(extractBlocks(probe,'a').map(block=>[block.inner.replace(/<[^>]*>/g,'').trim(),block]));
    assert.ok(links.has('MD empty'),'An empty href retains its visible link text.');
    assert.equal(extractTagAttribute(links.get('MD empty').open,'href'),'');
    for(const [name,href,expected=href] of cases) {
      const markdown=links.get('MD '+name),tab=links.get('Tab '+name);
      for(const [link,value] of [[markdown,expected],[tab,href.startsWith('#')?expected.slice(pageHref.length):expected]])
        assert.equal(decodeURI(extractTagAttribute(link.open,'href')),decodeURI(value),name);
      assert.equal(extractTagAttribute(markdown.open,'title'),'A & B');
      assert.ok(markdown.inner.includes('<strong>'),'Markdown link emphasis is retained.');
      assert.equal(extractTagAttribute(tab.open,'target'),'_blank');
      assert.equal(extractTagAttribute(tab.open,'rel'),'noopener noreferrer');
    }
    for(const [name,,text] of attachments)for(const kind of ['MD','Tab']) {
      const href=extractTagAttribute(links.get(kind+' '+name).open,'href');
      assert.equal(fs.readFileSync(path.join(build,localReference(href,{siteURL})),'utf8'),text,
        kind+' '+name+' links to its published attachment.');
    }
  }
});

test('Arabic pages use RTL and demonstrate mixed text without losing translations',async()=>{
  const contentFiles=await filesUnder(path.join(root,'content'));
  const english=contentFiles.filter(file=>{
    const source=path.relative(root,file).replaceAll('\\','/');
    return /(?:^|[\\/])(?:_index|index)\.md$/.test(file)
      &&!/^content\/articles\/(?:docs-[^/]+|changelog)\//.test(source);
  });
  for(const file of english)assert.ok(fs.existsSync(file.replace(/\.md$/,'.ar.md')),'Arabic counterpart: '+file);
  for(const [index,prefix] of prefixes.entries())for(const route of ['', 'language/', 'appearance/', 'articles-all/', 'p/shycomet/', '404.html']) {
    const html=fs.readFileSync(path.join(output,prefix,route.endsWith('.html')?route:route+'index.html'),'utf8');
    const tag=extractStartTags(html,'html')[0];
    assert.equal(extractTagAttribute(tag,'lang'),languages[index]);
    assert.equal(extractTagAttribute(tag,'dir'),prefix==='ar/'?'rtl':'ltr');
    if(prefix==='ar/') {
      const main=extractBlocks(html,route?'main':'nav')[0].inner;
      assert.match(main,/[\u0600-\u06ff]/,route+' contains Arabic text');
      assert.match(extractBlocks(html,'a',tag=>extractTagAttribute(tag,'class')==='skip-link')[0].inner,/[\u0600-\u06ff]/);
    }
  }
  const article=fs.readFileSync(path.join(output,'ar/p/shycomet/index.html'),'utf8');
  const main=extractBlocks(article,'main')[0].inner;
  for(const tag of ['ul','ol'])assert.ok(extractBlocks(main,tag).length,'Arabic product information includes '+tag);
  for(const value of ['ShyComet','Hugo','Pagefind','Windows x64','macOS x64/ARM64'])assert.ok(main.includes(value),'Mixed text retains '+value);
  assert.ok(extractStartTags(article,'link').some(tag=>extractTagAttribute(tag,'hreflang')==='en'));
  const home=fs.readFileSync(path.join(output,'ar/home/index.html'),'utf8');
  assert.match(home,/data-art=(?:"wind"|wind)/);
  assert.doesNotMatch(home,/data-wall-width=/);
});

test('settings sections use choice controls without article collection capabilities',()=>{
  for(const prefix of prefixes)for(const name of ['language','appearance']) {
    const pathname='/'+prefix+name+'/',html=fs.readFileSync(path.join(output,prefix,name,'index.html'),'utf8');
    const main=extractBlocks(html,'main')[0].inner,body=extractStartTags(html,'html')[0];
    assert.equal(extractCanonicalHref(html),origin+pathname);
    assert.equal(fs.existsSync(path.join(output,prefix,name,'index.xml')),false,'Settings publish HTML without RSS.');
    assert.ok(extractStartTags(main,'div').some(tag=>extractTagAttribute(tag,'data-list-view')==='choice'));
    assert.doesNotMatch(main,/\bdata-sortable\b/,'Choices keep their declared order.');
    assert.doesNotMatch(html,/\/js\/browse\/collection-sort\./,'Choices do not load article sorting.');
    assert.equal(extractTagAttribute(body,'data-collection-path'),'');
    assert.deepEqual(JSON.parse(extractTagAttribute(body,'data-navigation')).columns,{});
    const schemas=extractBlocks(html,'script',tag=>extractTagAttribute(tag,'type')==='application/ld+json').map(block=>JSON.parse(block.inner));
    assert.ok(schemas.every(schema=>!['ItemList','BlogPosting'].includes(schema['@type'])),'Choices do not publish article collection schema.');
    const links=extractStartTags(main,'a'),back=links.filter(tag=>extractTagAttribute(tag,'data-page-action')==='back');
    assert.equal(back.length,0);
    if(name==='language') {
      const choices=links.filter(tag=>extractTagAttribute(tag,'data-language-choice'));
      assert.deepEqual(choices.map(tag=>extractTagAttribute(tag,'data-language-choice')),languages);
      assert.deepEqual(choices.map(tag=>extractTagAttribute(tag,'href')),prefixes.map(prefix=>'/'+prefix));
      assert.deepEqual(choices.filter(tag=>extractTagAttribute(tag,'aria-current')==='page').map(tag=>extractTagAttribute(tag,'data-language-choice')),[prefix?prefix.slice(0,-1):'en']);
    } else {
      const choices=extractStartTags(main,'button').filter(tag=>extractTagAttribute(tag,'data-theme-choice'));
      assert.deepEqual(choices.map(tag=>extractTagAttribute(tag,'data-theme-choice')),['auto','light','dark']);
      assert.ok(choices.every(tag=>extractTagAttribute(tag,'type')==='button'&&extractTagAttribute(tag,'aria-pressed')==='false'));
      assert.ok(links.every(tag=>!extractTagAttribute(tag,'data-theme-choice')),'Theme actions use buttons.');
    }
  }
});

test('the translated ShyComet overview supplies products while article lists also include documentation',async()=>{
  const files=await filesUnder(path.join(root,'content'));
  const maps=files.filter(file=>path.basename(file)==='_map.toml');
  assert.deepEqual(maps.map(file=>path.relative(root,file).replaceAll('\\','/')),['content/products/themes/_map.toml']);
  assert.equal(fs.readFileSync(maps[0],'utf8').trim(),'refs = ["/articles/product-info/shycomet"]');
  const articleFiles=files.filter(file=>file.startsWith(path.join(root,'content/articles')+path.sep)
    &&/\.md$/.test(file)&&!/^_index(?:\.|$)/.test(path.basename(file)));
  assert.deepEqual(articleFiles.map(file=>path.relative(root,file).replaceAll('\\','/')).sort(),
    [...suffixes.map(suffix=>'content/articles/product-info/shycomet/index'+suffix+'.md'),
      ...documentation.filter(page=>!page.section).map(page=>page.source)].sort());
  for(const prefix of prefixes) {
    const href='/'+prefix+'p/shycomet/';
    const language=prefix?prefix.slice(0,-1):'en';
    const articles=documentation.filter(page=>!page.section&&page.language===language);
    const archive='articles-all/through-2026-11-20';
    const recent=['/'+prefix+archive+'/'],archived=[href];
    for(const page of articles){
      const updated=new Date(page.fields.lastmod??page.fields.date);
      assert.ok(Number.isFinite(updated.getTime()),page.source+' needs a valid article date.');
      if(updated < Date.UTC(2026,10,21)) archived.push(page.href);
      else recent.push(page.href);
    }
    for(const [directory,variant,expected] of [
      ['articles/product-info','section',[href]],['articles-all','section',recent],[archive,'section',archived],
      ['products/themes','products',[href]],['products-all','products',[href]]
    ]) {
      const html=fs.readFileSync(path.join(output,prefix,directory,'index.html'),'utf8');
      const main=extractBlocks(html,'main')[0].inner;
      const entries=extractStartTags(main,'a').filter(tag=>/\bdata-list-entry(?:\s|=|>)/.test(tag));
      assert.deepEqual(entries.map(tag=>extractTagAttribute(tag,'href').split('#')[0]).sort(),expected.sort(),directory+' keeps its own membership.');
      assert.match(main,new RegExp('data-sort-variant=["\']?'+variant+'\\b'));
    }
    const article=fs.readFileSync(path.join(output,prefix,'p/shycomet/index.html'),'utf8');
    assert.equal(extractBlocks(article,'h1')[0].inner.trim(),'ShyComet');
    assert.equal(extractCanonicalHref(article),origin+href);
    assert.ok(article.includes('/'+prefix+'products/themes/'),'Article metadata exposes its reference directory');
    const llms=fs.readFileSync(path.join(output,prefix,'llms.txt'),'utf8');
    const entry='](<'+origin+href+'>)';
    assert.equal(llms.split(entry).length-1,2,'LLMS retains the article and product groups.');
    for(const directory of ['articles/product-info','products/themes']) {
      const group=llms.split(/^## /m).find(text=>text.includes('](<'+origin+'/'+prefix+directory+'/>)'));
      assert.equal(group?.split(entry).length-1,1,directory+' lists the article once.');
    }
    for(const directory of ['articles','articles-all','products','products-all']) {
      const feed=fs.readFileSync(path.join(output,prefix,directory,'index.xml'),'utf8');
      const expected=[href,...(directory.startsWith('articles')?articles.map(page=>page.href):[])];
      assert.deepEqual([...feed.matchAll(/<guid>([^<]+)<\/guid>/g)].map(match=>match[1]).sort(),
        expected.map(href=>origin+href).sort(),directory+' RSS keeps its article membership.');
    }
    assert.equal(fs.existsSync(path.join(output,prefix,'p/example-note')),false);
    assert.equal(fs.existsSync(path.join(output,prefix,'products/themes/_map.toml')),false);
  }
});

test('production discovery uses the official origin in sitemap, RSS and robots',()=>{
  for(const file of ['sitemap.xml','en/sitemap.xml','zh/sitemap.xml','ar/sitemap.xml','index.xml','zh/index.xml','ar/index.xml','robots.txt','llms.txt']) {
    const text=fs.readFileSync(path.join(output,file),'utf8');
    assert.ok(text.includes(origin),file+' must use the official origin');
    assert.doesNotMatch(text,/https?:\/\/localhost:1313/,file+' must not publish preview URLs');
  }
  for(const prefix of prefixes) {
    const feed=fs.readFileSync(path.join(output,prefix,'index.xml'),'utf8');
    const sitemap=fs.readFileSync(path.join(output,prefix||'en/','sitemap.xml'),'utf8');
    const llms=fs.readFileSync(path.join(output,prefix,'llms.txt'),'utf8');
    const home=fs.readFileSync(path.join(output,prefix,'index.html'),'utf8');
    for(const name of ['about','rss']) {
      const href='/'+prefix+name+'/',url=origin+href;
      assert.ok(fs.existsSync(path.join(output,prefix,name,'index.html')),'Information pages keep their HTML.');
      assert.ok(!feed.includes('<guid>'+url+'</guid>'),'Information pages stay out of RSS.');
      assert.ok(sitemap.includes(url)&&llms.includes(url),'Plain articles retain discovery.');
      assert.ok(extractStartTags(home,'a').some(tag=>extractTagAttribute(tag,'data-root-href')===href),'Plain articles retain root navigation.');
    }
  }
});

test('Powered by contains translated diagnostics and same-language test links',()=>{
  assert.equal(fs.existsSync(path.join(output,'prefetchdebug')),false);
  for(const prefix of prefixes) {
    const html=fs.readFileSync(path.join(output,prefix,'powered-by/index.html'),'utf8');
    const language=prefix?prefix.slice(0,-1):'en';
    assert.equal(extractCanonicalHref(html),origin+'/'+prefix+'powered-by/');
    assert.equal(extractTagAttribute(extractStartTags(html,'html')[0],'lang'),language);
    assert.match(extractStartTags(html,'body')[0],/\bdata-prefetch-debug(?:\s|=|>)/);
    const main=extractBlocks(html,'main')[0].html;
    assert.equal(extractBlocks(main,'article').length,1,'Diagnostics use the page article.');
    assert.ok(extractStartTags(main,'article').every(tag=>!extractTagAttribute(tag,'lang')||extractTagAttribute(tag,'lang')===language));
    assert.equal(extractStartTags(html,'form').filter(tag=>extractTagAttribute(tag,'id')==='prefetch-debug-controls').length,1);
    const disclosure=extractBlocks(main,'details').filter(block=>extractStartTags(block.html,'form').some(tag=>extractTagAttribute(tag,'id')==='prefetch-debug-controls'));
    assert.equal(disclosure.length,1,'One disclosure contains the diagnostic controls.');
    assert.doesNotMatch(disclosure[0].open,/\sopen(?:\s|=|>)/,'Diagnostics start collapsed.');
    const summary=extractBlocks(disclosure[0].html,'summary');
    assert.equal(summary.length,1,'The diagnostic disclosure has one native toggle.');
    assert.ok(summary[0].inner.trim(),'The toggle has visible text.');
    if(prefix)assert.match(summary[0].inner,prefix==='ar/'?/[\u0600-\u06ff]/:/[\u3400-\u9fff]/,'The toggle follows the page language.');
    for(const key of ['support','env','actions','runtime','payload'])
      assert.equal(extractStartTags(disclosure[0].html,'pre').filter(tag=>extractTagAttribute(tag,'id')==='prefetch-debug-'+key).length,1,'One collapsed diagnostic panel: '+key);
    const links=extractStartTags(html,'a').filter(tag=>extractTagAttribute(tag,'data-prefetch-test-link'));
    assert.deepEqual(links.map(tag=>extractTagAttribute(tag,'data-prefetch-test-link')),['collection','article']);
    for(const link of links) {
      const href=extractTagAttribute(link,'href');
      assert.ok(href.startsWith('/'+prefix),'Diagnostic targets retain the page language: '+href);
      if(!prefix)assert.doesNotMatch(href,/^\/(?:zh|ar)\//);
      assert.ok(fs.existsSync(path.join(output,new URL(href,origin).pathname,'index.html')));
    }
    const collectionPath=new URL(extractTagAttribute(links[0],'href'),origin).pathname;
    assert.match(extractBlocks(fs.readFileSync(path.join(output,collectionPath,'index.html'),'utf8'),'main')[0].inner,/(?:data-sortable=(?:"true"|true)|data-wall-width=)/);
    const panel=extractBlocks(main,'span',tag=>tag.includes('data-site-status-panel'))[0];
    assert.equal(panel.html.includes('data-pwa-controlled'),false,'Page control state belongs to diagnostics');
    assert.ok(disclosure[0].index>=panel.index+panel.html.length,'Diagnostics follow the update controls');
    assert.ok(disclosure[0].html.includes('https://gohugo.io/news/'),'Hugo information belongs to collapsed diagnostics.');
    assert.match(disclosure[0].html,/<summary><strong>[^<]+<\/strong><\/summary>/,'Diagnostic emphasis belongs inside the summary.');
    assert.doesNotMatch(main,/<(?:p|strong)>\s*<details/,'Disclosure markup must not be wrapped in paragraph or emphasis tags.');
    assert.equal(panel.html.includes('prefetch-debug-controls'),false,'The update panel does not own diagnostics');
    if(prefix)assert.doesNotMatch(main,/Prefetch transport|Browser support|Selected backend|Loading\.\.\./,'Diagnostic copy follows the current language.');
    const external=extractStartTags(main,'a').filter(tag=>extractTagAttribute(tag,'href').startsWith('https://'));
    assert.deepEqual(external.map(tag=>extractTagAttribute(tag,'href')),['https://github.com/SwawHQ/shycomet','https://gohugo.io/news/']);
    const themeLink=extractBlocks(main,'a',tag=>extractTagAttribute(tag,'href')==='https://github.com/SwawHQ/shycomet')[0];
    assert.ok(themeLink.inner.trim()&&!themeLink.inner.includes('ShyComet'),'Only the theme version links to GitHub.');
    assert.ok(extractBlocks(main,'strong').some(block=>block.inner==='ShyComet'),'The theme name has no link.');
    assert.equal(extractBlocks(main,'h2').length,0,'The compact layout keeps technology links and the update panel above collapsed diagnostics.');
    for(const link of external) {
      assert.equal(extractTagAttribute(link,'target'),'_blank');
      assert.equal(extractTagAttribute(link,'rel'),'noopener noreferrer');
    }
    assert.match(html,/<meta property="og:type" content="article">/);
    assert.equal(fs.existsSync(path.join(output,prefix,'powered-by/index.xml')),false);
  }
});

test('Powered by layout separates build information and update controls',async()=>{
  for(const prefix of prefixes) {
    const html=fs.readFileSync(path.join(output,prefix,'powered-by/index.html'),'utf8');
    const times=extractStartTags(html,'time').filter(tag=>tag.includes('data-site-build-version'));
    assert.equal(times.length,1);
    const version=extractTagAttribute(times[0],'title');
    assert.match(version,/^v\d{14}$/);
    assert.match(extractTagAttribute(times[0],'datetime'),/^\d{4}-\d{2}-\d{2}T/);
    const source=stripRawText(html),visible=source.replace(/<[^>]*>/g,'');
    assert.deepEqual(visible.match(/v\d{14}/g),[version]);
    const panel=extractBlocks(html,'span',tag=>tag.includes('data-site-status-panel'))[0];
    const copy=JSON.parse(extractTagAttribute(panel.open,'data-site-sw-copy'));
    for(const key of ['build','status','check'])assert.equal(key in copy,false,'Row labels stay outside the SW state payload.');
    const rows=extractBlocks(html,'p').flatMap(row=>row.inner.split(/<br\s*\/?>/i));
    const markers=['site-build-version','site-content-status','site-content-interval','site-sw-policy','site-sw-status'];
    const indexes=markers.map(marker=>rows.findIndex(row=>row.includes('data-'+marker)));
    assert.ok(indexes.every(index=>index>=0));
    assert.equal(new Set(indexes).size,5,'Each value has its own line.');
    for(const index of indexes) {
      assert.doesNotMatch(rows[index],/<code\b/,'Values use plain text formatting.');
      assert.match(rows[index],/^<strong>[^<]+<\/strong>/,'Each information line keeps its emphasized label.');
    }
    const information=extractBlocks(html,'p').find(row=>row.inner.includes('data-site-build-version'));
    assert.ok(markers.every(marker=>information.inner.includes('data-'+marker)),'The five information lines stay adjacent.');
    for(const action of extractBlocks(information.inner,'button'))assert.equal(action.inner,copy.refresh_icon,'Refresh controls share the configured icon.');
    const contentRow=rows[indexes[1]],policyRow=rows[indexes[3]],statusRow=rows[indexes[4]];
    assert.ok(contentRow.includes('data-site-content-action'),'Server refresh stays on its own line.');
    assert.ok(statusRow.includes('data-site-sw-action'),'Program refresh stays on its own line.');
    assert.ok(!policyRow.includes('<button'),'The policy link is static.');
    const interval=extractBlocks(html,'span',tag=>tag.includes('data-site-content-interval'))[0];
    const enabled=fs.existsSync(path.join(output,'sw-version.json'));
    if(enabled)assert.ok(interval.inner.includes(String(parseToml(fs.readFileSync(path.join(root,'assets/deploy/settings.toml'),'utf8')).sw.content_check_interval)));
    else assert.equal(interval.inner,extractBlocks(html,'span',tag=>tag.includes('data-site-sw-policy'))[0].inner);
    const indicator=extractStartTags(html,'span').find(tag=>tag.includes('data-site-content-status'));
    assert.equal(extractTagAttribute(indicator,'data-site-page-version'),version);
    assert.equal('content_current' in copy,false,'Program state does not own the version comparison.');
    const links=extractStartTags(html,'a').map(tag=>extractTagAttribute(tag,'href'));
    assert.ok(!links.includes('/sw-version.json'),'The fixed build version is plain text.');
    assert.equal(links.includes('/sw-policy.json'),enabled);
    assert.equal(Boolean(extractTagAttribute(indicator,'data-site-version-url')),enabled);
    assert.ok(policyRow.replace(/<[^>]*>/g,'').trim(),'Policy availability is explicit.');
  }
  assert.deepEqual((await inspectBuildVersion(output)).issues,[]);
});


test('seven flat documentation sections and their parent use name order',()=>{
  assert.equal(fs.existsSync(path.join(output,'zh/articles/docs/index.html')),false);
  assert.equal(fs.existsSync(path.join(output,'zh/articles/docs-guide/index.html')),false);
  const titles=['文档1·开始使用','文档2·组织内容','文档3·定制外观','文档4·发布站点','文档5·配置功能','文档6·开发主题','文档7·查阅参考'];
  const readingOrder={
    'docs-content':['directories','article-references','aggregate-list','collection-lists','list-sorting','article-dates','products'],
    'docs-appearance':['appearance-customization','home-minimal','home-wall','image-wall','wall-layout','palette','web-app','item-icons','choice-icons','navigation-entries','layout-slots'],
    'docs-publish':['deploying','cloudflare-pages','edgeone-makers','custom-domain','publish-updates','url-redirects','upgrading'],
  };
  for(const section of ['',...docSections]) {
    const html=fs.readFileSync(path.join(output,'zh/articles',section,'index.html'),'utf8');
    const main=extractBlocks(html,'main')[0].html;
    const list=extractStartTags(main).find(tag=>extractTagAttribute(tag,'data-sortable')==='true');
    assert.equal(extractTagAttribute(list,'data-default-sort'),'name-asc');
    const entries=extractBlocks(main,'a',tag=>/\bdata-list-entry(?:[\s=>])/.test(tag));
    const names=entries.map(entry=>extractBlocks(entry.inner,'bdi')[0].inner.trim());
    if(!section)assert.deepEqual(names.filter(name=>/^文档\d·/.test(name)),titles);
    else {
      const pages=documentation.filter(p=>p.language==='zh'&&p.source.startsWith('content/articles/'+section+'/'));
      assert.equal(pages.filter(p=>p.section).length,1,'No nested documentation sections.');
      assert.deepEqual(names.toSorted(),pages.filter(p=>!p.section).map(p=>p.fields.title).toSorted());
      assert.equal(pages.find(p=>p.section).fields.title,titles[docSections.indexOf(section)]);
      if(section==='docs-start')assert.deepEqual(names,['01 在本地运行站点','02 设置自己的站点','03 写第一篇文章']);
      if(readingOrder[section]) {
        const expected=readingOrder[section].map(slug=>pages.find(p=>p.source.endsWith('/'+slug+'/index.zh.md')).fields.title);
        assert.deepEqual(names,expected,'Recommended reading order: '+section);
        names.forEach((name,index)=>assert.ok(name.startsWith(String(index+1).padStart(2,'0')+' '),name));
      }
      assert.equal(extractStartTags(main).some(tag=>extractTagAttribute(tag,'class').split(/\s+/).includes('collection-body')),false,
        'Chinese documentation sections show only the list.');
      const english=fs.readFileSync(path.join(output,'articles',section,'index.html'),'utf8');
      assert.ok(extractStartTags(english,'a').some(tag=>extractTagAttribute(tag,'href')==='/zh/articles/'+section+'/'),
        'English sections keep the Chinese reading link.');
    }
  }
});
