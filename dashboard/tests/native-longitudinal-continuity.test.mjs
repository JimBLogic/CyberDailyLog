import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import test from "node:test";
import {registerHooks} from "node:module";

// Execute actual Node 24 native TypeScript modules without transpiled copies.
// Resolve only local extensionless TypeScript and the pinned JSON seed; every
// closure, sidecar and manifest in the test is synthetic, in-memory only.
const hooks=registerHooks({
 resolve(specifier,context,next){
  if(specifier.startsWith(".")&&context.parentURL&&!/\.[a-z]+$/i.test(specifier)){
   const candidate=new URL(specifier+".ts",context.parentURL);
   if(existsSync(candidate))return next(candidate.href,context);
  }
  return next(specifier,context);
 },
 load(url,context,next){
  if(url.endsWith("/lib/historical-first-seen.json"))return {
   format:"module",source:"export default "+readFileSync(new URL(url),"utf8"),shortCircuit:true
  };
  return next(url,context);
 }
});
const mod=await import("../lib/native-longitudinal.ts");
const store=await import("../lib/native-longitudinal-store.ts");
hooks.deregister();
const prefix="cyberdailylog/native/longitudinal-v1/";
const checkpoint=prefix+"checkpoint.json";
const id="CVE-2026-123450",other="CVE-2026-123451";
const row=(values={})=>({id,nvd:true,kev:false,ransomware:null,cvss:7.5,cvssVersion:"3.1",epss:.1,withdrawn:false,modifiedAt:null,...values});
const batch=(date,rows=[row()],sample=rows.map(r=>r.id),scope="received")=>({schema:1,date,publicationId:"continuity-"+date,generatedAt:date+"T05:10:00Z",scope,rows,sample});
const archived=b=>({nativeRuntime:b.scope==="received"?{longitudinalProjection:"received-v1"}:{},nativeDaily:{date:b.date,publicationId:b.publicationId,coreComplete:true},generatedAt:b.generatedAt,assessed:b.sample.length,sourceHealth:[{source:"official_nvd_backup",status:"healthy",itemsReceived:b.rows.filter(x=>x.nvd).length},{source:"official_cisa_backup",status:"healthy",itemsReceived:b.rows.filter(x=>x.kev===true).length}],
 vulnerabilities:b.rows.filter(r=>b.sample.includes(r.id)).map(r=>({id:r.id,sourceName:r.nvd?"NVD API 2.0":"CISA KEV JSON",cvssScore:r.cvss,cvssVersion:r.cvssVersion,epssScore:r.epss,cisaKev:r.kev,knownRansomwareUse:r.ransomware}))});
function bucket(){let revision=0;const objects=new Map;let writes=0;return {objects,get writes(){return writes;},async get(k){const a=objects.get(k);return a?{etag:a.etag,json:async()=>JSON.parse(a.value)}:null;},async put(k,value,o){writes++;const old=objects.get(k);if(o?.onlyIf?.etagDoesNotMatch==="*"&&old||o?.onlyIf?.etagMatches&&old?.etag!==o.onlyIf.etagMatches)return null;const v={value,etag:String(++revision)};objects.set(k,v);return v;},async delete(k){assert.match(k,/longitudinal-v1\/checkpoint\//);objects.delete(k);}};}
const now=date=>Date.parse(date+"T10:00:00Z");
const reader=files=>async(_b,date)=>files.get(date)??null;
const bytes=b=>JSON.stringify([...b.objects.entries()].sort(([a],[c])=>a.localeCompare(c)));
async function record(b,files,batch){const a=archived(batch);files.set(batch.date,a);assert.equal(await store.saveObservationBatch(b,a,batch),true);}
async function projection(b,read,who,end){const before=bytes(b),writes=b.writes;const value=await store.readLongitudinal(b,read,who,now(end));assert.equal(bytes(b),before,"read-only API projection must not write or mutate evidence");assert.equal(b.writes,writes);return value;}

test("empty replay is unavailable rather than a complete zero-observation result",async()=>{
 const b=bucket(),files=new Map,read=reader(files);
 const report=await projection(b,read,id,"2026-12-01");
 assert.equal(report.complete,false);
 assert.equal(report.sampleCloses,0);
 assert.equal(report.receivedCloses,0);
 assert.equal(report.observedCount,0);
 assert.equal(report.entry,null);
 assert.equal(report.firstDate,null);
 assert.equal(report.lastDate,null);
 assert.equal(await store.updateLongitudinalCheckpoint(b,"2026-12-01",read),false);
 assert.equal(b.objects.has(checkpoint),false);
});

test("expected received-v1 sidecar absence is incomplete, cannot promote sample-only checkpoint, exact late sidecar recovers",async()=>{
 const b=bucket(),a=batch("2026-12-01",[row(),row({id:other})],[id]),files=new Map([[a.date,archived(a)]]),read=reader(files);
 const before=await projection(b,read,other,a.date);
 assert.equal(before.complete,false);
 assert.equal(before.receivedCloses,0);
 assert.equal(before.sampleCloses,1);
 assert.equal(before.missingExpectedSidecars,1);
 assert.equal(before.entry,null,"unsampled vulnerability is unknown, not resolved");
 assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),false);
 assert.equal(b.objects.has(checkpoint),false);
 await record(b,files,a);
 assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),true);
 const recovered=await projection(b,read,other,a.date);
 assert.equal(recovered.receivedCloses,1);
 assert.equal(recovered.missingExpectedSidecars,0);
 assert.equal(recovered.entry.last,a.date);
 assert.equal(recovered.entry.inSample,false);
 assert.equal(recovered.entry.observations,1);
 const unchanged=bytes(b),writes=b.writes;
 assert.equal(await store.saveObservationBatch(b,files.get(a.date),a),true);
 assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),true);
 assert.equal(bytes(b),unchanged,"idempotent close replay must not rewrite authoritative evidence");
 assert.equal(b.writes,writes);
});

