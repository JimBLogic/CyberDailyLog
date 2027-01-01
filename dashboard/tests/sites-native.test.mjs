import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import {webcrypto} from 'node:crypto';
const dailyContext={exports:{},Intl,Date};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../lib/sites-daily.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,dailyContext);
const context={exports:{},require:path=>path==='./sites-daily'?dailyContext.exports:path==='./native-longitudinal-store'?{invalidateLongitudinalReplay:()=>{},isV2Archive:a=>a?.nativeRuntime?.longitudinalProjection==='received-v1'&&a.nativeRuntime.longitudinalProofVersion===2}:({collectOfficialSources:()=>{throw Error('inject collector')}}),Intl,Date,crypto:webcrypto};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../lib/sites-data.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,context);
const {refreshSitesData:refresh,nativeDashboard:normalize,applySitesScope:scope}=context.exports;
const now=Date.parse('2026-11-06T04:00:00Z');
const result={generatedAt:new Date(now).toISOString(),coverageStart:new Date(now-86400000).toISOString(),coverageEnd:new Date(now).toISOString(),
 vulnerabilities:[{id:'CVE-2026-12345',priorityScore:9,severity:'CRITICAL',cisaKev:true}],
 sourceHealth:['official_cisa_backup','official_nvd_backup','official_epss_backup'].map(source=>({source,status:'healthy',required:source!=='official_epss_backup'}))};
function bucket(){
 const objects=new Map();let revision=0;
 return {objects, async get(k){const v=objects.get(k);return v?{etag:v.etag,json:async()=>JSON.parse(v.value)}:null;},
 async put(k,value,options){const old=objects.get(k);const condition=options?.onlyIf?.etagDoesNotMatch;if(condition==='*'&&old||condition&&old?.etag===condition||options?.onlyIf?.etagMatches&&old?.etag!==options.onlyIf.etagMatches)return null;const v={etag:String(++revision),value};objects.set(k,v);return v;},async delete(k){objects.delete(k);}};
}
test('native mode requires durable storage and performs no uncontrolled upstream collection',async()=>{
 let calls=0;const data=await refresh({bucket:null,collect:async()=>{calls++;return result},now:()=>now});
 assert.equal(calls,0);assert.equal(data.generatedAt,'');assert.equal(data.vulnerabilities.length,0);assert.equal(data.nativeRuntime.storage,'unavailable');
});
test('first collection persists; a fresh reader reuses it without collecting',async()=>{
 const b=bucket();let calls=0;const collect=async()=>{calls++;return result};
 const first=await refresh({bucket:b,collect,now:()=>now});const second=await refresh({bucket:b,collect,now:()=>now+1000});
 assert.equal(calls,1);assert.equal(second.generatedAt,first.generatedAt);assert.equal(second.nativeRuntime.runId,first.nativeRuntime.runId);
 assert.equal(first.dataMode,'sites-native');assert.equal(first.deliveryChain.length,1);assert.equal(first.publicationReliability,null);
 assert.equal(first.coverageState,'limited');assert.equal(first.refreshIntervalMinutes,15);assert.equal(b.objects.size,2);
});
test('failed refresh preserves dates and history and persists a one-minute cooldown',async()=>{
 const b=bucket();await refresh({bucket:b,collect:async()=>result,now:()=>now});
 const data=await refresh({bucket:b,collect:async()=>{throw Error('503')},now:()=>now+16*60000});
 assert.equal(data.generatedAt,result.generatedAt);assert.equal(data.vulnerabilities.length,1);assert.equal(data.history.length,1);
 assert.equal(data.nativeRuntime.lastAttemptOutcome,'failed');assert.equal(data.refreshIntervalMinutes,1);assert.equal(data.coverageState,'insufficient');
 let calls=0;await refresh({bucket:b,collect:async()=>{calls++;return result},now:()=>now+16*60000+1000});assert.equal(calls,0);
});
test('persisted NVD Retry-After prevents another collection across 05:00 Madrid',async()=>{
 const b=bucket(),retryAt=new Date(now+120000).toISOString();
 const partial={...result,sourceHealth:result.sourceHealth.map(row=>row.source==='official_nvd_backup'?{...row,status:'failed',retryAt}:row)};
 const before=await refresh({bucket:b,collect:async()=>partial,now:()=>now-1000});
 assert.equal(before.nextRefreshAt,retryAt);
 let calls=0;
 const collect=async()=>{calls++;return result;};
 const cooled=await refresh({bucket:b,collect,now:()=>now+60000});
 assert.equal(cooled.nativeDaily.coreComplete,false);
 assert.equal(calls,0);
 const recovered=await refresh({bucket:b,collect,now:()=>now+120000});
 assert.equal(recovered.nativeDaily.coreComplete,true);
 assert.equal(calls,1);
});
test('conditional R2 lease prevents concurrent cold-isolate collection',async()=>{
 const b=bucket();let release;const ready=new Promise(r=>release=r);let calls=0;
 const collect=async()=>{calls++;await ready;return result};
 const a=refresh({bucket:b,collect,now:()=>now});const c=refresh({bucket:b,collect,now:()=>now});
 await new Promise(r=>setImmediate(r));release();const data=await Promise.all([a,c]);
 assert.equal(calls,1);assert.equal(data.filter(x=>x.nativeRuntime.lastAttemptOutcome==='busy').length,1);
});
test('unpublished observations create no historical points and retain no fabricated legacy SLO',()=>{
 const first=normalize(result,null,now,true);const second=normalize(result,first,now+3600000,true);
 assert.equal(second.history.length,0);assert.equal(second.ctiSummary,null);assert.equal(second.publicationReliability,null);
});
test('an expired collector cannot overwrite a successor lease',async()=>{
 const b=bucket();const collect=async()=>{await b.put('cyberdailylog/native/refresh-lock-v1.json',JSON.stringify({token:'successor',expiresAt:now+90000}));return result};
 const data=await refresh({bucket:b,collect,now:()=>now});assert.equal(data.nativeRuntime.lastAttemptOutcome,'busy');
 assert.equal(b.objects.has('cyberdailylog/native/state-v1.json'),false);assert.equal(b.objects.has('cyberdailylog/native/refresh-lock-v1.json'),true);
});

test('source scope declares uncollected lanes, including on persisted pre-upgrade reports',()=>{
 const old=normalize(result,null,now,true);const annotated=scope(old);
 assert.equal(annotated.sourceHealth.length,6);assert.equal(annotated.sourceHealth.filter(x=>x.status==='unknown').length,3);
 assert.equal(scope(annotated).sourceHealth.length,6);
 assert.equal(annotated.sourceHealth.find(x=>x.source==='github_advisories').required,false);
});

