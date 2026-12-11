import fs from 'node:fs';
import {siteTemplates} from './templates.mjs';
import path from 'node:path';
import {versionPattern} from '../../_shared/shycomet.mjs';
import {readModulePin} from './go-module.mjs';
import {packPaths} from '../../_shared/pack-paths.mjs';
import {parseToml} from '../../_shared/parsers.mjs';
import {shycometHeaders,contentInventory,findArchetypesDir} from './content.mjs';

const ignoredTopLevel=new Set(['.git','.tools','node_modules']);
const standardTopLevel=new Set([
  '.agents','.gitattributes','.gitignore','LICENSE','README.md','README.zh-CN.md','README.en.md','README.zh.md','README.ar.md',
  'assets','content','go.mod','go.sum','hugo.toml','i18n','shyc','shyc.cmd'
]);

function compareSemver(left,right) {
  const parts=value=>value.replace(/^v/,'').split('+')[0];
  const a=parts(left), b=parts(right);
  if (!versionPattern.test(a) || !versionPattern.test(b)) return 0;
  const [,coreA,preA]=/^([^-]+)(?:-(.+))?$/.exec(a);
  const [,coreB,preB]=/^([^-]+)(?:-(.+))?$/.exec(b);
  function compareIds(x,y) {
    if (x===y) return 0;
    const nx=/^\d+$/.test(x), ny=/^\d+$/.test(y);
    if (nx && ny) return BigInt(x)<BigInt(y)?-1:1;
    if (nx!==ny) return nx?-1:1;
    return x<y?-1:1;
  }
  const core=coreA.split('.'), other=coreB.split('.');
  for (let i=0;i<core.length;i++) {
    const order=compareIds(core[i],other[i]);
    if (order) return order;
  }
  if (preA===preB) return 0;
  if (!preA || !preB) return preA?-1:1;
  const ids=preA.split('.'), others=preB.split('.');
  for (let i=0;i<Math.min(ids.length,others.length);i++) {
    const order=compareIds(ids[i],others[i]);
    if (order) return order;
  }
  return ids.length-others.length;
}

function listRelativeFiles(dir,skipDirectory,base=dir,out=[]) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
    const full=path.join(dir,entry.name);
    if (entry.isDirectory()) {
      if (entry.name!==skipDirectory) listRelativeFiles(full,skipDirectory,base,out);
    }
    else if (entry.isFile()) out.push(path.relative(base,full).split(path.sep).join('/'));
  }
  return out;
}

function sameTaskFile(left,right) {
  const a=fs.readFileSync(left),b=fs.readFileSync(right);
  if (a.equals(b)) return true;
  // Git checkouts may use different line endings for the same source.
  return !a.includes(0) && !b.includes(0) &&
    a.toString('latin1').replaceAll('\r\n','\n')===b.toString('latin1').replaceAll('\r\n','\n');
}

function inspectTaskPaths(target,site,baselineRoot) {
  const customTasks=[],unverifiedTasks=[],missingFromTarget=[];
  const conflictingTasks=[];
  function walk(rel) {
    for (const entry of fs.readdirSync(path.join(site,rel),{withFileTypes:true})) {
      if (entry.name==='node_modules' && (entry.isDirectory() || entry.isSymbolicLink())) continue;
      const name=rel+'/'+entry.name;
      const reference=fs.lstatSync(path.join(target,name),{throwIfNoEntry:false});
      const label=name+(entry.isDirectory()?'/':'');
      if (reference && reference.isDirectory()!==entry.isDirectory()) {
        conflictingTasks.push(label);
        continue;
      }
      if (reference?.isDirectory() && entry.isDirectory()) {
        walk(name);
      } else {
        if (reference?.isFile() && entry.isFile() &&
            sameTaskFile(path.join(target,name),path.join(site,name))) continue;
        if (!baselineRoot) { unverifiedTasks.push(label); continue; }
        const original=path.join(baselineRoot,name);
        const old=fs.lstatSync(original,{throwIfNoEntry:false});
        if (old?.isDirectory() && entry.isDirectory()) walk(name);
        else if (old?.isFile() && entry.isFile()) {
          if (sameTaskFile(original,path.join(site,name))) {
            if (!reference) missingFromTarget.push(name);
            continue;
          }
          customTasks.push(label);
        } else customTasks.push(label);
      }
    }
  }
  const root='.agents/shyc/tasks';
  const taskRoot=fs.lstatSync(path.join(site,root),{throwIfNoEntry:false});
  if (taskRoot?.isDirectory()) walk(root);
  else if (taskRoot) conflictingTasks.push(root);
  const restoredTasks=[],retiredTasks=[];
  let restorationReview;
  if (baselineRoot) {
    const manifest=path.join(baselineRoot,'pack.toml');
    let selected;
    try { ({selected}=packPaths(parseToml(fs.readFileSync(manifest,'utf8')))); }
    catch { restorationReview='Check which task files the upgrade would restore or retire: the old release file list could not be read from '+manifest+'.'; }
    if (selected) {
      for (const name of missingFromTarget) if (selected(name)) retiredTasks.push(name);
      for (const file of listRelativeFiles(path.join(target,root),'node_modules')) {
        const name=root+'/'+file;
        if (conflictingTasks.some(file=>name.startsWith(file+'/'))) continue;
        if (selected(name) && fs.lstatSync(path.join(baselineRoot,name),{throwIfNoEntry:false})?.isFile() &&
            !fs.lstatSync(path.join(site,name),{throwIfNoEntry:false})) restoredTasks.push(name);
      }
    }
  }
  return {conflictingTasks:conflictingTasks.sort(),customTasks:customTasks.sort(),unverifiedTasks:unverifiedTasks.sort(),restoredTasks:restoredTasks.sort(),retiredTasks:retiredTasks.sort(),...(restorationReview && {restorationReview})};
}