test("corrupt expected sidecar cannot turn immutable sample fallback into complete received history",async()=>{
 const b=bucket(),a=batch("2026-12-01",[row(),row({id:other})],[id]),files=new Map([[a.date,archived(a)]]),read=reader(files);
 const invalid={...a,publicationId:"invalid"};
 await b.put(prefix+"daily/"+a.date+".json",JSON.stringify(invalid));
 const before=await projection(b,read,other,a.date);
 assert.equal(before.complete,false);
 assert.equal(before.invalidSidecars,1);
 assert.equal(before.receivedCloses,0);
 assert.equal(before.sampleCloses,1);
 assert.equal(before.entry,null);
 const unchanged=bytes(b);
 assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),false);
 assert.equal(bytes(b),unchanged,"corrupt stored evidence is preserved, not repaired by guessed observations");
 assert.equal(await store.saveObservationBatch(b,files.get(a.date),a),false,"immutable conflicting sidecar is never replaced");
 assert.equal(b.objects.has(checkpoint),false);
});

test("known incomplete canonical closure is not an empty sample or a completed longitudinal close",async()=>{
 const b=bucket(),a=batch("2026-12-01"),next=batch("2026-12-02",[row({id:other})]);
 const files=new Map,read=reader(files);
 await record(b,files,a);
 assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),true);
 const partial=archived(next);
 partial.nativeDaily.coreComplete=false;files.set(next.date,partial);
 const report=await projection(b,read,id,next.date);
 assert.equal(report.complete,false);
 assert.equal(report.lastDate,a.date);
 assert.equal(report.entry.observations,1);
 assert.equal(report.entry.inSample,true,"incomplete close does not manufacture sample exit");
 assert.equal(await store.updateLongitudinalCheckpoint(b,next.date,read),false);
});

test("late interior close enters the chronological ledger before a later checkpoint and preserves reentry/source semantics",async()=>{
 const b=bucket(),a=batch("2026-12-01"),
  middle=batch("2026-12-02",[row({cvss:8.2,epss:0,kev:true}),row({id:other})],[other]),
  later=batch("2026-12-03",[row({cvss:9,cvssVersion:"4.0",epss:null,kev:true})],[id]),
  append=batch("2026-12-04",[row({nvd:false,cvss:null,cvssVersion:null,epss:null,kev:true,withdrawn:null})],[id]);
 const files=new Map,read=reader(files);
 await record(b,files,a);assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),true);
 const firstManifest=b.objects.get(checkpoint).value;
 await record(b,files,later);
 assert.equal(await store.updateLongitudinalCheckpoint(b,later.date,read),false,"new internal gap may not become irreversible chronology");
 assert.equal(b.objects.get(checkpoint).value,firstManifest);
 const incomplete=await projection(b,read,id,later.date);
 assert.equal(incomplete.complete,false);
 assert.equal(incomplete.lastDate,a.date);
 await record(b,files,middle);
 assert.equal(await store.updateLongitudinalCheckpoint(b,later.date,read),true);
 const oracle=mod.emptyLedger();
 for(const x of [a,middle,later])mod.applyBatch(oracle,x);
 const result=await projection(b,read,id,later.date);
 for(const key of ["sampleCloses","receivedCloses","observedCount","sampleExits","sampleReturns","changes"])assert.equal(result[key],oracle[key],key);
 for(const key of ["first","last","observations","inSample","firstSample","lastSample","cvss","epss","kev","withdrawn","events"])assert.equal(JSON.stringify(result.entry[key]),JSON.stringify(oracle.entries[id][key]),key);
 assert.equal(result.entry.epss.value,0,"later missing EPSS does not erase verified zero");
 assert.ok(result.entry.events.some(x=>x.kind==="kev-added"&&x.date===middle.date));
 assert.ok(result.entry.events.some(x=>x.kind==="cvss-changed"&&x.date===middle.date));
 assert.ok(result.entry.events.some(x=>x.kind==="cvss-method-changed"&&x.date===later.date));
 assert.equal(result.sampleExits,2);assert.equal(result.sampleReturns,1);assert.equal(result.observedCount,2);
 const otherEntry=await projection(b,read,other,later.date);
 assert.equal(otherEntry.entry.last,middle.date);
 assert.equal(otherEntry.entry.inSample,false);
 assert.equal(otherEntry.entry.withdrawn.value,false,"sample absence is not a withdrawal/resolution");
 assert.ok(otherEntry.entry.events.some(x=>x.kind==="sample-left"));
 await record(b,files,append);
 assert.equal(await store.updateLongitudinalCheckpoint(b,append.date,read),true);
 mod.applyBatch(oracle,append);
 const after=await projection(b,read,id,append.date);
 assert.equal(after.entry.observations,4);
 assert.equal(after.entry.cvss.value.score,9);
 assert.equal(after.entry.cvss.value.version,"4.0");
 assert.equal(after.entry.cvss.date,later.date,"CISA-only receipt cannot replace known CVSS");
 assert.equal(after.entry.epss.value,0);
 assert.equal(after.entry.epss.date,middle.date);
 assert.equal(after.changes,oracle.changes);
 assert.equal(after.sampleReturns,1);
 const writes=b.writes;
 assert.equal(await store.updateLongitudinalCheckpoint(b,append.date,read),true);
 assert.equal(b.writes,writes,"same date replay is idempotent");
});

