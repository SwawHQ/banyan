import {resolveUpgradeTarget} from '../_shared/target.mjs';
import {inspectPreflight} from '../_shared/preflight.mjs';

try {
  const {baselineRoot,target,site,selected}=await resolveUpgradeTarget(process.argv.slice(2),{content:true,baseline:true});
  const preflight=inspectPreflight(target.root,site,{selected,baselineRoot,targetVersion:target.version,modulePath:target.module});
  console.log(JSON.stringify({target,site,preflight},null,2));
} catch (error) {
  console.error(error.message);
  process.exitCode=1;
}
