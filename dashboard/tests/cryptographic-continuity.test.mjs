import assert from "node:assert/strict";
import {createHash,webcrypto} from "node:crypto";
import {readFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {fileURLToPath} from "node:url";
import {createRequire} from "node:module";
import vm from "node:vm";
import test from "node:test";

// Fault-inject the actual native TypeScript refresh and replay paths against
// in-memory R2. Explicit fixture collection is counted, implicit provider
// collection is forbidden. No production data, provider calls or writes.
const root=resolve(process.env.CDL_DASHBOARD??fileURLToPath(new URL("../",import.meta.url)));
const req=createRequire(join(root,"package.json"));
const ts=req(process.env.CDL_TYPESCRIPT??"typescript");
let seq=0,providerCalls=0;const modules={};
function load(n){
 if(n==="./official-backup"||n==="./sites-context")return new Proxy({}, {get(){return ()=>{providerCalls++;throw Error("forbidden provider call");}}});
 if(n.endsWith(".json"))return JSON.parse(readFileSync(join(root,"lib",n),"utf8"));
 if(modules[n])return modules[n];const exports={};modules[n]=exports;
 const source=readFileSync(join(root,"lib",n+".ts"),"utf8");
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,
 {exports,require:load,Date,Intl,TextEncoder,TextDecoder,Uint8Array,ArrayBuffer,crypto:{randomUUID:()=>String(++seq).padStart(16,"0"),subtle:webcrypto.subtle}});
 return exports;
}
const daily=load("./sites-data"),longitudinal=load("./native-longitudinal-store");
const prefix="cyberdailylog/native/",date="2026-12-01",now=Date.parse(date+"T04:05:00Z");
const archive=d=>prefix+"daily/"+d+".json",state=prefix+"state-v1.json",lock=prefix+"refresh-lock-v1.json";
const stage=(d,slot)=>prefix+"longitudinal-v2/stage/"+d+"/"+slot+".json";
const side=d=>prefix+"longitudinal-v1/daily/"+d+".json",checkpoint=prefix+"longitudinal-v1/checkpoint.json";
const first="CVE-2026-123450",sentinel="CVE-2026-123451",second="CVE-2026-123452";
const row=(id,cvss=7.5)=>({id,nvd:true,kev:false,ransomware:null,cvss,cvssVersion:"3.1",epss:.1,withdrawn:false,modifiedAt:null});
function result(time,other){return {generatedAt:new Date(time).toISOString(),coverageStart:new Date(time-86400000).toISOString(),coverageEnd:new Date(time).toISOString(),
 vulnerabilities:[{id:first,sourceName:"NVD API 2.0",priorityScore:9,severity:"HIGH",cisaKev:false,cvssScore:7.5,cvssVersion:"3.1",epssScore:.1}],
 observations:[row(first),row(other)],sourceHealth:[{source:"official_cisa_backup",status:"healthy",itemsReceived:0},{source:"official_nvd_backup",status:"healthy",itemsReceived:2},{source:"official_epss_backup",status:"healthy"}]};}
