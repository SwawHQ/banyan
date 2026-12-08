import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {site,write,checked,cli} from '../../../_tests/output-fixture.mjs';

test('content checks parse nested params in YAML, TOML and JSON',() => {
  for (const [name,text] of [
    ['yaml.md','---\nparams:\n  share_image: false\n---\nBody'],
    ['toml.md','+++\n[PaRaMs]\nShArE_ImAgE = "cover.jpg"\n+++\nBody'],
    ['json.md',JSON.stringify({title:'Escaped " } brace',PaRaMs:{ShArE_ImAgE:false}})+'\nBody'],
    ['inherit.md','---\ntitle: Uses Hugo inheritance\n---\nBody']
  ]) write(site,'content/' + name,text);
  const result = cli('check/content/share-image'); assert.equal(result.status,0,result.stderr);
  for (const [text,command,pattern] of [
    ['---\nparams: {share_image: true}\n---\n','share-image',/params.share_image must be false/],
    ['+++\n[params]\nshare_image = " "\n+++\n','share-image',/params.share_image must be false/],
    [JSON.stringify({params:{share_image:[]}}),'share-image',/params.share_image must be false/],
    ['---\nparams: {share_image: null}\n---\n','share-image',/params.share_image must be false/],
    ['---\nparams: {images: []}\n---\n','share-image',/Use params.share_image instead of params.images/],
    ['---\nparams: []\n---\n','share-image',/params must be an object/],
    ['+++\nparams = "invalid"\n+++\n','share-image',/params must be an object/],
    ['+++\nparams = 2026-10-24T00:00:00Z\n+++\n','share-image',/params must be an object/],
    [JSON.stringify({params:null}),'share-image',/params must be an object/],
    ['+++\ntitle = [\n+++\n','share-image',/Invalid front matter/]
  ]) {
    write(site,'content/invalid.md',text);
    try { checked('check/content/'+command,site,pattern); }
    finally { fs.unlinkSync(path.join(site,'content/invalid.md')); }
  }
});
