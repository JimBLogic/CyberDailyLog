import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile,readdir} from 'node:fs/promises';
import {resolve,sep,join} from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const dashboard=resolve(process.env.CDL_DASHBOARD??fileURLToPath(new URL('../',import.meta.url)));
const {Miniflare}=createRequire(join(dashboard,'package.json'))('miniflare');
const root=resolve(dashboard,'dist/server');
const modules=Object.fromEntries(await Promise.all((await readdir(root,{recursive:true})).filter(n=>n.endsWith('.js')).map(async n=>[n.split(sep).join('/'),{type:'esm',contents:await readFile(resolve(root,n),'utf8')}])));
const base='cyberdailylog/native/', stagePrefix=base+'longitudinal-v2/stage/';
const first='CVE-2026-12345', sentinel='CVE-2026-23024', ids=Array.from({length:25},(_,i)=>'CVE-2026-'+(23000+i));
const url='https://native.invalid';
function worker(name,handler){
 return new Miniflare({host:'127.0.0.1',port:0,cf:false,telemetry:{enabled:false},workers:[{config:{name,env:{BUCKET:{type:'r2',name:name+'-r2'}},compatibilityDate:'2026-10-16',compatibilityFlags:['nodejs_compat'],manifest:{mainModule:'index.js',modulesRoot:root,modules}},dev:{outboundService:{type:'fetcher',handler}}}]});
}
async function snapshot(bucket){
 return Object.fromEntries(await Promise.all((await bucket.list()).objects.map(x=>x.key).sort().map(async key=>[key,await(await bucket.get(key)).text()])));
}
async function get(mf,path){const r=await mf.dispatchFetch(url+path);assert.equal(r.status,200,path);return r.json();}
test('compiled Worker: committed exact stage recovers read-only evidence and checkpoint; missing or changed stage never certifies it',{timeout:90000},async t=>{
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
 let archiveKey,archiveBytes,stageKey,stageBytes,archive;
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
 }finally{await fixture.dispose();}
 for(const variant of ['exact','missing','changed','wrong-slot']){
  let outbound=0;const mf=worker('stage-'+variant,async()=>{outbound++;return new Response('Unexpected provider request',{status:503});});
  try{
   const bucket=await mf.getR2Bucket('BUCKET');await bucket.put(archiveKey,archiveBytes);
   if(variant==='exact')await bucket.put(stageKey,stageBytes);
   if(variant==='changed'){const changed=JSON.parse(stageBytes);changed.rows.find(r=>r.id===sentinel).ransomware=true;await bucket.put(stageKey,JSON.stringify(changed));}
   if(variant==='wrong-slot'){const slot=(archive.nativeRuntime.longitudinalProof.slot+1)%3;await bucket.put(stagePrefix+archive.nativeDaily.date+'/'+slot+'.json',stageBytes);}
   const before=await snapshot(bucket);
   const p=await get(mf,'/api/longitudinal?id='+sentinel);
   assert.equal(p.source,'archive-replay');
   assert.equal(p.complete,variant==='exact',variant);
   assert.equal(p.receivedCloses,variant==='exact'?1:0,variant);
   if(variant==='exact'){assert.equal(p.entry.last,archive.nativeDaily.date);assert.equal(p.entry.inSample,false);}
   else{assert.equal(p.entry,null);if(variant==='changed')assert.ok(p.invalidSidecars>=1);else assert.ok(p.missingExpectedSidecars>=1);}
   // With no latest-state pointer, the health endpoint truthfully reports
   // unavailable presentation (503) while retaining the confirmed core close.
   const healthResponse=await mf.dispatchFetch(url+'/api/health');
   assert.equal(healthResponse.status,503);const health=await healthResponse.json();
   assert.equal(health.persistence.status,'empty');assert.equal(health.daily.coreComplete,true);
   const daily=await get(mf,'/api/daily?date='+archive.nativeDaily.date);assert.equal(daily.nativeDaily.publicationId,archive.nativeDaily.publicationId);
   assert.deepEqual(await snapshot(bucket),before,'read-only APIs mutate nothing: '+variant);
   assert.equal(outbound,0,'GET read-only endpoints must not collect: '+variant);
   if(variant==='exact'){
    const recovered=await get(mf,'/api/intelligence');assert.equal(recovered.nativeDaily.coreComplete,true);
    assert.equal(recovered.nativeDaily.publicationId,archive.nativeDaily.publicationId);
    const recoveredHealth=await get(mf,'/api/health');assert.equal(recoveredHealth.daily.coreComplete,true);assert.equal(recoveredHealth.persistence.status,'ready');
    assert.equal(outbound,0,'staged checkpoint reconciliation must not recollect');
    const after=await snapshot(bucket);
    assert.equal(after[archiveKey],archiveBytes);assert.equal(after[stageKey],stageBytes);
    const again=await get(mf,'/api/longitudinal?id='+sentinel);
    assert.equal(again.source,'checkpoint');assert.equal(again.complete,true);assert.equal(again.receivedCloses,1);assert.equal(again.entry.observations,1);
    assert.deepEqual(await snapshot(bucket),after,'subsequent read does not mutate checkpoint');
   }
  }finally{await mf.dispose();}
 }
});
