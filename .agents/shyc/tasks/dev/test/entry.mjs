import path from 'node:path';
import {readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {prepareHugo} from '../../base/hugo/run.mjs';
import {execute} from '../../_shared/tools/process.mjs';

if (process.argv.length > 2) throw new Error('Expected: shyc dev/test');
const directory = fileURLToPath(new URL('.', import.meta.url));
const repository = path.resolve(directory, '../../../../..');
await prepareHugo();
const suites = readdirSync(directory, {recursive: true}).filter(name => name.endsWith('.test.mjs')).sort();
if (!suites.length) throw new Error('No ShyComet tests found.');
process.exitCode = await execute(process.execPath, [
  '--test', '--test-concurrency=1', ...suites.map(name => path.join(directory, name))
], {cwd: repository});
