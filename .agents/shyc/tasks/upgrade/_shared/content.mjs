import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {isMarkdownFile,relativeName} from '../../_shared/output.mjs';
import {readModulePin} from './go-module.mjs';
import {parseToml} from '../../_shared/parsers.mjs';
import {hugoEnvironment,prepareHugo} from '../../base/hugo/run.mjs';
import {toolExecutable} from '../../_shared/tools/operations.mjs';

// This signature identifies the generated file, not every file beside it.
export function shycometHeaders(dir) {
  const file=path.join(dir,'_headers');
  if (!fs.lstatSync(file,{throwIfNoEntry:false})?.isFile()) return false;
  const fd=fs.openSync(file,'r');
  try {
    const head=Buffer.alloc(160);
    fs.readSync(fd,head,0,head.length,0);
    return head.toString().split(/\r?\n/,1)[0]==="# GENERATED FILE: edit assets/deploy/policy.toml or ShyComet's deployment templates.";
  } finally { fs.closeSync(fd); }
}

export function readSiteToml(site) {
  if (['config','hugo.yaml','hugo.yml','hugo.json','config.toml','config.yaml','config.yml','config.json'].some(name=>fs.existsSync(path.join(site,name)))) return null;
  const file=path.join(site,'hugo.toml');
  if (!fs.existsSync(file)) return null;
  return parseToml(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
}

export function mountTarget(value) {
  return typeof value==='string'?path.posix.normalize(value.replaceAll('\\','/')).replace(/\/$/,''):'';
}

export const configField=(object,key)=>Object.entries(object??{}).find(([name])=>name.toLowerCase()===key)?.[1];

export function siteLanguages(config) {
  const setting=configField(config,'disablelanguages')??[];
  const valid=Array.isArray(setting) && setting.every(code=>typeof code==='string');
  const issue=valid?null:'Check disableLanguages in hugo.toml: expected an array of language codes. Confirm which pages are enabled.';
  const disabled=new Set(valid?setting.map(code=>code.toLowerCase()):[]);
  const languages=Object.entries(configField(config,'languages')??{});
  if (!languages.length) languages.push([configField(config,'defaultcontentlanguage')??'en',{}]);
  const active=languages.filter(([code,scope])=>{
    if (configField(scope,'disabled')===true) disabled.add(code.toLowerCase());
    return !disabled.has(code.toLowerCase());
  });
  return {active,disabled,languages,issue};
}

// Only walk source roots. Unidentified directories, including public/, need the owner's decision.
export function contentInventory(site,selected=[]) {
  const roots=[],review=[],files=new Map();
  let disabled=new Set(), ignorePaths=[];
  const deferred=new Set(), mounted=new Set(), unmappedPages=new Set();
  const activeCodes=new Set();
  let defaultLanguage='en';
  function add(source,target='content',language=defaultLanguage,priority=roots.length,filtered=false) {
    if (typeof source!=='string' || !source.trim()) {review.push('Confirm the content source for '+target+'.');return;}
    const dir=path.resolve(site,source);
    if (!roots.some(root=>root.dir===dir && root.target===target && root.language===language && root.priority===priority)) roots.push({dir,target,language,priority,filtered});
  }
  try {
    const config=readSiteToml(site);
    if (!config) {
      if (!selected.length) review.push('Confirm all Markdown source directories and rerun with --content <directory> for each one.');
    } else {
      const value=configField;
      const languages=siteLanguages(config);
      if (languages.issue) review.push(languages.issue);
      disabled=languages.disabled;
      const active=languages.active;
      for (const [code] of active) activeCodes.add(code.toLowerCase());
      defaultLanguage=String(value(config,'defaultcontentlanguage')??'en').toLowerCase();
      const providers=new Set();
      for (const scope of [config,...active.map(([,settings])=>settings)]) {
        for (const theme of [value(scope,'theme')??[]].flat()) if (theme) providers.add(theme);
        for (const entry of [value(value(scope,'module'),'imports')??[]].flat()) {
          const name=value(entry,'path');
          if (!name || value(entry,'disable') || value(entry,'nomounts')) continue;
          const mounts=value(entry,'mounts')??[];
          for (const mount of mounts) {
            const target=mountTarget(value(mount,'target'));
            if (/^content(?:\/|$)/.test(target) && !disabled.has(String(value(mount,'lang')??'').toLowerCase()))
              providers.add(name+' ('+value(mount,'source')+' → '+target+')');
          }
          if (!mounts.length && name!=='github.com/SwawHQ/shycomet/module') providers.add(name);
        }
      }
      if (providers.size) review.push('Check Markdown pages supplied by these themes or Module imports: '+[...providers].join(', ')+'.');
      const patterns=value(config,'ignorefiles')??[];
      // Resolve literal path fragments here. Hugo evaluates other expressions with Go regexp.
      if (!Array.isArray(patterns) || patterns.some(p=>typeof p!=='string' || !/^[\p{L}\p{N}_ /-]+$/u.test(p))) {
        review.push('Check effective pages with Hugo: ignoreFiles contains a regular expression that requires Hugo evaluation.');
        return {roots:[],files:[],review};
      }
      ignorePaths=patterns;
      let globalContentMounts=false;
      for (const [code,scope] of [[defaultLanguage,config],...languages.languages]) {
        const mounts=(value(value(scope,'module'),'mounts')??[]).filter(m=>/^content(?:\/|$)/.test(mountTarget(value(m,'target'))));
        if (scope===config) globalContentMounts=mounts.length>0;
        for (const mount of mounts) {
          const source=value(mount,'source');
          if ((scope!==config && disabled.has(code.toLowerCase())) || disabled.has(String(value(mount,'lang')??'').toLowerCase())) {
            if (typeof source==='string' && source) deferred.add(path.resolve(site,source));
            continue;
          }
          const rules=Object.keys(mount).filter(key=>!['source','target','lang','disablewatch'].includes(key.toLowerCase()));
          if (rules.length) {
            if (typeof source==='string' && source) deferred.add(path.resolve(site,source));
            const legacy=rules.some(key=>['includefiles','excludefiles'].includes(key.toLowerCase()));
            review.push('Check content mount '+source+' ('+rules.join(', ')+'). '+(legacy?'Migrate the old filters to files. ':'')+'Confirm its effective pages separately.');
          }
          add(source,mountTarget(value(mount,'target')),String(value(mount,'lang')??code).toLowerCase(),roots.length,rules.length>0);
        }
        if (scope!==config && !globalContentMounts && !mounts.length) {
          const dir=value(scope,'contentdir')??value(config,'contentdir')??'content';
          if (disabled.has(code.toLowerCase())) {
            if (typeof dir==='string' && dir) deferred.add(path.resolve(site,dir));
          } else add(dir,'content',code.toLowerCase());
        }
      }
    }
  } catch {if (!selected.length) review.push('Resolve hugo.toml content sources or specify --content directories.');}
  const ignoredName=name=>name.startsWith('.') || name.startsWith('#') || name.endsWith('~');
  const configured=roots.slice();
  if (selected.length) {
    roots.length=0;
    for (const source of selected) {
      const dir=path.resolve(site,source);
      let matched=false;
      for (const mount of configured) {
        if (mount.filtered) continue;
        if (within(mount.dir,dir)) {
          const rel=path.relative(mount.dir,dir);
          matched=true;
          if (!rel.split(path.sep).some(ignoredName))
            add(dir,path.posix.join(mount.target,...rel.split(path.sep)),mount.language,mount.priority);
        } else if (within(dir,mount.dir)) {
          add(mount.dir,mount.target,mount.language,mount.priority);
        }
      }
      if (!matched) {
        if ([...deferred].some(root=>within(root,dir))) continue;
        add(dir,'');
      }
    }
  }
  for (const root of roots) if (root.target) mounted.add(root.dir);
  function ignored(full) {
    return ignorePaths.some(fragment=>full.split(path.sep).join('/').includes(fragment));
  }
  function addPage(full,dest,root) {
    if (!isMarkdownFile(dest)) return;
    const stem=dest.slice(0,-path.posix.extname(dest).length);
    const language=path.posix.extname(stem).slice(1).toLowerCase();
    if (language && disabled.has(language)) return;
    // A selected lower-priority source may be shadowed by an unselected mount.
    if (root.target) {
      for (const mount of configured) {
        if (mount.priority>=root.priority) break;
        if (mount.language!==root.language && !activeCodes.has(language)) continue;
        if (dest!==mount.target && !dest.startsWith(mount.target+'/')) continue;
        const other=path.join(mount.dir,path.posix.relative(mount.target,dest));
        const relativeSource=path.relative(mount.dir,other) || path.basename(other);
        if (other!==full && !relativeSource.split(path.sep).some(ignoredName) && !ignored(other) && fs.statSync(other,{throwIfNoEntry:false})?.isFile()) {
          if (mount.filtered) review.push('Confirm the effective source of '+dest+': the filtered mount '+relativeName(site,other)+' may override '+relativeName(site,full)+'.');
          return;
        }
      }
    }
    const page=files.get(full)??{full,rel:relativeName(site,full),topLevel:false};
    if (!root.target) unmappedPages.add(page.rel);
    page.topLevel ||= /^content\/[^/]+\/_index(?:\.[^/]+)?$/i.test(stem);
    files.set(full,page);
  }
  function within(parent,child) {
    const rel=path.relative(parent,child);
    return rel!=='..' && !rel.startsWith('..'+path.sep) && !path.isAbsolute(rel);
  }
  function walk(dir,virtual,root) {
    for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
      const full=path.join(dir,entry.name),dest=virtual+'/'+entry.name;
      if (entry.name==='.git' || (root.target && ignoredName(entry.name)) || ignored(full) || (!root.target && (deferred.has(full) || mounted.has(full)))) continue;
      if (entry.isSymbolicLink()) {review.push('Confirm linked source '+full+'.');continue;}
      if (entry.isDirectory()) walk(full,dest,root);
      else if (entry.isFile()) addPage(full,dest,root);
    }
  }
  for (const root of roots) {
    const {dir,target}=root;
    if (root.filtered || ignored(dir)) continue;
    if (target && target!=='content' && ignorePaths.some(p=>target.slice('content/'.length).includes(p))) {
      review.push('Confirm the effective pages of mount '+target+' against ignoreFiles.');
      continue;
    }
    const stat=fs.statSync(dir,{throwIfNoEntry:false});
    if (stat?.isFile() && target && target!=='content') {
      if (!ignoredName(path.basename(dir))) addPage(dir,target,root);
      continue;
    }
    if (!stat?.isDirectory()) {review.push('Confirm missing content directory or mount source '+dir+'.');continue;}
    if (!selected.length && shycometHeaders(dir)) {
      review.push('Found a ShyComet-generated _headers in '+dir+'. Confirm whether this directory also contains source pages.');
      continue;
    }
    walk(dir,target,root);
  }
  if (unmappedPages.size) review.push('Confirm the Hugo content mount targets for these pages: '+[...unmappedPages].sort().join(', ')+'.');
  return {roots:[...new Set(roots.filter(root=>!root.filtered).map(root=>root.dir))],files:[...files.values()],review};
}

