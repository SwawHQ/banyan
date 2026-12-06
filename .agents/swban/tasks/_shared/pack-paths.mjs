export function validPath(name) {
  return typeof name === 'string' && !/[\\:\x00-\x1f]/.test(name) &&
    name.split('/').every(part=>part && !['.','..','.git'].includes(part.toLowerCase()));
}

function paths(manifest,key) {
  const rows = manifest[key];
  if (!Array.isArray(rows) || rows.some(name=>typeof name !== 'string' || !validPath(name.replace(/\/$/,''))))
    throw new Error('Invalid pack.toml list: '+key);
  return rows;
}

export function matches(name,rule) {
  return rule.endsWith('/') ? name.startsWith(rule) : name === rule;
}

export function packPaths(manifest,development=false) {
  const include = paths(manifest,'include').concat(development ? paths(manifest,'development_include') : []);
  const exclude = development ? [] : paths(manifest,'release_exclude');
  const selected = name => include.some(rule=>matches(name,rule)) && !exclude.some(rule=>matches(name,rule));
  return {include,selected};
}
