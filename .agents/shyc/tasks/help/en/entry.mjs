import {help} from '../run.mjs';

const args=process.argv.slice(2);
try { console.log(help(args,'en')); }
catch (error) { console.error(`[shyc] ${error.message}`); process.exitCode=1; }
