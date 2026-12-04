import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {gitEnvironment} from '../../base/git/environment.mjs';
import {toolExecutable} from '../../_shared/tools/operations.mjs';
import {skillRoot} from '../../_shared/tools/manifest.mjs';

export function releaseRoot() {
  const top=execFileSync(toolExecutable('git'),['rev-parse','--show-toplevel'],{
    env:gitEnvironment(),encoding:'utf8',windowsHide:true
  }).trimEnd();
  const root=fs.realpathSync.native(top);
  if (path.relative(fs.realpathSync.native(skillRoot),path.join(root,'.agents','swban')) !== '')
    throw new Error('Run the swban belonging to this Git worktree to publish or pack a release.');
  return root;
}