function bucket(initial=new Map()){
 const objects=new Map([...initial].map(([key,v])=>[key,{...v}]));let rev=1000;
 const journal=[];
 const b={objects,journal,before:null,after:null,async get(k){
  journal.push(["get",k]);await b.before?.("get",k);
  const v=objects.get(k),value=v?.value;await b.after?.("get",k,value);
  return v?{etag:v.etag,size:Buffer.byteLength(value),json:async()=>JSON.parse(value),text:async()=>value,arrayBuffer:async()=>Uint8Array.from(Buffer.from(value)).buffer}:null;
 },async put(k,value,o){
  journal.push(["put",k]);await b.before?.("put",k,value,o);
  const old=objects.get(k);
  if(o?.onlyIf?.etagDoesNotMatch==="*"&&old||o?.onlyIf?.etagMatches&&old?.etag!==o.onlyIf.etagMatches)return null;
  const v={etag:String(++rev),value};objects.set(k,v);
  await b.after?.("put",k,value);return v;
 },async delete(k){journal.push(["delete",k]);await b.before?.("delete",k);objects.delete(k);await b.after?.("delete",k);}};
 return b;
}
const snapshot=b=>JSON.stringify([...b.objects.entries()].sort(([a],[c])=>a.localeCompare(c)));
const raw=(b,k)=>b.objects.get(k)?.value;
const json=(b,k)=>JSON.parse(raw(b,k));
const stages=b=>[...b.objects.keys()].filter(k=>k.includes("/longitudinal-v2/stage/"));
function stripDerived(b){for(const k of b.objects.keys())if(k===checkpoint||k.includes("/longitudinal-v1/checkpoint/"))b.objects.delete(k);}
async function projection(b,id,time=now){
 const before=snapshot(b),j=b.journal.length;
 const r=await longitudinal.readLongitudinal(b,daily.readDailyArchive,id,time);
 assert.equal(snapshot(b),before,"read-only replay must not touch storage bytes");
 assert.ok(!b.journal.slice(j).some(e=>e[0]!=="get"),"read-only replay must not request storage writes");
 assert.equal(providerCalls,0);return r;
}
function collector(time,other){let calls=0;return {get calls(){return calls;},collect:async()=>{calls++;return result(time,other);}};}
const refresh=(b,time,collect)=>daily.refreshSitesData({bucket:b,collect,now:()=>time});
function bound(b,d=date){
 const a=json(b,archive(d));assert.equal(a.nativeDaily.coreComplete,true);
 assert.equal(a.nativeRuntime.longitudinalProjection,"received-v1");assert.equal(a.nativeRuntime.longitudinalProofVersion,2);
 const proof=a.nativeRuntime.longitudinalProof;
 assert.ok(proof,"archive should bind a stage descriptor");assert.ok(Number.isInteger(proof.slot)&&proof.slot>=0&&proof.slot<3);
 const k=stage(d,proof.slot),bytes=raw(b,k);assert.equal(typeof bytes,"string");
 const batch=JSON.parse(bytes);assert.equal(batch.date,d);assert.equal(batch.publicationId,a.nativeDaily.publicationId);assert.equal(batch.generatedAt,a.generatedAt);
 assert.equal(proof.batch.schema,1);assert.equal(proof.batch.algorithm,"SHA-256");assert.equal(proof.batch.byteLength,Buffer.byteLength(bytes));
 assert.match(proof.batch.digest,/^[0-9a-f]{64}$/);
 const independent=createHash("sha256").update("CyberDailyLog/native-received-batch/v1\0").update(bytes).digest("hex");
 assert.equal(proof.batch.digest,independent,"independent domain-separated digest of exact stored bytes");
 return {a,proof,k,bytes,batch};
}

test("new canonical archive binds exact full immutable stage before publication; read-only replay reaches offsample evidence",async()=>{
 const b=bucket(),c=collector(now,sentinel);let seen;
 b.before=async(op,k,value)=>{
  if(op==="put"&&k===archive(date)){
   const a=JSON.parse(value);const p=a.nativeRuntime.longitudinalProof;
   assert.ok(p,"archive not allowed before stage descriptor formed");
   seen=raw(b,stage(date,p.slot));assert.equal(typeof seen,"string","stage must be present before canonical PUT");
  }
 };
 const data=await refresh(b,now,c.collect);assert.equal(data.nativeDaily.coreComplete,true);
 assert.equal(c.calls,1);const proof=bound(b);
 assert.equal(seen,proof.bytes);assert.equal(b.objects.has(side(date)),false,"v2 uses referenced stage, not an unbound sidecar copy");
 assert.equal(stages(b).length,1);assert.equal(b.journal.filter(([op,k])=>op==="put"&&k===proof.k).length,1);
 const unchanged=snapshot(b),j=b.journal.length;assert.equal(await longitudinal.saveObservationBatch(b,proof.a,proof.batch),false,"v2 content must not create a rollback-visible v1 sidecar");
 assert.equal(snapshot(b),unchanged);assert.ok(!b.journal.slice(j).some(e=>e[0]!=="get"));
 const r=await projection(b,sentinel);assert.equal(r.complete,true);assert.equal(r.receivedCloses,1);assert.equal(r.entry.last,date);
 const copy=bucket(b.objects);stripDerived(copy);const replay=await projection(copy,sentinel);
 assert.equal(replay.source,"archive-replay");assert.equal(replay.receivedCloses,1);assert.equal(replay.entry.last,date);
});

test("same counts and sample cannot authorize changed offsample bytes; exact original remains valid",async()=>{
 const b=bucket(),c=collector(now,sentinel);await refresh(b,now,c.collect);const p=bound(b),saved=b.objects.get(p.k);
 // A different CVSS only on the offsample row is invisible to old count and
 // top-sample checks. Preserve canonical byte length deliberately.
 const changed={...p.batch,rows:p.batch.rows.map(r=>r.id===sentinel?{...r,cvss:8.5}:r)};
 const altered=JSON.stringify(changed);assert.equal(Buffer.byteLength(altered),Buffer.byteLength(p.bytes));
 const copy=bucket(b.objects);stripDerived(copy);
 copy.objects.set(p.k,{...saved,value:altered});
 const bad=await projection(copy,sentinel);assert.equal(bad.complete,false);assert.equal(bad.receivedCloses,0);assert.equal(bad.invalidSidecars,1);assert.equal(bad.entry,null);
 const old=snapshot(copy),j=copy.journal.length;
 assert.equal(await longitudinal.updateLongitudinalCheckpoint(copy,date,daily.readDailyArchive),false);
 assert.equal(snapshot(copy),old);assert.ok(!copy.journal.slice(j).some(e=>e[0]!=="get"));
 b.objects.set(p.k,{...saved,value:altered});
 const retained=await projection(b,sentinel);assert.equal(retained.complete,false);
 assert.equal(retained.invalidSidecars,1);assert.equal(retained.entry.cvss.value.score,7.5,"derived prior state remains retained, not replaced by tampered observation");
 b.objects.set(p.k,saved);
 const restored=await projection(b,sentinel);assert.equal(restored.complete,true);assert.equal(restored.entry.cvss.value.score,7.5);
 assert.equal(raw(b,archive(date)),raw(copy,archive(date)),"canonical bytes never changed");
});

