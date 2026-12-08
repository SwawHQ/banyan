import {checkTool} from '../../../_shared/tools/operations.mjs';

const args=process.argv.slice(2);
try {
  await checkTool('go',args);
} catch (error) { console.error(`[shyc] ${error.message}`); process.exitCode=1; }
