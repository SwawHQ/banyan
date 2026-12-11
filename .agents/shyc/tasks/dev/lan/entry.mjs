import {main} from '../../server/run.mjs';
import {workspaceEnvironment} from '../../_shared/workspace.mjs';

Object.assign(process.env,workspaceEnvironment,{HUGO_SHYC_DISABLE_SW:'1'});
await main({lan:true});
