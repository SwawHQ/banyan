import {prepareTools} from '../../_shared/tools/selection.mjs';
import {resolveUpgradeTarget} from '../_shared/target.mjs';
import {inspectGit} from '../_shared/git.mjs';

try {
  const {target,site}=await resolveUpgradeTarget(process.argv.slice(2));
  let git;
  try {
    await prepareTools(['git']);
    git=inspectGit(site);
  } catch (error) {
    git={state:'unavailable',reason:error.message};
    process.exitCode=1;
  }
  console.log(JSON.stringify({target,site,git},null,2));
} catch (error) {
  console.error(error.message);
  process.exitCode=1;
}