// Build the exact previous schema-2 representation from synthetic history.
// It models a deployed checkpoint which already skipped four historical dates;
// future safe append must retain its chronology and signal reconciliation.
async function legacyCheckpoint(b,files,batches,missing){
 const l=mod.emptyLedger();for(const x of batches)mod.applyBatch(l,x);
 const summary=Object.fromEntries(["firstDate","lastDate","lastPublicationId","sampleCloses","receivedCloses","observedCount","changes","sampleExits","sampleReturns"].map(k=>[k,l[k]]));
 for(let shard=0;shard<store.SHARDS;shard++){
  const local=mod.emptyLedger();
  for(const x of batches)mod.applyBatch(local,{...x,rows:x.rows.filter(r=>store.shardFor(r.id)===shard),sample:x.sample.filter(id=>store.shardFor(id)===shard)});
  await b.put(prefix+"checkpoint/"+l.lastPublicationId+"/"+shard+".json",mod.encodeLedger(local));
 }
 await b.put(checkpoint,JSON.stringify({schema:2,summary,missing,invalidSidecars:0,previous:null}));
 for(const x of batches){
  files.set(x.date,archived(x));
  if(x.scope==="received")await b.put(prefix+"daily/"+x.date+".json",JSON.stringify(x));
 }
 return l;
}

test("legacy 32-day checkpoint with 28 closes and four internal gaps remains explicit, but future healthy close can append",async()=>{
 const b=bucket(),files=new Map,read=reader(files);
 const excluded=new Set(["2026-12-18","2026-12-19","2026-12-24","2026-12-25"]);
 const days=Array.from({length:32},(_,i)=>new Date(Date.parse("2026-11-30T12:00:00Z")+i*86400000).toISOString().slice(0,10));
 const legacy=days.filter(d=>!excluded.has(d)).map((date,i)=>batch(date,[row()],[id],i<25?"sample":"received"));
 assert.equal(legacy.length,28);
 const prior=await legacyCheckpoint(b,files,legacy.slice(0,-1),4);
 const original=await legacyCheckpoint(b,files,legacy,4);
 const oldWithPrevious=JSON.parse(b.objects.get(checkpoint).value);
 oldWithPrevious.previous=prior.lastPublicationId;
 await b.put(checkpoint,JSON.stringify(oldWithPrevious));
 const retained=await projection(b,read,id,"2026-12-31");
 assert.equal(retained.sampleCloses,28);assert.equal(retained.receivedCloses,3);
 assert.equal(retained.firstDate,"2026-11-30");assert.equal(retained.lastDate,"2026-12-31");
 assert.equal(retained.complete,false);
 assert.equal(retained.reconciliationRequired,true);
 const oldManifest=b.objects.get(checkpoint).value;
 const anchors=[original.lastPublicationId,prior.lastPublicationId].sort();
 const oldGeneration=[...b.objects.entries()].filter(([k])=>anchors.some(id=>k.includes("/checkpoint/"+id+"/"))).map(([k,v])=>[k,v.value]);
 assert.equal(oldGeneration.length,store.SHARDS*2);
 const next=batch("2027-01-01");
 await record(b,files,next);
 assert.equal(await store.updateLongitudinalCheckpoint(b,next.date,read),true,"healthy append does not silently freeze an existing legacy gap forever");
 const appended=await projection(b,read,id,next.date);
 assert.equal(appended.firstDate,original.firstDate);
 assert.equal(appended.lastDate,next.date);
 assert.equal(appended.sampleCloses,29);assert.equal(appended.receivedCloses,4);
 assert.equal(appended.entry.observations,29);
 assert.equal(appended.complete,false,"appending does not retrospectively certify skipped days");
 assert.equal(appended.reconciliationRequired,true);
 assert.notEqual(b.objects.get(checkpoint).value,oldManifest);
 const firstAppend=JSON.parse(b.objects.get(checkpoint).value);
 assert.deepEqual([...firstAppend.legacyAnchors].sort(),anchors);
 for(const [k,v] of oldGeneration)assert.equal(b.objects.get(k)?.value,v,"previous checkpoint retained byte-identically");
 // Rotate the healthy active/previous generations several more times; both
 // original unresolved anchors remain protected but the cache stays bounded.
 for(const date of ["2027-01-02","2027-01-03","2027-01-04"]){
  const next=batch(date);await record(b,files,next);
  assert.equal(await store.updateLongitudinalCheckpoint(b,date,read),true);
  const manifest=JSON.parse(b.objects.get(checkpoint).value);
  assert.deepEqual([...manifest.legacyAnchors].sort(),anchors);
  const report=await projection(b,read,id,date);
  assert.equal(report.complete,false);assert.equal(report.reconciliationRequired,true);
  for(const [k,v] of oldGeneration)assert.equal(b.objects.get(k)?.value,v,"pinned legacy anchor remains byte-identical across rotations");
 }
 const generations=new Set([...b.objects.keys()].filter(k=>k.includes("/checkpoint/")).map(k=>k.split("/").at(-2)));
 const finalManifest=JSON.parse(b.objects.get(checkpoint).value);
 assert.deepEqual([...generations].sort(),[...anchors,finalManifest.previous,finalManifest.summary.lastPublicationId].sort(),"only active, previous, and at most two protected anchors survive");
});