test("ambiguous stage PUT after durable write permits only exact bound stage, without duplicated immutable writes",async()=>{
 const b=bucket(),c=collector(now,sentinel);let injected=0;
 b.after=async(op,k)=>{if(op==="put"&&k===stage(date,0)&&!injected){injected++;throw Error("stage PUT acknowledgement lost");}};
 const data=await refresh(b,now,c.collect);assert.equal(injected,1);
 assert.equal(data.nativeDaily.coreComplete,true,"optional stage ambiguity must not block core");
 const p=bound(b);assert.equal(p.proof.slot,0);assert.equal(c.calls,1);assert.equal(stages(b).length,1);
 assert.equal(b.journal.filter(([op,k])=>op==="put"&&k===p.k).length,1);
 assert.equal((await projection(b,sentinel)).receivedCloses,1);
});

test("ambiguous stage readback after durable write preserves core and the same immutable stage",async()=>{
 const b=bucket(),c=collector(now,sentinel);let injected=0;
 b.before=async(op,k)=>{if(op==="get"&&k===stage(date,0)&&b.objects.has(k)&&!injected){injected++;throw Error("stage readback interrupted");}};
 const data=await refresh(b,now,c.collect);assert.equal(injected,1);assert.equal(data.nativeDaily.coreComplete,true);
 const p=bound(b);assert.equal(p.proof.slot,0);assert.equal(stages(b).length,1);
 assert.equal(c.calls,1);const copy=bucket(b.objects);stripDerived(copy);
 assert.equal((await projection(copy,sentinel)).receivedCloses,1);
});

test("failed stage persistence cannot certify nonexistent full evidence; independent CISA/NVD core still closes",async()=>{
 const b=bucket(),c=collector(now,sentinel);let attempts=0;
 b.before=async(op,k)=>{if(op==="put"&&k.includes("/longitudinal-v2/stage/")){attempts++;throw Error("stage unavailable before durable write");}};
 const data=await refresh(b,now,c.collect);assert.ok(attempts>=1&&attempts<=3);
 assert.equal(data.nativeDaily.coreComplete,true);assert.equal(c.calls,1);
 assert.equal(json(b,archive(date)).nativeRuntime.longitudinalProjection,"received-v1");assert.equal(json(b,archive(date)).nativeRuntime.longitudinalProofVersion,2);
 assert.equal(stages(b).length,0);
 const r=await projection(b,sentinel);assert.equal(r.complete,false);assert.equal(r.receivedCloses,0);assert.equal(r.entry,null);assert.ok(r.missingExpectedSidecars>=1);
 assert.equal(b.objects.has(checkpoint),false);
});

test("crash before archive leaves orphan stage without authority; new collection may create new publication, not substitute orphan",async()=>{
 const b=bucket(),c=collector(now,sentinel);let injected=0;
 b.before=async(op,k)=>{if(op==="put"&&k===archive(date)&&!injected){injected++;throw Error("crash after stage, before canonical PUT");}};
 const failed=await refresh(b,now,c.collect);assert.equal(injected,1);assert.equal(failed.nativeDaily.coreComplete,false);
 assert.equal(c.calls,1);assert.equal(b.objects.has(archive(date)),false);assert.equal(stages(b).length,1);
 const orphanKey=stages(b)[0],orphan=raw(b,orphanKey);
 const orphanView=await projection(b,sentinel);assert.equal(orphanView.complete,false);assert.equal(orphanView.entry,null);
 const retry=now+120_000,c2=collector(retry,second);
 const data=await refresh(b,retry,c2.collect);assert.equal(data.nativeDaily.coreComplete,true);assert.equal(c2.calls,1);
 const p=bound(b);assert.notEqual(p.k,orphanKey);assert.equal(raw(b,orphanKey),orphan);
 assert.equal((await projection(b,sentinel,retry)).entry,null);assert.equal((await projection(b,second,retry)).entry.last,date);
});

