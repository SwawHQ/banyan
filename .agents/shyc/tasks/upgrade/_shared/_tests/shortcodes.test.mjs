import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {inspectShortcodes} from '../shortcodes.mjs';

test('classifies known, local, and unknown shortcodes in prose and Markdown code while ignoring escaped examples',t=>{
  const dir=path.join(os.tmpdir(),'swaw/shycomet/upgrade-shortcodes-tests');
  fs.mkdirSync(dir,{recursive:true});
  const root=fs.mkdtempSync(path.join(dir,'sc-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const target=path.join(root,'target'), site=path.join(root,'site');
  function write(base,name,content) {
    const file=path.join(base,name);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,content);
  }
  write(site,'hugo.toml','[[module.mounts]]\nSource="articles"\nTarget="content"');
  write(target,'module/archetypes/shortcodes.toml',
    '[art-wind]\ninner = "JSON"\n\n[icon]\npositional = ["name"]\n\n[custom-box]\npositional = ["official-only"]\n');
  write(site,'layouts/_shortcodes/custom-box.html','<div>{{ .Inner }}</div>');
  write(site,'layouts/_shortcodes/figure.html','site override');
  write(site,'articles/json.markdown',JSON.stringify({description:'} {{< metadata-only >}}'})+'\n{{< icon "json" >}}');
  write(site,'articles/toml.md','+++\ndescription="{{< metadata-only >}}"\n+++\n{{< icon "toml" >}}');
  for (const source of ['.draft.md','#backup.md','.drafts/post.md','notes~/post.md'])
    write(site,'articles/'+source,'Draft {{< retired >}}');
  write(site,'articles/home/index.md',[
    '\uFEFF---\r',
    'description: |\r',
    '  ---\r',
    '  {{< metadata-only >}}\r',
    '---\r',
    '{{< art-wind >}}{}{{< /art-wind >}}',
    '{{< icon "folder" >}} {{< 提示 >}} {{% tip提示 %}}',
    '{{< icon href="/a%20b/" title="x >}} {{< bogus >}}" >}}',
    '{{% ref `a%20b%}}c` %}}',
    '{{< figure src="a.jpg" >}}',
    '{{< relref "post" >}}',
    '{{< badge.inline >}}badge{{< /badge.inline >}} {{< badge.inline />}}',
    '{{< gist "removed" >}}',
    '{{< custom-box >}}hi{{< /custom-box >}}',
    '{{< centered-image src="a.jpg" >}}',
    '{{</* ignored-comment */>}}',
    '```md',
    '{{< fenced-example >}}',
    '{{</* escaped-fenced */>}}',
    '```',
    'Inline `{{% inline-example %}}` and `{{%/* escaped-inline */%}}`.'
  ].join('\n'));

  const result=inspectShortcodes(target,site);
  assert.equal(result.scannedFiles,3);
  assert.deepEqual(result.unverified,[{name:'badge.inline',count:2,files:['articles/home/index.md']}]);
  assert.ok(result.review.some(message=>message.includes('inline shortcodes')));
  assert.deepEqual(result.known.map(item=>item.name),['art-wind','icon']);
  assert.equal(result.known[0].count,1);
  assert.deepEqual(result.known[1].positional,['name']);
  assert.equal(result.known[1].count,4);
  assert.deepEqual(result.builtin.map(item=>item.name),['ref','relref']);
  assert.deepEqual(result.local.map(item=>item.name),['custom-box','figure']);
  assert.deepEqual(result.unknown.map(item=>item.name),['centered-image','fenced-example','gist','inline-example','tip提示','提示']);
  assert.ok(result.review.some(line=>line.includes('centered-image')));
  assert.ok(result.review.some(line=>line.includes('custom-box')));
});
