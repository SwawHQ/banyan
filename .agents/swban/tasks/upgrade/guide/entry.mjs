import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {systemLanguage,taskHelp} from '../../help/run.mjs';
import {usageError} from '../../_shared/usage.mjs';

const args=process.argv.slice(2);
if (args.length>1 || (args.length===1 && !['en','zh'].includes(args[0]))) {
  console.error(usageError('Run swban upgrade/guide [en|zh].').message);
  process.exitCode=1;
} else {
  const language=args[0] ?? systemLanguage();
  const upgradeDir=path.dirname(fileURLToPath(new URL('./entry.mjs',import.meta.url)));
  const rootDir=path.dirname(upgradeDir);
  const steps=fs.readdirSync(rootDir,{withFileTypes:true})
    .filter(entry=>entry.isDirectory() && /^step\d+_/.test(entry.name))
    .map(entry=>entry.name)
    .sort();
  const sections=[taskHelp('upgrade',language)];
  for (const step of steps) {
    sections.push('------------------------------------------------------------------------\n'+taskHelp('upgrade/'+step,language));
  }
  console.log(sections.join('\n\n'));
}