test('storage failure after source collection returns usable data without claiming persistence',async()=>{
 const b=bucket();const get=b.get;let fail=false;b.get=async k=>{if(fail)throw Error('storage unavailable');return get(k)};
 const data=await refresh({bucket:b,collect:async()=>{fail=true;return result},now:()=>now});
 assert.equal(data.vulnerabilities.length,1);assert.equal(data.nativeRuntime.storage,'unavailable');
 assert.equal(b.objects.has('cyberdailylog/native/state-v1.json'),false);
});

test('an expired cross-isolate lease is replaced with If-Match and releases normally',async()=>{
 const b=bucket();await b.put('cyberdailylog/native/refresh-lock-v1.json',JSON.stringify({token:'crashed',expiresAt:now-1}));
 let calls=0;const data=await refresh({bucket:b,collect:async()=>{calls++;return result},now:()=>now});
 assert.equal(calls,1);assert.equal(data.nativeDaily.coreComplete,true);assert.equal(b.objects.has('cyberdailylog/native/refresh-lock-v1.json'),false);
});
test('the immutable daily archive survives later refreshes without a duplicate publication',async()=>{
 const b=bucket();const first=await refresh({bucket:b,collect:async()=>result,now:()=>now});
 const id=first.nativeDaily.publicationId;
 const second=await refresh({bucket:b,collect:async()=>({...result,generatedAt:new Date(now+16*60000).toISOString()}),now:()=>now+16*60000});
 assert.equal(second.nativeDaily.publicationId,id);assert.equal(second.nativeDaily.attempts.at(-1).outcome,'observed');
 const archived=await(await b.get('cyberdailylog/native/daily/2026-11-06.json')).json();assert.equal(archived.generatedAt,first.generatedAt);
});
test('a silently lost latest-state write is not reported as persistent success',async()=>{
 const b=bucket(),put=b.put;b.put=async(k,v,o)=>k.endsWith('state-v1.json')?null:put(k,v,o);
 const data=await refresh({bucket:b,collect:async()=>result,now:()=>now});assert.equal(data.nativeRuntime.storage,'unavailable');
});

test('a readable complete archive reconciles a crash before the latest-state write',async()=>{
 const b=bucket(),put=b.put;let lose=true;b.put=async(k,v,o)=>k.endsWith('state-v1.json')&&lose?null:put(k,v,o);
 const first=await refresh({bucket:b,collect:async()=>result,now:()=>now});const id=first.nativeDaily.publicationId;assert.ok(id);assert.equal(first.nativeRuntime.storage,'unavailable');
 const key='cyberdailylog/native/daily/2026-11-06.json',original=b.objects.get(key).value;let retryCollections=0;
 // This fixture has no full observations. Core archive recovery remains
 // independent, with explicit missing-v2 evidence, not a new provider read.
 assert.equal(first.nativeRuntime.longitudinalProjection,'received-v1');assert.equal(first.nativeRuntime.longitudinalProofVersion,2);assert.equal(first.nativeRuntime.longitudinalProof,undefined);
 lose=false;const second=await refresh({bucket:b,collect:async()=>{retryCollections++;return result;},now:()=>now+90000});
 assert.equal(second.nativeDaily.publicationId,id);assert.equal(second.nativeDaily.attempts.at(-1).outcome,'published');
 assert.equal(retryCollections,0);assert.equal(b.objects.get(key).value,original);assert.equal(second.nativeRuntime.storage,'persistent');
});
test('an unreadable archive fails closed before contacting upstream and does not create a close',async()=>{
 const b=bucket(),get=b.get;b.get=async k=>{if(k.includes('/daily/'))throw Error('storage failure');return get(k)};
 let collects=0;const data=await refresh({bucket:b,collect:async()=>{collects++;return result},now:()=>now});
 assert.equal(collects,0);assert.equal(data.nativeRuntime.storage,'unavailable');assert.equal(data.vulnerabilities.length,0);assert.equal(data.nativeDaily,undefined);
});
test('health reads do not collect and reject a corrupt archive completeness claim',async()=>{
 const b=bucket();await refresh({bucket:b,collect:async()=>result,now:()=>now});
 assert.equal((await context.exports.sitesHealth(b,now+1000)).daily.coreComplete,true);
 const key='cyberdailylog/native/daily/2026-11-06.json';const archived=await(await b.get(key)).json();archived.sourceHealth[0].status='failed';await b.put(key,JSON.stringify(archived));
 assert.equal((await context.exports.sitesHealth(b,now+1000)).daily.coreComplete,false);
 assert.equal(await context.exports.readDailyArchive(b,'2026-11-06'),null);
});

test('archive distinguishes successful historical closes from incomplete stored bytes',async()=>{
 const b=bucket();const key='cyberdailylog/native/daily/2026-11-06.json';
 await refresh({bucket:b,collect:async()=>result,now:()=>now});
 const original=await(await b.get(key)).json();
 assert.equal((await context.exports.readDailyArchive(b,'2026-11-06')).nativeDaily.policy,'sites-daily-v3');
 const noon=new Date(now+7*3600000).toISOString();
 const after=new Date(now+7*3600000+1000).toISOString();
 for(const daily of [
  {...original.nativeDaily,policy:'sites-daily-v2',scheduledFor:noon,deadlineAt:new Date(now+8*3600000).toISOString(),publishedAt:after,
    attempts:[{...original.nativeDaily.attempts[0],started_at:noon,finished_at:after}]},
  {...original.nativeDaily,date:'2026-11-05'},
  {...original.nativeDaily,attempts:[]},
  {...original.nativeDaily,attempts:[{...original.nativeDaily.attempts[0],started_at:new Date(now+1).toISOString()}]},
 ]){
   await b.put(key,JSON.stringify({...original,nativeDaily:daily}));
   const archived=await context.exports.readDailyArchive(b,'2026-11-06');
   if(daily.policy==='sites-daily-v2')assert.equal(archived.nativeDaily.publishedAt,after);
   else assert.equal(archived,null);
 }
});


