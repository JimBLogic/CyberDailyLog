import assert from "node:assert/strict";
import {webcrypto} from "node:crypto";
import {readFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {fileURLToPath} from "node:url";
import {createRequire} from "node:module";
import vm from "node:vm";
import test from "node:test";

// Fault-inject the actual native refresh/readback path. R2 is an in-memory
// fake and external collectors throw; no production provider is contacted.
const root=resolve(process.env.CDL_DASHBOARD??fileURLToPath(new URL("../",import.meta.url)));
const req=createRequire(join(root,"package.json"));
const ts=req(process.env.CDL_TYPESCRIPT??"typescript");
let seq=0,providerCalls=0;const modules={};
function load(n){
 if(n==="./official-backup"||n==="./sites-context")return new Proxy({}, {get(){return ()=>{providerCalls++;throw Error("forbidden provider call");}}});
 if(n.endsWith(".json"))return JSON.parse(readFileSync(join(root,"lib",n),"utf8"));
 if(modules[n])return modules[n];const exports={};modules[n]=exports;
 const source=readFileSync(join(root,"lib",n+".ts"),"utf8");
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,{exports,require:load,Date,Intl,TextEncoder,TextDecoder,Uint8Array,ArrayBuffer,crypto:{randomUUID:()=>String(++seq).padStart(16,"0"),subtle:webcrypto.subtle}});return exports;
}
const daily=load("./sites-data"),longitudinal=load("./native-longitudinal-store");
const prefix="cyberdailylog/native/",date="2026-12-01",now=Date.parse(date+"T04:05:00Z"),key=prefix+"daily/"+date+".json",side=prefix+"longitudinal-v1/daily/"+date+".json";
const stage=(slot)=>prefix+"longitudinal-v2/stage/"+date+"/"+slot+".json";
const first="CVE-2026-123450",sentinel="CVE-2026-123451",second="CVE-2026-123452";
function row(id,cvss=7.5){return {id,nvd:true,kev:false,ransomware:null,cvss,cvssVersion:"3.1",epss:.1,withdrawn:false,modifiedAt:null};}
function result(time,other){return {generatedAt:new Date(time).toISOString(),coverageStart:new Date(time-86400000).toISOString(),coverageEnd:new Date(time).toISOString(),vulnerabilities:[{id:first,sourceName:"NVD API 2.0",priorityScore:9,severity:"HIGH",cisaKev:false,cvssScore:7.5,cvssVersion:"3.1",epssScore:.1}],observations:[row(first),row(other)],sourceHealth:[{source:"official_cisa_backup",status:"healthy",itemsReceived:0},{source:"official_nvd_backup",status:"healthy",itemsReceived:2},{source:"official_epss_backup",status:"healthy"}]};}
function bucket(inject){const objects=new Map;let rev=0,fail=false,injected=0;return {objects,get injected(){return injected;},async get(k){if(k===key&&fail){fail=false;injected++;throw Error("archive readback interrupted after durable put");}const v=objects.get(k);return v?{etag:v.etag,size:Buffer.byteLength(v.value),json:async()=>JSON.parse(v.value),text:async()=>v.value}:null;},async put(k,value,o){const old=objects.get(k);if(o?.onlyIf?.etagDoesNotMatch==="*"&&old||o?.onlyIf?.etagMatches&&old?.etag!==o.onlyIf.etagMatches)return null;const v={etag:String(++rev),value};objects.set(k,v);if(k===key&&inject)fail=true;return v;},async delete(k){objects.delete(k);}};}
test("clean canonical close preserves full received observations",async()=>{
 const b=bucket(false);
 const good=await daily.refreshSitesData({bucket:b,collect:async()=>result(now,sentinel),now:()=>now});
 const g=await longitudinal.readLongitudinal(b,daily.readDailyArchive,sentinel,now);
 assert.equal(good.nativeDaily.coreComplete,true);
 assert.equal(good.nativeRuntime.longitudinalProjection,"received-v1");assert.equal(good.nativeRuntime.longitudinalProofVersion,2);
 assert.equal(b.objects.has(stage(good.nativeRuntime.longitudinalProof.slot)),true);
 assert.equal(b.objects.has(side),false);
 assert.equal(g.entry.last,date);
 assert.equal(g.receivedCloses,1);
 assert.equal(providerCalls,0);
});
test("ambiguous archive readback recovers only the original cryptographically bound stage",async()=>{
 const b=bucket(true);
 const bad=await daily.refreshSitesData({bucket:b,collect:async()=>result(now,sentinel),now:()=>now});
 assert.equal(b.injected,1);
 assert.equal(bad.nativeDaily.coreComplete,false);
 assert.equal(b.objects.has(key),true);
 assert.equal(b.objects.has(side),false);
 const archiveBytes=b.objects.get(key).value;
 const archived=await daily.readDailyArchive(b,date);
 assert.ok(archived);
 assert.equal(archived.nativeRuntime.longitudinalProjection,"received-v1");assert.equal(archived.nativeRuntime.longitudinalProofVersion,2);
 const boundKey=stage(archived.nativeRuntime.longitudinalProof.slot);
 const boundBytes=b.objects.get(boundKey).value;
 let retries=0;
 const retryTime=now+120000;
 const retried=await daily.refreshSitesData({bucket:b,collect:async()=>{retries++;return result(retryTime,second);},now:()=>retryTime});
 const projection=await longitudinal.readLongitudinal(b,daily.readDailyArchive,sentinel,retryTime);
 const altered=await longitudinal.readLongitudinal(b,daily.readDailyArchive,second,retryTime);
 assert.equal(retried.nativeDaily.coreComplete,true);
 assert.equal(b.objects.get(key).value,archiveBytes);
 // The original stage survives the interrupted acknowledgement. Recovery
 // never collects a new batch, substitutes a later observation, or rewrites
 // the immutable archive/stage. Legacy missing-v1 evidence has its own fixture.
 assert.equal(retries,0);
 assert.equal(b.objects.has(side),false);
 assert.equal(b.objects.get(boundKey).value,boundBytes);
 assert.equal(projection.entry.last,date);
 assert.equal(altered.entry,null);
 assert.equal(projection.receivedCloses,1);
 assert.equal(projection.complete,true);
 assert.equal(projection.missingExpectedSidecars,0);
 assert.equal(providerCalls,0);
});