test("legacy contiguous checkpoint that already skipped an explicitly expected sidecar stays unreconciled",async()=>{
 const b=bucket(),files=new Map,read=reader(files);
 const full=batch("2026-12-01",[row(),row({id:other})],[id]);
 const sample=mod.sampleBatch(archived(full));
 assert.ok(sample);
 await legacyCheckpoint(b,files,[sample],29);
 // Same canonical publication actually declared received-v1. The old
 // checkpoint had promoted sample fallback without recording that absence.
 files.set(full.date,archived(full));
 const before=await projection(b,read,other,full.date);
 assert.equal(before.complete,false);
 assert.equal(before.reconciliationRequired,true);
 assert.equal(before.missingExpectedSidecars,1);
 assert.equal(before.entry,null);
 const old=bytes(b);
 assert.equal(await store.updateLongitudinalCheckpoint(b,full.date,read),false);
 assert.equal(bytes(b),old);
 await record(b,files,full);
 // Only a new reconciliation generation may fix this previously promoted
 // old checkpoint. Availability of a late sidecar is not evidence that the
 // old shard ever included its off-sample observations.
 const after=await projection(b,read,other,full.date);
 assert.equal(after.complete,false);
 assert.equal(after.reconciliationRequired,true);
 assert.equal(after.entry,null);
 assert.equal(await store.updateLongitudinalCheckpoint(b,full.date,read),false);
});

test("malformed continuity/anchor metadata cannot be used as a trusted checkpoint or authorize a write",async t=>{
 const variants=[
  ["unknown continuity",m=>{m.continuity="unknown";}],
  ["unresolved without anchors",m=>{m.continuity="unresolved-legacy-v1";}],
  ["too many anchors",m=>{m.continuity="unresolved-legacy-v1";m.legacyAnchors=["a","b","c"];}],
  ["duplicate anchors",m=>{m.continuity="unresolved-legacy-v1";m.legacyAnchors=["a","a"];}],
  ["path traversal anchor",m=>{m.continuity="unresolved-legacy-v1";m.legacyAnchors=["../escape"];}],
  ["active generation anchor",m=>{m.continuity="unresolved-legacy-v1";m.legacyAnchors=[m.summary.lastPublicationId];}],
  ["verified marker with anchor",m=>{m.continuity="verified-contiguous-v1";m.missingExpectedSidecars=0;m.legacyAnchors=["a"];}],
  ["impossible close count",m=>{m.summary.sampleCloses=33;}],
 ];
 for(const [label,mutate] of variants)await t.test(label,async()=>{
  const b=bucket(),files=new Map,read=reader(files),a=batch("2026-12-01");
  await legacyCheckpoint(b,files,[a],29);
  const manifest=JSON.parse(b.objects.get(checkpoint).value);
  mutate(manifest);await b.put(checkpoint,JSON.stringify(manifest));
  const result=await projection(b,read,id,a.date);
  assert.equal(result.complete,false,label);
  assert.equal(result.reconciliationRequired,true,label);
  assert.notEqual(result.source,"checkpoint",label);
  const before=bytes(b),writes=b.writes;
  assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),false,label);
  assert.equal(bytes(b),before,label);
  assert.equal(b.writes,writes,label);
 });
});

test("future-dated checkpoint is never presented as current or silently certified by replay",async()=>{
 const b=bucket(),files=new Map,read=reader(files),a=batch("2026-12-01"),future=batch("2026-12-02",[row({id:other})]);
 await legacyCheckpoint(b,files,[a,future],28);
 const result=await projection(b,read,id,a.date);
 assert.equal(result.complete,false);
 assert.equal(result.reconciliationRequired,true);
 assert.notEqual(result.source,"checkpoint");
 assert.equal(result.lastDate,a.date);
 assert.equal(result.entry.last,a.date);
 assert.equal(result.observedCount,1);
 const before=bytes(b);
 assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),false);
 assert.equal(bytes(b),before);
});

