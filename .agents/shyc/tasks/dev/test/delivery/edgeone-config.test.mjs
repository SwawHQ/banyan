import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {toolExecutable} from '../../../_shared/tools/operations.mjs';
import {fixtureEnvironment} from '../fixtures/site.mjs';

function write(root,name,text) {
  const file = path.join(root,name);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,text);
}

test('native Hugo generates delivery-only EdgeOne config',t => {
  const theme = fileURLToPath(new URL('../../../../../../module/',import.meta.url));
  const parent = path.join(fs.realpathSync.native(os.tmpdir()),'swaw/shycomet/edgeone-delivery');
  fs.mkdirSync(parent,{recursive:true});
  const fixture = fs.mkdtempSync(path.join(parent,'site-'));
  t.after(() => fs.rmSync(fixture,{recursive:true,force:true}));
  write(fixture,'hugo.toml','baseURL = "https://example.test/"\ndisableKinds = ["RSS","sitemap"]\n[taxonomies]\n');
  write(fixture,'content/_index.md','---\ntitle: Fixture\n---\n');
  write(fixture,'layouts/home.html','{{ partial "system-delivery/deployment/edgeone-config.html" dict | jsonify }}');
  write(fixture,'layouts/_partials/system-delivery/deployment/edgeone-config.html',fs.readFileSync(path.join(theme,
    'layouts/_partials/system-delivery/deployment/edgeone-config.html')));
  write(fixture,'layouts/_partials/system-delivery/deployment/cache-header-routes.html',fs.readFileSync(path.join(theme,
    'layouts/_partials/system-delivery/deployment/cache-header-routes.html')));
  const result = spawnSync(toolExecutable('hugo'),['--minify'],{cwd:fixture,
    env:fixtureEnvironment(fixture),encoding:'utf8',timeout:30000});
  assert.ifError(result.error); assert.equal(result.status,0,result.stdout+result.stderr);
  const rendered = JSON.parse(fs.readFileSync(path.join(fixture,'public/index.html'),'utf8'));
  assert.deepEqual(Object.keys(rendered).sort(),['headers','redirects']);
});
