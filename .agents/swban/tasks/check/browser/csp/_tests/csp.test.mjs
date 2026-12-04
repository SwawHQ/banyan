import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {cspCommand} from '../options.mjs';
import {parseArguments,helpFor} from '../../../../_shared/arguments.mjs';
import {work,engines,write,cli,output} from '../../_shared/_tests/browser-fixture.mjs';

test('CSP declares a home default and explicit local page paths',()=>{
  const spec=cspCommand('check/browser/csp');assert.equal(parseArguments(spec,[]).page,'/');
  assert.equal(parseArguments(spec,['--page','/nested/path/#sorts=name-desc']).page,'/nested/path/#sorts=name-desc');
  for(const page of ['https://outside.invalid/','//outside/','/path\\bad'])
    assert.throws(()=>parseArguments(spec,['--page',page]));
  assert.match(helpFor(spec,'en'),/--page/);
});
for (const {name,suffix} of engines) {
  test(name+' CSP checks enforced headers and real violations independently of home',{timeout:30000},() => {
    assert.equal(cli('check/browser/csp'+suffix).status,0);
    const directory = output('blocked-inline');
    fs.appendFileSync(path.join(directory,'index.html'),'<script>window.unregistered=true;</script>');
    const blocked = cli('check/browser/csp'+suffix,[directory]);
    assert.equal(blocked.status,1); assert.match(blocked.stderr,/CSP violations/);
    assert.equal(cli('check/browser/home'+suffix,[directory]).status,0);
    write(directory,'_headers','');
    const missing = cli('check/browser/csp'+suffix,[directory]);
    assert.equal(missing.status,1); assert.match(missing.stderr,/missing enforced/);
  });
  test(name+' CSP loads the selected nested page and preserves its query',{timeout:30000},()=>{
    const directory=output('csp-path-'+name),nested='nested/path/index.html';
    write(directory,nested,fs.readFileSync(path.join(directory,'index.html'),'utf8'));
    // A broken home proves the selected path is actually inspected.
    fs.appendFileSync(path.join(directory,'index.html'),'<script>window.blockedHome=true;</script>');
    const page='/nested/path/#sorts=name-desc',passed=cli('check/browser/csp'+suffix,[directory,'--page',page,'--out',path.join(work,'csp-reports')]);
    assert.equal(passed.status,0,passed.stdout+passed.stderr);
    const folder=passed.stdout.match(/Artifacts: (.+)/)[1].trim(),report=JSON.parse(fs.readFileSync(path.join(folder,'result.json'),'utf8'));
    assert.equal(report.details.page,page);assert.ok(report.details.headers['content-security-policy']);
    assert.equal(cli('check/browser/csp'+suffix,[directory]).status,1);
    fs.appendFileSync(path.join(directory,nested),'<script>window.blockedPath=true;</script>');
    const blocked=cli('check/browser/csp'+suffix,[directory,'--page',page]);
    assert.equal(blocked.status,1);assert.match(blocked.stderr,/CSP violations/);
    write(directory,'_headers',"/*\n  Content-Security-Policy: script-src 'self' 'unsafe-inline'\n");
    const unsafe=cli('check/browser/csp'+suffix,[directory,'--page',page]);
    assert.equal(unsafe.status,1);assert.match(unsafe.stderr,/must not allow unsafe-inline/);
    const missing=cli('check/browser/csp'+suffix,[directory,'--page','/absent/']);
    assert.equal(missing.status,1);assert.match(missing.stderr,/successful response|ERR_HTTP_RESPONSE_CODE_FAILURE/);
  });
}
test('Chromium CSP rejects real preload credential mismatches',{timeout:30000},()=>{
  const result=cli('check/browser/csp',['--page','/preload/','--out',path.join(work,'preload-reports')]);
  assert.equal(result.status,1,result.stdout+result.stderr);assert.match(result.stderr,/preload credential mismatch/);
  const directory=output('matched-preload');
  const file=path.join(directory,'preload/index.html');
  fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace(' crossorigin="anonymous"',''));
  const matched=cli('check/browser/csp',[directory,'--page','/preload/']);
  assert.equal(matched.status,0,matched.stdout+matched.stderr);
});
