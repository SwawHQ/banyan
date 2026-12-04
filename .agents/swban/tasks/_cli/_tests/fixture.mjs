import fs from 'node:fs';
import path from 'node:path';
import {skillRoot} from '../../_shared/tools/manifest.mjs';
import {writeBindings} from '../../_shared/tools/bindings.mjs';

export function installCliFixture(destination, tools = {}) {
  fs.cpSync(skillRoot, destination, {
    recursive: true,
    filter: file => !['.tools','node_modules'].includes(path.basename(file))
  });
  fs.cpSync(path.join(skillRoot,'node_modules'),path.join(destination,'node_modules'),{recursive:true});
  writeBindings({schema:'swaw-banyan.bindings/v1',runtime:'node',tools:{
    ...tools, node:{source:'path',path:process.execPath,version:process.versions.node}
  }},path.join(destination,'.tools'));
}
