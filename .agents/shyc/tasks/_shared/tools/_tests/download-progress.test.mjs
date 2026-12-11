import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {download} from '../download.mjs';

test('tool transfer prints one notice before the request',async t=>{
  const parent=path.join(fs.realpathSync.native(os.tmpdir()),'swaw/shycomet/download-tests');
  fs.mkdirSync(parent,{recursive:true});
  const dir=fs.mkdtempSync(path.join(parent,'case-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const lines=[],chunk=Buffer.alloc(1048576),dest=path.join(dir,'tool.zip');
  t.mock.method(console,'error',line=>lines.push(line));
  t.mock.method(globalThis,'fetch',async()=>{
    assert.match(lines[0],/Downloading go fixture/);
    return {ok:true,status:200,body:(async function*(){yield chunk;})()};
  });
  await download('https://example.test/go.zip',dest,createHash('sha256').update(chunk).digest('hex'),'go fixture');
  assert.equal(lines.length,1);
  assert.deepEqual(fs.readFileSync(dest),chunk);
});