test("healthy contiguous checkpoint rotation keeps two generations and never creates protected legacy anchors",async()=>{
 const b=bucket(),files=new Map,read=reader(files);
 for(const date of ["2026-12-01","2026-12-02","2026-12-03","2026-12-04"]){
  const a=batch(date);await record(b,files,a);
  assert.equal(await store.updateLongitudinalCheckpoint(b,date,read),true);
  const result=await projection(b,read,id,date);
  assert.equal(result.complete,true);
  assert.equal(result.reconciliationRequired,false);
 }
 const manifest=JSON.parse(b.objects.get(checkpoint).value);
 assert.equal(manifest.continuity,"verified-contiguous-v1");
 assert.ok(!manifest.legacyAnchors?.length);
 assert.equal([...b.objects.keys()].filter(k=>k.includes("/checkpoint/")).length,store.SHARDS*2);
 assert.equal([...b.objects.keys()].filter(k=>k.includes("/daily/")).length,4,"immutable daily sidecars never rotated");
});

test("checkpoint older than bounded 30-day replay remains retained and incomplete rather than truncating observation history",async()=>{
 const b=bucket(),files=new Map,read=reader(files),a=batch("2026-11-01");
 await legacyCheckpoint(b,files,[a],29);
 const result=await projection(b,read,id,"2026-12-31");
 assert.equal(result.complete,false);
 assert.equal(result.firstDate,a.date);
 assert.equal(result.lastDate,a.date);
 assert.equal(result.entry.last,a.date);
 assert.equal(result.entry.observations,1);
 assert.equal(result.source,"checkpoint");
});

test("promoted marker temporarily loses latest sidecar, blocks writes, and resumes only when exact evidence returns",async()=>{
 const b=bucket(),files=new Map,read=reader(files);
 const a=batch("2026-12-01",[row(),row({id:other})],[id]),next=batch("2026-12-02");
 await record(b,files,a);
 assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),true);
 const key=prefix+"daily/"+a.date+".json",saved=b.objects.get(key),manifest=b.objects.get(checkpoint);
 const healthy=await projection(b,read,other,a.date);
 assert.equal(healthy.complete,true);
 assert.equal(healthy.reconciliationRequired,false);
 await record(b,files,next);
 for(const corruption of ["missing","invalid"]){
  if(corruption==="missing")b.objects.delete(key);else b.objects.set(key,{...saved,value:JSON.stringify({...a,publicationId:"wrong-publication"})});
  const result=await projection(b,read,other,a.date);
  assert.equal(result.complete,false,corruption);
  assert.equal(result.source,"checkpoint",corruption);
  assert.equal(result.reconciliationRequired,false,corruption);
  assert.equal(result.missingExpectedSidecars,corruption==="missing"?1:0,corruption);
  assert.equal(result.invalidSidecars,corruption==="invalid"?1:0,corruption);
  assert.deepEqual(result.entry,healthy.entry,"retained observation must not be erased");
  const pending=await projection(b,read,other,next.date);
  assert.equal(pending.complete,false,corruption);
  assert.equal(pending.pendingCloses,1,corruption);
  const unchanged=bytes(b),writes=b.writes;
  assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),false,corruption);
  assert.equal(await store.updateLongitudinalCheckpoint(b,next.date,read),false,corruption);
  assert.equal(bytes(b),unchanged,corruption);
  assert.equal(b.writes,writes,corruption);
  assert.deepEqual(b.objects.get(checkpoint),manifest,"temporary loss must not persist a legacy marker");
  b.objects.set(key,saved);
  const restored=await projection(b,read,other,a.date);
  assert.ok(Number.isFinite(Date.parse(restored.checkpointIntegrityCheckedAt)));
  assert.deepEqual({...restored,checkpointIntegrityCheckedAt:healthy.checkpointIntegrityCheckedAt},healthy);
  assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),true);
  assert.equal(b.writes,writes,"restoration must not rewrite authoritative evidence");
 }
 assert.equal(await store.updateLongitudinalCheckpoint(b,next.date,read),true);
 const updated=await projection(b,read,other,next.date);
 assert.equal(updated.complete,true);
 assert.equal(updated.reconciliationRequired,false);
 assert.equal(updated.invalidSidecars,0);
 assert.equal(updated.missingExpectedSidecars,0);
 assert.equal(updated.receivedCloses,2);
 assert.equal(JSON.parse(b.objects.get(checkpoint).value).continuity,"verified-contiguous-v1");
});

