import fs from 'node:fs';
import path from 'node:path';
import {skillRoot} from '../../../_shared/tools/manifest.mjs';
import {writeBindings} from '../../../_shared/tools/bindings.mjs';

export function installBrowserFixture(destination) {
  fs.cpSync(skillRoot, destination, {
    recursive: true,
    filter: file => !['.tools', 'node_modules'].includes(path.basename(file))
  });
  const tools = path.join(destination, '.tools');
  writeBindings({
    schema: 'swaw-banyan.bindings/v1', runtime: 'node',
    tools: {node: {source: 'path', path: process.execPath, version: process.versions.node}}
  }, tools);
  for (const directory of ['tasks/_shared/browser/node_modules', '.tools/browser']) {
    fs.symlinkSync(path.join(skillRoot, directory), path.join(destination, directory), 'junction');
  }
}
