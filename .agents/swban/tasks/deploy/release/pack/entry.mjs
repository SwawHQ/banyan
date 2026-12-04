import {parseArguments} from '../../../_shared/arguments.mjs';
import {pack} from './pack.mjs';

try {
  const options = parseArguments({
    command:'deploy/release/pack', positional:{name:'tag'},
    options:[{name:'development'},{name:'output',value:true}]
  },process.argv.slice(2));
  console.log(pack(options));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
