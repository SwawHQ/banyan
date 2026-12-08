import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {ensureDependencies} from '../../_shared/dependencies.mjs';
import {readRelease,parseRelease} from '../../_shared/shycomet.mjs';
import {usageError} from '../../_shared/usage.mjs';

function contains(parent,child) {
  const relative=path.relative(parent,child);
  return relative!=='..' && !relative.startsWith('..'+path.sep) && !path.isAbsolute(relative);
}

export function checkUpgradeDirectories(target,site) {
  let boundary=site;
  for (let dir=site;;dir=path.dirname(dir)) {
    if (fs.existsSync(path.join(dir,'.git'))) { boundary=dir; break; }
    if (dir===path.dirname(dir)) break;
  }
  if (contains(boundary,target))
    throw usageError('Place the target starter outside the existing site or its Git worktree. Starter: '+target+'. Boundary: '+boundary+'.');
  if (contains(target,site))
    throw usageError('Select an existing site outside the target starter. Site: '+site+'. Starter: '+target+'.');
}

export async function resolveUpgradeTarget(args,{content=false,baseline=false}={}) {
  const [siteArg,...options]=args;
  if (!siteArg || siteArg.startsWith('-')) throw usageError('Expected one existing site directory.');
  const selected=[];
  let baselineRoot;
  for (let index=0;index<options.length;index+=2) {
    const flag=options[index],dir=options[index+1];
    if (!dir || dir.startsWith('-')) throw usageError('Expected a directory after '+flag+'.');
    if (content && flag==='--content') selected.push(dir);
    else if (baseline && flag==='--baseline' && !baselineRoot) {
      baselineRoot=fs.realpathSync.native(path.resolve(dir));
      if (!fs.statSync(path.join(baselineRoot,'module/go.mod'),{throwIfNoEntry:false})?.isFile() ||
          !fs.statSync(path.join(baselineRoot,'.agents/shyc/tasks'),{throwIfNoEntry:false})?.isDirectory())
        throw usageError('Expected the old official source checkout for --baseline.');
    } else throw usageError('Unexpected argument: '+flag);
  }
  const site=fs.realpathSync.native(path.resolve(siteArg));
  const target=fs.realpathSync.native(fileURLToPath(new URL('../../../../../',import.meta.url)));
  if (!fs.statSync(site).isDirectory()) throw usageError('Expected a site directory.');
  checkUpgradeDirectories(target,site);

  if (baselineRoot && !path.relative(baselineRoot,site)) throw usageError('Select a separate official source for --baseline.');
  await ensureDependencies();
  const release=readRelease();
  const skill=parseRelease(fs.readFileSync(path.join(target,'.agents/skills/shycomet-helper/SKILL.md'),'utf8'));
  if (skill.version!==release.version || skill.module!==release.module)
    throw new Error('The target starter has different shyc and Skill releases.');
  return {target:{root:target,...release},site,selected,baselineRoot};
}
