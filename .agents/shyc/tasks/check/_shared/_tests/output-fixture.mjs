import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export function outputFixture(t, entryURL) {
  const parent = path.join(os.tmpdir(),'swaw/shycomet/output-checks');
  fs.mkdirSync(parent,{recursive:true});
  const directory = fs.mkdtempSync(path.join(parent,'run-'));
  t.after(() => fs.rmSync(directory,{recursive:true,force:true}));
  const entry = fileURLToPath(entryURL);
  return {
    directory,
    write(name,text) { fs.writeFileSync(path.join(directory,name),text); },
    check(expectedError) {
      const result = spawnSync(process.execPath,[entry,directory],{encoding:'utf8',timeout:15000});
      assert.ifError(result.error);
      assert.equal(result.status,expectedError ? 1 : 0,result.stdout+result.stderr);
      if (expectedError) assert.match(result.stderr,expectedError);
    }
  };
}