test("archive readback ambiguity restores original bound publication before any additional provider collection",async()=>{
 const b=bucket(),c=collector(now,sentinel);let injected=0;
 b.before=async(op,k)=>{if(op==="get"&&k===archive(date)&&b.objects.has(k)&&!injected){injected++;throw Error("archive readback interrupted after durable put");}};
 const failed=await refresh(b,now,c.collect);assert.equal(injected,1);assert.equal(c.calls,1);assert.equal(failed.nativeDaily.coreComplete,false);
 const p=bound(b),a=raw(b,archive(date));assert.equal(b.objects.has(checkpoint),false);
 const before=await projection(b,sentinel);assert.equal(before.entry.last,date,"read-only replay can consume authenticated canonical stage but cannot write checkpoint");
 assert.equal(b.objects.has(checkpoint),false);
 const retry=now+120_000,c2=collector(retry,second);const repaired=await refresh(b,retry,c2.collect);
 assert.equal(repaired.nativeDaily.coreComplete,true);assert.equal(c2.calls,0,"recovery must not require another collection");
 assert.equal(raw(b,archive(date)),a);assert.equal(raw(b,p.k),p.bytes);assert.equal(b.objects.has(checkpoint),true);
 assert.equal((await projection(b,sentinel,retry)).entry.last,date);assert.equal((await projection(b,second,retry)).entry,null);
});

test("state checkpoint unavailable after core PUT does not destroy the authenticated stage; recovery needs no requery",async()=>{
 const b=bucket(),c=collector(now,sentinel);let injected=0;
 b.before=async(op,k)=>{if(op==="put"&&k===state&&!injected){injected++;throw Error("state persistence interrupted");}};
 await refresh(b,now,c.collect);assert.equal(injected,1);assert.equal(c.calls,1);const p=bound(b),a=raw(b,archive(date));
 assert.equal(b.objects.has(state),false);
 const retry=now+120_000,c2=collector(retry,second);const data=await refresh(b,retry,c2.collect);
 assert.equal(data.nativeDaily.coreComplete,true);assert.equal(c2.calls,0);assert.equal(raw(b,archive(date)),a);assert.equal(raw(b,p.k),p.bytes);
 assert.equal((await projection(b,sentinel,retry)).entry.last,date);assert.equal((await projection(b,second,retry)).entry,null);
});

test("occupied stage slot cannot be overwritten; bounded exhaustion leaves honest core-only closure",async()=>{
 for(const occupied of [1,3]){
  const b=bucket(),c=collector(now,sentinel);
  for(let i=0;i<occupied;i++)b.objects.set(stage(date,i),{etag:"seed-"+i,value:"orphan-"+i});
  const data=await refresh(b,now,c.collect);assert.equal(data.nativeDaily.coreComplete,true);assert.equal(c.calls,1);
  for(let i=0;i<occupied;i++)assert.equal(raw(b,stage(date,i)),"orphan-"+i);
  if(occupied===1){const p=bound(b);assert.equal(p.proof.slot,1);assert.equal((await projection(b,sentinel)).receivedCloses,1);}
  else{
   const a=json(b,archive(date));assert.equal(a.nativeRuntime.longitudinalProjection,"received-v1");assert.equal(a.nativeRuntime.longitudinalProofVersion,2);assert.equal(a.nativeRuntime.longitudinalProof,undefined);
   const r=await projection(b,sentinel);assert.equal(r.complete,false);assert.equal(r.receivedCloses,0);assert.ok(r.missingExpectedSidecars>=1);
  }
  assert.ok(stages(b).length<=3);
 }
});

test("concurrent stale stage writer cannot replace successor canonical archive or latest state",async()=>{
 const b=bucket(),firstRun=collector(now,sentinel),secondTime=now+121_000,secondRun=collector(secondTime,second);
 let release,paused;const wait=new Promise(r=>release=r),ready=new Promise(r=>paused=r);let held=false;
 b.after=async(op,k)=>{if(op==="put"&&k===stage(date,0)&&!held){held=true;paused();await wait;}};
 const pending=refresh(b,now,firstRun.collect);
 // Guard against a missing stage implementation on v76 baseline. Neither
 // fixture timing nor a never-resolving mock can hang the test runner.
 const firstOutcome=await Promise.race([ready.then(()=>"staged"),pending.then(()=>"finished")]);
 assert.equal(firstOutcome,"staged");
 let successor,archiveBytes,stateBytes;
 try{
  successor=await refresh(b,secondTime,secondRun.collect);assert.equal(successor.nativeDaily.coreComplete,true);
  archiveBytes=raw(b,archive(date));stateBytes=raw(b,state);assert.ok(stateBytes);
 }finally{release();await pending;}
 assert.equal(firstRun.calls,1);assert.equal(secondRun.calls,1);
 assert.equal(raw(b,archive(date)),archiveBytes,"losing publication must never overwrite canonical archive");
 assert.equal(raw(b,state),stateBytes,"expired lease cannot overwrite successor durable state");
 const p=bound(b);assert.equal(p.batch.rows.some(r=>r.id===second),true);assert.equal(p.batch.rows.some(r=>r.id===sentinel),false);
 assert.equal((await projection(b,sentinel,secondTime)).entry,null);assert.equal((await projection(b,second,secondTime)).entry.last,date);
 assert.equal(b.objects.has(lock),false);
});

