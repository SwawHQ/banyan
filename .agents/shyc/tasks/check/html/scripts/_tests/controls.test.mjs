import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectDocumentControls} from '../controls.mjs';

const updatePanel='<span data-site-status-panel data-site-sw-status role=status aria-live=polite></span>';
const updateAction='<button type=button data-site-sw-action=check aria-label="Refresh SW status">↻</button>';
const asideScript='<script src=/js/document/aside.fixture.js></script>';
const tocScript='<script src=/js/document/toc.fixture.js></script>';
const toggle='<button id=document-aside-toggle type=button aria-controls=document-aside>Chapters</button>';
const close='<button id=document-aside-close type=button aria-controls=document-aside>Hide</button>';

test('shared controls distinguish metadata-only and chapter-only asides',()=>{
  const toc='<h2 class=document-toc-heading><a class=document-toc href=#main>Chapters</a></h2><a class=document-toc href=#chapter>Chapter</a>';
  const aside=inner=>'<aside id=document-aside>'+inner+'</aside>';
  const metaOnly=toggle+aside('<div class=document-meta__row></div>'+close)+asideScript;
  const tocOnly=toggle+aside(toc+close)+asideScript+tocScript;
  for(const html of ['',aside('<div class=document-meta__row></div>'),metaOnly,tocOnly])assert.deepEqual(inspectDocumentControls(html),[]);
  assert.match(inspectDocumentControls(metaOnly.replace(close,''))[0],/pair with one toggle/);
  assert.match(inspectDocumentControls(metaOnly.replace('aria-controls=document-aside','aria-controls=missing'))[0],/reference the aside/);
  assert.match(inspectDocumentControls(tocOnly.replace(tocScript,''))[0],/toc controller/);
  assert.match(inspectDocumentControls(asideScript)[0],/aside controller/);
  assert.match(inspectDocumentControls(metaOnly+tocScript)[0],/toc controller/);
});

test('shared update controls accept a disabled worker and reject broken static controls',()=>{
  const enabled=updatePanel+updateAction;
  for(const html of [updatePanel,enabled])assert.deepEqual(inspectDocumentControls(html),[]);
  assert.match(inspectDocumentControls(enabled.replace('type=button','type=submit'))[0],/native button/);
  assert.match(inspectDocumentControls(enabled.replace('aria-label','data-removed-label'))[0],/accessible label/);
  assert.match(inspectDocumentControls(enabled.replace('aria-live=polite','aria-live=off'))[0],/polite announcements/);
  assert.match(inspectDocumentControls(enabled+updateAction)[0],/at most one action/);
  assert.match(inspectDocumentControls(updatePanel+updatePanel)[0],/at most once/);
});
