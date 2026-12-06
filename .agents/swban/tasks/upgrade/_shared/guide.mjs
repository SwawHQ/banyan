import {taskHelp} from '../../help/run.mjs';
import {usageError} from '../../_shared/usage.mjs';

export function runGuide(command) {
  if (process.argv.length > 2) {
    console.error(usageError('Run swban '+command+' without arguments.').message);
    process.exitCode = 1;
  } else {
    console.log(taskHelp(command));
  }
}
