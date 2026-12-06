import {resolveUpgradeTarget} from '../_shared/target.mjs';
import {inspectSettings} from '../_shared/settings.mjs';

try {
  const {target,site}=await resolveUpgradeTarget(process.argv.slice(2));
  const {config,languages,dictionaries,review}=inspectSettings(target.root,site);
  console.log(JSON.stringify({target,site,configStatus:config.status,languages,dictionaries,review},null,2));
} catch (error) {
  console.error(error.message);
  process.exitCode=1;
}