test('native operational health, archive closure, and limited coverage are separate facts',async()=>{
 const b=bucket();const complete={...result,sourceHealth:[...result.sourceHealth,{source:'rss_sans_isc',status:'healthy',required:false},{source:'hacker_news',status:'healthy',required:false}]};
 const first=await refresh({bucket:b,collect:async()=>complete,now:()=>now});
 assert.equal(first.pipelineStatus,'operational');assert.equal(first.coverageState,'limited');assert.equal(first.nativeDaily.coreComplete,true);
 const publicView=scope(first);assert.equal(publicView.pipelineStatus,'operational');assert.equal(publicView.sourceHealth.find(row=>row.source==='github_advisories').status,'unknown');
 const nextDay=now+86400000;
 const optionalFailed={...complete,generatedAt:new Date(nextDay).toISOString(),sourceHealth:complete.sourceHealth.map(row=>row.source==='rss_sans_isc'?{...row,status:'failed'}:row)};
 const second=await refresh({bucket:b,collect:async()=>optionalFailed,now:()=>nextDay});
 assert.equal(second.pipelineStatus,'degraded');assert.equal(second.coverageState,'limited');assert.equal(second.nativeDaily.coreComplete,true);assert.match(second.nativeRuntime.lastError,/fuentes opcionales/);
 const health=await context.exports.sitesHealth(b,nextDay+1000);assert.equal(health.daily.coreComplete,true);assert.equal(health.operational.sourceStatus,'degraded');assert.equal(health.operational.coreSourcesComplete,true);assert.equal(health.operational.optionalFailed[0],'rss_sans_isc');assert.equal(health.operational.coverageState,'limited');
 const thirdDay=nextDay+86400000;
 const coreFailed={...complete,generatedAt:new Date(thirdDay).toISOString(),sourceHealth:complete.sourceHealth.map(row=>row.source==='official_nvd_backup'?{...row,status:'failed'}:row)};
 const third=await refresh({bucket:b,collect:async()=>coreFailed,now:()=>thirdDay});
 assert.equal(third.pipelineStatus,'degraded');assert.equal(third.nativeDaily.coreComplete,false);assert.equal(third.history.length,2);
});

test('later observations cannot change the confirmed day counts even when priorities change',async()=>{
 const b=bucket();const key='cyberdailylog/native/daily/2026-11-06.json';
 const first=await refresh({bucket:b,collect:async()=>result,now:()=>now});
 const before=b.objects.get(key).value;assert.equal(first.history[0].aboveThreshold,1);
 const later={...result,generatedAt:new Date(now+16*60000).toISOString(),vulnerabilities:[{id:'CVE-2026-12346',priorityScore:1,severity:'LOW',cisaKev:false}]};
 const second=await refresh({bucket:b,collect:async()=>later,now:()=>now+16*60000});
 assert.equal(second.aboveThreshold,0);assert.equal(second.history[0].aboveThreshold,1);assert.equal(b.objects.get(key).value,before);
 assert.equal(second.nativeDaily.attempts.at(-1).outcome,'observed');
});

test('historical drift is repaired read-only from dated archives without inventing gaps or rewriting originals',async()=>{
 const b=bucket(), stateKey='cyberdailylog/native/state-v1.json';
 const dayResult=(date, count)=>({...result,generatedAt:date+'T04:05:00Z',vulnerabilities:Array.from({length:160},(_,i)=>({id:`CVE-2026-${10000+i}`,priorityScore:i<count?8:1,severity:'HIGH'}))});
 for(const day of ['2026-12-04','2026-12-09','2026-12-23']){
   const time=Date.parse(day+'T04:05:00Z');
   await refresh({bucket:b,collect:async()=>dayResult(day,25),now:()=>time});
 }
 const original=await(await b.get(stateKey)).json();
 const legacy={...original,data:{...original.data,pipelineStatus:'degraded',history:[
   ...original.data.history.map(point=>({...point,aboveThreshold:point.date==='2026-12-04'?28:point.date==='2026-12-09'?27:point.aboveThreshold})),
   {...original.data.history[0],date:'2026-12-18'},{...original.data.history[0],date:'2026-12-19'}],
   nativeRuntime:{...original.data.nativeRuntime,historySource:undefined,historyWindowEnd:undefined,historyReadComplete:undefined}}};
 await b.put(stateKey,JSON.stringify(legacy));
 const before=new Map([...b.objects].map(([key,value])=>[key,value.value]));
 let reads=0;const get=b.get;b.get=async key=>{if(key.includes('/daily/'))reads++;return get(key);};
 const time=Date.parse('2026-12-23T09:00:00Z');
 const data=await context.exports.readPersistedDashboard({bucket:b,now:()=>time});
 assert.equal(data.pipelineStatus,'operational');assert.equal(data.coverageState,'limited');
 assert.equal(data.nativeRuntime.historyReadComplete,true);
 assert.equal(JSON.stringify(data.history.map(p=>[p.date,p.aboveThreshold])),JSON.stringify([['2026-12-04',25],['2026-12-09',25],['2026-12-23',25]]));
 assert.equal(reads,31); // 30-date index + one previous sample
 // Repeated reads in the same isolate are coalesced; only today's archive is rechecked.
 await context.exports.readPersistedDashboard({bucket:b,now:()=>time+1000});assert.equal(reads,32);
 assert.deepEqual(new Map([...b.objects].map(([key,value])=>[key,value.value])),before);
 const next=await refresh({bucket:b,collect:async()=>dayResult('2026-12-23',30),now:()=>time});
 assert.equal(next.aboveThreshold,30);assert.equal(next.history.at(-1).aboveThreshold,25);
 reads=0;await context.exports.readPersistedDashboard({bucket:b,now:()=>time+1000});assert.equal(reads,1);
});

test('failed archive publication leaves no historical point; missing reads are declared, not replaced with stale counts',async()=>{
 const b=bucket(),put=b.put;b.put=async(k,v,o)=>k.includes('/daily/')?null:put(k,v,o);
 const failed=await refresh({bucket:b,collect:async()=>result,now:()=>now});
 assert.equal(failed.nativeDaily.coreComplete,false);assert.equal(failed.history.length,0);assert.equal(failed.pipelineStatus,'degraded');
 const old=normalize(result,null,now,true);old.history=[{date:'2026-11-05',assessed:1,aboveThreshold:1,immediateAttention:1,critical:1,high:0,degraded:false}];
 const unreadable=bucket();
 await unreadable.put('cyberdailylog/native/state-v1.json',JSON.stringify({data:old,expiresAt:now+900000}));
 const get=unreadable.get;unreadable.get=async k=>{if(k.endsWith('2026-11-05.json'))throw Error('archive unavailable');return get(k);};
 const projected=await context.exports.readPersistedDashboard({bucket:unreadable,now:()=>now});
 assert.equal(projected.history.length,0);assert.equal(projected.nativeRuntime.historyReadComplete,false);
});