test("valid bytes and digest from another day's publication cannot be substituted even with copied descriptor",async()=>{
 const b=bucket(),c1=collector(now,sentinel);await refresh(b,now,c1.collect);const p1=bound(b),a1=raw(b,archive(date));
 const next="2026-12-02",nextTime=now+86400_000,c2=collector(nextTime,second);
 await refresh(b,nextTime,c2.collect);const p2=bound(b,next);assert.notEqual(p1.proof.batch.digest,p2.proof.batch.digest);
 const copy=bucket(b.objects);stripDerived(copy);
 // Use another valid canonical payload. Even a matching copied proof does
 // not establish its date/publication identity for this archive.
 copy.objects.set(p1.k,{...copy.objects.get(p1.k),value:p2.bytes});
 const changedArchive=JSON.parse(a1);changedArchive.nativeRuntime.longitudinalProof.batch=p2.proof.batch;
 copy.objects.set(archive(date),{...copy.objects.get(archive(date)),value:JSON.stringify(changedArchive)});
 const bad=await projection(copy,second,now);assert.equal(bad.complete,false);assert.equal(bad.receivedCloses,0);assert.equal(bad.invalidSidecars,1);assert.equal(bad.entry,null);
 assert.equal(raw(b,archive(date)),a1,"original archive untouched by synthetic substitution");
});

test("legacy v1 closure remains readable, never silently rewritten or assigned v2 integrity",async()=>{
 const initial=bucket();
 // Seed a historically legitimate archive/sidecar shape, with old marker
 // and no new descriptor. This fixture is wholly synthetic.
 await refresh(initial,now,async()=>{const r=result(now,sentinel);delete r.observations;return r;});
 const a=json(initial,archive(date));a.nativeRuntime.longitudinalProjection="received-v1";delete a.nativeRuntime.longitudinalProofVersion;delete a.nativeRuntime.longitudinalProof;
 const old=JSON.stringify(a),legacy={schema:1,date,publicationId:a.nativeDaily.publicationId,generatedAt:a.generatedAt,scope:"received",rows:[row(first),row(sentinel)],sample:[first]};
 initial.objects.set(archive(date),{...initial.objects.get(archive(date)),value:old});
 const valid=bucket(initial.objects);stripDerived(valid);valid.objects.set(side(date),{etag:"legacy-side",value:JSON.stringify(legacy)});
 const present=await projection(valid,sentinel);assert.equal(present.receivedCloses,1);assert.equal(present.entry.last,date);
 assert.equal(await longitudinal.updateLongitudinalCheckpoint(valid,date,daily.readDailyArchive),true);
 assert.equal(raw(valid,archive(date)),old);assert.equal(raw(valid,side(date)),JSON.stringify(legacy));assert.equal(stages(valid).length,0);
 const missing=bucket(initial.objects);stripDerived(missing);
 const unavailable=await projection(missing,sentinel);assert.equal(unavailable.complete,false);assert.equal(unavailable.receivedCloses,0);assert.equal(unavailable.entry,null);
 const retry=now+16*60_000,c=collector(retry,second);await refresh(missing,retry,c.collect);
 assert.equal(raw(missing,archive(date)),old);assert.equal(missing.objects.has(side(date)),false);assert.equal(stages(missing).length,0);
 assert.equal((await projection(missing,sentinel,retry)).entry,null);assert.equal((await projection(missing,second,retry)).entry,null);
});

test("same-day different immutable publication cannot masquerade as original even with a valid copied digest",async()=>{
 const b=bucket(),other=bucket(),c1=collector(now,sentinel),c2=collector(now,second);
 await refresh(b,now,c1.collect);await refresh(other,now,c2.collect);
 const p1=bound(b),p2=bound(other);assert.notEqual(p1.batch.publicationId,p2.batch.publicationId);assert.equal(p1.batch.date,p2.batch.date);assert.equal(p1.batch.generatedAt,p2.batch.generatedAt);
 const copy=bucket(b.objects);stripDerived(copy);copy.objects.set(p1.k,{...copy.objects.get(p1.k),value:p2.bytes});
 const changedArchive=json(copy,archive(date));changedArchive.nativeRuntime.longitudinalProof.batch=p2.proof.batch;
 copy.objects.set(archive(date),{...copy.objects.get(archive(date)),value:JSON.stringify(changedArchive)});
 const bad=await projection(copy,second);assert.equal(bad.complete,false);assert.equal(bad.invalidSidecars,1);assert.equal(bad.receivedCloses,0);assert.equal(bad.entry,null);
 assert.equal((await projection(b,sentinel)).entry.last,date);
});

