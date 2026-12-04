import {test} from 'node:test';
import assert from 'node:assert/strict';
import {extractBlocks} from '../blocks.mjs';

test('shared HTML extraction keeps nested elements and excludes raw text',()=>{
  const html='<div title="a > b"><div>x</div><a href=/zh/><span>home</span></a></div><script>const fake="<div></div>"</script><style>x::after{content:"<div></div>"}</style><!--<div></div>-->';
  const divs=extractBlocks(html,'div');
  assert.equal(divs.length,2);
  assert.equal(divs[0].inner,'<div>x</div><a href=/zh/><span>home</span></a>');
  assert.equal(extractBlocks(divs[0].inner,'a')[0].open,'<a href=/zh/>');
  assert.throws(()=>extractBlocks('</div>','div'),/Unexpected closing/);
  assert.throws(()=>extractBlocks('<div>','div'),/Unclosed/);
});
