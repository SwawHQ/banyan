import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const entry = fileURLToPath(new URL('../entry.mjs',import.meta.url));
function write(directory,name,text) {
  const file=path.join(directory,name);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,text);
}
function run(directory) {
  const result=spawnSync(process.execPath,[entry,directory],{encoding:'utf8',timeout:15000});
  assert.ifError(result.error);
  return result;
}
function checked(directory,pattern) {
  const result=run(directory);
  assert.equal(result.status,1,result.stdout+result.stderr);
  assert.match(result.stderr,pattern);
}

test('script controllers follow declared page capabilities and stay out of shared bundles',t => {
  const parent=path.join(os.tmpdir(),'swaw/shycomet/script-controllers');
  fs.mkdirSync(parent,{recursive:true});
  const work=fs.mkdtempSync(path.join(parent,'run-'));
  t.after(()=>fs.rmSync(work,{recursive:true,force:true}));
  const html='<html><head><link rel=canonical href="https://example.test/"></head><body></body></html>';
  const updatePanel='<span data-site-status-panel data-site-sw-status role=status aria-live=polite></span>';
  function output(name,page=html) {
    const directory=path.join(work,name);
    write(directory,'index.html',page);
    return directory;
  }
  const cases=[['preferences/language-page','<div data-language-settings></div>'],
    ['pages/back','<a data-page-action=back href=/>Back</a>'],['site-status/page',updatePanel],
    ['pages/reload','<p data-page-actions><a data-page-action=reload href=/>Retry</a></p>']];
  for(const [family,marker] of cases) {
    const src='/js/'+family+'.0123456789abcdef.js',script='<script src="'+src+'"></script>';
    const directory=output('controller-'+family.replaceAll('/','-'),html.replace('</body>',marker+script+'</body>'));
    write(directory,src.slice(1),'void 0;');
    assert.equal(run(directory).status,0,family);
    write(directory,'index.html',html.replace('</body>',marker+script+script+'</body>'));
    checked(directory,/Controller loading boundary.*found 2/);
    write(directory,'index.html',html.replace('</body>',marker+'</body>'));
    checked(directory,/Controller loading boundary.*expected 1/);
    write(directory,'index.html',html.replace('</body>',script+'</body>'));
    checked(directory,/Controller loading boundary.*expected 0/);
  }
  const independent=cases.filter(([family])=>family!=='preferences/language-page');
  const combined=output('combined-controllers',html.replace('</body>',independent.map(([family,marker])=>
    marker+'<script src="/js/'+family+'.0123456789abcdef.js"></script>').join('')+'</body>'));
  for(const [family] of independent)write(combined,'js/'+family+'.0123456789abcdef.js','void 0;');
  assert.equal(run(combined).status,0,'Page capabilities must load their controllers independently.');
  const global=output('shared-sw-controller');write(global,'js/sw-manager.enable.0123456789abcdef.js','document.querySelector("[data-site-status-panel]");');
  write(global,'index.html',html.replace('</body>','<script src=/js/sw-manager.enable.0123456789abcdef.js></script></body>'));
  checked(global,/stay out of shared bundle/);
});
