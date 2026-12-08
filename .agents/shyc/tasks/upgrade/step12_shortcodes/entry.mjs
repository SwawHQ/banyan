import {resolveUpgradeTarget} from '../_shared/target.mjs';
import {inspectShortcodes} from '../_shared/shortcodes.mjs';

try {
  const {target,site,selected}=await resolveUpgradeTarget(process.argv.slice(2),{content:true});
  const shortcodes=inspectShortcodes(target.root,site,undefined,selected);
  console.log(JSON.stringify({target,site,shortcodes},null,2));
} catch (error) {
  console.error(error.message);
  process.exitCode=1;
}
