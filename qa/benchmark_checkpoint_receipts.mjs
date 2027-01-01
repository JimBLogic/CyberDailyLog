/** Synthetic, opt-in performance/operation-count benchmark. No live R2, CVE
 * data, provider calls, network or filesystem writes. Node >=22.19. */
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {existsSync, readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {performance} from "node:perf_hooks";
const hook=registerHooks({
 resolve(specifier,context,next){
  if(specifier.startsWith(".")&&context.parentURL&&!/\.[a-z]+$/i.test(specifier)){
   const candidate=new URL(specifier+".ts",context.parentURL);
   if(existsSync(candidate))return next(candidate.href,context);
  }
  return next(specifier,context);
 },
 load(url,context,next){
  if(url.endsWith("/lib/historical-first-seen.json"))return {
   format:"module",source:"export default "+readFileSync(new URL(url),"utf8"),shortCircuit:true,
  };
  return next(url,context);
 },
});
const store=await import("../dashboard/lib/native-longitudinal-store.ts");
hook.deregister();
const {saveObservationBatch,updateLongitudinalCheckpoint,readLongitudinal}=store;
const dateAt=i=>new Date(Date.UTC(2026,11,1+i,12)).toISOString().slice(0,10);
const now=Date.parse(dateAt(29)+"T12:00:00Z");
function memoryBucket(){
 const objects=new Map();
 let ops={get:0,head:0,put:0,delete:0};
 return {objects,reset(){ops={get:0,head:0,put:0,delete:0}},counts(){return {...ops}},
  async get(key){ops.get++;const v=objects.get(key);if(!v)return null;
   return {etag:v.etag,size:v.bytes.length,text:async()=>v.bytes.toString("utf8"),json:async()=>JSON.parse(v.bytes.toString("utf8")),
    arrayBuffer:async()=>v.bytes.buffer.slice(v.bytes.byteOffset,v.bytes.byteOffset+v.bytes.byteLength)};},
  async head(key){ops.head++;const v=objects.get(key);return v?{etag:v.etag,size:v.bytes.length}:null;},
  async put(key,value,options){ops.put++;const prior=objects.get(key);if(options?.onlyIf?.etagDoesNotMatch==="*"&&prior||options?.onlyIf?.etagMatches&&options.onlyIf.etagMatches!==prior?.etag)return null;
   const bytes=Buffer.from(value);const v={bytes,etag:createHash("sha256").update(bytes).digest("hex")};objects.set(key,v);return v;},
  async delete(key){ops.delete++;objects.delete(key);},
 };
}
function fixture(day,count,churn){
 const date=dateAt(day),publicationId="synthetic-"+date,generatedAt=date+"T04:05:00Z";
 const rows=Array.from({length:count},(_,i)=>{
  const id="CVE-2099-"+String(100000+day*churn+i);
  return {id,nvd:true,kev:i%20===0,ransomware:i%20===0?false:null,
   cvss:5+(i%50)/10,cvssVersion:"3.1",epss:i<160?(i%10)/10:null,withdrawn:false,modifiedAt:generatedAt};
 });
 const sample=rows.slice(0,160);
 const archive={generatedAt,assessed:sample.length,nativeDaily:{date,publicationId,coreComplete:true,publishedAt:generatedAt},
  nativeRuntime:{longitudinalProjection:"received-v1"},sourceHealth:[
   {source:"official_nvd_backup",status:"healthy",itemsReceived:rows.length},
   {source:"official_cisa_backup",status:"healthy",itemsReceived:rows.filter(r=>r.kev).length},
  ],vulnerabilities:sample.map(r=>({id:r.id,sourceName:"NVD API 2.0",cisaKev:r.kev,knownRansomwareUse:r.ransomware??false,
   cvssScore:r.cvss,cvssVersion:r.cvssVersion,epssScore:r.epss}))};
 return {archive,batch:{schema:1,date,publicationId,generatedAt,scope:"received",rows,sample:sample.map(r=>r.id)}};
}
async function bench(count,churn){
 const bucket=memoryBucket(),archives=new Map();let reads=0;
 const read=async(_bucket,date)=>{reads++;return archives.get(date)??null;};
 for(let day=0;day<30;day++){
  const {archive,batch}=fixture(day,count,churn);archives.set(batch.date,archive);assert.equal(await saveObservationBatch(bucket,archive,batch),true);
 }
 const elapsed=async(label,operation)=>{bucket.reset();reads=0;const start=performance.now();const value=await operation();return {label,ms:Math.round((performance.now()-start)*100)/100,ops:bucket.counts(),archiveReads:reads,rssBytes:process.memoryUsage().rss,value};};
 const build=await elapsed("build-30-day-checkpoint",()=>updateLongitudinalCheckpoint(bucket,dateAt(29),read));assert.equal(build.value,true);
 const first=await elapsed("cold-summary",()=>readLongitudinal(bucket,read,null,now));assert.equal(first.value.complete,true);assert.equal(first.value.checkpointIntegrity,"verified-receipts");
 const lastId=fixture(29,count,churn).batch.sample[0];
 const detail=await elapsed("warm-detail",()=>readLongitudinal(bucket,read,lastId,now));assert.equal(detail.value.checkpointDetailDigestVerified,true);
 const warm=await elapsed("warm-summary",()=>readLongitudinal(bucket,read,null,now));assert.equal(warm.ops.head,0);assert.equal(first.ops.head,16);
 const explicit=await elapsed("same-day-explicit-verify",()=>updateLongitudinalCheckpoint(bucket,dateAt(29),read));assert.equal(explicit.value,true);
 for(const step of [first,detail,warm,explicit])assert.equal(step.ops.put+step.ops.delete,0);
 const manifest=JSON.parse(bucket.objects.get("cyberdailylog/native/longitudinal-v1/checkpoint.json").bytes);
 const total=manifest.shardReceipts.reduce((v,r)=>v+r.byteLength,0);
 const max=Math.max(...manifest.shardReceipts.map(r=>r.byteLength));
 assert.equal(manifest.summary.observedCount,count+29*churn);
 assert.equal(manifest.summary.receivedCloses,30);
 return {dailyRows:count,dailyChurn:churn,syntheticObserved:manifest.summary.observedCount,totalShardBytes:total,largestShardBytes:max,
  scope:"in-memory adapter; RSS includes fixture storage; actual Cloudflare latency, billing, memory and CPU budget not measured",
  steps:[build,first,detail,warm,explicit].map(({value,...step})=>step)};
}
const result={schema:"cdl-synthetic-checkpoint-benchmark-v1",node:process.version,profiles:[await bench(1000,210),await bench(2000,1000),await bench(5000,500)],networkRequests:0};
console.log(JSON.stringify(result,null,2));
