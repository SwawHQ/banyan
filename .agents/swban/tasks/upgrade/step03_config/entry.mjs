import {readModulePin} from '../_shared/go-module.mjs';
import path from 'node:path';
import {resolveUpgradeTarget} from '../_shared/target.mjs';
import {inspectSettings} from '../_shared/settings.mjs';
import {resolveArchetypesDir} from '../_shared/content.mjs';

try {
  const {target,site}=await resolveUpgradeTarget(process.argv.slice(2));
  const {config,languages,review}=inspectSettings(target.root,site);
  const moduleDir=path.dirname(await resolveArchetypesDir(target.root));
  const pin=readModulePin(site,target.module);
  const expected=readModulePin(target.root,target.module).version;
  if (!expected) throw new Error('Missing target Module requirement in the starter go.mod.');
  const goModPresent=pin.present;
  const modulePin={module:target.module,current:pin.version,target:expected,replacements:pin.replacements};
  if (!pin.present) modulePin.status='missing-file';
  else if (!pin.version) modulePin.status='missing-requirement';
  else modulePin.status=pin.version===expected?'matched':'mismatch';
  console.log(JSON.stringify({target,site,paths:{starter:target.root,moduleDir},goModPresent,modulePin,config,languages,review},null,2));
} catch (error) {
  console.error(error.message);
  process.exitCode=1;
}
