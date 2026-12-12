import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectDocumentMetadata} from '../document.mjs';

const dateRow=value=>'<div class=document-meta__row><span><svg><use href=#icon-clock></use></svg></span><time datetime="'+value+'">'+value+'</time></div>';
const metadata=inner=>'<aside id=document-aside>'+inner+'</aside>';

test('shared metadata accepts optional dates and rejects merged or reordered rows',()=>{
  const dates=[dateRow('2026-10-11'),dateRow('2026-10-10')];
  const directory='<nav class="document-meta__row document-meta__row--breadcrumb"><a href=/>Home</a></nav>';
  for(const count of [0,1,2])assert.deepEqual(inspectDocumentMetadata(metadata(dates.slice(0,count).join('')+directory)),[]);
  assert.match(inspectDocumentMetadata(metadata(dates[0].replace('<use href=#icon-clock></use>','')))[0],/clock icon/);
  const merged=dates.join('').replace('</time></div><div class=document-meta__row><span><svg><use href=#icon-clock></use></svg></span>','</time>');
  assert.match(inspectDocumentMetadata(metadata(merged))[0],/separate metadata rows/);
  assert.match(inspectDocumentMetadata(metadata(directory+dates.join('')))[0],/first, adjacent/);
  assert.match(inspectDocumentMetadata(metadata(dates[0]+directory+dates[1]))[0],/first, adjacent/);
  assert.match(inspectDocumentMetadata(metadata(dates[0].replace('#icon-clock','#icon-calendar')))[0],/clock icon/);
});
