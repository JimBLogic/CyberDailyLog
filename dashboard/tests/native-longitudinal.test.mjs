import assert from "node:assert/strict";
import {webcrypto} from "node:crypto";
import {readFileSync} from "node:fs";
import test from "node:test";
import ts from "typescript";
import vm from "node:vm";
const load=(path,require=()=>({}))=>{const ctx={exports:{},require,Date,Intl,TextEncoder,Uint8Array,crypto:webcrypto};vm.runInNewContext(ts.transpileModule(readFileSync(new URL(path,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,ctx);return ctx.exports;};
const daily=load("../lib/sites-daily.ts");
const mod=load("../lib/native-longitudinal.ts",()=>daily);
const seed=JSON.parse(readFileSync(new URL("../lib/historical-first-seen.json",import.meta.url)));
const store=load("../lib/native-longitudinal-store.ts",n=>n.endsWith(".json")?seed:n.endsWith("sites-daily")?daily:mod);
const id="CVE-2026-12345",other="CVE-2026-12346";
const row=(values={})=>({id,nvd:true,kev:false,ransomware:null,cvss:7.5,cvssVersion:"3.1",epss:.1,withdrawn:false,modifiedAt:null,...values});
const batch=(date,rows=[row()],sample=rows.map(r=>r.id),scope="received")=>({schema:1,date,publicationId:"test-"+date,generatedAt:date+"T05:10:00Z",scope,rows,sample});
const archived=b=>({nativeRuntime:{longitudinalProjection:"received-v1"},nativeDaily:{date:b.date,publicationId:b.publicationId,coreComplete:true},generatedAt:b.generatedAt,assessed:b.sample.length,sourceHealth:[{source:"official_nvd_backup",status:"healthy",itemsReceived:b.rows.filter(x=>x.nvd).length},{source:"official_cisa_backup",status:"healthy",itemsReceived:b.rows.filter(x=>x.kev===true).length}],
 vulnerabilities:b.rows.filter(r=>b.sample.includes(r.id)).map(r=>({id:r.id,sourceName:r.nvd?"NVD API 2.0":"CISA KEV JSON",cvssScore:r.cvss,cvssVersion:r.cvssVersion,epssScore:r.epss,cisaKev:r.kev,knownRansomwareUse:r.ransomware}))});
function bucket(){let revision=0;const objects=new Map;let writes=0;return {objects,get writes(){return writes;},async get(k){const a=objects.get(k);return a?{etag:a.etag,json:async()=>JSON.parse(a.value)}:null;},async put(k,value,o){writes++;const old=objects.get(k);if(o?.onlyIf?.etagDoesNotMatch==="*"&&old||o?.onlyIf?.etagMatches&&old?.etag!==o.onlyIf.etagMatches)return null;const v={value,etag:String(++revision)};objects.set(k,v);return v;},async delete(k){assert.match(k,/longitudinal-v1\/checkpoint\//);objects.delete(k);}};}
test("nulls and CISA-only observations never overwrite known CVSS/EPSS",()=>{
 const l=mod.emptyLedger();mod.applyBatch(l,batch("2026-12-01"));
 mod.applyBatch(l,batch("2026-12-02",[row({nvd:false,kev:true,ransomware:true,cvss:null,cvssVersion:null,epss:null,withdrawn:null})]));
 assert.equal(l.entries[id].cvss.value.score,7.5);assert.equal(l.entries[id].cvss.date,"2026-12-01");
 assert.equal(l.entries[id].epss.value,.1);assert.equal(l.entries[id].kev.value,true);
 assert.equal(l.entries[id].events.filter(e=>e.kind==="cvss-changed"||e.kind==="epss-changed").length,0);
 mod.applyBatch(l,batch("2026-12-03",[row({cvss:8.1,kev:true,epss:.2})]));
 assert.ok(l.entries[id].events.some(e=>e.kind==="cvss-changed"&&e.before===7.5&&e.after===8.1));
 assert.ok(l.entries[id].events.some(e=>e.kind==="epss-changed"));
});
test("sample exit and reentry across gaps are recorded, not resolved",()=>{
 const l=mod.emptyLedger();mod.applyBatch(l,batch("2026-12-01"));
 mod.applyBatch(l,batch("2026-12-03",[row({id:other})]));
 assert.equal(l.entries[id].last,"2026-12-01");assert.equal(l.entries[id].inSample,false);
 mod.applyBatch(l,batch("2026-12-05",[row({cvss:9})]));
 assert.equal(l.sampleExits,2);assert.equal(l.sampleReturns,1);assert.equal(l.entries[id].first,"2026-12-01");
 assert.equal(l.entries[id].last,"2026-12-05");assert.ok(l.entries[id].events.some(x=>x.kind==="cvss-changed"&&x.previousDate==="2026-12-01"));
});
test("valid rows outside the 160-display sample remain in state without invented exits",()=>{
 const l=mod.emptyLedger();mod.applyBatch(l,batch("2026-12-01",[row(),row({id:other})],[id]));
 assert.equal(l.observedCount,2);assert.equal(l.entries[other].inSample,false);assert.equal(l.entries[other].firstSample,undefined);
 mod.applyBatch(l,batch("2026-12-02",[row({id:other})],[other]));
 assert.equal(l.entries[other].firstSample,"2026-12-02");assert.equal(l.sampleReturns,0);
});
test("replay is idempotent and conflicting, out-of-order, duplicate or unsafe records reject before mutation",()=>{
 const l=mod.emptyLedger(),b=batch("2026-12-02");assert.equal(mod.applyBatch(l,b),true);const before=JSON.stringify(l);
 assert.equal(mod.applyBatch(l,b),false);
 for(const bad of [{...b,publicationId:"conflict"},batch("2026-12-01"),batch("2026-12-03",[row(),row()]),batch("2026-12-03",[row({id:"__proto__"})]),batch("2026-12-03",[row({cvss:NaN})])])assert.throws(()=>mod.applyBatch(l,bad));
 assert.equal(JSON.stringify(l),before);
});
test("CVSS versions distinguished, explicit withdrawal only, true zero EPSS retained",()=>{
 const l=mod.emptyLedger();mod.applyBatch(l,batch("2026-12-01"));
 mod.applyBatch(l,batch("2026-12-02",[row({cvss:9,cvssVersion:"4.0",epss:0,withdrawn:true})]));
 assert.ok(l.entries[id].events.some(x=>x.kind==="cvss-method-changed"));
 assert.equal(l.entries[id].events.some(x=>x.kind==="cvss-changed"),false);
 assert.equal(l.entries[id].withdrawn.value,true);assert.equal(l.entries[id].epss.value,0);
});
test("historical projection contains 80,525 unique IDs and provenance",()=>{
 let count=0;const ids=new Set;
 for(const [date,basis,year,data] of seed.groups){
  assert.match(date,/^\d{4}-\d{2}-\d{2}$/);assert.ok(["direct","report"].includes(basis));
  for(const suffix of data.split(",")){const key="CVE-"+year+"-"+suffix;assert.ok(mod.validCve(key));assert.equal(ids.has(key),false);ids.add(key);count++;}
 }
 assert.equal(count,seed.count);assert.equal(count,80525);
});
test("sidecar must match exact archive, CAS prevents conflicting replacement, read projection is read-only",async()=>{
 const b=bucket(),a=batch("2026-12-01"),c=batch("2026-12-02",[row({cvss:9}),row({id:other})],[id]);
 const files=new Map([[a.date,archived(a)],[c.date,archived(c)]]),read=async(_b,d)=>files.get(d)??null;
 assert.equal(await store.saveObservationBatch(b,files.get(a.date),a),true);
 assert.equal(await store.saveObservationBatch(b,files.get(c.date),{...c,publicationId:"conflict"}),false);
 assert.equal(await store.saveObservationBatch(b,files.get(c.date),c),true);
 assert.equal(await store.saveObservationBatch(b,files.get(c.date),{...c,rows:[row({cvss:0}),row({id:other})]}),false);
 const writes=b.writes;
 const r=await store.readLongitudinal(b,read,other,Date.parse("2026-12-02T10:00:00Z"));
 assert.equal(r.receivedCloses,2);assert.equal(r.observedCount,2);assert.equal(r.entry.last,"2026-12-02");assert.equal(b.writes,writes);
 assert.equal(await store.updateLongitudinalCheckpoint(b,"2026-12-02",read),true);
 const after=b.writes;assert.equal(await store.updateLongitudinalCheckpoint(b,"2026-12-02",read),true);assert.equal(b.writes,after);
 const s=await store.readLongitudinal(b,read,id,Date.parse("2026-12-02T10:00:00Z"));
 assert.equal(s.source,"checkpoint");assert.equal(s.entry.cvss.value.score,9);assert.equal(b.writes,after);
});
test("missing and corrupt sidecars fall back to immutable sample, missing days never synthesize entries",async()=>{
 const b=bucket(),a=batch("2026-12-01"),c=batch("2026-12-03",[row({id:other})]);
 const files=new Map([[a.date,archived(a)],[c.date,archived(c)]]),read=async(_b,d)=>files.get(d)??null;
 await b.put("cyberdailylog/native/longitudinal-v1/daily/2026-12-01.json",JSON.stringify({...a,publicationId:"bad"}));
 const writes=b.writes;
 const r=await store.readLongitudinal(b,read,id,Date.parse("2026-12-03T10:00:00Z"));
 assert.equal(r.receivedCloses,0);assert.equal(r.sampleCloses,2);assert.equal(r.invalidSidecars,1);assert.equal(r.entry.last,"2026-12-01");assert.equal(r.entry.inSample,false);assert.equal(b.writes,writes);
});
test("conditional concurrent checkpoints allow one winner and recover with no extra events",async()=>{
 const b=bucket(),a=batch("2026-12-01"),read=async(_b,d)=>d===a.date?archived(a):null;
 await store.saveObservationBatch(b,archived(a),a);
 const results=await Promise.all([store.updateLongitudinalCheckpoint(b,a.date,read),store.updateLongitudinalCheckpoint(b,a.date,read)]);
 assert.equal(results.filter(Boolean).length,1);
 assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),true);
 const r=await store.readLongitudinal(b,read,id,Date.parse("2026-12-01T10:00:00Z"));assert.equal(r.entry.observations,1);
});
test("failed checkpoint write leaves daily observations recoverable",async()=>{
 const b=bucket(),a=batch("2026-12-01"),read=async(_b,d)=>d===a.date?archived(a):null;
 await store.saveObservationBatch(b,archived(a),a);
 const put=b.put;b.put=async(k,v,o)=>k.endsWith("checkpoint.json")?null:put(k,v,o);
 assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),false);
 const r=await store.readLongitudinal(b,read,id,Date.parse("2026-12-01T10:00:00Z"));assert.equal(r.entry.observations,1);
 b.put=put;assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),true);
});
test("oversized checkpoint fails before persistence",()=>{
 const l=mod.emptyLedger();l.entries[id]={first:"2026-12-01",last:"2026-12-01",inSample:false,observations:1,changes:0,events:[],large:"x".repeat(mod.MAX_LEDGER_BYTES)};
 assert.throws(()=>mod.encodeLedger(l),/capacity/);
});

test("sharded checkpoint retains cumulative state and two generations, never deletes observation batches",async()=>{
 const b=bucket(),a=batch("2026-12-01"),c=batch("2026-12-02",[row({id:other})]),d=batch("2026-12-03",[row({cvss:8.5})]);
 const files=new Map([a,c,d].map(x=>[x.date,archived(x)])),read=async(_b,date)=>files.get(date)??null;
 for(const x of [a,c,d]){
  assert.equal(await store.saveObservationBatch(b,files.get(x.date),x),true);
  assert.equal(await store.updateLongitudinalCheckpoint(b,x.date,read),true);
 }
 const report=await store.readLongitudinal(b,read,id,Date.parse("2026-12-03T10:00:00Z"));
 assert.equal(report.source,"checkpoint");assert.equal(report.observedCount,2);assert.equal(report.sampleReturns,1);
 assert.equal(report.entry.first,"2026-12-01");assert.equal(report.entry.cvss.value.score,8.5);
 assert.equal([...b.objects.keys()].filter(k=>k.includes("/daily/")).length,3);
 assert.equal([...b.objects.keys()].filter(k=>k.includes("/checkpoint/")).length,store.SHARDS*2);
});
test("failed shard cannot promote manifest; retry reconstructs same result",async()=>{
 const b=bucket(),a=batch("2026-12-01"),c=batch("2026-12-02",[row({cvss:9})]);
 const files=new Map([a,c].map(x=>[x.date,archived(x)])),read=async(_b,date)=>files.get(date)??null;
 await store.saveObservationBatch(b,archived(a),a);assert.equal(await store.updateLongitudinalCheckpoint(b,a.date,read),true);
 await store.saveObservationBatch(b,archived(c),c);
 const original=b.put;b.put=async(k,v,o)=>k.includes("test-2026-12-02/7.json")?null:original(k,v,o);
 assert.equal(await store.updateLongitudinalCheckpoint(b,c.date,read),false);
 const old=await store.readLongitudinal(b,read,id,Date.parse("2026-12-02T10:00:00Z"));
 assert.equal(old.lastDate,"2026-12-01");assert.equal(old.complete,false);
 b.put=original;assert.equal(await store.updateLongitudinalCheckpoint(b,c.date,read),true);
 const current=await store.readLongitudinal(b,read,id,Date.parse("2026-12-02T10:00:00Z"));
 assert.equal(current.lastDate,"2026-12-02");assert.equal(current.entry.observations,2);
});

test("an unbound full sidecar cannot claim complete coverage or alter sample evidence",async()=>{
 const b=bucket(),a=batch("2026-12-01",[row(),row({id:other})],[id]),archive=archived(a);
 assert.equal(await store.saveObservationBatch(b,archive,{...a,rows:[row()]}),false);
 assert.equal(await store.saveObservationBatch(b,archive,{...a,rows:[row({cvss:0}),row({id:other})]}),false);
 assert.equal(b.writes,0);assert.equal(await store.saveObservationBatch(b,archive,a),true);
});
