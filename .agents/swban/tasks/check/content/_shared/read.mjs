import fs from 'node:fs/promises';
import path from 'node:path';
import {parseFrontMatter} from '../../../_shared/parsers.mjs';
import {ensureDependencies} from '../../../_shared/dependencies.mjs';
import {readHugoConfig} from '../../../_shared/hugo.mjs';
import {filesUnder,isMarkdownFile,relativeName} from '../../../_shared/output.mjs';

export async function readContent(site) {
  const root = path.resolve(site), config = await readHugoConfig(root), sources = new Set();
  for (const mount of config.module?.mounts ?? []) {
    if ((mount.target ?? '').replaceAll('\\','/').split('/')[0] === 'content') sources.add(path.resolve(root,mount.source));
  }
  // These are the consuming site's mounts. Imported modules remain Hugo-owned.
  const files = new Set(), issues = [];
  for (const source of sources) {
    let stat;
    try { stat = await fs.stat(source); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    const candidates = stat.isDirectory() ? await filesUnder(source) : [source];
    for (const file of candidates) if (isMarkdownFile(file) || /\.html$/i.test(file)) files.add(file);
  }
  if (files.size) await ensureDependencies();
  const records = [];
  for (const file of [...files].sort()) {
    const relativePath = relativeName(root,file);
    try { records.push({relativePath,data:parseFrontMatter(await fs.readFile(file,'utf8'))}); }
    catch (error) { issues.push(`Invalid front matter in ${relativePath}: ${error.message}`); }
  }
  return {records,issues};
}