test('a collector losing its lease during history reconciliation cannot certify or write a staged close',async()=>{
 const b=bucket(),get=b.get;let replaced=false;
 b.get=async key=>{
  if(!replaced&&key.includes('/daily/')&&!key.endsWith('2026-11-06.json')) {
    replaced=true;await b.put('cyberdailylog/native/refresh-lock-v1.json',JSON.stringify({token:'successor',expiresAt:now+120000}));
  }
  return get(key);
 };
 const data=await refresh({bucket:b,collect:async()=>result,now:()=>now});
 assert.equal(data.nativeRuntime.lastAttemptOutcome,'busy');assert.equal(data.nativeDaily,undefined);
 assert.equal(data.pipelineStatus,'degraded');assert.equal(b.objects.has('cyberdailylog/native/state-v1.json'),false);
 assert.equal(b.objects.has('cyberdailylog/native/daily/2026-11-06.json'),false);
});

test('v1 count-only history is cheap on public reads, upgraded only on the next normal collection',async()=>{
 const b=bucket(),stateKey='cyberdailylog/native/state-v1.json';
 const nextDay=now+86400000;
 await refresh({bucket:b,collect:async()=>result,now:()=>now});
 const day2={...result,generatedAt:new Date(nextDay).toISOString()};
 await refresh({bucket:b,collect:async()=>day2,now:()=>nextDay});
 const saved=await(await b.get(stateKey)).json();
 saved.data.nativeRuntime.historySource='canonical-archives-v1';
 saved.data.history=saved.data.history.map(point=>{const legacy={...point};delete legacy.closure;return legacy});
 await b.put(stateKey,JSON.stringify(saved));
 let reads=0;const get=b.get;b.get=async k=>{if(k.includes('/daily/'))reads++;return get(k)};
 const projected=await context.exports.readPersistedDashboard({bucket:b,now:()=>nextDay+1000});
 assert.equal(reads,2); // today + previous sample once per pair
 assert.equal(projected.nativeRuntime.historySource,'canonical-archives-v1');
 assert.equal(projected.history[0].closure,undefined);
 assert.ok(projected.history[1].closure);
 assert.equal((await(await b.get(stateKey)).json()).data.history[0].closure,undefined);
 const next=nextDay+86400000;
 let collects=0;const updated=await refresh({bucket:b,collect:async()=>{collects++;return {...result,generatedAt:new Date(next).toISOString()}},now:()=>next});
 assert.equal(collects,1);assert.equal(updated.nativeRuntime.historySource,'canonical-archives-v2');
 assert.equal(updated.history.length,3);assert.ok(updated.history.every(row=>row.closure?.publishedAt));
 reads=0;const nextView=await context.exports.readPersistedDashboard({bucket:b,now:()=>next+1000});
 assert.equal(reads,2);assert.equal(nextView.history.length,3);
 reads=0;await context.exports.readPersistedDashboard({bucket:b,now:()=>next+2000});assert.equal(reads,1);
});

test('a corrupt archive does not become a verified missing day or close',async()=>{
 const b=bucket(),stateKey='cyberdailylog/native/state-v1.json';
 await refresh({bucket:b,collect:async()=>result,now:()=>now});
 const state=await(await b.get(stateKey)).json();
 const key='cyberdailylog/native/daily/2026-11-06.json';
 const old=await(await b.get(key)).json(); old.nativeDaily.publicationId='corrupt';await b.put(key,JSON.stringify(old));
 const projected=await context.exports.readPersistedDashboard({bucket:b,now:()=>now+1000});
 assert.equal(projected.history.length,0);assert.equal(projected.nativeRuntime.historyReadComplete,false);
 assert.equal(await context.exports.readDailyArchive(b,'2026-11-06'),null);
 assert.equal((await(await b.get(stateKey)).json()).data.nativeDaily.publicationId,state.data.nativeDaily.publicationId);
});

test('archive publication survives a stale latest-state pointer in read-only presentation',async()=>{
 const b=bucket(),stateKey='cyberdailylog/native/state-v1.json';
 const day1=await refresh({bucket:b,collect:async()=>result,now:()=>now});
 const state1=await(await b.get(stateKey)).json();
 const next=now+86400000;
 const day2=await refresh({bucket:b,collect:async()=>({...result,generatedAt:new Date(next).toISOString()}),now:()=>next});
 // Simulate a crash after the new archive but before advancing the state pointer.
 await b.put(stateKey,JSON.stringify(state1));
 const before=b.objects.get(stateKey).value;
 const projected=await context.exports.readPersistedDashboard({bucket:b,now:()=>next+1000});
 assert.equal(projected.nativeDaily.publicationId,day2.nativeDaily.publicationId);
 assert.equal(projected.generatedAt,day1.generatedAt);
 assert.equal(projected.nativeRuntime.runId,day1.nativeRuntime.runId);
 assert.equal(projected.history.length,2);
 assert.equal(b.objects.get(stateKey).value,before);
});

test('sample comparison is precise, bounded, and only compares verified daily samples',async()=>{
 const b=bucket(),next=now+86400000;
 const row=(id,score,epssScore)=>({id,priorityScore:score,severity:'HIGH',epssScore,cisaKev:false,knownExploited:false,knownRansomwareUse:false,cvssScore:8});
 const first={...result,vulnerabilities:[row('CVE-2026-12345',8,null),row('CVE-2026-12346',3,0)]};
 const second={...result,generatedAt:new Date(next).toISOString(),vulnerabilities:[row('CVE-2026-12345',9,0.2),row('CVE-2026-12347',3,null)]};
 await refresh({bucket:b,collect:async()=>first,now:()=>now});
 await refresh({bucket:b,collect:async()=>second,now:()=>next});
 const data=await context.exports.readPersistedDashboard({bucket:b,now:()=>next+1000});
 const comparison=JSON.parse(JSON.stringify(data.nativeSampleComparison));
 const flags={cvssScore:8,cisaKev:false,knownExploited:false,knownRansomwareUse:false};
 assert.deepEqual(comparison,{basis:'verified-daily-samples',previousDate:'2026-11-06',currentDate:'2026-11-07',previousCount:2,currentCount:2,entered:1,left:1,retained:1,changedPriority:1,changedEvidence:1,
  changes:[{id:'CVE-2026-12345',before:{...flags,priorityScore:8,epssScore:null},after:{...flags,priorityScore:9,epssScore:0.2}}]});
 const prior=await context.exports.readDailyArchive(b,'2026-11-06'),current=await context.exports.readDailyArchive(b,'2026-11-07');
 const compare=context.exports.compareNativeSamples;
 assert.equal(compare({...current,vulnerabilities:[current.vulnerabilities[0],current.vulnerabilities[0]]},prior),null);
 assert.equal(compare({...current,nativeDaily:{...current.nativeDaily,publicationId:'broken'}},prior),null);
 assert.equal(compare({...current,vulnerabilities:[{...current.vulnerabilities[0],priorityScore:11},current.vulnerabilities[1]]},prior),null);
 assert.equal(compare(prior,current),null);
 let reads=0;const get=b.get;b.get=async k=>{if(k.includes('/daily/'))reads++;return get(k)};
 await context.exports.readPersistedDashboard({bucket:b,now:()=>next+2000});assert.equal(reads,1);
});

