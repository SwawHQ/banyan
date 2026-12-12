import assert from 'node:assert/strict';
import {activate,waitForBrowse} from '../../_shared/viewport.mjs';
import {openArticle,openAside} from '../_shared/page.mjs';

export async function check({page,baseUrl,options}) {
  await page.emulateMedia({reducedMotion:'reduce'});
  const results=[],url=baseUrl+options.page;
  for(const width of options.widths.split(',').map(Number)) {
    await page.setViewportSize({width,height:800});await openArticle(page,url);
    await openAside(page);
    const title=page.locator('#document-aside > h2.document-toc-heading');
    assert.equal(await title.count(),1,'The chapter list needs one heading.');
    const name=(await title.innerText()).trim();
    assert.ok(name,'The chapter heading needs a visible name.');
    const start=title.getByRole('link',{name,exact:true});
    assert.equal(await start.count(),1,'The article-start link must be named after the chapter heading.');
    const structure=await start.evaluate(link=>{
      const anchor=node=>new URLSearchParams(node.hash.slice(1)).get('anchor')||decodeURIComponent(node.hash.slice(1));
      const links=[...document.querySelectorAll('#document-aside a.document-toc')];
      const entries=links.slice(1);
      return {
        startsAtMain:links[0]===link&&anchor(link)==='main',
        flat:entries.every(node=>node.parentElement.id==='document-aside'),
        headings:[...document.querySelectorAll('.prose :is(h2,h3)[id]')].map(node=>({
          id:node.id,text:node.textContent.trim(),level:node.localName
        })),
        entries:entries.map(node=>({
          id:anchor(node),text:node.querySelector('.item-title').textContent.trim(),
          level:node.classList.contains('document-toc__h2')?'h2':node.classList.contains('document-toc__h3')?'h3':null
        }))
      };
    });
    assert.ok(structure.headings.length>=2,'Chapter checks need at least two h2/h3 headings.');
    assert.ok(structure.startsAtMain,'The chapter list must begin with the article-start link.');
    assert.ok(structure.flat,'H2 and H3 must form one flat chapter list.');
    assert.deepEqual(structure.entries,structure.headings,'Chapter entries must match published headings in order.');
    const middle=Math.floor(structure.headings.length/2);
    const id=structure.headings[middle].id;
    const link=page.locator('#document-aside > a.document-toc').nth(middle);
    const assertTarget=async(document=page)=>{
      await document.waitForFunction(id=>{
        const target=document.getElementById(id),content=document.querySelector('.page-content');
        const active=document.querySelector('a.document-toc[aria-current="location"]');
        if(!target||!active)return false;
        const box=target.getBoundingClientRect(),main=content.getBoundingClientRect(),view=window.visualViewport;
        return box.top>=main.top-1&&box.top<=main.top+24
          &&main.left-(view?.offsetLeft||0)>=-1&&main.right-(view?.offsetLeft||0)<=(view?.width||innerWidth)+1
          &&(new URLSearchParams(active.hash.slice(1)).get('anchor')||decodeURIComponent(active.hash.slice(1)))===id;
      },id);
    };
    if(!results.length) {
      const [tab]=await Promise.all([page.context().waitForEvent('page'),link.click({modifiers:['Control']})]);
      try {
        await tab.waitForLoadState('load');await waitForBrowse(tab);await assertTarget(tab);
        for(const key of ['from','sorts'])assert.equal(new URLSearchParams(new URL(tab.url()).hash.slice(1)).get(key),
          new URLSearchParams(new URL(url).hash.slice(1)).get(key),'New-tab chapter links must preserve '+key);
      } finally {await tab.close();}
    }
    await activate(page,link);await page.waitForURL(target=>(new URLSearchParams(target.hash.slice(1)).get('anchor')||decodeURIComponent(target.hash.slice(1)))===id);await assertTarget();
    assert.equal(await page.locator('#document-aside-toggle').getAttribute('aria-expanded'),'true','Selecting a chapter must keep the aside open.');
    assert.equal(new URL(page.url()).search,new URL(url).search,'Chapter activation must preserve query parameters.');
    for(const key of ['from','sorts'])assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get(key),
      new URLSearchParams(new URL(url).hash.slice(1)).get(key),'Chapter activation must preserve '+key);
    await activate(page,link);await assertTarget();
    await page.reload({waitUntil:'load'});await waitForBrowse(page);await assertTarget();
    await openAside(page);
    const before=await page.evaluate(()=>({hash:location.hash,aside:document.querySelector('#document-aside').scrollTop}));
    await page.locator('.page-content').evaluate(node=>{node.scrollTop=100000;});
    await page.waitForFunction(()=>document.querySelector('a.document-toc:last-of-type')
      &&[...document.querySelectorAll('a.document-toc')].at(-1)?.getAttribute('aria-current')==='location');
    assert.deepEqual(await page.evaluate(()=>({hash:location.hash,aside:document.querySelector('#document-aside').scrollTop})),before,
      'Reading progress must update the highlight without rewriting the URL or scrolling the aside.');
    await page.goto('about:blank');await page.goBack({waitUntil:'load'});await waitForBrowse(page);await assertTarget();
    const direct=new URL(url),state=new URLSearchParams(direct.hash.slice(1));
    if(direct.hash.includes('=')){state.set('anchor',id);direct.hash=state.toString();}
    else direct.hash=encodeURIComponent(id);
    await page.goto(direct.href,{waitUntil:'load'});await waitForBrowse(page);await assertTarget();
    await openAside(page);
    assert.ok(await page.locator('#document-aside').evaluate(node=>node.scrollWidth<=node.clientWidth+1),'Long chapter titles must wrap inside the aside.');
    await activate(page,start);await page.waitForURL(target=>target.hash==='#main'||new URLSearchParams(target.hash.slice(1)).get('anchor')==='main');
    await page.waitForFunction(()=>document.querySelector('.page-content').scrollTop===0);
    await page.reload({waitUntil:'load'});await page.waitForFunction(()=>document.querySelector('.page-content').scrollTop===0);
    results.push({width,headings:structure.headings.length,chapter:id});
  }
  const plain=await page.context().browser().newContext({javaScriptEnabled:false,serviceWorkers:'block',viewport:{width:390,height:800}});
  plain.setDefaultTimeout(options.timeout??15000);
  try {
    const document=await plain.newPage();await document.goto(url,{waitUntil:'load'});
    assert.equal(await document.locator('#document-aside-toggle').isVisible(),false,'The toggle must be absent without JS.');
    assert.equal(await document.locator('#document-aside-close').isVisible(),false);assert.equal(await document.locator('#document-aside').isVisible(),true);
    await document.locator('a.document-toc').last().click();
    assert.ok(await document.locator('.page-content').evaluate(node=>node.scrollTop>0),'Native chapter links must work without JS.');
    await document.locator('a.document-toc[href="#main"]').click();
    assert.equal(await document.locator('.page-content').evaluate(node=>node.scrollTop),0,'Native article-start links must work without JS.');
  } finally {await plain.close();}
  return {page:options.page,cases:results,noScript:true};
}