test("Madrid date rollover during stage write cannot publish yesterday's staged candidate into either day",async()=>{
 const b=bucket(),nearMidnight=Date.parse("2026-12-01T22:59:30Z");let clock=nearMidnight,rollovers=0;
 const c=collector(clock,sentinel);
 b.after=async(op,k)=>{if(op==="put"&&k===stage(date,0)&&!rollovers){rollovers++;clock+=60_000;}};
 await daily.refreshSitesData({bucket:b,collect:c.collect,now:()=>clock});
 assert.equal(rollovers,1);assert.equal(c.calls,1);
 assert.equal(b.objects.has(archive(date)),false);assert.equal(b.objects.has(archive("2026-12-02")),false);
 assert.equal(b.objects.has(state),false);assert.equal(b.objects.has(lock),false);
 const orphan=raw(b,stage(date,0));assert.equal(typeof orphan,"string");
 const nextTime=now+86400_000,c2=collector(nextTime,second);
 const data=await refresh(b,nextTime,c2.collect);assert.equal(data.nativeDaily.coreComplete,true);assert.equal(c2.calls,1);
 const p=bound(b,"2026-12-02");assert.equal(p.batch.rows.some(r=>r.id===second),true);
 assert.equal(raw(b,stage(date,0)),orphan);assert.equal(b.objects.has(archive(date)),false);
 assert.equal((await projection(b,sentinel,nextTime)).entry,null);assert.equal((await projection(b,second,nextTime)).entry.last,"2026-12-02");
});

test("successor safely recovers canonical archive if predecessor's PUT acknowledgement stalls beyond lease",async()=>{
 const b=bucket(),firstRun=collector(now,sentinel),secondTime=now+121_000,secondRun=collector(secondTime,second);
 let release,paused;const wait=new Promise(r=>release=r),ready=new Promise(r=>paused=r);let held=false;
 b.after=async(op,k)=>{if(op==="put"&&k===archive(date)&&!held){held=true;paused();await wait;}};
 const pending=refresh(b,now,firstRun.collect);
 const firstOutcome=await Promise.race([ready.then(()=>"committed"),pending.then(()=>"finished")]);
 assert.equal(firstOutcome,"committed");
 let archiveBytes,stateBytes;
 try{
  archiveBytes=raw(b,archive(date));assert.equal(b.objects.has(state),false);
  const successor=await refresh(b,secondTime,secondRun.collect);
  assert.equal(successor.nativeDaily.coreComplete,true);assert.equal(secondRun.calls,0,"durable canonical archive recovery needs no new collection");
  stateBytes=raw(b,state);assert.ok(stateBytes);assert.equal(b.objects.has(checkpoint),true);
 }finally{release();await pending;}
 assert.equal(firstRun.calls,1);assert.equal(raw(b,archive(date)),archiveBytes);assert.equal(raw(b,state),stateBytes);
 const p=bound(b);assert.equal(p.batch.rows.some(r=>r.id===sentinel),true);assert.equal((await projection(b,sentinel,secondTime)).entry.last,date);
 assert.equal((await projection(b,second,secondTime)).entry,null);assert.equal(b.objects.has(lock),false);
});

test("same-bucket archive replay sees stage loss/tamper/restoration within old memo TTL without checkpoint",async()=>{
 const b=bucket(),c=collector(now,sentinel);await refresh(b,now,c.collect);const p=bound(b),old=bucket(b.objects);stripDerived(old);
 const saved=old.objects.get(p.k);const warm=await projection(old,sentinel);
 assert.equal(warm.source,"archive-replay");assert.equal(warm.complete,true);assert.equal(warm.entry.last,date);
 old.objects.delete(p.k);
 const gone=await projection(old,sentinel);assert.equal(gone.complete,false);assert.equal(gone.missingExpectedSidecars,1);assert.equal(gone.receivedCloses,0);assert.equal(gone.entry,null);
 old.objects.set(p.k,saved);
 assert.equal((await projection(old,sentinel)).complete,true);
 const changed={...p.batch,rows:p.batch.rows.map(r=>r.id===sentinel?{...r,cvss:8.5}:r)};
 const altered=JSON.stringify(changed);assert.equal(Buffer.byteLength(altered),Buffer.byteLength(p.bytes));
 old.objects.set(p.k,{...saved,value:altered});
 const bad=await projection(old,sentinel);assert.equal(bad.complete,false);assert.equal(bad.invalidSidecars,1);assert.equal(bad.receivedCloses,0);assert.equal(bad.entry,null);
 old.objects.set(p.k,saved);
 const restored=await projection(old,sentinel);assert.equal(restored.complete,true);assert.equal(restored.entry.cvss.value.score,7.5);
 assert.equal(raw(old,archive(date)),raw(b,archive(date)));assert.equal(old.objects.has(checkpoint),false);
});