const sampleRow = {
 id:'CVE-2026-34567', priorityScore:0.5, cvssScore:null, epssScore:null, severity:'UNKNOWN',
 cisaKev:false, knownExploited:false, knownRansomwareUse:false,
};
async function samplePair(first,second) {
 const b=bucket(), next=now+2*86400000;
 for (const [at,vulnerabilities] of [[now,first],[next,second]]) {
   const collect=async()=>({...result,generatedAt:new Date(at).toISOString(),vulnerabilities});
   await refresh({bucket:b,collect,now:()=>at});
 }
 return {b,next,prior:await context.exports.readDailyArchive(b,'2026-11-06'),
   current:await context.exports.readDailyArchive(b,'2026-11-08')};
}

test('retained CVE details use dated closes across gaps, preserve zero and ignore later observations',async()=>{
 const zero={...sampleRow,epssScore:0}, stable={...sampleRow,id:'CVE-2026-34568'};
 const flagged={...sampleRow,id:'CVE-2026-34569',priorityScore:5.5,cisaKev:true,knownExploited:true};
 const {b,next,prior,current}=await samplePair([sampleRow,stable,flagged],[
   {...flagged,knownRansomwareUse:true,priorityScore:7.5},zero,{...stable,title:'new title'},
 ]);
 const later=next+16*60000;
 await refresh({bucket:b,collect:async()=>({...result,generatedAt:new Date(later).toISOString(),vulnerabilities:[stable]}),now:()=>later});
 const data=await context.exports.readPersistedDashboard({bucket:b,now:()=>later+1});
 assert.equal(data.vulnerabilities.length,1);
 const change=data.nativeSampleComparison;
 assert.equal(change.previousDate,'2026-11-06');
 assert.equal(change.currentDate,'2026-11-08');
 assert.equal(change.retained,3);
 assert.equal(change.changedPriority,1);
 assert.equal(change.changedEvidence,2);
 assert.equal(change.changes.length,2);
 assert.equal(change.changes[0].id,flagged.id);
 assert.equal(change.changes[0].before.knownRansomwareUse,false);
 assert.equal(change.changes[0].after.knownRansomwareUse,true);
 assert.equal(change.changes[1].id,sampleRow.id);
 assert.equal(change.changes[1].before.epssScore,null);
 assert.equal(change.changes[1].after.epssScore,0);
 const same=context.exports.compareNativeSamples({...current,vulnerabilities:prior.vulnerabilities},prior);
 assert.equal(same.changes.length,0);
 assert.equal(same.changedEvidence,0);
 assert.equal(same.changedPriority,0);
});

test('archive comparisons reject malformed evidence or inconsistent sample counts in either close',async()=>{
 const {prior,current}=await samplePair([sampleRow],[sampleRow]);
 const compare=context.exports.compareNativeSamples;
 for (const patch of [
   {epssScore:-1},{epssScore:1.1},{epssScore:'0'},{epssScore:NaN},{cvssScore:11},{cvssScore:-1},
   {cvssScore:undefined},{cisaKev:0},{knownExploited:null},{knownRansomwareUse:'false'},
 ]) {
   const vulnerabilities=[{...sampleRow,...patch}];
   assert.equal(compare({...current,vulnerabilities},prior),null);
   assert.equal(compare(current,{...prior,vulnerabilities}),null);
 }
 for (const patch of [{assessed:2},{aboveThreshold:1},{immediateAttentionCount:1},{minimumPriority:4}]) {
   assert.equal(compare({...current,...patch},prior),null);
   assert.equal(compare(current,{...prior,...patch}),null);
 }
});

test('explicit timing verification scans archives without source collection or storage writes',async()=>{
 const b=bucket(),stateKey='cyberdailylog/native/state-v1.json',newDay=now+86400000;
 await refresh({bucket:b,collect:async()=>result,now:()=>now});
 await refresh({bucket:b,collect:async()=>({...result,generatedAt:new Date(newDay).toISOString()}),now:()=>newDay});
 const saved=await(await b.get(stateKey)).json();
 saved.data.nativeRuntime.historySource='canonical-archives-v1';
 saved.data.history=saved.data.history.map(p=>{const copy={...p};delete copy.closure;return copy});
 await b.put(stateKey,JSON.stringify(saved));
 const before=new Map([...b.objects].map(([k,v])=>[k,v.value]));
 let reads=0;const get=b.get;b.get=async k=>{if(k.includes('/daily/'))reads++;return get(k)};
 const full=await context.exports.readPersistedDashboard({bucket:b,now:()=>newDay+1000,verifyTiming:true,includeComparison:false});
 assert.equal(reads,30);assert.equal(full.nativeRuntime.historySource,'canonical-archives-v2');
 assert.equal(full.history.length,2);assert.ok(full.history.every(p=>p.closure?.publishedAt));
 assert.equal(full.nativeSampleComparison,undefined);
 reads=0;await context.exports.readPersistedDashboard({bucket:b,now:()=>newDay+2000,verifyTiming:true,includeComparison:false});
 assert.equal(reads,1);
 reads=0;const warmed=await context.exports.readPersistedDashboard({bucket:b,now:()=>newDay+3000,includeComparison:false});
 assert.equal(reads,1);assert.equal(warmed.nativeRuntime.historySource,"canonical-archives-v2");
 assert.deepEqual(new Map([...b.objects].map(([k,v])=>[k,v.value])),before);
});

// A v2 derived history index is an optimization, not authority to
// permanently certify old absences or normalize corrupt counts.
async function indexedGapFixture(){
 const b=bucket(),late=bucket(),stateKey='cyberdailylog/native/state-v1.json';
 const first=now,mid=now+86400000,end=now+2*86400000;
 const collectAt=time=>async()=>({...result,generatedAt:new Date(time).toISOString()});
 await refresh({bucket:b,collect:collectAt(first),now:()=>first});
 await refresh({bucket:late,collect:collectAt(mid),now:()=>mid});
 await refresh({bucket:b,collect:collectAt(end),now:()=>end});
 const lateKey='cyberdailylog/native/daily/2026-11-07.json';
 return {b,late,lateKey,stateKey,end};
}
function snapshotBytes(b){return JSON.stringify([...b.objects.entries()]);}
function trackHistoryReads(b){let reads=0;const get=b.get;b.get=async k=>{if(k.includes('/daily/'))reads++;return get(k)};return {get count(){return reads;},reset(){reads=0;}};}

