import fs from 'node:fs';
import path from 'node:path';
import {listExtraTopLevel} from './preflight.mjs';

const standardAssets=new Set(['site','deploy']);

function extraChildren(site,dir,covered) {
  const full=path.join(site,dir);
  if (!fs.lstatSync(full,{throwIfNoEntry:false})?.isDirectory()) return [];
  return fs.readdirSync(full,{withFileTypes:true})
    .filter(entry=>!covered.has(entry.name))
    .map(entry=>dir+'/'+entry.name+(entry.isDirectory()?'/':'')).sort();
}

export function inspectCustom(site) {
  const topLevel=listExtraTopLevel(site);
  const extraAssets=extraChildren(site,'assets',standardAssets);
  const extraAgents=extraChildren(site,'.agents',new Set(['skills','shyc']));
  const review=[];
  if (topLevel.length || extraAssets.length || extraAgents.length) {
    review.push('Review remaining paths outside the starter scope. Prefer native ShyComet mechanisms from step01-step16; otherwise inspect the site and target Module source to decide how to migrate or retire them.');
  }
  return {topLevel,extraAssets,extraAgents,review};
}