export function listExtraTopLevel(site) {
  if (!fs.existsSync(site)) return [];
  return fs.readdirSync(site,{withFileTypes:true})
    .filter(entry=>!ignoredTopLevel.has(entry.name) && !standardTopLevel.has(entry.name))
    .map(entry=>entry.name+(entry.isDirectory()?'/':''))
    .sort();
}

export function inspectAgentLayer(target,site,baselineRoot) {
  const managed=['shyc','shyc.cmd','.agents/shyc','.agents/skills/shycomet-helper'];
  const willOverwrite=managed
    .filter(item=>fs.existsSync(path.join(site,item)))
    .map(item=>fs.statSync(path.join(site,item)).isDirectory()?item+'/':item);

  const tasks=inspectTaskPaths(target,site,baselineRoot);

  const siteSkillsDir=path.join(site,'.agents/skills');
  const otherSkills=fs.existsSync(siteSkillsDir)
    ? fs.readdirSync(siteSkillsDir,{withFileTypes:true})
      .filter(entry=>entry.name!=='shycomet-helper')
      .map(entry=>'.agents/skills/'+entry.name+(entry.isDirectory()?'/':''))
      .sort()
    : [];

  return {willOverwrite,...tasks,otherSkills};
}

export function inspectPreflight(target,site,{selected=[],baselineRoot,targetVersion,modulePath='github.com/SwawHQ/shycomet/module',archetypesDir=findArchetypesDir(target)}={}) {
  const attention=[], notes=[];

  for (const dir of ['module','_vendor','vendor','themes']) {
    if (fs.existsSync(path.join(site,dir)))
      attention.push({code:'theme-source-directory',path:dir+'/',message:'Found '+dir+'/ in the site. Compare and separate theme source edits when upgrading.'});
  }
  if (fs.existsSync(path.join(site,'hugo.work')))
    attention.push({code:'hugo-work',path:'hugo.work',message:'Found hugo.work local workspace file. Review local Module workspace overrides before switching.'});

  const pin=readModulePin(site,modulePath);
  const exact=pin.replacements.find(rule=>rule.sourceVersion && rule.sourceVersion===pin.version);
  const rule=exact??pin.replacements.find(rule=>!rule.sourceVersion);
  if (rule) {
    const source=modulePath+(rule.sourceVersion?'@'+rule.sourceVersion:'');
    const destination=rule.target+(rule.targetVersion?'@'+rule.targetVersion:'');
    const quotedSite="'"+site.replaceAll("'",process.platform==='win32'?"''":"'\\''")+"'";
    attention.push({code:rule.kind==='local'?'local-replace':'module-replace',path:'go.mod',replacement:rule.target,sourceVersion:rule.sourceVersion,targetVersion:rule.targetVersion,message:'go.mod replaces '+source+' with '+destination+'. After saving the Git baseline and creating the upgrade branch in step01, run shyc upgrade/version/current '+quotedSite+' to identify the official base.'});
  }
  let currentVersion=pin.version;
  if (rule) currentVersion=pin.version && rule.target===modulePath ? rule.targetVersion : null;
  if (currentVersion && targetVersion && compareSemver(currentVersion,targetVersion)>0) {
    attention.push({code:'downgrade',path:'go.mod',current:currentVersion.replace(/^v/,''),target:targetVersion,message:'Site Module version '+currentVersion+' is newer than target starter v'+targetVersion+'.'});
  }

  const moduleDir=archetypesDir?path.dirname(archetypesDir):null;
  const targetLayouts=moduleDir && path.join(moduleDir,'layouts');
  if (!targetLayouts || !fs.statSync(targetLayouts,{throwIfNoEntry:false})?.isDirectory()) {
    attention.push({code:'target-layouts-unchecked',message:'Target layout overrides were not checked. Resolve the target Module layouts in step03_config, then rerun step00_preflight.'});
  }
  const templates=siteTemplates(site);
  for (const message of templates.review) attention.push({code:'site-layouts-unchecked',message});
  if (templates.files.length && targetLayouts && fs.statSync(targetLayouts,{throwIfNoEntry:false})?.isDirectory()) {
    const moduleLayoutSet=new Set(listRelativeFiles(targetLayouts).map(rel=>'layouts/'+rel));
    const shadowed=templates.files.filter(file=>moduleLayoutSet.has(file.target)).map(file=>file.source);
    if (shadowed.length) attention.push({
      code:'shadowed-module-layouts',files:[...new Set(shadowed)].sort(),
      message:'Site templates override target Module files at the same mounted path. Review local changes.'
    });
  }
  const manifest=archetypesDir && path.join(archetypesDir,'shortcodes.toml');
  if (templates.shortcodes.size && manifest && fs.existsSync(manifest)) {
    let definitions={};
    try { definitions=parseToml(fs.readFileSync(manifest,'utf8').replace(/^\uFEFF/,'')); }
    catch { attention.push({code:'target-shortcodes-unchecked',message:'Check TOML syntax and read access for '+manifest+'.'}); }
    const sameName=[];
    for (const [name,sources] of templates.shortcodes) {
      if (Object.hasOwn(definitions,name)) sameName.push(...sources.map(file=>file.source));
    }
    if (sameName.length) attention.push({
      code:'shadowed-shortcodes',files:[...new Set(sameName)].sort(),
      message:'Site templates override target shortcodes. Check their language and output format variants.'
    });
  }

  const agents=inspectAgentLayer(target,site,baselineRoot);
  if (agents.unverifiedTasks.length) {
    attention.push({code:'unverified-shyc-tasks',paths:agents.unverifiedTasks,
      message:'Compare these paths with the old official source before syncing tools. Pass --baseline to identify local changes.'});
  }
  if (agents.conflictingTasks.length) attention.push({code:'conflicting-shyc-task-paths',paths:agents.conflictingTasks,
    message:'File and directory types differ at these paths. Review and preserve site changes before replacing them in step02_tools.'});
  if (agents.retiredTasks.length) attention.push({code:'retired-shyc-tasks',paths:agents.retiredTasks,
    message:'These unchanged official task files are absent from the target starter. Review them for removal in step02_tools.'});
  if (agents.restoredTasks.length) attention.push({code:'restored-shyc-tasks',paths:agents.restoredTasks,
    message:'Syncing the target starter would restore these missing task files. Confirm which should stay deleted.'});
  if (agents.restorationReview) notes.push({code:'task-restoration-unchecked',message:agents.restorationReview});
  if (agents.customTasks.length) {
    attention.push({
      code:'custom-shyc-tasks',
      paths:agents.customTasks,
      message:'Found site-specific task paths under .agents/shyc/tasks/. Preserve them when syncing .agents/shyc/ in step02_tools.'
    });
  }
  if (agents.willOverwrite.length) {
    notes.push({
      code:'tools-will-overwrite',
      paths:agents.willOverwrite,
      message:'Existing starter tool and Skill paths will be overwritten by the target starter in step02_tools. Review local edits via Git history if customized.'
    });
  }
  if (agents.otherSkills.length) {
    notes.push({
      code:'other-skills',
      paths:agents.otherSkills,
      message:'Found additional skills under .agents/skills/. Keep them by default and confirm whether any should be removed or updated.'
    });
  }

  const inventory=contentInventory(site,selected);
  if (inventory.files.length===0) {
    notes.push({code:'no-markdown-found',message:'No Markdown content pages found in confirmed content roots. Confirm source content is exported to Markdown or specify --content <directory>.'});
  }
  for (const message of inventory.review) {
    notes.push({code:'content-source',message});
  }

  const extraTopLevel=listExtraTopLevel(site);
  if (extraTopLevel.length) {
    notes.push({code:'extra-top-level',paths:extraTopLevel,message:'Confirm which of these paths contain original pages before proceeding. Pass --content for each selected source. Review other customizations in step17_custom.'});
    for (const item of extraTopLevel) {
      if (!item.endsWith('/')) continue;
      const dir=path.join(site,item.slice(0,-1));
      if (shycometHeaders(dir)) {
        notes.push({code:'shycomet-output-file',path:item+'_headers',message:'Found a ShyComet-generated _headers in '+item+'. Confirm whether this directory is generated output or also holds source files.'});
      }
    }
  }

  return {paths:{starter:target,moduleDir,contentRoots:inventory.roots},agents,attention,notes,extraTopLevel};
}