test('explicit v2 history audit discovers genuine late archive, coalesces repeated reads, and never rewrites storage',async()=>{
 const {b,late,lateKey,end}=await indexedGapFixture();
 const reads=trackHistoryReads(b),read=options=>context.exports.readPersistedDashboard({bucket:b,now:()=>end+1000,includeComparison:false,...options});
 const prior=await read({});
 assert.equal(prior.nativeRuntime.historySource,'canonical-archives-v2');
 assert.equal(JSON.stringify(prior.history.map(row=>row.date)),JSON.stringify(['2026-11-06','2026-11-08']));
 assert.equal(reads.count,1,'ordinary valid cached index remains inexpensive');
 // Model a genuine previously retained immutable receipt becoming available;
 // no application read writes it or manufactures an observation for that date.
 b.objects.set(lateKey,late.objects.get(lateKey));
 const before=snapshotBytes(b);
 reads.reset();const verified=await read({verifyTiming:true});
 assert.equal(reads.count,30,'explicit audit visits exactly the date-bounded archive window');
 assert.equal(JSON.stringify(verified.history.map(row=>row.date)),JSON.stringify(['2026-11-06','2026-11-07','2026-11-08']));
 assert.equal(verified.nativeRuntime.historyReadComplete,true);
 reads.reset();assert.equal((await read({verifyTiming:true})).history.length,3);assert.equal(reads.count,1);
 reads.reset();assert.equal((await read({})).history.length,3);assert.equal(reads.count,1,'same isolate uses the verified warm index');
 assert.equal(snapshotBytes(b),before);
});

test('malformed cached v2 index is replayed rather than deduplicated or silently trusted',async()=>{
 const {b,stateKey,end}=await indexedGapFixture();
 const baseline=JSON.parse(b.objects.get(stateKey).value);
 const original=JSON.stringify(baseline.data.history);
 for(const tamper of [
   points=>points.push({...points[0]}),
   points=>{points[0].critical=points[0].assessed+1;},
   points=>{points[0].closure.publicationId=points[1].closure.publicationId;},
   points=>{delete points[0].closure;},
   points=>{points[0].date='2026-01-01';},
   points=>{points[0].immediateAttention=points[0].aboveThreshold+1;},
 ]){
   const copy=bucket();for(const [k,v] of b.objects)copy.objects.set(k,{...v});
   const corrupt=JSON.parse(JSON.stringify(baseline));tamper(corrupt.data.history);
   copy.objects.set(stateKey,{...copy.objects.get(stateKey),value:JSON.stringify(corrupt)});
   const before=snapshotBytes(copy),reads=trackHistoryReads(copy);
   const restored=await context.exports.readPersistedDashboard({bucket:copy,now:()=>end+1000,includeComparison:false});
   assert.equal(restored.nativeRuntime.historyReadComplete,true);
   assert.equal(JSON.stringify(restored.history),original,'a derived cache is never a substitute for conflicting sources');
   assert.equal(reads.count,30);assert.equal(snapshotBytes(copy),before);
 }
});

test('an explicit timing audit detects structurally plausible cached count drift and does not change archive bytes',async()=>{
 const {b,stateKey,end}=await indexedGapFixture();
 const state=JSON.parse(b.objects.get(stateKey).value);
 // The previous point remains structurally valid but not equal to the genuine archive.
 state.data.history[0].aboveThreshold=0;state.data.history[0].immediateAttention=0;
 b.objects.set(stateKey,{...b.objects.get(stateKey),value:JSON.stringify(state)});
 const reads=trackHistoryReads(b),before=snapshotBytes(b);
 const read=options=>context.exports.readPersistedDashboard({bucket:b,now:()=>end+1000,includeComparison:false,...options});
 assert.equal((await read({})).history[0].aboveThreshold,0,'ordinary read is not a continuous whole-history audit');
 assert.equal(reads.count,1);reads.reset();
 assert.equal((await read({verifyTiming:true})).history[0].aboveThreshold,1);
 assert.equal(reads.count,30);assert.equal(snapshotBytes(b),before);
});

test('an archived receipt reused across dates cannot create two independent confirmed history points',async()=>{
 const {b,late,lateKey,end}=await indexedGapFixture();
 const first=JSON.parse(b.objects.get('cyberdailylog/native/daily/2026-11-06.json').value);
 const duplicate=JSON.parse(late.objects.get(lateKey).value);
 duplicate.nativeDaily.publicationId=first.nativeDaily.publicationId;
 duplicate.nativeDaily.attempts[0].publication_id=first.nativeDaily.publicationId;
 b.objects.set(lateKey,{...late.objects.get(lateKey),value:JSON.stringify(duplicate)});
 const before=snapshotBytes(b);
 const verified=await context.exports.readPersistedDashboard({bucket:b,now:()=>end+1000,includeComparison:false,verifyTiming:true});
 assert.equal(verified.nativeRuntime.historyReadComplete,false);
 assert.equal(JSON.stringify(verified.history.map(row=>row.date)),JSON.stringify(['2026-11-08']));
 assert.equal(snapshotBytes(b),before);
});

test('an incomplete explicit audit remains incomplete on warm ordinary reads without repeated scans',async()=>{
 const {b,end}=await indexedGapFixture();
 const damaged='cyberdailylog/native/daily/2026-11-06.json';
 b.objects.set(damaged,{...b.objects.get(damaged),value:'invalid stored receipt'});
 const reads=trackHistoryReads(b),before=snapshotBytes(b);
 const read=options=>context.exports.readPersistedDashboard({bucket:b,now:()=>end+1000,includeComparison:false,...options});
 const checked=await read({verifyTiming:true});assert.equal(checked.nativeRuntime.historyReadComplete,false);
 assert.equal(checked.history.some(row=>row.date==='2026-11-06'),false);assert.equal(reads.count,30);reads.reset();
 const ordinary=await read({});assert.equal(ordinary.nativeRuntime.historyReadComplete,false);
 assert.equal(ordinary.history.some(row=>row.date==='2026-11-06'),false);assert.equal(reads.count,1);
 assert.equal(snapshotBytes(b),before);
});

test('an invalid existing canonical archive is preserved and an eligible updater never contacts providers to replace it',async()=>{
 const b=bucket(),stateKey='cyberdailylog/native/state-v1.json',key='cyberdailylog/native/daily/2026-11-06.json';
 await refresh({bucket:b,collect:async()=>result,now:()=>now});
 const bad=JSON.parse(b.objects.get(key).value);bad.distribution.find(row=>row.key==='CRITICAL').count=99;
 b.objects.set(key,{...b.objects.get(key),value:JSON.stringify(bad)});
 const before=snapshotBytes(b);let collects=0;
 const data=await refresh({bucket:b,collect:async()=>{collects++;return result},now:()=>now+16*60_000});
 assert.equal(collects,0);assert.equal(data.nativeDaily.coreComplete,false);
 assert.equal(data.nativeRuntime.storage,'unavailable');assert.equal(data.generatedAt,result.generatedAt);
 assert.equal(snapshotBytes(b),before);assert.ok(b.objects.has(stateKey));
});

