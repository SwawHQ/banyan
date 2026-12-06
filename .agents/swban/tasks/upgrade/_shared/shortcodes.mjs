import fs from 'node:fs';
import {siteTemplates} from './templates.mjs';
import path from 'node:path';
import {parseToml,splitFrontMatter} from '../../_shared/parsers.mjs';
import {contentInventory,findArchetypesDir} from './content.mjs';

// Active embedded templates in the bundled Hugo release. Removed template stubs stay unknown.
const hugoShortcodes=new Set(['comment','details','figure','highlight','instagram','param','qr','ref','relref','vimeo','vimeo_simple','x','x_simple','youtube']);

function* shortcodeNames(text,onIncomplete) {
  const open=/\{\{([<%])(\/\*|\s*\/?[\p{L}\p{Nd}_./-]+)/gu;
  let match;
  while ((match=open.exec(text))) {
    const end=match[1]==='<'?'>}}':'%}}';
    if (match[2]==='/*') {
      const close=text.indexOf('*/'+end,open.lastIndex);
      if (close<0) {
        onIncomplete(match.index,'unclosed shortcode comment');
        return;
      }
      open.lastIndex=close+2+end.length;
      continue;
    }
    const name=match[2].trim();
    let quote='';
    let i=open.lastIndex;
    for (;i<text.length;i++) {
      const char=text[i];
      if (quote) {
        if (quote==='"' && char==='\\') i++;
        else if (char===quote) quote='';
      } else if (char==='"' || char==='`') quote=char;
      else if (text.startsWith(end,i)) {
        open.lastIndex=i+end.length;
        if (!name.startsWith('/')) yield name;
        break;
      }
    }
    if (i>=text.length) {
      onIncomplete(match.index,quote?'unclosed shortcode argument quote':'unclosed shortcode tag');
      return;
    }
  }
}

export function findShortcodesManifest(target,site) {
  const dir=findArchetypesDir(target,site);
  if (!dir) return null;
  const candidate=path.join(dir,'shortcodes.toml');
  return fs.existsSync(candidate)?candidate:null;
}

export function inspectShortcodes(target,site,manifestPath=findShortcodesManifest(target,site),selected=[]) {
  const review=[];
  let definitions=null;
  if (manifestPath && fs.existsSync(manifestPath)) {
    try {
      definitions=parseToml(fs.readFileSync(manifestPath,'utf8').replace(/^\uFEFF/,''));
    } catch {
      review.push('Check TOML syntax and read access for '+manifestPath+'.');
    }
  } else {
    review.push('Could not locate target Module archetypes/shortcodes.toml. Run step03_config first to resolve the target Module.');
  }

  const inventory=contentInventory(site,selected);
  review.push(...inventory.review);
  const templates=siteTemplates(site);
  review.push(...templates.review);
  const files=inventory.files;
  const usage=new Map();

  let scannedFiles=0;
  for (const {full,rel} of files) {
    let text,body;
    try {
      text=fs.readFileSync(full,'utf8');
      ({body}=splitFrontMatter(text));
    }
    catch (error) {
      review.push('Could not scan '+rel+': '+error.message);
      continue;
    }
    // Hugo expands shortcodes before Markdown handles code spans and fences.
    let complete=true;
    function incomplete(offset,reason) {
      complete=false;
      const line=text.slice(0,text.length-body.length+offset).split('\n').length;
      review.push('Shortcode scan stopped at '+rel+':'+line+' ('+reason+').');
    }
    for (const name of shortcodeNames(body,incomplete)) {
      if (!usage.has(name)) usage.set(name,{name,count:0,files:new Set()});
      const item=usage.get(name);
      item.count++;
      item.files.add(rel);
    }
    if (complete) scannedFiles++;
  }

  const known=[], local=[], builtin=[], variants=[], unknown=[], unverified=[];
  for (const item of [...usage.values()].sort((a,b)=>a.name<b.name?-1:1)) {
    const entry={name:item.name,count:item.count,files:[...item.files].sort()};
    const sources=templates.shortcodes.get(item.name);
    if (item.name.endsWith('.inline') || templates.uncertainShortcodes.has(item.name)) {
      unverified.push(entry);
    } else if (sources) {
      const category=sources.some(template=>!template.language && !template.format)?local:variants;
      category.push({...entry,templates:sources});
    } else if (templates.shortcodeUnchecked(item.name)) {
      unverified.push(entry);
    } else if (definitions && Object.hasOwn(definitions,item.name)) {
      const spec=definitions[item.name];
      known.push({
        ...entry,
        ...(spec.positional?{positional:spec.positional}:{}),
        ...(spec.named?{named:spec.named}:{}),
        ...(spec.inner?{inner:spec.inner}:{}),
        ...(spec.requires?{requires:spec.requires}:{})
      });
    } else if (hugoShortcodes.has(item.name)) {
      builtin.push(entry);
    } else if (!definitions) {
      unverified.push(entry);
    } else {
      unknown.push(entry);
    }
  }

  if (unverified.some(item=>item.name.endsWith('.inline')))
    review.push('Check that inline shortcodes are enabled and defined on each page that uses them.');
  if (unknown.length)
    review.push('Review unknown or removed shortcodes: '+unknown.map(item=>item.name).join(', ')+'.');
  if (local.length)
    review.push('Verify site-defined shortcodes in site shortcode directories: '+local.map(item=>item.name).join(', ')+'.');

  return {manifest:manifestPath,scannedFiles,known,local,builtin,variants,unknown,unverified,review};
}
