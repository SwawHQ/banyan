import fs from 'node:fs';
import path from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {parseToml} from '../../_shared/parsers.mjs';

function readToml(root,file) {
  return parseToml(fs.readFileSync(path.join(root,file),'utf8').replace(/^\uFEFF/,''));
}
function table(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date);
}
function fields(value,prefix='',result=new Map()) {
  for (const [key,entry] of Object.entries(value)) {
    const name = prefix ? prefix+'.'+key : key;
    if (table(entry) && Object.keys(entry).length) fields(entry,name,result);
    else result.set(name.toLowerCase(),{name,entry});
  }
  return result;
}
function normalize(value) {
  if (Array.isArray(value)) return value.map(normalize);
  if (table(value)) return Object.fromEntries(Object.entries(value).map(([key,entry])=>[key.toLowerCase(),normalize(entry)]));
  return value;
}
function compareConfig(expected,actual) {
  const reference = fields(expected), site = fields(actual);
  return {
    missingKeys:[...reference].filter(([key])=>!site.has(key)).map(([,field])=>field.name),
    differentKeys:[...reference].filter(([key,field])=>site.has(key) && !isDeepStrictEqual(normalize(field.entry),normalize(site.get(key).entry))).map(([,field])=>field.name),
    customKeys:[...site].filter(([key])=>!reference.has(key)).map(([,field])=>field.name)
  };
}
function dictionaries(site,languages,requiredKeys,review) {
  return languages.map(lang=>{
    const file = 'i18n/'+lang+'.toml';
    const alternatives = ['yaml','yml','json'].map(ext=>'i18n/'+lang+'.'+ext)
      .filter(candidate=>fs.existsSync(path.join(site,candidate)));
    if (alternatives.length) {
      review.push('Check the translation keys in '+alternatives.join(', ')+'.');
      return {file,status:'review',alternatives};
    }
    if (!fs.existsSync(path.join(site,file))) return {file,status:'missing',missingKeys:requiredKeys};
    let entries;
    try { entries = readToml(site,file); }
    catch { review.push('Check TOML syntax and read access for '+file+'.'); return {file,status:'unreadable'}; }
    const missingKeys = requiredKeys.filter(key=>!Object.hasOwn(entries,key));
    const emptyKeys = requiredKeys.filter(key=>typeof entries[key] === 'string' && !entries[key].trim());
    const structuredKeys = requiredKeys.filter(key=>Object.hasOwn(entries,key) && typeof entries[key] !== 'string');
    const customKeys = Object.keys(entries).filter(key=>!requiredKeys.includes(key));
    if (structuredKeys.length) review.push('Review structured or non-text translations in '+file+'.');
    return {file,status:'compared',missingKeys,emptyKeys,structuredKeys,customKeys};
  });
}

// Compare source declarations. Loading the old site's Hugo modules can download code and update its go.sum.
export function inspectSettings(target,site) {
  const reference = readToml(target,'hugo.toml');
  const keys = Object.keys(readToml(target,'i18n/en.toml'));
  const file = 'hugo.toml', review = [];
  const result = {config:{file,status:'missing'},languages:[],dictionaries:[],review};
  const alternatives = ['config','hugo.yaml','hugo.yml','hugo.json','config.toml','config.yaml','config.yml','config.json']
    .filter(candidate=>fs.existsSync(path.join(site,candidate)));
  if (alternatives.length) {
    result.config = {file,status:'review',alternatives};
    review.push('Resolve the active Hugo configuration from '+alternatives.join(', ')+' before comparing settings and dictionaries.');
    return result;
  }
  if (!fs.existsSync(path.join(site,file))) {
    review.push('Identify the source languages, URLs and settings before creating hugo.toml.');
    return result;
  }
  let source;
  try { source = readToml(site,file); }
  catch { result.config.status='unreadable';review.push('Check TOML syntax and read access for hugo.toml.');return result; }
  const get = (object,key)=>Object.entries(object).find(([name])=>name.toLowerCase()===key)?.[1];
  const general = object=>Object.fromEntries(Object.entries(object).filter(([name])=>name.toLowerCase()!=='languages'));
  result.config = {file,status:'compared',...compareConfig(general(reference),general(source))};
  const config = normalize(source);
  const languages = get(source,'languages') ?? {};
  if (!table(languages) || (config.disablelanguages !== undefined && !Array.isArray(config.disablelanguages))) {
    review.push('Resolve languages and disableLanguages in hugo.toml.');
    return result;
  }
  const disabled = new Set((config.disablelanguages ?? []).map(code=>String(code).toLowerCase()));
  const declared = Object.keys(languages);
  result.config.languageSettings = {};
  for (const code of declared.length ? declared : [config.defaultcontentlanguage ?? 'en']) {
    if (typeof code !== 'string' || !/^[a-z\d]+(?:[-_][a-z\d]+)*$/i.test(code)) {
      review.push('Review the language identifier in hugo.toml: '+String(code));continue;
    }
    if (disabled.has(code.toLowerCase()) || get(languages[code] ?? {},'disabled') === true) continue;
    result.languages.push(code);
    const local = languages[code] ?? {};
    if (!table(local)) { review.push('Review the language settings for '+code+'.');continue; }
    const referenceLanguages=get(reference,'languages') ?? {};
    const expected = get(referenceLanguages,code.toLowerCase());
    // For a language absent from the starter, check only its site-facing identifiers.
    const missingKeys = (expected ? Object.keys(expected) : ['label','locale']).filter(key=>get(local,key.toLowerCase()) === undefined);
    result.config.languageSettings[code] = {missingKeys};
  }
  if (!result.languages.length) review.push('Determine which languages this site enables.');
  const localLanguages=[];
  for (const code of result.languages) {
    const scopes=[config,config.languages?.[code.toLowerCase()]];
    const isDictionary=mount=>/^i18n(?:\/|$)/i.test(path.posix.normalize(String(mount?.target??'').replaceAll('\\','/'))) &&
      (!mount.lang || String(mount.lang).toLowerCase()===code.toLowerCase());
    const custom=scopes.some(scope=>scope?.i18ndir && scope.i18ndir!=='i18n' ||
      scope?.module?.mounts?.some?.(isDictionary));
    const providers=new Set();
    for (const scope of scopes) {
      for (const theme of [scope?.theme??[]].flat()) if (theme) providers.add(theme);
      for (const entry of [scope?.module?.imports??[]].flat()) {
        if (!entry?.path || entry.disable || entry.nomounts) continue;
        // The standard ShyComet Module ships no i18n directory.
        const defaultMounts=!entry.mounts?.length && entry.path!=='github.com/SwawHQ/shycomet/module';
        if (defaultMounts || entry.mounts?.some?.(isDictionary)) providers.add(entry.path);
      }
    }
    if (custom) review.push('Resolve custom i18n directories or mounts for '+code+' before comparing translation keys.');
    if (providers.size) review.push('Check '+code+' translations from themes or Module imports: '+[...providers].join(', ')+'.');
    if (!custom && !providers.size) localLanguages.push(code);
  }
  result.dictionaries=dictionaries(site,localLanguages,keys,review);
  return result;
}

export function inspectTools(site) {
  const required = ['shyc','shyc.cmd','.agents/shyc','.agents/skills/shycomet-helper','.gitattributes'];
  return {
    present: required.filter(item=>fs.existsSync(path.join(site,item))),
    missing: required.filter(item=>!fs.existsSync(path.join(site,item)))
  };
}