function mountedArchetypes(target,offline) {
  const modulePath='github.com/SwawHQ/shycomet/module';
  const {version}=readModulePin(target,modulePath);
  if (!version) throw new Error('Missing '+modulePath+' requirement in '+path.join(target,'go.mod'));
  const env={...hugoEnvironment(),HUGO_MODULE_WORKSPACE:'off'};
  if (offline) Object.assign(env,{GOPROXY:'off',HUGO_MODULE_PROXY:'off',GONOPROXY:'none'});
  const result=spawnSync(toolExecutable('hugo'),['config','mounts','--noBuildLock'],{cwd:target,env,encoding:'utf8',windowsHide:true,timeout:offline?15000:120000});
  if (result.error) throw result.error;
  if (result.status!==0) throw new Error(result.stderr.trim() || result.stdout.trim() || 'Hugo could not resolve target Module mounts.');
  for (const block of result.stdout.split(/\r?\n(?=\{)/)) {
    const text=block.trim();
    if (!text.startsWith('{')) continue;
    const mount=JSON.parse(text);
    if (mount.path!==modulePath || mount.version!==version || !mount.dir) continue;
    const dir=path.join(mount.dir,'archetypes');
    if (fs.statSync(dir,{throwIfNoEntry:false})?.isDirectory()) return dir;
  }
  throw new Error('Missing archetypes for '+modulePath+'@'+version+' in target starter mounts.');
}

export function findArchetypesDir(target) {
  const local=path.join(target,'module/archetypes');
  if (fs.statSync(local,{throwIfNoEntry:false})?.isDirectory()) return local;
  try { return mountedArchetypes(target,true); } catch { return null; }
}

export async function resolveArchetypesDir(target) {
  const cached=findArchetypesDir(target);
  if (cached) return cached;
  await prepareHugo();
  return mountedArchetypes(target,false);
}
