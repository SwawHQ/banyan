import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {gitEnvironment} from '../../../base/git/environment.mjs';
import {toolExecutable} from '../../../_shared/tools/operations.mjs';
import {parseToml} from '../../../_shared/parsers.mjs';
import {versionPattern} from '../../../_shared/banyan.mjs';
import {zip} from '../../../_shared/zip.mjs';
import {prepareStarter} from './starter.mjs';

function validPath(name) {
  return typeof name === 'string' && !/[\\:\x00-\x1f]/.test(name) &&
    name.split('/').every(part=>part && !['.','..','.git'].includes(part.toLowerCase()));
}

function paths(manifest,key) {
  const rows = manifest[key];
  if (!Array.isArray(rows) || rows.some(name=>typeof name !== 'string' || !validPath(name.replace(/\/$/,''))))
    throw new Error('Invalid pack.toml list: '+key);
  return rows;
}

function matches(name,rule) {
  return rule.endsWith('/') ? name.startsWith(rule) : name === rule;
}

export function pack(options) {
  const {destination,archive}=createPack(options);
  return writeArchive(destination,archive);
}

// Releases pack the final commit in the detached worktree before creating its tag.
export function createPack({tag,development=false,output,cwd=process.cwd()},revision) {
  const projectTag = typeof tag === 'string' && tag.startsWith('v') && versionPattern.test(tag.slice(1));
  if ((development && tag) || (!development && !projectTag))
    throw new Error('Use swban deploy/release/pack <vX.Y.Z> or swban deploy/release/pack/dev.');
  const edition = development ? 'development' : tag;
  const destination = path.resolve(cwd,output || 'temp_workspace/banyan-starter-'+(development?'dev':tag)+'.zip');
  if (path.extname(destination).toLowerCase() !== '.zip') throw new Error('Expected a .zip output path.');
  const options = {cwd,env:{...gitEnvironment(),GIT_OPTIONAL_LOCKS:'0',GIT_NO_REPLACE_OBJECTS:'1'},windowsHide:true,maxBuffer:256*1024*1024};
  const git = (args,input) => execFileSync(toolExecutable('git'),args,{...options,input,stdio:['pipe','pipe','pipe']});
  const root = fs.realpathSync(git(['rev-parse','--show-toplevel']).toString().trimEnd());
  options.cwd = root;
  const commit = development ? null : git(['rev-parse','--verify',revision ?? 'refs/tags/'+tag+'^{commit}']).toString().trim();
  if (commit) {
    if (git(['rev-parse','HEAD']).toString().trim() !== commit)
      throw new Error('The working tree supplies the packer. Check out '+tag+' before packing.');
    if (git(['status','--porcelain','--untracked-files=all','--','.agents/swban/','swban','swban.cmd']).length)
      throw new Error('The release packer has local changes. Use a clean swban checkout or run swban deploy/release/pack/dev.');
  }
  const manifest = parseToml((development ? fs.readFileSync(path.join(root,'pack.toml')) : git(['show',commit+':pack.toml'])).toString());
  const include = paths(manifest,'include').concat(development ? paths(manifest,'development_include') : []);
  const exclude = development ? [] : paths(manifest,'release_exclude');
  const selected = name => include.some(rule=>matches(name,rule)) && !exclude.some(rule=>matches(name,rule));
  const outputName = path.relative(root,destination).split(path.sep).join('/');
  if (development && selected(outputName)) throw new Error('Choose an output outside the selected package paths.');
  const files = new Map();
  if (development) {
    const names = git(['ls-files','--cached','--others','--exclude-standard','-z']).toString().split('\0');
    for (const name of new Set(names.filter(selected))) {
      if (!validPath(name)) throw new Error('Invalid archive path: '+name);
      const file = path.join(root,name);
      const stat = fs.lstatSync(file,{throwIfNoEntry:false});
      if (!stat) continue;
      if (!stat.isFile() || fs.realpathSync(file) !== file) throw new Error('Expected a regular source file: '+name);
      files.set(name,{name,bytes:fs.readFileSync(file),mode:0o100000 | (stat.mode & 0o777)});
    }
  } else {
    const rows = git(['ls-tree','-r','-z',commit]).toString().split('\0').filter(Boolean);
    const entries = [];
    for (const row of rows) {
      const tab = row.indexOf('\t'), name = row.slice(tab+1);
      if (!selected(name)) continue;
      const [mode,type,id] = row.slice(0,tab).split(' ');
      if (!validPath(name) || type !== 'blob' || !['100644','100755'].includes(mode))
        throw new Error('Expected a regular source file: '+name);
      entries.push({name,id,mode:parseInt(mode,8)});
    }
    const data = git(['cat-file','--batch'],entries.map(entry=>entry.id+'\n').join(''));
    let offset = 0;
    for (const {name,id,mode} of entries) {
      const end = data.indexOf(10,offset);
      const [object,type,size] = data.toString('ascii',offset,end).split(' ');
      if (object !== id || type !== 'blob') throw new Error('Could not read tagged file: '+name);
      offset = end+1+Number(size);
      files.set(name,{name,mode,bytes:data.subarray(end+1,offset)});
      offset++;
    }
  }
  for (const rule of include) {
    if (![...files.keys()].some(name=>matches(name,rule))) throw new Error('Missing pack.toml input: '+rule);
  }
  prepareStarter(files,edition,development);
  const archive = zip([...files.values()].sort((a,b)=>Buffer.compare(Buffer.from(a.name),Buffer.from(b.name))));
  return {destination,archive};
}

export function writeArchive(destination,archive) {
  fs.mkdirSync(path.dirname(destination),{recursive:true});
  const temporary = destination+'.'+randomUUID()+'.tmp';
  try {
    fs.writeFileSync(temporary,archive,{flag:'wx'});
    fs.renameSync(temporary,destination);
  } finally { fs.rmSync(temporary,{force:true}); }
  return destination;
}
