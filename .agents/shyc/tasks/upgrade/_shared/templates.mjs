import fs from 'node:fs';
import path from 'node:path';
import {relativeName} from '../../_shared/output.mjs';
import {configField as field,mountTarget,readSiteToml,siteLanguages} from './content.mjs';

// Read the old site's declarations without loading its modules or changing its go.sum.
export function siteTemplates(site) {
  const byTarget=new Map(),review=[],unchecked=new Set();
  const unresolvedMounts=[];
  function defer(target,message) {
    unchecked.add(target);
    review.push(message);
  }
  function walk(full,target,stat) {
    if (stat.isSymbolicLink()) {
      unresolvedMounts.push({source:full,target});
      defer(target,'Check linked template source '+full+'.');
      return;
    }
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(full,{withFileTypes:true})) {
        if (entry.name!=='.git') walk(path.join(full,entry.name),target+'/'+entry.name,entry);
      }
    } else if (stat.isFile() && !byTarget.has(target)) {
      const source=relativeName(site,full);
      const uncertain=unresolvedMounts.some(mount=>{
        if (target!==mount.target && !target.startsWith(mount.target+'/')) return false;
        const candidate=path.join(mount.source,path.posix.relative(mount.target,target));
        try { return fs.statSync(candidate,{throwIfNoEntry:false})?.isFile(); }
        catch { return true; } // An unreadable candidate can still shadow the lower mount.
      });
      byTarget.set(target,{source,target,uncertain});
      if (uncertain) review.push('Confirm which mount supplies '+target+' before using '+source+'.');
    }
  }
  let config;
  try { config=readSiteToml(site); } catch { /* Report unresolved configuration below. */ }
  const {active,disabled,languages:declared}=siteLanguages(config);
  const languages=new Set(declared.map(([code])=>code.toLowerCase()));
  languages.add(String(field(config,'defaultcontentlanguage')??'en').toLowerCase());
  const formats=new Set(['404','alias','amp','calendar','css','csv','gotmpl','html','json','markdown','robots','rss','sitemap','sitemapindex','webappmanifest',
    ...Object.keys(field(config,'outputformats')??{}).map(name=>name.toLowerCase())]);
  const pageSuffixes=new Set(['html','xml','txt','json','md','csv','css','ics','webmanifest','gotmpl']);
  for (const media of Object.values(field(config,'mediatypes')??{})) {
    for (const suffix of field(media,'suffixes')??[]) pageSuffixes.add(String(suffix).toLowerCase());
  }
  if (!config) {
    defer('layouts','Confirm the layout mounts in the active Hugo configuration.');
  } else {
    const layoutMounts=scope=>{
      const declared=field(field(scope,'module'),'mounts')??[];
      if (!Array.isArray(declared)) return [{target:'layouts'}];
      return declared.filter(m=>/^layouts(?:\/|$)/.test(mountTarget(field(m,'target'))));
    };
    const activeScopes=active.map(([,scope])=>scope);
    const providers=new Set();
    for (const scope of [config,...activeScopes]) {
      const themes=field(scope,'theme')??[];
      for (const name of [themes].flat()) if (name) providers.add(name);
      for (const entry of [field(field(scope,'module'),'imports')??[]].flat()) {
        const name=field(entry,'path');
        if (!name || field(entry,'disable') || field(entry,'nomounts')) continue;
        const mounts=field(entry,'mounts')??[];
        if (!mounts.length && name!=='github.com/SwawHQ/shycomet/module') providers.add(name);
        for (const mount of mounts) {
          const target=mountTarget(field(mount,'target'));
          if (target==='layouts' || target.startsWith('layouts/'))
            defer(target,'Check templates mounted at '+target+' by '+name+'.');
        }
      }
    }
    if (providers.size) defer('layouts','Check templates supplied by these themes or Module imports: '+[...providers].join(', ')+'.');
    const mounts=layoutMounts(config);
    if (activeScopes.some(scope=>field(scope,'layoutdir') || layoutMounts(scope).length))
      defer('layouts','Confirm language-specific layout directories and mounts.');
    const defaultDir=field(config,'layoutdir')??'layouts';
    for (const mount of mounts.length?mounts:[{source:defaultDir,target:'layouts'}]) {
      const source=field(mount,'source'), target=mountTarget(field(mount,'target'));
      if (typeof source!=='string' || !source || Object.keys(mount).some(k=>!['source','target','disablewatch'].includes(k.toLowerCase()))) {
        if (typeof source==='string' && source) unresolvedMounts.push({source:path.resolve(site,source),target});
        defer(target,'Check the layout mount '+String(source)+' → '+target+' and its selection rules.');
        continue;
      }
      const full=path.resolve(site,source), stat=fs.lstatSync(full,{throwIfNoEntry:false});
      if (stat) walk(full,target,stat);
      else if (mounts.length || defaultDir!=='layouts') defer(target,'Confirm missing layout source '+full+'.');
    }
  }
  const files=[], uncertainShortcodes=new Set();
  const shortcodes=new Map(), localLayouts=new Map(), scopedLayouts=new Map();
  for (const {source,target,uncertain} of byTarget.values()) {
    if (!uncertain) files.push({source,target});
    const match=/^layouts\/(?:_shortcodes|shortcodes)\/(.+)$/.exec(target);
    const name=path.posix.basename(target);
    const ext=path.posix.extname(name);
    if (!ext) continue;
    const parts=name.slice(0,-ext.length).split('.');
    let language,format;
    while (parts.length>1) {
      const last=parts.at(-1).toLowerCase();
      if (!language && languages.has(last)) language=last;
      else if (!format && formats.has(last)) format=last;
      else break;
      parts.pop();
    }
    if (disabled.has(language)) continue;
    if (!match) {
      if (/\/(?:_markup|_?partials|_?shortcodes)\//.test(target) || !(format || pageSuffixes.has(ext.slice(1).toLowerCase()))) continue;
      const layout=parts[0];
      if (uncertain) continue;
      if (target==='layouts/'+layout+'.html') localLayouts.set(layout,source);
      else {
        if (!scopedLayouts.has(layout)) scopedLayouts.set(layout,[]);
        scopedLayouts.get(layout).push(target);
      }
      continue;
    }
    const key=path.posix.join(path.posix.dirname(match[1]),parts.join('.'));
    if (uncertain) {
      uncertainShortcodes.add(key);
      continue;
    }
    if (!format && ext!=='.html') format=ext.slice(1);
    if (!shortcodes.has(key)) shortcodes.set(key,[]);
    shortcodes.get(key).push({source,target,...(language&&{language}),...(format&&{format})});
  }
  function shortcodeUnchecked(name) {
    return [...unchecked].some(prefix=>['_shortcodes','shortcodes'].some(dir=>{
      const key='layouts/'+dir+'/'+name;
      return key===prefix || key.startsWith(prefix+'/') || prefix.startsWith(key+'.');
    }));
  }
  const layoutsUnchecked=[...unchecked].some(prefix=>!/\/(?:_markup|_?shortcodes|_?partials)(?:\/|$)/.test(prefix));
  return {files,localLayouts,scopedLayouts,shortcodes,uncertainShortcodes,review,layoutsUnchecked,shortcodeUnchecked};
}
