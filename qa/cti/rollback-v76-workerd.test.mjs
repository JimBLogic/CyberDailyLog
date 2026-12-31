import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile,readdir} from 'node:fs/promises';
import {resolve,sep,join} from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const dashboard=resolve(process.env.CDL_DASHBOARD??fileURLToPath(new URL('../../dashboard/',import.meta.url)));
const {Miniflare}=createRequire(join(dashboard,'package.json'))('miniflare');
const root=resolve(dashboard,'dist/server');
const modules=Object.fromEntries(await Promise.all((await readdir(root,{recursive:true})).filter(n=>n.endsWith('.js')).map(async n=>[n.split(sep).join('/'),{type:'esm',contents:await readFile(resolve(root,n),'utf8')}])));
if(!process.env.CDL_QA_PREVIOUS_SERVER)throw Error('Set CDL_QA_PREVIOUS_SERVER to the separately verified v76 dist/server directory');
const rollbackRoot=resolve(process.env.CDL_QA_PREVIOUS_SERVER);
if(rollbackRoot===root)throw Error('Previous and candidate server directories must differ');
const rollbackModules=Object.fromEntries(await Promise.all((await readdir(rollbackRoot,{recursive:true})).filter(n=>n.endsWith('.js')).map(async n=>[n.split(sep).join('/'),{type:'esm',contents:await readFile(resolve(rollbackRoot,n),'utf8')}])));
const base='cyberdailylog/native/', stagePrefix=base+'longitudinal-v2/stage/';
const first='CVE-2026-12345', sentinel='CVE-2026-23024', ids=Array.from({length:25},(_,i)=>'CVE-2026-'+(23000+i));
const url='https://native.invalid';
function worker(name,handler){
 return new Miniflare({host:'127.0.0.1',port:0,cf:false,telemetry:{enabled:false},workers:[{config:{name,env:{BUCKET:{type:'r2',name:name+'-r2'}},compatibilityDate:'2026-10-16',compatibilityFlags:['nodejs_compat'],manifest:{mainModule:'index.js',modulesRoot:name.startsWith('rollback-v76')?rollbackRoot:root,modules:name.startsWith('rollback-v76')?rollbackModules:modules}},dev:{outboundService:{type:'fetcher',handler}}}]});
}
async function snapshot(bucket){
 return Object.fromEntries(await Promise.all((await bucket.list()).objects.map(x=>x.key).sort().map(async key=>[key,await(await bucket.get(key)).text()])));
}
async function get(mf,path){const r=await mf.dispatchFetch(url+path);assert.equal(r.status,200,path);return r.json();}
test('compiled v76 rollback: v2 proof is incomplete with or without a previously promoted checkpoint',{timeout:90000},async t=>{
 const now=new Date().toISOString();
 const calls=[];
 const fixture=worker('stage-fixture',async request=>{
  const u=new URL(request.url);calls.push(u.hostname);
  if(u.hostname==='services.nvd.nist.gov')return Response.json({totalResults:1,startIndex:0,resultsPerPage:2000,vulnerabilities:[{cve:{id:first,published:now,lastModified:now,descriptions:[{lang:'en',value:'Synthetic NVD observation'}],metrics:{cvssMetricV31:[{cvssData:{baseScore:9.8,baseSeverity:'CRITICAL',version:'3.1'}}]}}}]});
  if(u.hostname==='www.cisa.gov')return Response.json({count:ids.length,vulnerabilities:ids.map(cveID=>({cveID,vulnerabilityName:'Synthetic KEV fixture',dateAdded:now.slice(0,10),knownRansomwareCampaignUse:'Unknown'}))});
  if(u.hostname==='api.first.org')return Response.json({status:'OK',total:1,data:[{cve:first,epss:'0.8',percentile:'0.99'}]});
  if(u.hostname==='isc.sans.edu')return new Response('<rss><channel><item><title>Fixture</title><pubDate>'+new Date(now).toUTCString()+'</pubDate><link>https://isc.sans.edu/diary/123</link><description>Context</description></item></channel></rss>');
  if(u.hostname==='hn.algolia.com')return Response.json({hits:[{objectID:'123',title:'Fixture',points:12,num_comments:3,created_at:now,url:'https://isc.sans.edu/diary/123'}]});
  throw Error('Unexpected outbound fixture request '+u.hostname);
 });
 let archiveKey,archiveBytes,stageKey,stageBytes,archive,checkpointBytes;
 try{
  const fresh=await get(fixture,'/api/intelligence');
  if(fresh.nativeDaily.attempts[0].started_at<fresh.nativeDaily.scheduledFor){t.skip('Compiled Worker uses actual clock; pre-05:00 Madrid intentionally does not close');return;}
  assert.equal(fresh.nativeDaily.coreComplete,true);
  const bucket=await fixture.getR2Bucket('BUCKET');
  archiveKey=base+'daily/'+fresh.nativeDaily.date+'.json';
  archiveBytes=await(await bucket.get(archiveKey)).text();archive=JSON.parse(archiveBytes);
  assert.equal(archive.nativeRuntime.longitudinalProjection,'received-v1');
  assert.equal(archive.nativeRuntime.longitudinalProofVersion,2);
  const descriptor=archive.nativeRuntime.longitudinalProof;
  assert.ok([0,1,2].includes(descriptor.slot)); assert.equal(descriptor.batch.schema,1);assert.equal(descriptor.batch.algorithm,'SHA-256');
  stageKey=stagePrefix+fresh.nativeDaily.date+'/'+descriptor.slot+'.json';
  stageBytes=await(await bucket.get(stageKey)).text();
  assert.equal(Buffer.byteLength(stageBytes),descriptor.batch.byteLength);
  assert.equal(createHash('sha256').update('CyberDailyLog/native-received-batch/v1\0').update(stageBytes).digest('hex'),descriptor.batch.digest);
  const batch=JSON.parse(stageBytes);assert.equal(batch.publicationId,archive.nativeDaily.publicationId);assert.equal(batch.date,archive.nativeDaily.date);
  assert.equal(batch.rows.length,26);assert.ok(batch.rows.some(x=>x.id===sentinel));assert.ok(!batch.sample.includes(sentinel),'sentinel must be outside capped display selection');
  assert.ok(calls.length>0);
  const fixtureSnapshot=await snapshot(bucket);
  checkpointBytes=Object.entries(fixtureSnapshot).filter(([k])=>k===base+'longitudinal-v1/checkpoint.json'||k.startsWith(base+'longitudinal-v1/checkpoint/'));
  assert.ok(checkpointBytes.some(([k])=>k===base+'longitudinal-v1/checkpoint.json'));

 }finally{await fixture.dispose();}
 for(const withCheckpoint of [false,true]){
 let outbound=0;const mf=worker('rollback-v76-'+withCheckpoint,async()=>{outbound++;return new Response('Unexpected provider request',{status:503});});
 try {
  const bucket=await mf.getR2Bucket('BUCKET');
  await bucket.put(archiveKey,archiveBytes);await bucket.put(stageKey,stageBytes);
  await bucket.put(base+'state-v1.json',JSON.stringify({data:archive,expiresAt:Date.now()-1}));
  if(withCheckpoint)for(const [k,v] of checkpointBytes)await bucket.put(k,v);
  const before=await snapshot(bucket);
  const old=await get(mf,'/api/longitudinal?id='+sentinel);
  const health=await get(mf,'/api/health');
  const daily=await get(mf,'/api/daily?date='+archive.nativeDaily.date);
  assert.equal(health.daily.coreComplete,true);assert.equal(daily.nativeDaily.publicationId,archive.nativeDaily.publicationId);
  assert.deepEqual(await snapshot(bucket),before);assert.equal(outbound,0);
  console.log('ROLLBACK_WITNESS '+JSON.stringify({withCheckpoint,healthCore:health.daily.coreComplete,dailyCore:daily.nativeDaily.coreComplete,archivePublicationUnchanged:true,source:old.source,complete:old.complete,receivedCloses:old.receivedCloses,sampleCloses:old.sampleCloses,invalidSidecars:old.invalidSidecars,missingExpectedSidecars:old.missingExpectedSidecars,sentinel:old.entry,mutation:false,outbound}));
  assert.equal(old.complete,false,'v76 must not certify longitudinal completeness for v2 proof');
  assert.ok(old.missingExpectedSidecars>=1);
  if(withCheckpoint){
   // v76 preserves already-derived checkpoint entries, but its latest
   // expected-v1 sidecar check must mark them provisional/incomplete.
   assert.equal(old.source,'checkpoint');
   assert.equal(old.receivedCloses,1);assert.equal(old.entry.last,archive.nativeDaily.date);
  }else{
   assert.equal(old.source,'archive-replay');assert.equal(old.receivedCloses,0);assert.equal(old.entry,null);
  }
 }finally{await mf.dispose();}
 }
});