test("short contiguous all-received legacy checkpoint cannot freeze temporary latest sidecar loss into unresolved history",async()=>{
 const b=bucket(),files=new Map,read=reader(files);
 const a=batch("2026-12-01"),last=batch("2026-12-02",[row(),row({id:other})],[id]),next=batch("2026-12-03");
 await legacyCheckpoint(b,files,[a,last],28);
 const key=prefix+"daily/"+last.date+".json",saved=b.objects.get(key),manifest=b.objects.get(checkpoint);
 const healthy=await projection(b,read,other,last.date);
 assert.equal(healthy.complete,true);
 assert.equal(healthy.reconciliationRequired,false);
 await record(b,files,next);
 for(const corruption of ["missing","invalid"]){
  if(corruption==="missing")b.objects.delete(key);else b.objects.set(key,{...saved,value:JSON.stringify({...last,publicationId:"wrong-publication"})});
  const result=await projection(b,read,other,last.date);
  assert.equal(result.complete,false,corruption);
  assert.equal(result.source,"checkpoint",corruption);
  assert.equal(result.reconciliationRequired,true,corruption);
  assert.equal(result.missingExpectedSidecars,corruption==="missing"?1:0,corruption);
  assert.equal(result.invalidSidecars,corruption==="invalid"?1:0,corruption);
  assert.deepEqual(result.entry,healthy.entry,corruption);
  const pending=await projection(b,read,other,next.date);
  assert.equal(pending.complete,false,corruption);
  assert.equal(pending.pendingCloses,1,corruption);
  const unchanged=bytes(b),writes=b.writes;
  assert.equal(await store.updateLongitudinalCheckpoint(b,last.date,read),false,corruption);
  assert.equal(await store.updateLongitudinalCheckpoint(b,next.date,read),false,corruption);
  assert.equal(bytes(b),unchanged,corruption);
  assert.equal(b.writes,writes,corruption);
  assert.deepEqual(b.objects.get(checkpoint),manifest,"temporary loss must not persist a legacy marker");
  b.objects.set(key,saved);
  const restored=await projection(b,read,other,last.date);
  assert.ok(Number.isFinite(Date.parse(restored.checkpointIntegrityCheckedAt)));
  assert.deepEqual({...restored,checkpointIntegrityCheckedAt:healthy.checkpointIntegrityCheckedAt},healthy);
  assert.equal(await store.updateLongitudinalCheckpoint(b,last.date,read),true);
  assert.equal(b.writes,writes,corruption);
 }
 assert.equal(await store.updateLongitudinalCheckpoint(b,next.date,read),true);
 const updated=await projection(b,read,other,next.date);
 assert.equal(updated.complete,true);
 assert.equal(updated.reconciliationRequired,false);
 assert.equal(updated.invalidSidecars,0);
 assert.equal(updated.missingExpectedSidecars,0);
 assert.equal(updated.receivedCloses,3);
 const final=JSON.parse(b.objects.get(checkpoint).value);
 assert.equal(final.continuity,"verified-contiguous-v1");
 assert.equal(final.legacyAnchors,undefined);
});

test("committed checkpoint: missing and corrupt shards cannot certify aggregate or detail",async()=>{
 const b=bucket(),files=new Map,read=reader(files),a=batch("2026-12-01");
 await record(b,files,a);
 assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),true);
 assert.equal((await projection(b,read,null,a.date)).complete,true);
 const key=prefix+"checkpoint/"+a.publicationId+"/"+store.shardFor(id)+".json";
 const original=b.objects.get(key);
 assert.ok(original);
 const bad=JSON.parse(original.value);bad.entries[id].cvss.value.score=0;
 // Same structure, counters, shard and publication id: only content differs.
 b.objects.set(key,{...original,value:JSON.stringify(bad)});
 const corrupted=await projection(b,read,id,a.date);
 assert.equal(corrupted.complete,false,"structurally valid tampering cannot certify the detail");
 assert.notEqual(corrupted.entry?.cvss?.value?.score,0);
 assert.equal((await projection(b,read,null,a.date)).complete,false,"aggregate must not certify corrupt generation");
 b.objects.delete(key);
 assert.equal((await projection(b,read,null,a.date)).complete,false,"aggregate must not certify a missing shard");
 assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),false,"same generation is not verified by date identity alone");
 b.objects.set(key,original);
 assert.equal((await projection(b,read,id,a.date)).complete,true);
});

test("checkpoint receipt aggregate rejects a forged but structurally valid manifest total",async()=>{
 const b=bucket(),files=new Map,read=reader(files),a=batch("2026-12-01");
 await record(b,files,a);
 assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),true);
 const original=b.objects.get(checkpoint);const m=JSON.parse(original.value);
 m.summary.observedCount+=1;
 b.objects.set(checkpoint,{...original,value:JSON.stringify(m)});
 const report=await projection(b,read,null,a.date);
 assert.equal(report.complete,false);
 assert.equal(report.observedCount,1,"fallback shows only independently replayed count");
 b.objects.set(checkpoint,original);
 assert.equal((await projection(b,read,null,a.date)).complete,true);
});

