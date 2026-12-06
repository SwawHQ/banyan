import fs from 'node:fs';
import {siteTemplates} from './templates.mjs';
import path from 'node:path';
import {parseFrontMatter} from '../../_shared/parsers.mjs';
import {configField,contentInventory,findArchetypesDir,readSiteToml,siteLanguages} from './content.mjs';

function collectOfficialLayouts(archetypesDir) {
  const map=new Map();
  if (!archetypesDir || !fs.existsSync(archetypesDir)) return map;
  for (const entry of fs.readdirSync(archetypesDir,{withFileTypes:true})) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.md')) continue;
    const name=entry.name.slice(0,-3);
    map.set(name,path.join(archetypesDir,entry.name));
  }
  return map;
}

function declaredLayouts(frontMatter) {
  const found=[];
  if (typeof frontMatter?.layout==='string' && frontMatter.layout.trim())
    found.push({name:frontMatter.layout.trim(),source:'layout'});
  const cascade=frontMatter?.cascade;
  const items=Array.isArray(cascade)?cascade:cascade && typeof cascade==='object'?[cascade]:[];
  for (const item of items) {
    const layout=configField(item,'layout');
    if (typeof layout==='string' && layout.trim()) found.push({name:layout.trim(),source:'cascade'});
  }
  return found;
}

export function inspectLayouts(target,site,archetypesDir=findArchetypesDir(target,site),selected=[]) {
  const review=[];
  const official=collectOfficialLayouts(archetypesDir);
  if (!official.size) {
    review.push('Could not locate target Module archetypes/. Run step03_config first to resolve the target Module.');
  }

  const inventory=contentInventory(site,selected);
  review.push(...inventory.review);
  const templates=siteTemplates(site);
  review.push(...templates.review);
  const files=inventory.files;
  const usage=new Map();
  const missingTopLevelSectionLayout=[];
  const unreadable=[];

  function record({name,source},file) {
    if (!usage.has(name)) usage.set(name,{name,count:0,files:new Set(),sources:new Set()});
    const item=usage.get(name);
    item.count++;
    item.files.add(file);
    item.sources.add(source);
  }

  let config;
  try { config=readSiteToml(site); } catch { /* Handle unresolved configuration below. */ }
  if (config) {
    for (const scope of [config,...siteLanguages(config).active.map(([,settings])=>settings)]) {
      for (const declaration of declaredLayouts({cascade:configField(scope,'cascade')}))
        record(declaration,'hugo.toml');
    }
  } else {
    review.push('Check cascade.layout in the active Hugo configuration.');
  }

  for (const {full,rel,topLevel} of files) {
    let frontMatter;
    try {
      frontMatter=parseFrontMatter(fs.readFileSync(full,'utf8'));
    } catch {
      unreadable.push(rel);
      continue;
    }
    const isTopLevelSection=topLevel;
    if (isTopLevelSection && !(typeof frontMatter?.layout==='string' && frontMatter.layout.trim())) {
      missingTopLevelSectionLayout.push(rel);
    }
    for (const declaration of declaredLayouts(frontMatter)) record(declaration,rel);
  }

  const known=[], local=[], unknown=[], unverified=[];
  for (const item of [...usage.values()].sort((a,b)=>a.name<b.name?-1:1)) {
    const entry={name:item.name,count:item.count,sources:[...item.sources].sort(),files:[...item.files].sort()};
    const archetype=official.get(item.name);
    if (archetype) entry.archetype=archetype;
    const source=templates.localLayouts.get(item.name);
    const scoped=templates.scopedLayouts.get(item.name);
    if (source) {
      local.push({...entry,source,...(scoped && {templates:scoped.sort()})});
    } else if (scoped) {
      unverified.push({...entry,templates:scoped.sort()});
    } else if (templates.layoutsUnchecked || !official.size) {
      unverified.push(entry);
    } else if (archetype) {
      known.push(entry);
    } else {
      unknown.push(entry);
    }
  }

  if (unknown.length)
    review.push('Review unknown or removed layouts: '+unknown.map(item=>item.name).join(', ')+'.');
  if (local.length)
    review.push('Verify site-defined layouts in layouts/: '+local.map(item=>item.name).join(', ')+'.');
  if (missingTopLevelSectionLayout.length)
    review.push('Set layout explicitly on top-level sections: '+missingTopLevelSectionLayout.join(', ')+'.');
  if (unreadable.length)
    review.push('Check front matter syntax in: '+unreadable.join(', ')+'.');

  return {archetypesDir,scannedFiles:files.length,known,local,unknown,unverified,missingTopLevelSectionLayout,unreadable,review};
}
