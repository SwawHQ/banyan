import {resolveUpgradeTarget} from '../_shared/target.mjs';
import {inspectCustom} from '../_shared/custom.mjs';

try {
  const {target,site}=await resolveUpgradeTarget(process.argv.slice(2));
  const custom=inspectCustom(site);
  console.log(JSON.stringify({target,site,custom},null,2));
} catch (error) {
  console.error(error.message);
  process.exitCode=1;
}
