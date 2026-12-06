import {loadDependency} from './dependencies.mjs';

export const parseYaml = text => loadDependency('yaml').parse(text);
export const parseToml = text => loadDependency('@iarna/toml').parse(text);

function jsonPrefix(text) {
  let depth = 0, quoted = false, escaped = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === '{' || char === '[') depth++;
    else if (char === '}' || char === ']') { if (--depth === 0) return text.slice(0,index + 1); }
  }
  throw new Error('Unclosed JSON front matter.');
}
export function splitFrontMatter(text) {
  const normalized=text.replace(/^\uFEFF/,'');
  const opening=/^(---|\+\+\+)[ \t]*\r?\n/.exec(normalized);
  if (opening) {
    const yaml=opening[1]==='---';
    const closing=yaml?/^---[ \t]*\r?$/gm:/^\+\+\+[ \t]*\r?$/gm;
    closing.lastIndex=opening[0].length;
    const end=closing.exec(normalized);
    if (!end) throw new Error('Unclosed front matter.');
    return {format:yaml?'yaml':'toml',header:normalized.slice(opening[0].length,end.index),body:normalized.slice(closing.lastIndex)};
  }
  if (normalized.startsWith('{') && !normalized.startsWith('{{')) {
    const header=jsonPrefix(normalized);
    return {format:'json',header,body:normalized.slice(header.length)};
  }
  return {format:null,header:'',body:normalized};
}

export function parseFrontMatter(text) {
  const {format,header}=splitFrontMatter(text);
  let value={};
  if (format==='yaml') value=parseYaml(header)??{};
  else if (format==='toml') value=parseToml(header);
  else if (format==='json') value=JSON.parse(header);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Front matter must be an object.');
  const fields = Object.fromEntries(Object.entries(value).map(([key,value]) => [key.toLowerCase(),value]));
  if (Object.hasOwn(fields,'params')) {
    if (Object.prototype.toString.call(fields.params) !== '[object Object]') throw new Error('params must be an object.');
    fields.params = Object.fromEntries(Object.entries(fields.params).map(([key,value]) => [key.toLowerCase(),value]));
  }
  return fields;
}
