import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { retainClientAssets } from '../scripts/retain-client-assets.mjs';

const file = name => 'assets/' + name + '-aBcD0123.js';
const manifest = (...entries) => Object.fromEntries(entries.map(name => [name,{file:file(name)}]));
const sha = value => createHash('sha256').update(value).digest('hex');
async function sandbox(t) {
  const root = await mkdtemp(join(tmpdir(),'cdl-client-retention-'));
  t.after(() => rm(root,{recursive:true,force:true}));
  return root;
}
async function client(root,name,records,assets) {
  const dir=join(root,name);
  await mkdir(join(dir,'.vite'),{recursive:true});
  await mkdir(join(dir,'assets'));
  await writeFile(join(dir,'.vite','manifest.json'),JSON.stringify(records));
  for (const [path,bytes] of Object.entries(assets)) await writeFile(join(dir,path),bytes);
  return dir;
}
const entries = dir => readdir(join(dir,'assets'));

test('retains exact bytes from two predecessors, preserves current manifest/HTML, and is idempotent',async t=>{
  const root=await sandbox(t);
  const c=await client(root,'current',manifest('current','shared'),{[file('current')]:'new',[file('shared')]:'same'});
  const p=await client(root,'prior',{entry:{file:file('prior'),dynamicImports:['shared']},shared:{file:file('shared')}},{[file('prior')]:'old',[file('shared')]:'same'});
  const o=await client(root,'older',manifest('older','shared'),{[file('older')]:Buffer.from([1,0,2]),[file('shared')]:'same'});
  await writeFile(join(c,'index.html'),'current html');
  await writeFile(join(p,'index.html'),'old HTML not copied');
  const currentManifest=await readFile(join(c,'.vite','manifest.json'));
  const r=await retainClientAssets(c,[p,o]);
  assert.equal(r.filesAdded,2);assert.equal(r.retainedFiles,2);assert.equal(r.bytesAdded,6);
  assert.equal(r.currentManifestSha256,sha(currentManifest));
  assert.deepEqual(await readFile(join(c,file('older'))),Buffer.from([1,0,2]));
  assert.equal(await readFile(join(c,file('prior')),'utf8'),'old');
  assert.equal(await readFile(join(c,file('current')),'utf8'),'new');
  assert.equal(await readFile(join(c,file('shared')),'utf8'),'same');
  assert.deepEqual(await readFile(join(c,'.vite','manifest.json')),currentManifest);
  assert.equal(await readFile(join(c,'index.html'),'utf8'),'current html');
  const again=await retainClientAssets(c,[p,o]);
  assert.equal(again.filesAdded,0);assert.deepEqual(again.retained,r.retained);
});

test('same pathname with different current bytes rejects before any copy',async t=>{
  const root=await sandbox(t);
  const c=await client(root,'current',manifest('z'),{[file('z')]:'current'});
  const p=await client(root,'prior',manifest('a','z'),{[file('a')]:'would copy',[file('z')]:'collision'});
  await assert.rejects(retainClientAssets(c,[p]),/collision/);
  assert.deepEqual(await entries(c),['z-aBcD0123.js']);
});

test('two predecessors conflicting at same immutable filename reject without writes',async t=>{
  const root=await sandbox(t);
  const c=await client(root,'current',manifest('c'),{[file('c')]:'current'});
  const p=await client(root,'prior',manifest('a'),{[file('a')]:'first'});
  const o=await client(root,'older',manifest('a'),{[file('a')]:'second'});
  await assert.rejects(retainClientAssets(c,[p,o]),/collision/);
  assert.deepEqual(await entries(c),['c-aBcD0123.js']);
});

test('missing file or manifest dependency fails before copying',async t=>{
  const root=await sandbox(t);
  const c=await client(root,'current',manifest('c'),{[file('c')]:'current'});
  const p=await client(root,'prior',manifest('missing'),{});
  await assert.rejects(retainClientAssets(c,[p]),/ENOENT/);
  const o=await client(root,'older',{a:{file:file('a'),imports:['missing']}},{[file('a')]:'present'});
  await assert.rejects(retainClientAssets(c,[o]),/Missing Vite manifest dependency/);
  assert.deepEqual(await entries(c),['c-aBcD0123.js']);
});

