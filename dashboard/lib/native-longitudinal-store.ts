import {applyBatch,emptyLedger,encodeLedger,sampleBatch,validateBatch,validCve,observationFromSample,type Batch,type Ledger} from "./native-longitudinal";
import {madridDailyWindow,validArchiveDate} from "./sites-daily";
import type {ReportBucket} from "./sites-data";
import type {DashboardData} from "./types";
import seed from "./historical-first-seen.json";

const PREFIX="cyberdailylog/native/longitudinal-v1/";
const CHECKPOINT=PREFIX+"checkpoint.json";
const DAYS=30;
export const SHARDS=16;
export function shardFor(id:string){let hash=2166136261;for(let i=0;i<id.length;i++){hash=Math.imul(hash^id.charCodeAt(i),16777619);}return (hash>>>0)%SHARDS;}
const TTL=15*60_000;
type Reader=(bucket:ReportBucket,date:string)=>Promise<DashboardData|null>;
const cache=new WeakMap<ReportBucket,{end:string;expires:number;promise:Promise<Projection>}>();
type Projection={ledger:Ledger;complete:boolean;source:"checkpoint"|"archive-replay";missing:number;invalidSidecars:number};
function dates(end:string){const t=Date.parse(end+"T12:00:00Z");return Array.from({length:DAYS},(_,i)=>new Date(t-(DAYS-1-i)*86400000).toISOString().slice(0,10));}
function key(date:string){if(!validArchiveDate(date))throw Error("Invalid date");return PREFIX+"daily/"+date+".json";}
function matches(b:Batch,a:DashboardData){
 if(b.date!==a.nativeDaily?.date||b.publicationId!==a.nativeDaily?.publicationId||b.generatedAt!==a.generatedAt||
   JSON.stringify(b.sample)!==JSON.stringify(a.vulnerabilities.map(v=>v.id)))return false;
 if(b.scope==="received"){
  const nvd=a.sourceHealth?.find(x=>x.source==="official_nvd_backup");
  const cisa=a.sourceHealth?.find(x=>x.source==="official_cisa_backup");
  if(nvd?.status!=="healthy"||cisa?.status!=="healthy"||
    b.rows.filter(x=>x.nvd).length!==nvd.itemsReceived||b.rows.filter(x=>x.kev===true).length!==cisa.itemsReceived)return false;
  const byId=new Map(b.rows.map(row=>[row.id,row]));
  for(const item of a.vulnerabilities){
   const expected=observationFromSample(item),actual=byId.get(item.id);
   if(!actual||actual.nvd!==expected.nvd||actual.cvss!==expected.cvss||actual.cvssVersion!==expected.cvssVersion||
      actual.epss!==expected.epss||actual.kev!==expected.kev||actual.ransomware!==expected.ransomware)return false;
  }
 }
 return true;
}
/** Only call after a successful immutable core archive readback. A failed
 * sidecar cannot turn an already-confirmed core publication into a failure. */
