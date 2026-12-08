import {resolveUpgradeTarget} from '../_shared/target.mjs';
import {inspectLayouts} from '../_shared/layouts.mjs';

try {
  const {target,site,selected}=await resolveUpgradeTarget(process.argv.slice(2),{content:true});
  const layouts=inspectLayouts(target.root,site,undefined,selected);
  console.log(JSON.stringify({target,site,layouts},null,2));
} catch (error) {
  console.error(error.message);
  process.exitCode=1;
}
