import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {installCliFixture} from '../../../_cli/_tests/fixture.mjs';

const parent = path.join(os.tmpdir(),'swaw/banyan/resource-tests');
let work,entry,server,origin;
let requests = 0;
const hash = body => createHash('sha256').update(body).digest('base64');

function sync(cwd,args) {
  return new Promise((resolve,reject) => {
    execFile(process.execPath,[entry,'sync/resources',...args],{cwd,timeout:10000},(error,stdout,stderr) => {
      if (error && !Number.isInteger(error.code)) return reject(error);
      resolve({status:error?.code ?? 0,stdout,stderr});
    });
  });
}

function externalSite(name,text) {
  const root = path.join(work,name);
  write(root,'assets/deploy/external-resources.toml',text.replaceAll('ORIGIN',origin));
  return root;
}

function write(root,name,body) {
  const file = path.join(root,name);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,body);
}
function snapshot(root) {
  return fs.readdirSync(root,{recursive:true}).sort().flatMap(name => {
    const file = path.join(root,name);
    return fs.statSync(file).isFile() ? [[name,hash(fs.readFileSync(file))]] : [];
  });
}

before(async () => {
  fs.mkdirSync(parent,{recursive:true});
  work = fs.mkdtempSync(path.join(parent,'cli-'));
  const swban = path.join(work,'swban with spaces 树');
  installCliFixture(swban);
  entry = path.join(swban,'tasks/_cli/main.mjs');
  server = createServer((request,response) => {
    requests++;
    response.setHeader('Content-Type','application/json');
    if (request.url === '/json') response.end(JSON.stringify({ModernDistributions:[],details:{version:1},pad:'x'.repeat(2200)}));
    else if (request.url === '/small') response.end('{}');
    else if (request.url === '/empty') response.end();
    else if (request.url === '/bad-json') response.end('invalid JSON');
    else { response.statusCode = 503; response.end('unavailable'); }
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  if (work) fs.rmSync(work,{recursive:true,force:true});
});

test('build leaves external downloads to the explicit sync command',async () => {
  const root = externalSite('build resources','[[resources]]\nid="catalogue"\nsource="ORIGIN/json"\ntarget="assets/catalogue.json"\nvalidators=["json"]\n');
  write(root,'hugo.toml','baseURL="https://example.test/"\n');
  write(root,'layouts/home.html','{{ with resources.Get "catalogue.json" }}{{ .Content | safeHTML }}{{ else }}missing{{ end }}');
  const cli = fileURLToPath(new URL('../../../_cli/main.mjs',import.meta.url));
  const env = {...process.env,HUGO_CACHEDIR:path.join(work,'cache'),HUGO_RESOURCEDIR:path.join(work,'resources')};
  const build = () => promisify(execFile)(process.execPath,[cli,'build'],{cwd:root,env,timeout:15000,windowsHide:true});
  const page = path.join(root,'public/index.html');
  const start = requests;
  await build();
  assert.equal(requests,start);
  assert.match(fs.readFileSync(page,'utf8'),/missing/);
  write(root,'assets/catalogue.json','{"local":true}');
  await build();
  assert.equal(requests,start);
  assert.match(fs.readFileSync(page,'utf8'),/local/);
});

test('external sync uses swban-local TOML, selects ids and requires force to replace files without site npm',async () => {
  const root = externalSite('external success',`[[resources]]
id = "first"
source = "ORIGIN/json"
target = "content/files/data.json"
validators = ["json:details.version", "min-size:2KiB", "max-size:1MB"]
[[resources]]
id = "second"
source = "ORIGIN/json"
target = "assets/second.json"
validators = ["json"]
`);
  const beforeRequests = requests;
  const result = await sync(root,['first']);
  assert.equal(result.status,0,result.stderr);
  assert.equal(requests,beforeRequests+1);
  assert.equal(fs.existsSync(path.join(root,'assets/second.json')),false);
  assert.equal(fs.existsSync(path.join(root,'package.json')),false);
  assert.equal(fs.existsSync(path.join(root,'node_modules')),false);
  const target = path.join(root,'content/files/data.json');
  assert.equal(JSON.parse(fs.readFileSync(target)).details.version,1);
  fs.writeFileSync(target,'local');
  const conflict = await sync(root,['second','first']);
  assert.equal(conflict.status,1);
  assert.match(conflict.stderr,/--force/);
  assert.equal(requests,beforeRequests+1);
  assert.equal(fs.readFileSync(target,'utf8'),'local');
  assert.equal(fs.existsSync(path.join(root,'assets/second.json')),false);
  const refreshed = await sync(root,['--force']);
  assert.equal(refreshed.status,0,refreshed.stderr);
  assert.equal(JSON.parse(fs.readFileSync(target)).details.version,1);
  assert.equal(fs.existsSync(path.join(root,'assets/second.json')),true);
  assert.equal(fs.readdirSync(path.dirname(target)).some(name => name.startsWith('.swban-')),false);
});

test('download or content validation failures leave the existing resource untouched',async () => {
  for (const [index,source,validators] of [
    [0,'/bad-json','["json"]'],[1,'/empty','[]'],[2,'/small','["min-size:2KiB"]'],
    [3,'/json','["max-size:2KiB"]'],[4,'/fail','["json"]'],[5,'/json','["json:absent"]']
  ]) {
    const root = externalSite('external failure '+index,`[[resources]]
id = "item"
source = "ORIGIN${source}"
target = "content/item.json"
validators = ${validators}
`);
    write(root,'content/item.json','original bytes');
    const result = await sync(root,['--force']);
    assert.equal(result.status,1,result.stdout + result.stderr);
    assert.equal(fs.readFileSync(path.join(root,'content/item.json'),'utf8'),'original bytes');
    assert.deepEqual(fs.readdirSync(path.join(root,'content')),['item.json']);
  }
});

test('invalid declarations fail before downloading or writing any selected resource',async () => {
  const item = `id = "item"\n    source = "ORIGIN/json"\n    target = "content/item.json"`;
  const cases = [
    ['duplicate id',`[[resources]]\n${item}\n[[resources]]\n${item}`],
    ['duplicate target',`[[resources]]\n${item}\n[[resources]]\nid = "other"\n    source = "ORIGIN/json"\n    target = "content/item.json"`],
    ['duplicate TOML key',`[[resources]]\n${item}\n    id = "other"`],
    ['invalid validator',`[[resources]]\n${item}\nvalidators = ["max-size:2x"]`],
    ['unsupported field',`[[resources]]\n${item}\n    validator = "json"`],
    ['unknown id',`[[resources]]\n${item}`,'absent']
  ];
  for (const [name,text,id] of cases) {
    const root = externalSite('declaration '+name,text);
    const before = requests;
    const result = await sync(root,id ? [id] : []);
    assert.equal(result.status,1,result.stdout + result.stderr);
    assert.equal(requests,before);
    assert.equal(fs.existsSync(path.join(root,'content')),false);
  }
});

test('external targets cannot escape the site or modify generated output and tool directories',async () => {
  for (const [index,target] of ['../escape.json','public/item.json','.git/item','.agents/item','.agents/swban/item','node_modules/item'].entries()) {
    const root = externalSite('target rejection '+index,`[[resources]]
id = "item"
source = "ORIGIN/json"
target = "${target}"
`);
    const files=snapshot(root);
    const before = requests;
    const result = await sync(root,[]);
    assert.equal(result.status,1,result.stdout + result.stderr);
    assert.equal(requests,before);
    assert.deepEqual(snapshot(root),files);
  }
  const root = externalSite('target link',`[[resources]]
id = "item"
source = "ORIGIN/json"
target = "content/link/item.json"
`);
  const outside = path.join(work,'external target');
  write(outside,'item.json','keep outside');
  fs.mkdirSync(path.join(root,'content'));
  fs.symlinkSync(outside,path.join(root,'content/link'),process.platform === 'win32' ? 'junction' : 'dir');
  try {
    const before = requests;
    assert.equal((await sync(root,[])).status,1);
    assert.equal(requests,before);
    assert.equal(fs.readFileSync(path.join(outside,'item.json'),'utf8'),'keep outside');
  } finally { fs.unlinkSync(path.join(root,'content/link')); }
});
