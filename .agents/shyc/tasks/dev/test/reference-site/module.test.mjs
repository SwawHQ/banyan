import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseRelease,assess,inspect} from '../../../_shared/shycomet.mjs';
import {parseToml} from '../../../_shared/parsers.mjs';
import {skillRoot as skill} from '../../../_shared/tools/manifest.mjs';
import {release,work,write,site,themeSite,cli} from '../../../doctor/_tests/fixtures/module.mjs';

const repository=fileURLToPath(new URL('../../../../../../',import.meta.url));

test('Skill release metadata matches the shipped theme',() => {
  assert.equal(release.module,'github.com/SwawHQ/shycomet/module');
  assert.equal(parseToml(fs.readFileSync(path.join(repository,'module/theme.toml'),'utf8')).version,release.version);
  assert.deepEqual(parseRelease(fs.readFileSync(path.join(repository,'.agents/skills/shycomet-helper/SKILL.md'),'utf8')),release);
});

test('workspace diagnosis identifies the local checkout by the mounted Module directory',()=>{
  const prior=process.env.HUGO_MODULE_WORKSPACE;
  try {
    const root=site(),workspace=path.join(root,'test.work');
    write(workspace,'go 1.18\n\nuse .\nuse '+JSON.stringify(path.join(repository,'module').replaceAll('\\','/'))+'\n');
    process.env.HUGO_MODULE_WORKSPACE=workspace;
    const result=inspect(root);
    assert.equal(result.state,'development');
    assert.equal(result.module.directory,fs.realpathSync(path.join(repository,'module')));
  } finally {
    if(prior===undefined)delete process.env.HUGO_MODULE_WORKSPACE;
    else process.env.HUGO_MODULE_WORKSPACE=prior;
  }
});

test('a theme linked to this checkout is development',()=>{
  const linked=themeSite({linkTarget:path.join(repository,'module')}).root;
  assert.equal(inspect(linked).state,'development');assert.equal(cli(linked).status,0);
});

test('same checkout is development, including a Skill junction',() => {
  const root = site({replacement:JSON.stringify(path.join(repository,'module').replaceAll('\\','/'))});
  const result = inspect(root);
  assert.equal(result.state,'development');
  const link = path.join(work,'skill link');
  fs.symlinkSync(skill,link,process.platform === 'win32' ? 'junction' : 'dir');
  assert.equal(assess(result.module,release,{root:link,site:root}).state,'development');
});
