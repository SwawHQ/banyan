import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
const entry = fileURLToPath(new URL('../../../_cli/main.mjs',import.meta.url));
let server,origin;
function cliAsync(command,args) {
  return new Promise((resolve,reject) => {
    execFile(process.execPath,[entry,command,...args],{timeout:15000},(error,stdout,stderr) => {
      if (error && !Number.isInteger(error.code)) return reject(error);
      resolve({status:error?.code ?? 0,stdout,stderr});
    });
  });
}
const security = {
  'Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
  'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Strict-Transport-Security':'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'strict-origin-when-cross-origin'
};
const rules = JSON.stringify({prefetch:[{source:'document',where:{and:[{selector_matches:'html[data-prefetch-native-ready] a'},{selector_matches:'html[data-prefetch-ready] a:has(> .item-icon > svg.icon-folder)'},{href_matches:'/*',relative_to:'document'}]},eagerness:'eager'}]});
before(async () => {
  server = createServer((request,response) => {
    const url = new URL(request.url,'http://localhost');
    if (url.pathname === '/failed') {response.statusCode=503; response.end(); return;}
    for (const [key,value] of Object.entries(security)) response.setHeader(key,value);
    response.setHeader('Cache-Control','no-cache, max-age=0, must-revalidate');
    if (url.searchParams.has('bad-csp')) response.removeHeader('Content-Security-Policy');
    if (url.searchParams.has('bad-cache')) response.setHeader('Cache-Control','public, max-age=3600, immutable');
    response.setHeader('Content-Type','text/html');
    const documentRules=url.searchParams.has('bad-spec')?'{broken':rules;
    response.end(url.searchParams.has('spec')||url.searchParams.has('bad-spec')?'<script id=site-speculation-rules type=speculationrules>'+documentRules+'</script>':'');
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {if (server?.listening) await new Promise(resolve => server.close(resolve));});

test('HTTP checks validate supplied URLs and separate security, cache and speculation failures',async () => {
  for (const [command,url] of [['check/http/security',origin],['check/http/cache',origin+'/sw.js'],['check/http/speculation',origin+'/?spec']]) {
    const result = await cliAsync(command,[url]); assert.equal(result.status,0,result.stderr);
  }
  const securityResult = await cliAsync('check/http/security',[origin+'/?bad-csp']);
  assert.equal(securityResult.status,1); assert.match(securityResult.stderr,/Content-Security-Policy/);
  const cacheResult = await cliAsync('check/http/cache',[origin+'/sw.js?bad-cache']);
  assert.equal(cacheResult.status,1); assert.match(cacheResult.stderr,/no-cache|immutable/);
  const spec = await cliAsync('check/http/speculation',[origin+'/?bad-spec']);
  assert.equal(spec.status,1); assert.match(spec.stderr,/Invalid speculation rules JSON/);
  assert.equal((await cliAsync('check/http/speculation',[origin])).status,0);
  assert.equal((await cliAsync('check/http/security',[origin+'/failed'])).status,1);
  for (const command of ['check/http/security','check/http/cache','check/http/speculation']) for (const args of [[],['file:///etc/passwd'],[origin,origin]]) {
    assert.equal((await cliAsync(command,args)).status,1);
  }
});
