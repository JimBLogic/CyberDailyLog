import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,writeFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifyRetained} from './verify_retained_client.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'cdl-retained-test-'));t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(join(root,'assets'));await mkdir(join(root,'.vite'));
 const manifest=JSON.stringify({'src/index.ts':{file:'assets/index-ABCD1234.js'},'src/prefs.ts':{file:'assets/prefs-ABCD1234.js'}});await writeFile(join(root,'.vite','manifest.json'),manifest);
 const files={'assets/index-ABCD1234.js':'sessionStorage.getItem("__vinext_rsc_initial_reload__")','assets/prefs-ABCD1234.js':'localStorage.getItem("cyberdailylog-watchlist");"cyberdailylog-language";"cyberdailylog-theme"','assets/old-ABCD1234.js':'const fixture=true;'};
 for(const [name,value] of Object.entries(files))await writeFile(join(root,name),value);
 const entry={path:'assets/old-ABCD1234.js',sha256:hash(files['assets/old-ABCD1234.js']),bytes:files['assets/old-ABCD1234.js'].length};
 return {root,report:{schema:'cdl-client-asset-compat-v1',currentManifestSha256:hash(manifest),predecessors:[{manifestSha256:hash('prior'),assets:[entry],unlistedVerifiedIdentical:[],unlistedRetained:[]}],retained:[entry],retainedFiles:1,retainedBytes:entry.bytes,compatibilityBudgetFiles:1,compatibilityBudgetBytes:entry.bytes}};
}
test('valid retained bytes and markers',async t=>{const{root,report}=await fixture(t);assert.equal((await verifyRetained(root,report)).status,'PASS_STATIC_RETAINED_ARTIFACT');});
test('changed prior file fails without rewriting bytes',async t=>{const{root,report}=await fixture(t);await writeFile(join(root,report.retained[0].path),'changed');await assert.rejects(verifyRetained(root,report),/Byte mismatch/);});
test('undeclared injected tracking marker fails',async t=>{const{root,report}=await fixture(t);await writeFile(join(root,'assets/analytics-ABCD1234.js'),'document.cookie');await assert.rejects(verifyRetained(root,report),/Disallowed privacy marker/);});
test('misleading compatibility total fails',async t=>{const{root,report}=await fixture(t);report.retainedBytes=0;await assert.rejects(verifyRetained(root,report),/totals/);});
test('symlink refused without reading target',async t=>{const{root,report}=await fixture(t);await symlink(join(root,'assets/old-ABCD1234.js'),join(root,'assets/link-ABCD1234.js'));await assert.rejects(verifyRetained(root,report),/non-symlink/);});

test('current manifest cannot be empty even with matching digest',async t=>{const{root,report}=await fixture(t);await writeFile(join(root,'.vite','manifest.json'),'{}');report.currentManifestSha256=hash('{}');await assert.rejects(verifyRetained(root,report),/Missing current graph/);});
