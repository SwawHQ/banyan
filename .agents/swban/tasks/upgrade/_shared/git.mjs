import path from 'node:path';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {toolExecutable} from '../../_shared/tools/operations.mjs';
import {gitEnvironment} from '../../base/git/environment.mjs';

export function inspectGit(site) {
  const env={...gitEnvironment(),LC_ALL:'C',GIT_OPTIONAL_LOCKS:'0',GIT_NO_LAZY_FETCH:'1',GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never'};
  const run=args=>spawnSync(toolExecutable('git'),['-c','core.fsmonitor=false',...args],{cwd:site,env,encoding:'utf8',windowsHide:true,timeout:15000,maxBuffer:16*1024*1024});
  function read(...args) {
    const result=run(args);
    if(result.error)throw result.error;
    if(result.status!==0)throw new Error(result.stderr.trim()||'Could not inspect Git repository.');
    return result.stdout.trimEnd();
  }
  const top=run(['rev-parse','--show-toplevel']);
  if(top.error)throw top.error;
  if(top.status!==0) {
    if(top.stderr.includes('not a git repository'))return {state:'outside-repository',root:null};
    throw new Error(top.stderr.trim()||'Could not determine Git root.');
  }
  const root=fs.realpathSync(top.stdout.trimEnd());
  const topStat=fs.statSync(root,{bigint:true}),siteStat=fs.statSync(site,{bigint:true});
  if(topStat.dev!==siteStat.dev||topStat.ino!==siteStat.ino)return {state:'nested-site',root};

  const status=read('status','--porcelain=v2','--branch','--ahead-behind','--untracked-files=normal','--ignore-submodules=none');
  const lines=status.split('\n');
  const header=name=>lines.find(line=>line.startsWith('# branch.'+name+' '))?.slice(10+name.length);
  const branch=header('head'),commit=header('oid');
  const remotes=read('remote').split('\n').filter(Boolean);
  const result={root,branch:branch==='(detached)'?null:branch,head:commit==='(initial)'?null:commit,
    clean:lines.every(line=>line.startsWith('# ')),remotes,upstream:header('upstream')??null};
  const gitDir=read('rev-parse','--absolute-git-dir');
  const operations={'rebase-merge':'rebase','rebase-apply':'rebase/am',MERGE_HEAD:'merge',
    CHERRY_PICK_HEAD:'cherry-pick',REVERT_HEAD:'revert',sequencer:'sequencer',BISECT_START:'bisect'};
  for(const [marker,operation] of Object.entries(operations)) {
    if(fs.existsSync(path.join(gitDir,marker)))return {...result,state:'in-progress',operation};
  }
  if(!result.head)return {...result,state:'unborn'};
  if(!result.clean)return {...result,state:'dirty'};
  if(!result.branch)return {...result,state:'detached'};
  if(!remotes.length)return {...result,state:'ready'};

  const [remote,ref]=read('for-each-ref','--format=%(upstream:remotename)%09%(upstream:remoteref)','refs/heads/'+branch).split('\t');
  if(!remotes.includes(remote)||!ref)return {...result,state:'no-upstream'};
  // Local tracking refs can be stale. Only the pre-branch fetch verifies the live remote.
  const counts=header('ab')?.match(/^\+(\d+) -(\d+)$/);
  if(!counts)return {...result,state:'remote-unverified'};
  const ahead=Number(counts[1]),behind=Number(counts[2]);
  return {...result,state:ahead||behind?'diverged':'verify-upstream',ahead,behind};
}
