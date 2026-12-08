import {releaseRoot} from '../workspace.mjs';
import {usageError} from '../../../_shared/usage.mjs';
import {parseArguments} from '../../../_shared/arguments.mjs';
import {ensureDependencies} from '../../../_shared/dependencies.mjs';
import {prepareTools} from '../../../_shared/tools/selection.mjs';

export async function main(stage,command='deploy/release/tag'+(stage?'/'+stage:'')) {
  const spec={command,positional:{name:'version'},options:[{name:'check'}]};
  try {
    const args=parseArguments(spec,process.argv.slice(2));
    await prepareTools(['git']);
    const cwd=releaseRoot();
    await ensureDependencies();
    const {versionPattern}=await import('../../../_shared/shycomet.mjs');
    if (!versionPattern.test(args.version)) throw usageError(`Use shyc ${command} <X.Y.Z> [--check].`);
    await prepareTools(['go','hugo']);
    const {release}=await import('./release.mjs');
    const result=release({...args,cwd,stage,savePack:command==='deploy/release'});
    console.log(JSON.stringify(result,null,2));
  } catch(error) { console.error(error.message);process.exitCode=1; }
}