test('invalid path, un-hashed name and symlink cannot be retained',async t=>{
  const root=await sandbox(t);
  const c=await client(root,'current',manifest('c'),{[file('c')]:'current'});
  const p=await client(root,'prior',{a:{file:'../server/app-aBcD0123.js'}},{});
  await assert.rejects(retainClientAssets(c,[p]),/Invalid manifest asset path/);
  await writeFile(join(p,'.vite','manifest.json'),JSON.stringify({a:{file:'assets/unhashed.js'}}));
  await assert.rejects(retainClientAssets(c,[p]),/Invalid manifest asset path/);
  await writeFile(join(p,'.vite','manifest.json'),JSON.stringify(manifest('a')));
  await symlink(join(c,file('c')),join(p,file('a')));
  await assert.rejects(retainClientAssets(c,[p]),/non-symlink/);
  assert.deepEqual(await entries(c),['c-aBcD0123.js']);
});

test('caps apply before writing, and predecessor count is bounded',async t=>{
  const root=await sandbox(t);
  const c=await client(root,'current',manifest('c'),{[file('c')]:'current'});
  const names=Array.from({length:65},(_,i)=>'p'+i);
  const p=await client(root,'prior',manifest(...names),Object.fromEntries(names.map(name=>[file(name),'x'])));
  await assert.rejects(retainClientAssets(c,[p]),/cap exceeded/);
  const o=await client(root,'older',manifest('large'),{[file('large')]:Buffer.alloc(2*1024*1024+1)});
  await assert.rejects(retainClientAssets(c,[o]),/cap exceeded/);
  await assert.rejects(retainClientAssets(c,[p,o,root]),/one or two/);
  await assert.rejects(retainClientAssets(c,[c]),/distinct/);
  assert.deepEqual(await entries(c),['c-aBcD0123.js']);
});

test('unlisted JS/images must already be byte-identical; fail before copy',async t=>{
  const root=await sandbox(t);
  const c=await client(root,'current',manifest('c'),{[file('c')]:'current'});
  const p=await client(root,'prior',manifest('a'),{[file('a')]:'would copy','assets/old-aBcD0123.js':'unknown JS'});
  await assert.rejects(retainClientAssets(c,[p]),/Unlisted predecessor asset missing or changed/);
  assert.deepEqual(await entries(c),['c-aBcD0123.js']);
  await writeFile(join(c,'assets/old-aBcD0123.js'),'changed JS');
  await assert.rejects(retainClientAssets(c,[p]),/collision/);
  await writeFile(join(c,'assets/old-aBcD0123.js'),'unknown JS');
  const result=await retainClientAssets(c,[p]);
  assert.equal(result.filesAdded,1);
  assert.equal(result.predecessors[0].unlistedVerifiedIdentical[0].sha256,sha('unknown JS'));
});

test('missing unlisted hashed CSS/fonts retained; same-path changed bytes reject',async t=>{
  const root=await sandbox(t);
  const c=await client(root,'current',manifest('c'),{[file('c')]:'current','assets/new-aBcD0123.css':'new CSS'});
  const p=await client(root,'prior',manifest('a'),{[file('a')]:'old JS','assets/old-aBcD0123.css':'old CSS','assets/font-aBcD0123.woff2':'old font'});
  await writeFile(join(c,'assets/font-aBcD0123.woff2'),'changed font');
  await assert.rejects(retainClientAssets(c,[p]),/collision/);
  assert.deepEqual((await entries(c)).sort(),['c-aBcD0123.js','font-aBcD0123.woff2','new-aBcD0123.css']);
  await rm(join(c,'assets/font-aBcD0123.woff2'));
  await writeFile(join(c,'assets/old-aBcD0123.css'),'different CSS under same hash');
  await assert.rejects(retainClientAssets(c,[p]),/collision/);
  assert.deepEqual((await entries(c)).sort(),['c-aBcD0123.js','new-aBcD0123.css','old-aBcD0123.css']);
  await rm(join(c,'assets/old-aBcD0123.css'));
  const r=await retainClientAssets(c,[p]);
  assert.equal(r.filesAdded,3);
  assert.equal(r.predecessors[0].unlistedRetained.length,2);
  assert.equal(await readFile(join(c,'assets/old-aBcD0123.css'),'utf8'),'old CSS');
  assert.equal(await readFile(join(c,'assets/font-aBcD0123.woff2'),'utf8'),'old font');
  const again=await retainClientAssets(c,[p]);
  assert.equal(again.filesAdded,0);
  assert.equal(again.predecessors[0].unlistedRetained.length,0);
  assert.equal(again.predecessors[0].unlistedVerifiedIdentical.length,2);
  assert.equal(again.compatibilityBudgetBytes,r.compatibilityBudgetBytes);
});
