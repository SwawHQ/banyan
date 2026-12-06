import {resolveUpgradeTarget} from '../_shared/target.mjs';
import {inspectTools} from '../_shared/settings.mjs';
import {inspectAgentLayer} from '../_shared/preflight.mjs';

try {
  const {baselineRoot,target,site}=await resolveUpgradeTarget(process.argv.slice(2),{baseline:true});
  const tools=inspectTools(site);
  const agents=inspectAgentLayer(target.root,site,baselineRoot);
  console.log(JSON.stringify({target,site,tools,agents},null,2));
} catch (error) {
  console.error(error.message);
  process.exitCode=1;
}
