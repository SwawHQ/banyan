import {help} from '../run.mjs';

const args=process.argv.slice(2);
try { console.log(help(args,'zh')); }
catch (error) { console.error(`[shyc] ${error.message}`); process.exitCode=1; }
