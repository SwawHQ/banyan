import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createStaticSiteServer} from '../server.mjs';
import {work,write,output} from './browser-fixture.mjs';

test('local server retries occupied and reserved ports with a bounded attempt count',async () => {
  for(const [code,blocked,attempts] of [['EACCES',1,2],['EADDRINUSE',1,2],['EACCES',Infinity,10],['EINVAL',Infinity,1]]) {
    const create=http.createServer,error=Object.assign(new Error('Fixture listen failure'),{code});
    let calls=0,server;
    http.createServer=(...args)=>{
      const native=create(...args),listen=native.listen.bind(native);
      native.listen=()=>{
        calls++;
        if(calls<=blocked){queueMicrotask(()=>native.emit('error',error));return native;}
        return listen(0,'127.0.0.1');
      };
      return native;
    };
    try {
      server=await createStaticSiteServer(output('listen-'+code+'-'+attempts));
      if(blocked===Infinity)await assert.rejects(()=>server.start(),value=>value===error);
      else {await server.start();assert.equal((await fetch(server.getBaseUrl())).status,200);}
      assert.equal(calls,attempts);
    } finally {http.createServer=create;await server?.stop();}
  }
});

test('local server uses generated headers, supports HEAD, and contains file reads',async () => {
  const directory = output('server');
  write(directory,'private-name.txt','Inside file');
  write(directory,'nested/index.html','Nested');
  write(work,'outside/secret.txt','Never serve this');
  fs.symlinkSync(path.join(work,'outside'),path.join(directory,'linked'),'junction');
  const server = await createStaticSiteServer(directory); await server.start();
  try {
    const base = server.getBaseUrl();
    const response = await fetch(base+'/');
    assert.match(response.headers.get('content-security-policy'),/script-src/);
    assert.equal(response.headers.get('cache-control'),null,'The server must not invent deployment cache policy.');
    const head = await fetch(base+'/',{method:'HEAD'}); assert.equal(await head.text(),'');
    assert.equal(await (await fetch(base+'/nested/')).text(),'Nested');
    assert.equal((await fetch(base+'/linked/secret.txt')).status,403);
    assert.equal((await fetch(base+'/%ZZ')).status,400);
    assert.equal((await fetch(base+'/',{method:'POST'})).status,405);
    const next=output('next-server-build');
    write(next,'index.html','Next build');write(next,'_headers','/*\n  Cache-Control: no-cache\n');
    await server.setRoot(next);
    const switched=await fetch(base+'/');
    assert.equal(await switched.text(),'Next build');assert.equal(switched.headers.get('cache-control'),'no-cache');
    assert.equal(switched.headers.get('content-security-policy'),null,'Switching builds must also replace their headers.');
    await assert.rejects(()=>server.setRoot(path.join(work,'missing-server-build')));
    assert.equal(await (await fetch(base+'/')).text(),'Next build','A failed switch must retain the current build.');
  } finally { await server.stop(); }
});
