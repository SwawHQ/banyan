import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const entry = fileURLToPath(new URL('../../../_cli/main.mjs',import.meta.url));
const parent = path.join(fs.realpathSync.native(os.tmpdir()),'swaw','shycomet','html-checks');
const html = '<html lang=en data-navigation=\'{"columns":{},"home":"/","resources":"","default":""}\'><head><title>Home</title><meta name=description content="Home description"><link rel=canonical href="https://example.test/"></head><body><h1>Home</h1><script src="/js/main.0123456789abcdef.js"></script></body></html>';
let site;

before(() => {
  fs.mkdirSync(parent,{recursive:true});
  site = fs.mkdtempSync(path.join(parent,'site-'));
});

after(() => {
  if (!site) return;
  assert.equal(path.dirname(fs.realpathSync.native(site)),parent);
  fs.rmSync(site,{recursive:true,force:true});
});

function write(root,name,text) {
  const file = path.join(root,name);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,text);
}

function output(name,page) {
  const root = path.join(site,name);
  write(root,'index.html',page);
  write(root,'js/main.0123456789abcdef.js','void 0;');
  write(root,'sitemap.xml','<urlset><url><loc>https://example.test/</loc></url></urlset>');
  return root;
}

function cli(command,args) {
  const result = spawnSync(process.execPath,[entry,command,...args],{
    cwd:site,encoding:'utf8',timeout:15000,windowsHide:true
  });
  assert.ifError(result.error);
  return result;
}

function checked(command,directory,pattern) {
  const result = cli(command,[directory]);
  assert.equal(result.status,1,result.stdout+result.stderr);
  assert.match(result.stderr,pattern);
}

test('individual HTML checks and reports ignore defects outside their own responsibility',() => {
  const directory = output('bad jsonld',html.replace('</head>','<script type="application/ld+json">{broken}</script></head>'));
  checked('check/html/jsonld',directory,/Invalid JSON-LD/);
  for (const command of ['check/html/metadata','check/html/headings','check/html/scripts','check/sitemap','report/size/html','report/size/js']) {
    const result = cli(command,[directory]);
    assert.equal(result.status,0,command+' '+result.stderr);
  }
  const headings = output('multiple h1',html.replace('</body>','<h1>Second</h1></body>'));
  checked('check/html/headings',headings,/multiple H1/);
  assert.equal(cli('check/html/metadata',[headings]).status,0);
  const scripts = output('missing script',html.replace('/js/main.0123456789abcdef.js','/js/main.missing.js'));
  checked('check/html/scripts',scripts,/Missing script asset/);
  assert.equal(cli('check/html/jsonld',[scripts]).status,0);
  const breadcrumbEntry=output('home breadcrumb entry',html.replace('</body>','<script src="/js/browse/breadcrumb-entry.fixture.js"></script></body>'));
  write(breadcrumbEntry,'js/browse/breadcrumb-entry.fixture.js','void 0;');
  checked('check/html/scripts',breadcrumbEntry,/Home page must not load the breadcrumb entry bundle/);
  assert.equal(cli('check/html/metadata',[breadcrumbEntry]).status,0);
});

test('an unneeded aside controller fails script checks and passes metadata checks',()=>{
  const asideScript='<script src=/js/document/aside.fixture.js></script>';
  const bad=output('unneeded aside controller',html.replace('</body>',asideScript+'</body>'));
  write(bad,'js/document/aside.fixture.js','void 0;');
  checked('check/html/scripts',bad,/aside controller.*index.html/s);
  assert.equal(cli('check/html/metadata',[bad]).status,0);
});

test('metadata checking fails on findings while size reporting stays independent',() => {
  const directory = output('missing title',html.replace('<title>Home</title>','<title></title>'));
  const checked = cli('check/html/metadata',[directory]);
  assert.equal(checked.status,1);
  assert.match(checked.stderr,/Missing browser title/);
  assert.equal(cli('check/html/jsonld',[directory]).status,0);
  const reported = cli('report/size/html',[directory,'--top','1']);
  assert.equal(reported.status,0,reported.stderr);
  assert.doesNotMatch(reported.stdout,/Missing browser title/);
  assert.match(reported.stdout,/top 1/);
});
