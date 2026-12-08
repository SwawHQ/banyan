import fs from 'node:fs';
import path from 'node:path';

export function readModulePin(root,modulePath) {
  const file=path.join(root,'go.mod');
  const replacements=[];
  let version=null, block=null, text;
  try { text=fs.readFileSync(file,'utf8'); }
  catch (error) {
    if (error.code==='ENOENT') return {present:false,version,replacements};
    throw error;
  }
  for (const line of text.split(/\r?\n/)) {
    // Keep quoted Go strings intact and discard trailing comments.
    const tokens=line.match(/"(?:\\.|[^"\\])*"|\/\/.*|[()]|(?:[^\s"()/]|\/(?!\/))+/g)??[];
    if (tokens.at(-1)?.startsWith('//')) tokens.pop();
    if (!tokens.length) continue;
    if (tokens[0]===')') { block=null; continue; }
    const directive=block??tokens.shift();
    if (tokens[0]==='(') { block=directive; continue; }
    const unquote=value=>value?.replace(/^"|"$/g,'').replace(/\\(["\\])/g,'$1');
    if (unquote(tokens[0])!==modulePath) continue;
    if (directive==='require') version=unquote(tokens[1])??null;
    if (directive==='replace') {
      const arrow=tokens.indexOf('=>');
      if ((arrow===1 || arrow===2) && tokens[arrow+1]) {
        const targetVersion=unquote(tokens[arrow+2])??null;
        replacements.push({sourceVersion:arrow===2?unquote(tokens[1]):null,target:unquote(tokens[arrow+1]),targetVersion,kind:targetVersion?'module':'local'});
      }
    }
  }
  return {present:true,version,replacements};
}
