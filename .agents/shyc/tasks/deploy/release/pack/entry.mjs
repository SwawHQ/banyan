import {ensureDependencies} from '../../../_shared/dependencies.mjs';
import {parseArguments} from '../../../_shared/arguments.mjs';
import path from 'node:path';
import {releaseRoot} from '../workspace.mjs';
import {prepareTools} from '../../../_shared/tools/selection.mjs';
import {pack} from './pack.mjs';

try {
  const options = parseArguments({
    command:'deploy/release/pack', positional:{name:'tag'},
    options:[{name:'output',value:true}]
  },process.argv.slice(2));
  await prepareTools(['git']);
  const cwd=releaseRoot();
  await ensureDependencies();
  if (options.output) options.output=path.resolve(options.output);
  console.log(pack({...options,cwd}));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