export async function saveObservationBatch(bucket:ReportBucket,a:DashboardData,b:Batch):Promise<boolean>{
 if(!validateBatch(b)||b.scope!=="received"||a.nativeRuntime?.longitudinalProjection!=="received-v1"||!matches(b,a))return false;
 const json=JSON.stringify(b);if(new TextEncoder().encode(json).length>2*1024*1024)return false;
 try{
  const k=key(b.date);const old=await bucket.get(k);
  if(!old)await bucket.put(k,json,{onlyIf:{etagDoesNotMatch:"*"}});
  const read=await bucket.get(k);return !!read&&JSON.stringify(await read.json())===json;
 }catch{return false;}
}
function validLedger(x:unknown):x is Ledger{
 if(!x||typeof x!=="object")return false;
 const v=x as Ledger;
 if(v.schema!==1||!v.firstDate||!v.lastDate||!validArchiveDate(v.firstDate)||!validArchiveDate(v.lastDate)||v.firstDate>v.lastDate||
  typeof v.lastPublicationId!=="string"||!Array.isArray(v.sample)||v.sample.length>160||new Set(v.sample).size!==v.sample.length||
  !v.entries||typeof v.entries!=="object"||Array.isArray(v.entries))return false;
 const counters=[v.sampleCloses,v.receivedCloses,v.observedCount,v.changes,v.sampleExits,v.sampleReturns];
 if(counters.some(n=>!Number.isSafeInteger(n)||n<0)||v.receivedCloses>v.sampleCloses||v.sampleCloses<1||
  Object.keys(v.entries).length!==v.observedCount)return false;
 const lastDate=v.lastDate;
 const sample=new Set(v.sample);
 for(const [id,e] of Object.entries(v.entries)){
  if(!validCve(id)||!e||!validArchiveDate(e.first)||!validArchiveDate(e.last)||e.first>e.last||e.last>v.lastDate||
    typeof e.inSample!=="boolean"||e.inSample!==sample.has(id)||!Number.isSafeInteger(e.observations)||e.observations<1||
    !Number.isSafeInteger(e.changes)||e.changes<0||!Array.isArray(e.events)||e.events.length>8||e.events.length>e.changes||
    e.events.some(x=>!x||!validArchiveDate(x.date)||x.date>lastDate))return false;
 }
 return v.sample.every(id=>!!v.entries[id]);
}
async function loadDay(bucket:ReportBucket,date:string,read:Reader):Promise<{batch:Batch|null;invalid:boolean;error:boolean}>{
 try{
  const a=await read(bucket,date);
  if(!a){const raw=await bucket.get("cyberdailylog/native/daily/"+date+".json");return {batch:null,invalid:false,error:!!raw};}
  const fallback=sampleBatch(a);if(!fallback)return {batch:null,invalid:false,error:true};
  // Pre-v66 archives cannot have a full-received sidecar. Avoid needless R2 reads.
  if(a.nativeRuntime?.longitudinalProjection!=="received-v1")return {batch:fallback,invalid:false,error:false};
  let invalid=false;
  try{
   const obj=await bucket.get(key(date));if(obj){
    const value=await obj.json<unknown>();
    if(validateBatch(value)&&value.scope==="received"&&matches(value,a))return {batch:value,invalid:false,error:false};
    invalid=true;
   }
  }catch{invalid=true;}
  return {batch:fallback,invalid,error:false};
 }catch{return {batch:null,invalid:false,error:true};}
}
/** Read bounded archives with concurrency five. Missing archives remain
 * missing, not empty observations. The checkpoint must match a canonical
 * publication before using it. A long discontinuity is not silently skipped. */