test('equivalent timestamp spellings retain the exact Madrid policy meaning in archive, health and dashboard',async()=>{
 const b=bucket(),key='cyberdailylog/native/daily/2026-11-06.json';
 await refresh({bucket:b,collect:async()=>result,now:()=>now});
 const data=JSON.parse(b.objects.get(key).value);
 data.nativeDaily.scheduledFor='2026-11-06T05:00:00+01:00';
 data.nativeDaily.deadlineAt='2026-11-06T06:00:00+01:00';
 b.objects.set(key,{...b.objects.get(key),value:JSON.stringify(data)});
 assert.equal((await context.exports.readDailyArchive(b,'2026-11-06')).nativeDaily.coreComplete,true);
 const health=await context.exports.sitesHealth(b,now+1000);
 const projected=await context.exports.readPersistedDashboard({bucket:b,now:()=>now+1000});
 assert.equal(health.daily.coreComplete,true);assert.equal(health.daily.receiptValid,true);assert.equal(health.daily.archiveIntegrity,'valid');
 assert.equal(projected.nativeDaily.coreComplete,true);assert.equal(projected.nativeDaily.scheduledFor,data.nativeDaily.scheduledFor);
});

test('canonical sample rejects impossible non-null source scores but preserves zero, missing and category conflict',async()=>{
 const b=bucket(),key='cyberdailylog/native/daily/2026-11-06.json';
 await refresh({bucket:b,collect:async()=>result,now:()=>now});
 const original=JSON.parse(b.objects.get(key).value);
 for(const tamper of [
   {cvssScore:10.1},{cvssScore:-0.1},{cvssScore:'9.8'},
   {epssScore:1.1},{epssScore:-0.01},{epssScore:'0.3'},
   {epssPercentile:1.1},{epssPercentile:-0.01},{epssPercentile:'0.3'},
 ]){
   const corrupted={...original,vulnerabilities:[{...original.vulnerabilities[0],...tamper}]};
   b.objects.set(key,{...b.objects.get(key),value:JSON.stringify(corrupted)});
   assert.equal(await context.exports.readDailyArchive(b,'2026-11-06'),null);
   const health=await context.exports.sitesHealth(b,now+1000);
   assert.equal(health.daily.coreComplete,false);assert.equal(health.daily.receiptValid,true);assert.equal(health.daily.archiveIntegrity,'invalid');
 }
 for(const allowed of [{cvssScore:0,epssScore:0,epssPercentile:0},{cvssScore:null,epssScore:null,epssPercentile:null},{},{cvssScore:2.9,epssScore:1,epssPercentile:1}]){
   const retained={...original,vulnerabilities:[{...original.vulnerabilities[0],...allowed}]};
   b.objects.set(key,{...b.objects.get(key),value:JSON.stringify(retained)});
   assert.ok(await context.exports.readDailyArchive(b,'2026-11-06'),'valid score/category conflict remains source evidence');
 }
});

test('structurally unreadable mutable snapshot rows are not presented as valid data',async()=>{
 const b=bucket(),key='cyberdailylog/native/state-v1.json';
 await refresh({bucket:b,collect:async()=>result,now:()=>now});
 const original=JSON.parse(b.objects.get(key).value);
 for(const field of ['vulnerabilities','sourceHealth','deliveryChain']){
   const corrupted={...original,data:{...original.data,[field]:[null]}};
   b.objects.set(key,{...b.objects.get(key),value:JSON.stringify(corrupted)});
   const before=snapshotBytes(b);
   assert.equal(await context.exports.readSitesState(b),null);
   const data=await context.exports.readPersistedDashboard({bucket:b,now:()=>now+1000});
   assert.equal(data.vulnerabilities.length,0);assert.equal(data.nativeDaily,undefined);assert.equal(snapshotBytes(b),before);
 }
});

test('lost canonical archive cannot be recreated from new provider collection and stale completed receipt',async()=>{
 const b=bucket(),key='cyberdailylog/native/daily/2026-11-06.json';
 const first=await refresh({bucket:b,collect:async()=>result,now:()=>now});
 b.objects.delete(key);let collects=0;
 const before=snapshotBytes(b),later=now+16*60_000;
 const collect=async()=>{collects++;return {...result,generatedAt:new Date(later).toISOString(),vulnerabilities:[{id:'CVE-2026-12346',priorityScore:1,severity:'LOW',cisaKev:false}]};};
 for(const time of [now+1000,later]){
   const retained=await refresh({bucket:b,collect,now:()=>time});
   assert.equal(retained.nativeDaily.coreComplete,false);assert.equal(retained.nativeDaily.publicationId,null);
   assert.equal(retained.generatedAt,first.generatedAt);assert.equal(retained.vulnerabilities[0].id,first.vulnerabilities[0].id);
   assert.equal(retained.history.some(row=>row.date==='2026-11-06'),false);
   assert.equal(collects,0);assert.equal(b.objects.has(key),false);assert.equal(snapshotBytes(b),before);
 }
});

test('a canonical archive disappearing after pre-collection read cannot be replaced under old receipt',async()=>{
 const b=bucket(),key='cyberdailylog/native/daily/2026-11-06.json',state='cyberdailylog/native/state-v1.json';
 const first=await refresh({bucket:b,collect:async()=>result,now:()=>now});
 const observedState=b.objects.get(state).value,later=now+16*60_000;let collects=0;
 const refreshed=await refresh({bucket:b,collect:async()=>{
   collects++;b.objects.delete(key);
   return {...result,generatedAt:new Date(later).toISOString(),vulnerabilities:[{id:'CVE-2026-12346',priorityScore:1,severity:'LOW',cisaKev:false}]};
 },now:()=>later});
 assert.equal(collects,1,'provider was already called before injected loss; no retry is attempted');
 assert.equal(refreshed.nativeDaily.coreComplete,false);assert.equal(refreshed.generatedAt,first.generatedAt);
 assert.equal(b.objects.has(key),false);assert.equal(b.objects.get(state).value,observedState);
 assert.equal(b.objects.has('cyberdailylog/native/refresh-lock-v1.json'),false);
});