test("archive replay primed before closure observes new exact stage immediately even when checkpoint promotion fails",async()=>{
 const b=bucket(),c=collector(now,sentinel);
 const before=await projection(b,sentinel);assert.equal(before.complete,false);assert.equal(before.receivedCloses,0);assert.equal(before.entry,null);
 let blocked=0;
 b.before=async(op,k)=>{if(op==="put"&&(k===checkpoint||k.includes("/longitudinal-v1/checkpoint/"))){blocked++;throw Error("derived checkpoint unavailable");}};
 const result=await refresh(b,now,c.collect);assert.equal(result.nativeDaily.coreComplete,true);assert.equal(c.calls,1);assert.ok(blocked>=1);
 bound(b);assert.equal(b.objects.has(checkpoint),false);
 const restored=await projection(b,sentinel);assert.equal(restored.source,"archive-replay");assert.equal(restored.complete,true);assert.equal(restored.receivedCloses,1);assert.equal(restored.entry.last,date);
});

test("v2 descriptor cannot be downgraded to legacy/unmarked sample evidence",async()=>{
 const b=bucket(),c=collector(now,sentinel);await refresh(b,now,c.collect);const p=bound(b);
 const variants=[
  ["missing marker",r=>{delete r.longitudinalProjection;}],
  ["unknown marker",r=>{r.longitudinalProjection="received-v2";}],
  ["missing proof version",r=>{delete r.longitudinalProofVersion;}],
  ["legacy proof version",r=>{r.longitudinalProofVersion=1;}],
  ["unknown proof version",r=>{r.longitudinalProofVersion=3;}],
  ["string proof version",r=>{r.longitudinalProofVersion="2";}],
  ["unknown version without descriptor",r=>{r.longitudinalProofVersion=3;delete r.longitudinalProof;}],
 ];
 for(const [label,mutate] of variants){
  const copy=bucket(b.objects);stripDerived(copy);const a=json(copy,archive(date));mutate(a.nativeRuntime);
  copy.objects.set(archive(date),{...copy.objects.get(archive(date)),value:JSON.stringify(a)});
  // The rollback-compatible v1 marker alone is not authoritative when a
  // mismatched version/descriptor exists. A valid legacy sidecar cannot
  // bypass the versioned content proof contract.
  copy.objects.set(side(date),{etag:"legacy-shape",value:p.bytes});
  const bad=await projection(copy,sentinel);assert.equal(bad.complete,false,label);assert.equal(bad.invalidSidecars,1,label);assert.equal(bad.receivedCloses,0,label);assert.equal(bad.entry,null,label);
 }
});

test("warm replay for pending next day rechecks latest prior v2 stage within TTL",async()=>{
 const b=bucket(),c=collector(now,sentinel);await refresh(b,now,c.collect);const p=bound(b),copy=bucket(b.objects);stripDerived(copy);
 const nextTime=now+86400_000,saved=copy.objects.get(p.k);
 const warm=await projection(copy,sentinel,nextTime);assert.equal(warm.complete,true);assert.equal(warm.entry.last,date);
 copy.objects.delete(p.k);
 const gone=await projection(copy,sentinel,nextTime);assert.equal(gone.complete,false);assert.equal(gone.missingExpectedSidecars,1);assert.equal(gone.entry,null);
 copy.objects.set(p.k,saved);
 const restored=await projection(copy,sentinel,nextTime);assert.equal(restored.complete,true);assert.equal(restored.entry.last,date);
});

test("lease lost during pre-collection archive read fences stale collector before any provider query",async()=>{
 const b=bucket(),stale=collector(now,sentinel),successTime=now+121_000,success=collector(successTime,second);
 let release,paused;const wait=new Promise(r=>release=r),ready=new Promise(r=>paused=r);let held=false;
 b.after=async(op,k)=>{if(op==="get"&&k===archive(date)&&!held){held=true;paused();await wait;}};
 const pending=refresh(b,now,stale.collect);
 const firstOutcome=await Promise.race([ready.then(()=>"paused"),pending.then(()=>"finished")]);
 assert.equal(firstOutcome,"paused");
 let archiveBytes,stateBytes;
 try{
  const fresh=await refresh(b,successTime,success.collect);assert.equal(fresh.nativeDaily.coreComplete,true);assert.equal(success.calls,1);
  archiveBytes=raw(b,archive(date));stateBytes=raw(b,state);
 }finally{release();await pending;}
 assert.equal(stale.calls,0,"expired lease cannot initiate extra collection while recovering");
 assert.equal(raw(b,archive(date)),archiveBytes);assert.equal(raw(b,state),stateBytes);
 assert.equal((await projection(b,second,successTime)).entry.last,date);assert.equal((await projection(b,sentinel,successTime)).entry,null);
});