async function project(bucket:ReportBucket,end:string,read:Reader,initial?:Ledger):Promise<Projection>{
 const ledger=initial??emptyLedger();
 const available=dates(end);
 const start=ledger.lastDate;
 if(start&&start<available[0])throw Error("Checkpoint older than replay window; historical reconciliation required");
 if(start&&start>end)throw Error("Checkpoint later than requested end");
 const needed=available.filter(d=>!start||d>start);
 let missing=0,invalidSidecars=0,complete=true;
 for(let i=0;i<needed.length;i+=5){
  const rows=await Promise.all(needed.slice(i,i+5).map(date=>loadDay(bucket,date,read)));
  for(const row of rows){if(row.error)complete=false;if(row.invalid)invalidSidecars++;if(row.batch)applyBatch(ledger,row.batch);else missing++;}
 }
 return {ledger,complete,source:initial?"checkpoint":"archive-replay",missing,invalidSidecars};
}
type Summary=Pick<Ledger,"firstDate"|"lastDate"|"lastPublicationId"|"sampleCloses"|"receivedCloses"|"observedCount"|"changes"|"sampleExits"|"sampleReturns">;
type Manifest={schema:2;summary:Summary;missing:number;invalidSidecars:number;previous:string|null};
function generation(id:string){
 if(!/^[A-Za-z0-9._-]{1,150}$/.test(id))throw Error("Invalid publication identity");
 return PREFIX+"checkpoint/"+id+"/";
}
function shardKey(id:string,i:number){return generation(id)+String(i)+".json";}
function summary(l:Ledger):Summary{
 return {firstDate:l.firstDate,lastDate:l.lastDate,lastPublicationId:l.lastPublicationId,sampleCloses:l.sampleCloses,receivedCloses:l.receivedCloses,
  observedCount:l.observedCount,changes:l.changes,sampleExits:l.sampleExits,sampleReturns:l.sampleReturns};
}
function validManifest(v:unknown):v is Manifest{
 if(!v||typeof v!=="object")return false;
 const m=v as Manifest,x=m.summary;
 return m.schema===2&&!!x&&!!x.firstDate&&!!x.lastDate&&validArchiveDate(x.firstDate)&&validArchiveDate(x.lastDate)&&x.firstDate<=x.lastDate&&
   typeof x.lastPublicationId==="string"&&/^[A-Za-z0-9._-]{1,150}$/.test(x.lastPublicationId)&&
   [x.sampleCloses,x.receivedCloses,x.observedCount,x.changes,x.sampleExits,x.sampleReturns,m.missing,m.invalidSidecars].every(n=>Number.isSafeInteger(n)&&n>=0)&&
   x.receivedCloses<=x.sampleCloses&&(m.previous===null||typeof m.previous==="string"&&/^[A-Za-z0-9._-]{1,150}$/.test(m.previous)&&m.previous!==x.lastPublicationId);
}
async function checkpoint(bucket:ReportBucket,read:Reader){
 const obj=await bucket.get(CHECKPOINT);if(!obj)return {obj:null,manifest:undefined};
 const x=await obj.json<unknown>();
 if(!validManifest(x))throw Error("Invalid checkpoint manifest");
 const day=await read(bucket,x.summary.lastDate!);
 if(day?.nativeDaily?.publicationId!==x.summary.lastPublicationId)throw Error("Unverified checkpoint publication");
 return {obj,manifest:x};
}
async function readShard(bucket:ReportBucket,m:Manifest,i:number){
 const obj=await bucket.get(shardKey(m.summary.lastPublicationId!,i));const v=obj?await obj.json<unknown>():null;
 if(!validLedger(v)||v.lastDate!==m.summary.lastDate||v.lastPublicationId!==m.summary.lastPublicationId||
   v.firstDate!==m.summary.firstDate||v.sampleCloses!==m.summary.sampleCloses||v.receivedCloses!==m.summary.receivedCloses||
   Object.keys(v.entries).some(id=>shardFor(id)!==i))throw Error("Invalid checkpoint shard");
 return v;
}
/** Normal write path only, after the archive has been read back. Fixed shards
 * bound memory/record size; the conditional manifest replacement commits all
 * shards atomically. Retain the previous generation. Only derived checkpoints
 * superseded by two verified generations are eligible for cleanup; never daily evidence. */
