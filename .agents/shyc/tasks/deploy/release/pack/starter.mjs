import {isDeepStrictEqual} from 'node:util';
import {loadDependency} from '../../../_shared/dependencies.mjs';
import {parseFrontMatter,parseToml,splitFrontMatter} from '../../../_shared/parsers.mjs';
import {validPath} from '../../../_shared/pack-paths.mjs';

export function articleSources(manifest) {
  const sources=new Set();
  for (const [target,source] of Object.entries(manifest.readme ?? {})) {
    if (!validPath(target) || !validPath(source)) throw new Error('Invalid README mapping: '+target);
    sources.add(source);
  }
  return sources;
}

function configureToml(source,rule) {
  const desired=parseToml(source);
  let edited=source;
  for (const [key,value] of Object.entries(rule.set ?? {})) {
    const parts=key.split('.');
    if (!parts.every(part=>/^\w+$/.test(part)) || typeof value!=='string') throw new Error('Invalid starter setting: '+key);
    const leaf=parts.pop(), table=parts.join('.');
    let parent=desired;
    for (const part of parts) {
      if (!Object.hasOwn(parent,part) || !parent[part] || typeof parent[part]!=='object' || Array.isArray(parent[part]))
        throw new Error('Missing starter table: '+table);
      parent=parent[part];
    }
    parent[leaf]=value;
    let section='';
    edited=edited.replace(/^[^\r\n]+/gm,line=>{
      if (line.trimStart().startsWith('[')) section=line.match(/^\s*\[([\w.]+)\]\s*(?:#.*)?$/)?.[1] ?? null;
      if (section===table && new RegExp('^'+leaf+'\\s*=').test(line)) return leaf+' = '+JSON.stringify(value);
      return line;
    });
  }
  for (const key of rule.remove ?? []) {
    const parts=key.split('.');
    if (!parts.every(part=>/^\w+$/.test(part))) throw new Error('Invalid starter setting: '+key);
    const leaf=parts.pop(), parent=parts.reduce((node,part)=>node?.[part],desired);
    if (parent && Object.hasOwn(parent,leaf)) delete parent[leaf];
    edited=edited.replace(new RegExp('^'+leaf+'\\.[^\\n]*\\n?','gm'),'');
  }
  // Preserve comments and layout when the text edit gives the requested values.
  try { if (isDeepStrictEqual(parseToml(edited),desired)) return edited; } catch {}
  return loadDependency('@iarna/toml').stringify(desired);
}

export function prepareStarter(files,manifest,selected) {
  function read(name) {
    if (!files.has(name)) throw new Error('Missing starter file: '+name);
    return files.get(name).bytes.toString('utf8');
  }
  function write(name,text) {
    files.set(name,{name,bytes:Buffer.from(text.trimEnd()+'\n'),mode:0o100644});
  }
  for (const [name,rule] of Object.entries(manifest.toml ?? {})) write(name,configureToml(read(name),rule));
  for (const [name,moduleName] of Object.entries(manifest.go_module ?? {})) {
    const source=read(name);
    if (!/^module\s+\S+/m.test(source)) throw new Error('Missing module directive: '+name);
    write(name,source.replace(/^module\s+\S+/m,()=>'module '+moduleName));
  }
  for (const [name,welcome] of Object.entries(manifest.welcome ?? {})) {
    const {format,header}=splitFrontMatter(read(name));
    if (format!=='yaml' || !/^description:.*$/m.test(header)) throw new Error('Missing welcome description: '+name);
    write(name,'---\n'+header.replace(/^description:.*$/m,()=>'description: '+JSON.stringify(welcome))+'---\n\n'+welcome);
  }
  for (const [name,source] of Object.entries(manifest.readme ?? {})) {
    if (files.has(name)) throw new Error('Duplicate starter file: '+name);
    const article=read(source), {title}=parseFrontMatter(article);
    if (typeof title!=='string' || !title) throw new Error('Missing article title: '+source);
    write(name,'# '+title+'\n\n'+splitFrontMatter(article).body.trimStart());
  }
  for (const source of articleSources(manifest)) if (!selected(source)) files.delete(source);
}
