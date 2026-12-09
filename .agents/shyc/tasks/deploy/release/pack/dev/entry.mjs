import {prepareTools} from '../../../../_shared/tools/selection.mjs';
import {ensureDependencies} from '../../../../_shared/dependencies.mjs';
import {parseArguments} from '../../../../_shared/arguments.mjs';
import {pack} from '../pack.mjs';

try {
  const options = parseArguments({
    command:'deploy/release/pack/dev',
    options:[{name:'output',value:true}]
  },process.argv.slice(2));
  await prepareTools(['git']);
  await ensureDependencies();
  console.log(pack({...options,development:true}));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