test("R2 HEAD receipt witness is bounded, dated, and never substitutes for the selected shard digest",async()=>{
 const b=bucket(),files=new Map,read=reader(files),a=batch("2026-12-01");
 let heads=0;
 b.head=async key=>{heads++;const value=b.objects.get(key);return value?{etag:value.etag,size:Buffer.byteLength(value.value)}:null;};
 await record(b,files,a);
 assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),true);
 const original=Date.now;
 let clock=Date.parse("2026-12-01T10:00:00Z");
 Date.now=()=>clock;
 try{
  const fresh=await projection(b,read,null,a.date);
  assert.equal(fresh.checkpointIntegrity,"verified-receipts");
  assert.equal(fresh.checkpointIntegrityBasis,"bounded-replay");
  assert.equal(fresh.checkpointIntegrityScope,"metadata");
  assert.equal(fresh.checkpointDetailDigestVerified,false);
  assert.equal(fresh.checkpointIntegrityCheckedAt,new Date(clock).toISOString());
  assert.equal(heads,store.SHARDS);
  clock+=15_000;
  const cached=await projection(b,read,id,a.date);
  assert.equal(cached.checkpointDetailDigestVerified,true);
  assert.equal(cached.checkpointIntegrityCheckedAt,fresh.checkpointIntegrityCheckedAt);
  assert.equal(heads,store.SHARDS,"detail uses the same bounded all-shard metadata witness");
  const key=prefix+"checkpoint/"+a.publicationId+"/"+store.shardFor(id)+".json";
  const saved=b.objects.get(key);
  // Simulate content alteration with preserved metadata even in an adapter;
  // selected detail must hash the body regardless of warm HEAD witness.
  b.objects.set(key,{...saved,value:saved.value.replace('"score":7.5','"score":1.5')});
  assert.equal((await projection(b,read,id,a.date)).checkpointIntegrity,"unavailable");
  b.objects.set(key,saved);
  const repaired=await projection(b,read,null,a.date);
  assert.equal(repaired.complete,true);
  assert.equal(heads,store.SHARDS*2,"bad detail invalidates cached metadata witness");
  b.objects.delete(key);
  const withinTtl=await projection(b,read,null,a.date);
  assert.equal(withinTtl.checkpointIntegrityCheckedAt,repaired.checkpointIntegrityCheckedAt);
  clock-=1; // wall clock moves backwards: do not extend stale positive witness
  const reversed=await projection(b,read,null,a.date);
  assert.equal(reversed.complete,false);
  assert.equal(reversed.checkpointIntegrity,"unavailable");
  b.objects.set(key,saved);
  const recached=await projection(b,read,null,a.date);
  assert.equal(recached.complete,true);
  b.objects.delete(key);
  clock+=30_001;
  const expired=await projection(b,read,null,a.date);
  assert.equal(expired.complete,false);
  assert.equal(expired.checkpointIntegrity,"unavailable");
  assert.ok(heads>store.SHARDS*2);
 }finally{Date.now=original;}
});

test("partially declared, unsupported, reordered or malformed checkpoint receipts never fall back to legacy",async t=>{
 const variants=[
  ["unsupported version",m=>m.shardProofVersion=2],
  ["missing proof declaration",m=>delete m.shardProofVersion],
  ["missing receipts",m=>delete m.shardReceipts],
  ["wrong inheritance",m=>m.shardProofBasis="untrusted"],
  ["duplicate indices",m=>m.shardReceipts[0].index=1],
  ["malformed hash",m=>m.shardReceipts[0].digest="0".repeat(63)],
  ["negative size",m=>m.shardReceipts[0].byteLength=-1],
  ["empty etag",m=>m.shardReceipts[0].etag=""],
  ["changed count",m=>m.shardReceipts[0].changes+=1],
 ];
 for(const [name,mutate] of variants)await t.test(name,async()=>{
  const b=bucket(),files=new Map,read=reader(files),a=batch("2026-12-01");
  await record(b,files,a);
  assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),true);
  const previous=b.objects.get(checkpoint),m=JSON.parse(previous.value);mutate(m);
  b.objects.set(checkpoint,{...previous,value:JSON.stringify(m)});
  const report=await projection(b,read,null,a.date);
  assert.equal(report.complete,false);
  assert.equal(report.checkpointIntegrity,"unavailable");
  const unchanged=bytes(b),writes=b.writes;
  assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),false);
  assert.equal(bytes(b),unchanged);assert.equal(b.writes,writes);
 });
});

test("legacy derived generation stays explicitly uncommitted; new receipts protect bytes without retroactive proof",async()=>{
 const b=bucket(),files=new Map,read=reader(files),a=batch("2026-12-01"),next=batch("2026-12-02");
 await legacyCheckpoint(b,files,[a],29);
 const legacy=await projection(b,read,id,a.date);
 assert.equal(legacy.checkpointIntegrity,"legacy-uncommitted");
 assert.equal(legacy.checkpointIntegrityScope,"legacy-presence");
 assert.equal(legacy.checkpointDetailDigestVerified,false);
 await record(b,files,next);
 assert.equal(await store.updateLongitudinalCheckpoint(b,next.date,read),true);
 const result=await projection(b,read,id,next.date);
 assert.equal(result.checkpointIntegrity,"verified-receipts");
 assert.equal(result.checkpointIntegrityBasis,"legacy-derived");
 assert.equal(result.checkpointDetailDigestVerified,true);
 const key=prefix+"checkpoint/"+next.publicationId+"/"+store.shardFor(id)+".json";
 const untouched=b.objects.get(checkpoint),saved=b.objects.get(key);
 b.objects.delete(key);
 const missing=await projection(b,read,null,next.date);
 assert.equal(missing.complete,false);assert.equal(missing.checkpointIntegrity,"unavailable");
 const third=batch("2026-12-03");await record(b,files,third);
 const unchanged=bytes(b),writes=b.writes;
 assert.equal(await store.updateLongitudinalCheckpoint(b,third.date,read),false);
 assert.deepEqual(b.objects.get(checkpoint),untouched);
 assert.equal(bytes(b),unchanged);assert.equal(b.writes,writes);
 b.objects.set(key,saved);
 assert.equal(await store.updateLongitudinalCheckpoint(b,third.date,read),true);
 const newGeneration=await projection(b,read,id,third.date);
 assert.equal(newGeneration.checkpointIntegrityBasis,"legacy-derived");
 assert.equal(newGeneration.entry.observations,3);
});