test('conflicting historical receipt IDs remain excluded when today archive read fails',async()=>{
 const {b,late,lateKey,end}=await indexedGapFixture();
 const first=JSON.parse(b.objects.get('cyberdailylog/native/daily/2026-11-06.json').value);
 const duplicate=JSON.parse(late.objects.get(lateKey).value);
 duplicate.nativeDaily.publicationId=first.nativeDaily.publicationId;
 duplicate.nativeDaily.attempts[0].publication_id=first.nativeDaily.publicationId;
 b.objects.set(lateKey,{...late.objects.get(lateKey),value:JSON.stringify(duplicate)});
 const before=snapshotBytes(b),get=b.get;
 b.get=async k=>{if(k==='cyberdailylog/native/daily/2026-11-08.json')throw Error('today archive unavailable');return get(k);};
 const verified=await context.exports.readPersistedDashboard({bucket:b,now:()=>end+1000,includeComparison:false,verifyTiming:true});
 assert.equal(verified.history.length,0);assert.equal(verified.nativeRuntime.historyReadComplete,false);
 assert.equal(verified.nativeDaily.coreComplete,false);assert.equal(snapshotBytes(b),before);
});

test('today receipt reused for an earlier archive cannot be credited by audited dashboard or sample comparison',async()=>{
 const {b,end}=await indexedGapFixture(),firstKey='cyberdailylog/native/daily/2026-11-06.json',todayKey='cyberdailylog/native/daily/2026-11-08.json';
 const first=JSON.parse(b.objects.get(firstKey).value),today=JSON.parse(b.objects.get(todayKey).value);
 first.nativeDaily.publicationId=today.nativeDaily.publicationId;
 first.nativeDaily.attempts[0].publication_id=today.nativeDaily.publicationId;
 b.objects.set(firstKey,{...b.objects.get(firstKey),value:JSON.stringify(first)});
 const before=snapshotBytes(b);
 const projected=await context.exports.readPersistedDashboard({bucket:b,now:()=>end+1000,verifyTiming:true});
 assert.equal(projected.history.length,0);assert.equal(projected.nativeRuntime.historyReadComplete,false);
 assert.equal(projected.nativeDaily.coreComplete,false);assert.equal(projected.nativeDaily.publicationId,null);
 assert.equal(projected.nativeSampleComparison,undefined);assert.equal(snapshotBytes(b),before);
});

test('v3 sample timestamp must be finite and cannot be later than its publication receipt',async()=>{
 const b=bucket(),key='cyberdailylog/native/daily/2026-11-06.json';
 await refresh({bucket:b,collect:async()=>result,now:()=>now});
 const archive=JSON.parse(b.objects.get(key).value);
 for(const generatedAt of ['invalid',null,new Date(now+16*60_000).toISOString(),new Date(now+1).toISOString()]){
   b.objects.set(key,{...b.objects.get(key),value:JSON.stringify({...archive,generatedAt})});
   assert.equal(await context.exports.readDailyArchive(b,'2026-11-06'),null);
   const health=await context.exports.sitesHealth(b,now+20*60_000);
   assert.equal(health.daily.coreComplete,false);assert.equal(health.daily.receiptValid,true);assert.equal(health.daily.archiveIntegrity,'invalid');
 }
 for(const generatedAt of [archive.nativeDaily.publishedAt,new Date(now-1).toISOString()]){
   b.objects.set(key,{...b.objects.get(key),value:JSON.stringify({...archive,generatedAt})});
   assert.ok(await context.exports.readDailyArchive(b,'2026-11-06'),'earlier measured data or equal instant is not after its receipt');
 }
 const legacy={...archive,generatedAt:new Date(now+16*60_000).toISOString(),nativeDaily:{...archive.nativeDaily,policy:'sites-daily-v2'}};
 b.objects.set(key,{...b.objects.get(key),value:JSON.stringify(legacy)});
 assert.ok(await context.exports.readDailyArchive(b,'2026-11-06'),'v2 timestamp contract remains unchanged');
});

test('TTL return never credits a mismatched mutable receipt; eligible v2 recovery restores canonical receipt without collecting',async()=>{
 const b=bucket(),key='cyberdailylog/native/daily/2026-11-06.json',state='cyberdailylog/native/state-v1.json';
 await refresh({bucket:b,collect:async()=>result,now:()=>now});
 const archive=b.objects.get(key).value,original=JSON.parse(b.objects.get(state).value);
 let collects=0;const collect=async()=>{collects++;return result};
 for(const tamper of [
   {publicationId:'different-mutable-receipt'},{policy:'sites-daily-v2'},
   {publishedAt:new Date(now+1000).toISOString()},
   {scheduledFor:new Date(now+1000).toISOString()},{deadlineAt:new Date(now+7200_000).toISOString()},
 ]){
   const corrupt={...original,data:{...original.data,nativeDaily:{...original.data.nativeDaily,...tamper}}};
   b.objects.set(state,{...b.objects.get(state),value:JSON.stringify(corrupt)});
   const before=snapshotBytes(b);
   const retained=await refresh({bucket:b,collect,now:()=>now+1000});
   assert.equal(retained.nativeDaily.coreComplete,false);assert.equal(retained.nativeDaily.publicationId,null);
   assert.equal(snapshotBytes(b),before);assert.equal(collects,0);
 }
 const recovered=await refresh({bucket:b,collect,now:()=>now+16*60_000});
 assert.equal(recovered.nativeDaily.coreComplete,true);assert.equal(recovered.nativeDaily.publicationId,original.data.nativeDaily.publicationId);
 assert.equal(recovered.nativeDaily.deadlineAt,original.data.nativeDaily.deadlineAt);
 assert.equal(b.objects.get(key).value,archive);assert.equal(collects,0);
 const restored=JSON.parse(b.objects.get(state).value);assert.equal(restored.data.nativeDaily.deadlineAt,original.data.nativeDaily.deadlineAt);
});

test('a same-day future archive cannot authorize TTL or eligible recovery from a clock before publication',async()=>{
 const b=bucket(),key='cyberdailylog/native/daily/2026-11-06.json',state='cyberdailylog/native/state-v1.json';
 const future=now+20*60_000;
 await refresh({bucket:b,collect:async()=>({...result,generatedAt:new Date(future).toISOString()}),now:()=>future});
 let collects=0;const collect=async()=>{collects++;return result};
 const before=snapshotBytes(b);
 const stale=await refresh({bucket:b,collect,now:()=>now});
 assert.equal(stale.nativeDaily.coreComplete,false);assert.equal(snapshotBytes(b),before);assert.equal(collects,0);
 const current=await refresh({bucket:b,collect,now:()=>future});
 assert.equal(current.nativeDaily.coreComplete,true);assert.ok(b.objects.has(key));assert.ok(b.objects.has(state));assert.equal(collects,0);
});