// Seed exactly the same synthetic v2 storage contract independently of the
// candidate's stage writer, allowing the v76 control to reach state recovery
// logic rather than merely fail on absent new-stage generation.
async function seedStateRecovery(){
 const b=bucket();
 await refresh(b,now,async()=>{const r=result(now,sentinel);delete r.observations;return r;});
 const a=json(b,archive(date)),batch={schema:1,date,publicationId:a.nativeDaily.publicationId,generatedAt:a.generatedAt,scope:"received",rows:[row(first),row(sentinel)],sample:[first]};
 const bytes=JSON.stringify(batch),digest=createHash("sha256").update("CyberDailyLog/native-received-batch/v1\0").update(bytes).digest("hex");
 a.nativeRuntime.longitudinalProjection="received-v1";a.nativeRuntime.longitudinalProofVersion=2;
 a.nativeRuntime.longitudinalProof={slot:0,batch:{schema:1,algorithm:"SHA-256",digest,byteLength:Buffer.byteLength(bytes)}};
 b.objects.set(archive(date),{...b.objects.get(archive(date)),value:JSON.stringify(a)});
 b.objects.set(stage(date,0),{etag:"synthetic-stage",value:bytes});
 return b;
}

test("readable state object with corrupt JSON or invalid schema recovers exact current v2 archive by observed CAS, without recollection",async()=>{
 const original=await seedStateRecovery();const p=bound(original),a=raw(original,archive(date));
 for(const invalid of ["{not-json",JSON.stringify({data:{dataMode:"sites-native"},expiresAt:"invalid"})]){
  const b=bucket(original.objects);stripDerived(b);const previous={etag:"corrupt-observed",value:invalid};b.objects.set(state,previous);
  let replacement=0;b.before=async(op,k,_value,o)=>{if(op==="put"&&k===state){
   replacement++;assert.equal(o?.onlyIf?.etagMatches,previous.etag,"corrupt state is replaceable only at observed object revision");
   assert.equal(o?.onlyIf?.etagDoesNotMatch,undefined);
  }};
  const retry=now+120_000,c2=collector(retry,second);const recovered=await refresh(b,retry,c2.collect);
  assert.equal(c2.calls,0);assert.equal(replacement,1);
  assert.equal(recovered.nativeDaily.coreComplete,true);assert.equal(recovered.nativeDaily.publicationId,p.batch.publicationId);assert.equal(recovered.nativeRuntime.storage,"persistent");
  assert.equal(raw(b,archive(date)),a);assert.equal(raw(b,p.k),p.bytes);assert.equal(json(b,state).data.nativeDaily.publicationId,p.batch.publicationId);
  assert.equal((await projection(b,sentinel,retry)).entry.last,date);assert.equal((await projection(b,second,retry)).entry,null);assert.equal(b.objects.has(checkpoint),true);
 }
});

test("corrupt existing state is preserved without provider query when no trusted current v2 authority exists",async()=>{
 const original=await seedStateRecovery();bound(original);
 for(const canonical of ["missing","legacy","invalid","malformed-vulnerabilities","malformed-history"]){
  const b=bucket(original.objects);stripDerived(b);
  if(canonical==="missing")b.objects.delete(archive(date));
  else{
   const a=json(b,archive(date));
   if(canonical==="legacy"){a.nativeRuntime.longitudinalProjection="received-v1";delete a.nativeRuntime.longitudinalProofVersion;delete a.nativeRuntime.longitudinalProof;}
   else if(canonical==="malformed-vulnerabilities")a.vulnerabilities=null;
   else if(canonical==="malformed-history")a.history=null;
   else a.nativeDaily.coreComplete=false;
   b.objects.set(archive(date),{...b.objects.get(archive(date)),value:JSON.stringify(a)});
  }
  b.objects.set(state,{etag:"bad-state",value:canonical==="missing"?"{broken":JSON.stringify({data:{},expiresAt:null})});
  const preserved=snapshot(b),retry=now+120_000,c2=collector(retry,second);const outcome=await refresh(b,retry,c2.collect);
  assert.equal(c2.calls,0,canonical);assert.equal(outcome.nativeRuntime.storage,"unavailable",canonical);
  assert.equal(snapshot(b),preserved,"invalid state and evidence must not be overwritten without trusted current archive");
  assert.equal(b.objects.has(checkpoint),false);
 }
});

test("state GET transport failure is fail-closed even with a valid current v2 canonical archive",async()=>{
 const b=await seedStateRecovery();const p=bound(b),preserved=snapshot(b);let failures=0;
 b.before=async(op,k)=>{if(op==="get"&&k===state){failures++;throw Error("state GET unavailable");}};
 const retry=now+16*60_000,c2=collector(retry,second);const j=b.journal.length;
 const result=await refresh(b,retry,c2.collect);
 assert.equal(failures,1);assert.equal(c2.calls,0);assert.equal(result.nativeRuntime.storage,"unavailable");
 assert.equal(snapshot(b),preserved);assert.equal(raw(b,p.k),p.bytes);assert.ok(!b.journal.slice(j).some(e=>e[0]!=="get"));
});