test("legacy shard impossible points/events cannot be certified or laundered into a new receipt",async t=>{
 const variants=[
  ["CVSS above range",e=>e.cvss.value.score=11],
  ["CVSS null instead of finite",e=>e.cvss.value.score=null],
  ["EPSS above range",e=>e.epss.value=999],
  ["KEV nonboolean",e=>e.kev.value="yes"],
  ["withdrawal nonboolean",e=>e.withdrawn.value=1],
  ["point outside observation span",e=>e.epss.date="2026-11-30"],
  ["unknown event",e=>e.events[0].kind="resolved"],
  ["future event",e=>e.events[0].date="2026-12-03"],
  ["invalid event score",e=>{e.events[0].kind="cvss-changed";e.events[0].before=7;e.events[0].after=11;}],
 ];
 for(const [name,mutate] of variants)await t.test(name,async()=>{
  const b=bucket(),files=new Map,read=reader(files),a=batch("2026-12-01"),next=batch("2026-12-02");
  await legacyCheckpoint(b,files,[a],29);
  const key=prefix+"checkpoint/"+a.publicationId+"/"+store.shardFor(id)+".json";
  const old=b.objects.get(key),shard=JSON.parse(old.value);mutate(shard.entries[id]);
  b.objects.set(key,{...old,value:JSON.stringify(shard)});
  const detail=await projection(b,read,id,a.date);
  assert.equal(detail.complete,false);
  assert.equal(detail.checkpointIntegrity,"unavailable");
  await record(b,files,next);
  const unchanged=bytes(b),writes=b.writes;
  assert.equal(await store.updateLongitudinalCheckpoint(b,next.date,read),false);
  assert.equal(bytes(b),unchanged);assert.equal(b.writes,writes);
 });
});

test("same-day future publication cannot enter current replay or checkpoint until its timestamp is reached",async()=>{
 const b=bucket(),files=new Map,read=reader(files),a=batch("2026-12-01");
 await record(b,files,a);
 const archive=files.get(a.date);
 archive.nativeDaily.publishedAt=a.date+"T10:05:00Z";
 const future=await projection(b,read,id,a.date);
 assert.equal(future.complete,false);
 assert.equal(future.entry,null);
 assert.equal(future.sampleCloses,0);
 assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),true,"synthetic invalid clocked receipt exists in storage");
 const held=await projection(b,read,id,a.date);
 assert.equal(held.complete,false);
 assert.equal(held.entry,null);
 assert.equal(held.checkpointIntegrity,"unavailable");
 const unchanged=bytes(b),writes=b.writes;
 const observed=await store.readLongitudinal(b,read,id,now(a.date)+6*60_000);
 assert.equal(observed.complete,true);
 assert.equal(observed.entry.cvss.value.score,7.5);
 assert.equal(observed.checkpointDetailDigestVerified,true);
 assert.equal(bytes(b),unchanged);assert.equal(b.writes,writes);
});

test("bounded replay rejects a duplicate publication identity on another calendar day",async()=>{
 const b=bucket(),files=new Map,read=reader(files),a=batch("2026-12-01");
 const repeated={...batch("2026-12-02",[row({id:other})]),publicationId:a.publicationId};
 await record(b,files,a);await record(b,files,repeated);
 const aggregate=await projection(b,read,null,repeated.date);
 assert.equal(aggregate.complete,false);
 assert.equal(aggregate.reconciliationRequired,true);
 assert.equal(aggregate.sampleCloses,1);
 assert.equal(aggregate.receivedCloses,1);
 assert.equal(aggregate.observedCount,1);
 assert.equal(aggregate.lastDate,a.date);
 const unrelated=await projection(b,read,other,repeated.date);
 assert.equal(unrelated.entry,null,"duplicate later publication cannot add another observation");
 const unchanged=bytes(b),writes=b.writes;
 assert.equal(await store.updateLongitudinalCheckpoint(b,repeated.date,read),false);
 assert.equal(bytes(b),unchanged);assert.equal(b.writes,writes);
});

test("checkpoint tail rejects reuse of its last publication identity or any earlier tail identity before staging",async t=>{
 for(const reuse of ["checkpoint","tail"])await t.test(reuse,async()=>{
  const b=bucket(),files=new Map,read=reader(files),a=batch("2026-12-01");
  const middle=batch("2026-12-02");
  const repeated={...batch(reuse==="checkpoint"?"2026-12-02":"2026-12-03",[row({id:other})]),publicationId:reuse==="checkpoint"?a.publicationId:middle.publicationId};
  await record(b,files,a);
  assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),true);
  if(reuse==="tail")await record(b,files,middle);
  await record(b,files,repeated);
  const projectionBefore=await projection(b,read,other,repeated.date);
  assert.equal(projectionBefore.complete,false);
  assert.equal(projectionBefore.reconciliationRequired,true);
  assert.equal(projectionBefore.pendingCloses,reuse==="tail"?1:0);
  assert.equal(projectionBefore.lastDate,a.date);
  assert.equal(projectionBefore.entry,null);
  const unchanged=bytes(b),writes=b.writes;
  assert.equal(await store.updateLongitudinalCheckpoint(b,repeated.date,read),false);
  assert.equal(bytes(b),unchanged);assert.equal(b.writes,writes);
 });
});