export async function updateLongitudinalCheckpoint(bucket:ReportBucket,end:string,read:Reader):Promise<boolean>{
 try{
  const {obj,manifest}=await checkpoint(bucket,read);
  const old=manifest?.summary;
  if(old?.lastDate===end)return true;
  const available=dates(end);
  if(old?.lastDate&&old.lastDate<available[0])return false;
  const needed=available.filter(d=>!old?.lastDate||d>old.lastDate);
  const batches:Batch[]=[];let missing=manifest?.missing??0,invalid=manifest?.invalidSidecars??0;
  for(let i=0;i<needed.length;i+=5){
   const rows=await Promise.all(needed.slice(i,i+5).map(date=>loadDay(bucket,date,read)));
   for(const row of rows){if(row.error)return false;if(row.invalid)invalid++;if(row.batch)batches.push(row.batch);else missing++;}
  }
  const last=batches.at(-1);if(last?.date!==end)return false;
  // One source projection, then independent bounded shard transactions.
  const aggregate:Summary={firstDate:null,lastDate:null,lastPublicationId:null,sampleCloses:0,receivedCloses:0,observedCount:0,changes:0,sampleExits:0,sampleReturns:0};
  for(let i=0;i<SHARDS;i++){
   const l=manifest?await readShard(bucket,manifest,i):emptyLedger();
   for(const b of batches)applyBatch(l,{...b,rows:b.rows.filter(row=>shardFor(row.id)===i),sample:b.sample.filter(id=>shardFor(id)===i)});
   const json=encodeLedger(l),k=shardKey(last.publicationId,i);
   await bucket.put(k,json,{onlyIf:{etagDoesNotMatch:"*"}});
   const checked=await bucket.get(k);
   if(!checked||JSON.stringify(await checked.json())!==json)return false;
   if(i===0){Object.assign(aggregate,summary(l));}
   else for(const n of ["observedCount","changes","sampleExits","sampleReturns"] as const)aggregate[n]+=l[n];
  }
  const m:Manifest={schema:2,summary:aggregate,missing,invalidSidecars:invalid,previous:old?.lastPublicationId??null};
  const json=JSON.stringify(m);
  const saved=await bucket.put(CHECKPOINT,json,{onlyIf:obj?{etagMatches:obj.etag}:{etagDoesNotMatch:"*"}});
  if(!saved)return false;
  const confirmed=await bucket.get(CHECKPOINT);
  const ok=!!confirmed&&JSON.stringify(await confirmed.json())===json;
  if(!ok)return false;
  cache.delete(bucket);
  // Best effort: only remove a generation that was already previous to the
  // old active manifest, and is referenced by neither new generation.
  const superseded=manifest?.previous;
  if(superseded&&superseded!==m.previous&&superseded!==last.publicationId){
   for(let i=0;i<SHARDS;i++)await bucket.delete(shardKey(superseded,i)).catch(()=>{});
  }
  return true;
 }catch{return false;}
}
function historicalDate(id:string){
 const year=id.slice(4,8),suffix=id.slice(9);
 for(const [date,basis,y,ids] of seed.groups){
  if(y!==year)continue;
  if((","+ids+",").includes(","+suffix+","))return {date,basis:basis==="direct"?"collector-observation":"retained-report"};
 }
 return null;
}
async function readProjection(bucket:ReportBucket,end:string,read:Reader,now:number){
 const existing=cache.get(bucket);
 if(existing?.end===end&&existing.expires>now)return existing.promise;
 const promise=project(bucket,end,read);
 cache.set(bucket,{end,expires:now+TTL,promise});
 try{return await promise;}catch(e){cache.delete(bucket);throw e;}
}
/** Explicit read-only endpoint. At most one bounded historical projection
 * per runtime/15 minutes. Returns one CVE, never the entire ledger. */
export async function readLongitudinal(bucket:ReportBucket,read:Reader,id:string|null,now=Date.now()){
 if(id!==null&&!validCve(id))throw Error("Invalid CVE");
 const end=madridDailyWindow(now).date;
 let meta:Summary,entry=null,complete=true,source:"checkpoint"|"archive-replay"="archive-replay",missing=0,invalid=0;
 let manifest:Manifest|undefined;
 try{manifest=(await checkpoint(bucket,read)).manifest;}
 catch{complete=false;}
 if(manifest&&manifest.summary.lastDate!<=end){
  try{
   if(id)entry=(await readShard(bucket,manifest,shardFor(id))).entries[id]??null;
   meta=manifest.summary;source="checkpoint";missing=manifest.missing;invalid=manifest.invalidSidecars;
   // If a newer canonical close exists, explicitly mark the retained state as incomplete.
   if(meta.lastDate!==end){
    const window=dates(end);if(meta.lastDate!<window[0])complete=false;
    else for(const date of window.filter(d=>d>meta.lastDate!)){if(await read(bucket,date)){complete=false;break;}}
   }
  }catch{manifest=undefined;complete=false;}
 }
 if(!manifest||source!=="checkpoint"){
  const r=await readProjection(bucket,end,read,now),l=r.ledger;
  meta=summary(l);entry=id?l.entries[id]??null:null;complete=complete&&r.complete;missing=r.missing;invalid=r.invalidSidecars;
 }
 return {schema:1,source,complete,firstDate:meta!.firstDate,lastDate:meta!.lastDate,
  observedCount:meta!.observedCount,sampleCloses:meta!.sampleCloses,receivedCloses:meta!.receivedCloses,
  changes:meta!.changes,sampleExits:meta!.sampleExits,sampleReturns:meta!.sampleReturns,missingInReplay:missing,
  invalidSidecars:invalid,legacyCount:seed.count,legacyUpdatedAt:seed.source_updated_at,
  id,historical:id?historicalDate(id):null,entry};
}
