import {applyBatch,emptyLedger,encodeLedger,MAX_LEDGER_BYTES,sampleBatch,validateBatch,validCve,observationFromSample,type Batch,type Ledger} from "./native-longitudinal";
import {canonicalBatchText,createBatchProof,isBatchProof,parseCanonicalBatchText,verifyBatchProof,type BatchProof} from "./native-batch-proof";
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
type ReplayWitness={date:string;identity:string};
type Projection={ledger:Ledger;complete:boolean;source:"checkpoint"|"archive-replay";missing:number;invalidSidecars:number;missingExpectedSidecars:number;continuityGaps:number;duplicatePublications:number;endWitness?:string;latestV2?:ReplayWitness};
type LoadedDay={batch:Batch|null;invalid:boolean;missingExpected:boolean;error:boolean;v2?:ReplayWitness};
function evidenceWitness(row:LoadedDay){
 return JSON.stringify([row.batch?.date??null,row.batch?.publicationId??null,row.batch?.scope??null,row.invalid,row.missingExpected,row.error,row.v2?.identity??null]);
}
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
 if(!validateBatch(b)||b.scope!=="received"||a.nativeRuntime?.longitudinalProjection!=="received-v1"||
  a.nativeRuntime.longitudinalProofVersion!==undefined||a.nativeRuntime.longitudinalProof!==undefined||!matches(b,a))return false;
 const json=JSON.stringify(b);if(new TextEncoder().encode(json).length>2*1024*1024)return false;
 try{
  const k=key(b.date);const old=await bucket.get(k);
  if(!old)await bucket.put(k,json,{onlyIf:{etagDoesNotMatch:"*"}});
  const read=await bucket.get(k);const ok=!!read&&JSON.stringify(await read.json())===json;
  if(ok)cache.delete(bucket); // exact newly available evidence invalidates only the derived replay
  return ok;
 }catch{return false;}
}
// Fixed immutable slots keep orphan storage bounded even if every attempted
// close crashes before archive confirmation. Only the canonical archive's
// exact publication identity and proof select an authoritative slot.
const STAGE_PREFIX="cyberdailylog/native/longitudinal-v2/stage/";
/** Keep the old expected-evidence lane on all new closes so a rollback to
 * v76 cannot mistake an unknown marker for complete sample-only history. */
export function isV2Archive(a:DashboardData|null):a is DashboardData&{nativeRuntime:NonNullable<DashboardData["nativeRuntime"]>&{longitudinalProofVersion:2}}{
 return a?.nativeRuntime?.longitudinalProjection==="received-v1"&&a.nativeRuntime.longitudinalProofVersion===2;
}
type StageSlot=0|1|2;
export type StagedObservationProof={slot:StageSlot;batch:BatchProof};
function stageKey(date:string,slot:StageSlot){
 if(!validArchiveDate(date))throw Error("Invalid stage date");return STAGE_PREFIX+date+"/"+slot+".json";
}
function isStageProof(value:unknown):value is StagedObservationProof{
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 const p=value as StagedObservationProof;
 return Object.keys(p).length===2&&Object.hasOwn(p,"slot")&&Object.hasOwn(p,"batch")&&
  !Object.is(p.slot,-0)&&(p.slot===0||p.slot===1||p.slot===2)&&isBatchProof(p.batch);
}
/** Write before any immutable archive create. An ambiguous attempt reserves
 * exactly that slot: do not blindly consume another. The archive may still
 * reference the intended commitment, but readback must subsequently prove
 * exact canonical bytes; a missing/invalid stage never certifies coverage. */
export async function stageObservationBatch(bucket:ReportBucket,a:DashboardData,b:Batch):Promise<StagedObservationProof|undefined>{
 try{
  if(!isV2Archive(a)||!validateBatch(b)||b.scope!=="received"||!matches(b,a))return undefined;
  const text=canonicalBatchText(b),batch=await createBatchProof(b);
  for(const slot of [0,1,2] as const){
   const k=stageKey(b.date,slot),proof={slot,batch};
   const existing=await bucket.get(k);
   if(existing){
    if(existing.text&&(existing.size===undefined||existing.size===batch.byteLength)&&await existing.text()===text)return proof;
    continue;
   }
   let saved:unknown|null;
   try{saved=await bucket.put(k,text,{onlyIf:{etagDoesNotMatch:"*"}});}catch{return proof;}
   // A definitely rejected conditional create is the only safe reason to
   // choose another slot. A negative/ambiguous read is not a retry signal.
   try{
    const read=await bucket.get(k);
    if(!read||!read.text)return proof;
    if((read.size===undefined||read.size===batch.byteLength)&&await read.text()===text)return proof;
    if(saved===null)continue;
   }catch{return proof;}
   return proof;
  }
 }catch{/* No safe slot/proof; core close remains independent. */}
 return undefined;
}
async function readStagedObservation(bucket:ReportBucket,a:DashboardData):Promise<{batch:Batch|null;invalid:boolean;missing:boolean}>{
 const proof=a.nativeRuntime?.longitudinalProof;
 if(proof===undefined)return {batch:null,invalid:false,missing:true};
 if(!isStageProof(proof)||!a.nativeDaily?.date)return {batch:null,invalid:true,missing:false};
 try{
  const obj=await bucket.get(stageKey(a.nativeDaily.date,proof.slot));
  if(!obj)return {batch:null,invalid:false,missing:true};
  if(!obj.text||(obj.size!==undefined&&obj.size!==proof.batch.byteLength))return {batch:null,invalid:true,missing:false};
  const batch=parseCanonicalBatchText(await obj.text());
  if(matches(batch,a)&&await verifyBatchProof(batch,proof.batch))return {batch,invalid:false,missing:false};
 }catch{/* Unreadable/invalid expected evidence fails closed. */}
 return {batch:null,invalid:true,missing:false};
}
function actualDate(value:unknown):value is string {
 return typeof value==="string"&&validArchiveDate(value);
}
function range(value:unknown,max:number):value is number {
 return typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=max;
}
function bool(value:unknown):value is boolean {return typeof value==="boolean";}
function version(value:unknown):value is string {return typeof value==="string"&&value.length>0&&value.length<=16;}
function timestamp(value:unknown):value is string {return typeof value==="string"&&Number.isFinite(Date.parse(value));}
function cvssPointValue(value:unknown):boolean {
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 const v=value as {score?:unknown;version?:unknown};
 return Object.keys(v).length===2&&range(v.score,10)&&version(v.version);
}
function optionalPoint(value:unknown,first:string,last:string,validate:(v:unknown)=>boolean):boolean {
 if(value===undefined)return true;
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 const p=value as {date?:unknown;value?:unknown};
 return Object.keys(p).length===2&&actualDate(p.date)&&p.date>=first&&p.date<=last&&validate(p.value);
}
/** Validate evidence semantics before trusting a retained legacy shard or
 * minting a new receipt from it. This is structural consistency, not a
 * retrospective proof that an old observation came from a provider. */
function validEvent(value:unknown,first:string,last:string,prior?:string):boolean {
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 const e=value as {date?:unknown;kind?:unknown;before?:unknown;after?:unknown;previousDate?:unknown};
 if(!actualDate(e.date)||e.date<first||e.date>last||prior!==undefined&&e.date<prior||
    e.previousDate!==undefined&&(!actualDate(e.previousDate)||e.previousDate<first||e.previousDate>=e.date))return false;
 const noValues=e.before===undefined&&e.after===undefined;
 switch(e.kind){
  case "sample-entered":case "kev-observed":return noValues&&e.previousDate===undefined;
  case "sample-left":case "sample-returned":case "kev-added":case "kev-not-listed":
   return noValues&&e.previousDate!==undefined;
  case "cvss-changed":return e.previousDate!==undefined&&range(e.before,10)&&range(e.after,10)&&e.before!==e.after;
  case "epss-changed":return e.previousDate!==undefined&&range(e.before,1)&&range(e.after,1)&&e.before!==e.after;
  case "cvss-method-changed":return e.previousDate!==undefined&&version(e.before)&&version(e.after)&&e.before!==e.after;
  case "ransomware-changed":case "withdrawal-changed":return e.previousDate!==undefined&&bool(e.before)&&bool(e.after)&&e.before!==e.after;
  case "nvd-modified":return e.previousDate!==undefined&&timestamp(e.before)&&timestamp(e.after)&&e.before!==e.after;
  default:return false;
 }
}
function validLedger(x:unknown):x is Ledger{
 if(!x||typeof x!=="object")return false;
 const v=x as Ledger;
 if(v.schema!==1||!actualDate(v.firstDate)||!actualDate(v.lastDate)||v.firstDate>v.lastDate||
  typeof v.lastPublicationId!=="string"||!Array.isArray(v.sample)||v.sample.length>160||new Set(v.sample).size!==v.sample.length||
  !v.entries||typeof v.entries!=="object"||Array.isArray(v.entries))return false;
 const counters=[v.sampleCloses,v.receivedCloses,v.observedCount,v.changes,v.sampleExits,v.sampleReturns];
 if(counters.some(n=>!Number.isSafeInteger(n)||n<0)||v.receivedCloses>v.sampleCloses||v.sampleCloses<1||
  v.sampleCloses>spanDays(v.firstDate,v.lastDate)||v.sampleExits+v.sampleReturns>v.changes||
  Object.keys(v.entries).length!==v.observedCount)return false;
 const lastDate=v.lastDate;
 const sample=new Set(v.sample);
 let changes=0;
 for(const [id,e] of Object.entries(v.entries)){
  if(!validCve(id)||!e||!actualDate(e.first)||!actualDate(e.last)||e.first<v.firstDate||e.first>e.last||e.last>lastDate||
    typeof e.inSample!=="boolean"||e.inSample!==sample.has(id)||!Number.isSafeInteger(e.observations)||e.observations<1||e.observations>v.sampleCloses||
    !Number.isSafeInteger(e.changes)||e.changes<0||!Array.isArray(e.events)||e.events.length>8||e.events.length>e.changes||
    !optionalPoint(e.cvss,e.first,e.last,cvssPointValue)||!optionalPoint(e.epss,e.first,e.last,x=>range(x,1))||
    !optionalPoint(e.kev,e.first,e.last,bool)||!optionalPoint(e.ransomware,e.first,e.last,bool)||
    !optionalPoint(e.withdrawn,e.first,e.last,bool)||!optionalPoint(e.modified,e.first,e.last,timestamp))return false;
  const sampled=e.firstSample!==undefined||e.lastSample!==undefined;
  if(sampled&&(!actualDate(e.firstSample)||!actualDate(e.lastSample)||e.firstSample<e.first||e.firstSample>e.lastSample||e.lastSample>e.last)||
    e.inSample&&(!sampled||e.lastSample!==lastDate))return false;
  // A sample exit may be later than last source observation; events remain
  // bounded by the generation's last date, not the entry's observed date.
  if(e.events.some((event,i)=>!validEvent(event,e.first,lastDate,i?e.events[i-1]?.date:undefined)))return false;
  changes+=e.changes;if(!Number.isSafeInteger(changes))return false;
 }
 return changes===v.changes&&v.sample.every(id=>validCve(id)&&!!v.entries[id]);
}
async function loadDay(bucket:ReportBucket,date:string,read:Reader,knownArchive?:DashboardData):Promise<LoadedDay>{
 try{
  const a=knownArchive??await read(bucket,date);
  if(!a){const raw=await bucket.get("cyberdailylog/native/daily/"+date+".json");return {batch:null,invalid:false,missingExpected:false,error:!!raw};}
  const marker=a.nativeRuntime?.longitudinalProjection,version=a.nativeRuntime?.longitudinalProofVersion,ref=a.nativeRuntime?.longitudinalProof;
  const declared=version!==undefined||ref!==undefined||marker!==undefined&&marker!=="received-v1";
  const invalidV2=declared?{date,identity:JSON.stringify([a.nativeDaily?.publicationId??null,marker??null,version??null,ref??null,"invalid"])}:undefined;
  const fallback=sampleBatch(a);if(!fallback)return {batch:null,invalid:false,missingExpected:false,error:true,v2:invalidV2};
  // New archives select the exact committed stage directly, not the legacy
  // date-only sidecar. Read-only callers never promote, repair or substitute it.
  if(isV2Archive(a)){
   const staged=await readStagedObservation(bucket,a);
   const identity=JSON.stringify([a.nativeDaily?.publicationId??null,version,ref??null,staged.batch!==null,staged.invalid,staged.missing]);
   return {batch:staged.batch??fallback,invalid:staged.invalid,missingExpected:staged.missing,error:false,v2:{date,identity}};
  }
  // Only marker v1 with neither version nor proof is legacy: unknown or
  // mismatched declarations cannot fall back to a sample or old sidecar.
  if(declared)return {batch:fallback,invalid:true,missingExpected:false,error:false,v2:invalidV2};
  if(marker!=="received-v1")return {batch:fallback,invalid:false,missingExpected:false,error:false};
  try{
   const obj=await bucket.get(key(date));
   if(!obj)return {batch:fallback,invalid:false,missingExpected:true,error:false};
   const value=await obj.json<unknown>();
   if(validateBatch(value)&&value.scope==="received"&&matches(value,a))return {batch:value,invalid:false,missingExpected:false,error:false};
  }catch{/* An unreadable expected sidecar is invalid, not a confirmed sample-only close. */}
  return {batch:fallback,invalid:true,missingExpected:false,error:false};
 }catch{return {batch:null,invalid:false,missingExpected:false,error:true};}
}
async function* loadDays(bucket:ReportBucket,days:string[],read:Reader):AsyncGenerator<LoadedDay>{
 // Keep the five-day concurrency and memory bound for read-only projection.
 for(let i=0;i<days.length;i+=5)for(const row of await Promise.all(days.slice(i,i+5).map(date=>loadDay(bucket,date,read))))yield row;
}
/** Read bounded archives with concurrency five. Missing archives remain
 * missing, not empty observations. Only dates between observed closes are
 * continuity gaps; a leading unavailable history or today's pending close
 * is not a fabricated observation or automatically a failed close. */
async function project(bucket:ReportBucket,end:string,read:Reader,initial?:Ledger):Promise<Projection>{
 const ledger=initial??emptyLedger();
 const available=dates(end);
 const start=ledger.lastDate;
 if(start&&start<available[0])throw Error("Checkpoint older than replay window; historical reconciliation required");
 if(start&&start>end)throw Error("Checkpoint later than requested end");
 const needed=available.filter(d=>!start||d>start);
 let missing=0,invalidSidecars=0,missingExpectedSidecars=0,complete=true,continuityGaps=0,gap=0,started=!!start,duplicatePublications=0;
 // One receipt identity may credit at most one date within this bounded
 // replay and its starting witness. Retain the earlier observation and
 // surface the later conflicting archive as incomplete, not new evidence.
 const publications=new Set(ledger.lastPublicationId?[ledger.lastPublicationId]:[]);
 let endWitness:string|undefined,latestV2:ReplayWitness|undefined;
 for await(const row of loadDays(bucket,needed,read)){
  endWitness=evidenceWitness(row); // generator is strictly chronological
  if(row.v2)latestV2=row.v2;
  if(row.error||row.invalid||row.missingExpected)complete=false;
  if(row.invalid)invalidSidecars++;
  if(row.missingExpected)missingExpectedSidecars++;
  if(row.batch&&!publications.has(row.batch.publicationId)){
   publications.add(row.batch.publicationId);
   if(started)continuityGaps+=gap;gap=0;started=true;applyBatch(ledger,row.batch);
  }else{
   if(row.batch){duplicatePublications++;complete=false;}
   missing++;if(started)gap++;
  }
 }
 return {ledger,complete:complete&&!!ledger.lastDate&&continuityGaps===0,source:initial?"checkpoint":"archive-replay",missing,invalidSidecars,missingExpectedSidecars,continuityGaps,duplicatePublications,endWitness,latestV2};
}
type Summary=Pick<Ledger,"firstDate"|"lastDate"|"lastPublicationId"|"sampleCloses"|"receivedCloses"|"observedCount"|"changes"|"sampleExits"|"sampleReturns">;
type Continuity="verified-contiguous-v1"|"unresolved-legacy-v1";
type ShardCounters=Pick<Summary,"observedCount"|"changes"|"sampleExits"|"sampleReturns">;
type ShardReceipt=ShardCounters&{index:number;digest:string;byteLength:number;etag:string};
type ReceiptBasis="bounded-replay"|"legacy-derived";
type Manifest={schema:2;summary:Summary;missing:number;invalidSidecars:number;previous:string|null;
 continuity?:Continuity;missingExpectedSidecars?:number;legacyAnchors?:string[];
 shardProofVersion?:1;shardProofBasis?:ReceiptBasis;shardReceipts?:ShardReceipt[]};
const SHARD_COUNTERS=["observedCount","changes","sampleExits","sampleReturns"] as const;
const RECEIPT_KEYS=["index","digest","byteLength","etag",...SHARD_COUNTERS] as const;
function validEtag(value:unknown):value is string {
 return typeof value==="string"&&value.length>0&&value.length<=512;
}
function hasReceiptDeclaration(m:Manifest) {
 return m.shardProofVersion!==undefined||m.shardProofBasis!==undefined||m.shardReceipts!==undefined;
}
function validReceipts(m:Manifest):boolean {
 if(!hasReceiptDeclaration(m))return true; // legacy manifests never acquire retroactive proof
 const receipts=m.shardReceipts;
 if(m.shardProofVersion!==1||!["bounded-replay","legacy-derived"].includes(m.shardProofBasis??"")||
    !Array.isArray(receipts)||receipts.length!==SHARDS)return false;
 for(let i=0;i<SHARDS;i++){
  const r=receipts[i];
  if(!r||typeof r!=="object"||Object.keys(r).length!==RECEIPT_KEYS.length||
   !RECEIPT_KEYS.every(k=>Object.hasOwn(r,k))||r.index!==i||typeof r.digest!=="string"||
   !/^[a-f0-9]{64}$/.test(r.digest)||!Number.isSafeInteger(r.byteLength)||r.byteLength<1||
   r.byteLength>MAX_LEDGER_BYTES||!validEtag(r.etag)||
   !SHARD_COUNTERS.every(k=>Number.isSafeInteger(r[k])&&r[k]>=0))return false;
 }
 return SHARD_COUNTERS.every(k=>{
  const total=receipts.reduce((sum,r)=>sum+r[k],0);
  return Number.isSafeInteger(total)&&total===m.summary[k];
 });
}
function spanDays(first:string|null,last:string|null){return first&&last?1+Math.round((Date.parse(last)-Date.parse(first))/86400000):0;}
function representedGaps(s:Summary){return Math.max(0,spanDays(s.firstDate,s.lastDate)-s.sampleCloses);}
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
   x.sampleCloses>=1&&x.sampleCloses<=spanDays(x.firstDate,x.lastDate)&&x.receivedCloses<=x.sampleCloses&&
   (m.continuity===undefined||m.continuity==="verified-contiguous-v1"||m.continuity==="unresolved-legacy-v1")&&
   (m.missingExpectedSidecars===undefined||Number.isSafeInteger(m.missingExpectedSidecars)&&m.missingExpectedSidecars>=0)&&
   (m.continuity!=="verified-contiguous-v1"||(x.sampleCloses===spanDays(x.firstDate,x.lastDate)&&m.invalidSidecars===0&&m.missingExpectedSidecars===0))&&
   (m.continuity==="unresolved-legacy-v1"?Array.isArray(m.legacyAnchors)&&m.legacyAnchors.length>=1&&m.legacyAnchors.length<=2&&
    new Set(m.legacyAnchors).size===m.legacyAnchors.length&&m.legacyAnchors.every(id=>typeof id==="string"&&/^[A-Za-z0-9._-]{1,150}$/.test(id)&&id!==x.lastPublicationId):m.legacyAnchors===undefined)&&
   (m.previous===null||typeof m.previous==="string"&&/^[A-Za-z0-9._-]{1,150}$/.test(m.previous)&&m.previous!==x.lastPublicationId)&&validReceipts(m);
}
async function checkpoint(bucket:ReportBucket,read:Reader){
 const obj=await bucket.get(CHECKPOINT);if(!obj)return {obj:null,manifest:undefined,lastArchive:undefined};
 const x=await obj.json<unknown>();
 if(!validManifest(x))throw Error("Invalid checkpoint manifest");
 const day=await read(bucket,x.summary.lastDate!);
 if(!day||day.nativeDaily?.publicationId!==x.summary.lastPublicationId)throw Error("Unverified checkpoint publication");
 return {obj,manifest:x,lastArchive:day};
}
/** Legacy manifests did not prove that every date/expected sidecar was
 * included. Never erase their retained observations or silently certify
 * them. A short fully available interval can be checked without rebuilding;
 * otherwise keep an explicit unresolved marker through future healthy appends. */
async function checkpointContinuity(bucket:ReportBucket,m:Manifest,read:Reader,lastArchive?:DashboardData){
 const s=m.summary,span=spanDays(s.firstDate,s.lastDate),missingExpected=m.missingExpectedSidecars??0;
 const unavailable=m.continuity==="unresolved-legacy-v1"||span!==s.sampleCloses||m.invalidSidecars>0||missingExpected>0;
 // A marker certifies the prior projection under the stored evidence contract,
 // not eternal object availability. Recheck only its latest archive/expected
 // sidecar, reusing the canonical archive already read. Transient loss cannot
 // become an irreversible legacy gap or advance the checkpoint.
 if(m.continuity!==undefined){
  const row=await loadDay(bucket,s.lastDate!,read,lastArchive);
  return {reconciliationRequired:unavailable,missingExpectedSidecars:missingExpected+(row.missingExpected?1:0),
   latestEvidenceUnavailable:!row.batch||row.error||row.invalid||row.missingExpected,latestInvalidSidecar:row.invalid};
 }
 // An unmarked legacy checkpoint may have been promoted without evidence
 // now known to be required. Keep its useful retained state provisional.
 if(unavailable||span>DAYS)return {reconciliationRequired:true,missingExpectedSidecars:missingExpected,latestEvidenceUnavailable:false,latestInvalidSidecar:false};
 let count=0,missing=0,received=0,incomplete=false,latestEvidenceUnavailable=false,latestInvalidSidecar=false;
 const allReceived=s.receivedCloses===span;
 for await(const row of loadDays(bucket,dates(s.lastDate!).filter(d=>d>=s.firstDate!),read)){
  count++;if(row.missingExpected)missing++;if(row.batch?.scope==="received")received++;
  // In a short contiguous legacy interval that recorded every close as
  // received, loss of the latest sidecar contradicts the retained count.
  // Hold rather than persist an irreversible unresolved marker on append.
  if(allReceived&&count===span&&row.batch?.scope!=="received"){
   latestEvidenceUnavailable=true;latestInvalidSidecar=row.invalid;
  }
  if(!row.batch||row.error||row.invalid||row.missingExpected)incomplete=true;
 }
 return {reconciliationRequired:count!==span||incomplete||received!==s.receivedCloses,missingExpectedSidecars:missing,latestEvidenceUnavailable,latestInvalidSidecar};
}
type ShardObject=NonNullable<Awaited<ReturnType<ReportBucket["get"]>>>&{arrayBuffer?:()=>Promise<ArrayBuffer>};
type BucketWithHead=ReportBucket&{head?:(key:string)=>Promise<{etag:string;size:number}|null>};
async function storedText(obj:ShardObject,expected?:number) {
 if(obj.size!==undefined&&(obj.size>MAX_LEDGER_BYTES||(expected!==undefined&&obj.size!==expected)))throw Error("Invalid checkpoint shard size");
 // R2 supplies exact bytes. Fatal decoding forbids invalid UTF-8 from
 // becoming a replacement character that could mask a changed raw receipt.
 if(obj.arrayBuffer){
  const raw=await obj.arrayBuffer();
  if(raw.byteLength>MAX_LEDGER_BYTES||(expected!==undefined&&raw.byteLength!==expected))throw Error("Invalid checkpoint shard bytes");
  return new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(raw);
 }
 // JSON-only in-memory legacy test adapters retain deterministic ECMAScript
 // JSON spelling but cannot verify transport bytes.
 return obj.text?await obj.text():JSON.stringify(await obj.json());
}
async function receiptDigest(text:string) {
 const bytes=new TextEncoder().encode(text);
 if(bytes.length<1||bytes.length>MAX_LEDGER_BYTES)throw Error("Invalid checkpoint shard size");
 const hash=await crypto.subtle.digest("SHA-256",bytes);
 return {digest:Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join(""),byteLength:bytes.length};
}
async function readShard(bucket:ReportBucket,m:Manifest,i:number){
 const obj=await bucket.get(shardKey(m.summary.lastPublicationId!,i));
 if(!obj||obj.size!==undefined&&obj.size>MAX_LEDGER_BYTES)throw Error("Missing or oversized checkpoint shard");
 const receipt=m.shardReceipts?.[i];
 let v:unknown;
 if(receipt){
  if(obj.etag!==receipt.etag)throw Error("Checkpoint shard revision mismatch");
  const text=await storedText(obj,receipt.byteLength);
  const proof=await receiptDigest(text);
  if(proof.digest!==receipt.digest||proof.byteLength!==receipt.byteLength)throw Error("Checkpoint shard digest mismatch");
  v=JSON.parse(text);
 }else v=await obj.json<unknown>();
 if(!validLedger(v)||v.lastDate!==m.summary.lastDate||v.lastPublicationId!==m.summary.lastPublicationId||
   v.firstDate!==m.summary.firstDate||v.sampleCloses!==m.summary.sampleCloses||v.receivedCloses!==m.summary.receivedCloses||
   Object.keys(v.entries).some(id=>shardFor(id)!==i)||receipt&&SHARD_COUNTERS.some(k=>receipt[k]!==v[k]))throw Error("Invalid checkpoint shard");
 return v;
}
/** One bounded preflight before migrating a legacy generation; avoid
 * staging any successor bytes if legacy shard schemas/totals are impossible.
 * A same-date explicit verification also checks every committed digest. */
async function validatePriorShards(bucket:ReportBucket,m:Manifest){
 const totals:ShardCounters={observedCount:0,changes:0,sampleExits:0,sampleReturns:0};
 for(let i=0;i<SHARDS;i++){
  const shard=await readShard(bucket,m,i);
  for(const key of SHARD_COUNTERS)totals[key]+=shard[key];
 }
 if(SHARD_COUNTERS.some(k=>!Number.isSafeInteger(totals[k])||totals[k]!==m.summary[k]))throw Error("Checkpoint aggregate mismatch");
}
type ReceiptAudit={checkedAt:number;scope:"metadata"|"digest-readback"|"legacy-presence"};
const RECEIPT_AUDIT_TTL=30_000;
const receiptAuditCache=new WeakMap<ReportBucket,{etag:string;declaration:string;startedAt:number;expires:number;audit:Promise<ReceiptAudit>}>();
/** Presence/revision/size of every shard is checked with R2 HEAD where
 * available, not by reading up to 64 MiB per aggregate request. The selected
 * detail and append inputs always re-read and hash the actual shard. A short
 * positive metadata-cache result is explicitly dated and does not certify
 * subsequent availability. Legacy checkpoints have no content receipts. */
async function auditCheckpointReceipts(bucket:ReportBucket,m:Manifest,etag:string,fresh=false):Promise<ReceiptAudit>{
 const withHead=bucket as BucketWithHead;
 const declaration=JSON.stringify([m.summary.lastPublicationId,m.shardProofVersion,m.shardProofBasis,m.shardReceipts]);
 const now=Date.now(),existing=receiptAuditCache.get(bucket);
 if(!fresh&&typeof withHead.head==="function"&&existing?.etag===etag&&existing.declaration===declaration&&now>=existing.startedAt&&existing.expires>now)return existing.audit;
 const audit=(async():Promise<ReceiptAudit>=>{
  // Concurrency four limits simultaneous storage connections and memory.
  for(let i=0;i<SHARDS;i+=4)await Promise.all(Array.from({length:Math.min(4,SHARDS-i)},async(_,j)=>{
   const n=i+j,key=shardKey(m.summary.lastPublicationId!,n),receipt=m.shardReceipts?.[n];
   if(typeof withHead.head==="function"){
    const meta=await withHead.head(key);
    if(!meta||!validEtag(meta.etag)||!Number.isSafeInteger(meta.size)||meta.size<1||meta.size>MAX_LEDGER_BYTES||receipt&&(meta.etag!==receipt.etag||meta.size!==receipt.byteLength))throw Error("Checkpoint shard metadata mismatch");
   }else if(receipt){
    await readShard(bucket,m,n); // test/portable adapter; full digest check
   }else if(!await bucket.get(key))throw Error("Missing legacy checkpoint shard");
  }));
  return {checkedAt:Date.now(),scope:m.shardReceipts?(typeof withHead.head==="function"?"metadata":"digest-readback"):"legacy-presence"};
 })();
 // Publish only a coalesced, expiring read witness, never a new stored proof.
 const current={etag,declaration,startedAt:now,expires:now+RECEIPT_AUDIT_TTL,audit};
 if(!fresh&&typeof withHead.head==="function")receiptAuditCache.set(bucket,current);
 try{return await audit;}catch(e){const previous=receiptAuditCache.get(bucket);if(previous===current||previous?.etag===etag)receiptAuditCache.delete(bucket);throw e;}
}
/** Normal write path only, after the archive has been read back. Fixed shards
 * bound memory/record size; the conditional manifest replacement commits all
 * shards atomically. Retain the previous generation. Only derived checkpoints
 * superseded by two verified generations are eligible for cleanup; never daily evidence. */
export async function updateLongitudinalCheckpoint(bucket:ReportBucket,end:string,read:Reader):Promise<boolean>{
 try{
  const {obj,manifest,lastArchive}=await checkpoint(bucket,read);
  const old=manifest?.summary;
  const prior=manifest?await checkpointContinuity(bucket,manifest,read,lastArchive):{reconciliationRequired:false,missingExpectedSidecars:0,latestEvidenceUnavailable:false,latestInvalidSidecar:false};
  if(prior.latestEvidenceUnavailable)return false;
  if(manifest&&obj){
   if(!manifest.shardReceipts||old?.lastDate===end)await validatePriorShards(bucket,manifest);
   else await auditCheckpointReceipts(bucket,manifest,obj.etag,true);
  }
  if(old?.lastDate===end)return !prior.reconciliationRequired;
  const available=dates(end);
  if(old?.lastDate&&(old.lastDate<available[0]||old.lastDate>end))return false;
  const needed=available.filter(d=>!old?.lastDate||d>old.lastDate);
  const batches:Batch[]=[];let missing=manifest?.missing??0,started=!!old?.lastDate,gap=false;
  const publications=new Set(old?.lastPublicationId?[old.lastPublicationId]:[]);
  // Fail before writing any shard on an unavailable expected sidecar, a
  // duplicate identity in the bounded append, or
  // a new interior gap. If the genuine late artifact later arrives, the
  // unchanged earlier checkpoint can still append these dates in order.
  for await(const row of loadDays(bucket,needed,read)){
   if(row.error||row.invalid||row.missingExpected)return false;
   if(row.batch){
    if(gap||publications.has(row.batch.publicationId))return false;
    publications.add(row.batch.publicationId);started=true;batches.push(row.batch);
   }
   else{missing++;if(started)gap=true;}
  }
  const last=batches.at(-1);if(last?.date!==end)return false;
  // One source projection, then independent bounded shard transactions.
  const aggregate:Summary={firstDate:null,lastDate:null,lastPublicationId:null,sampleCloses:0,receivedCloses:0,observedCount:0,changes:0,sampleExits:0,sampleReturns:0};
  const shardReceipts:ShardReceipt[]=[];
  for(let i=0;i<SHARDS;i++){
   const l=manifest?await readShard(bucket,manifest,i):emptyLedger();
   for(const b of batches)applyBatch(l,{...b,rows:b.rows.filter(row=>shardFor(row.id)===i),sample:b.sample.filter(id=>shardFor(id)===i)});
   if(!validLedger(l))return false;
   const json=encodeLedger(l),k=shardKey(last.publicationId,i);
   await bucket.put(k,json,{onlyIf:{etagDoesNotMatch:"*"}});
   const checked=await bucket.get(k);
   if(!checked||!validEtag(checked.etag)||await storedText(checked)!==json)return false;
   const proof=await receiptDigest(json);
   shardReceipts.push({index:i,...proof,etag:checked.etag,observedCount:l.observedCount,changes:l.changes,sampleExits:l.sampleExits,sampleReturns:l.sampleReturns});
   if(i===0){Object.assign(aggregate,summary(l));}
   else for(const n of ["observedCount","changes","sampleExits","sampleReturns"] as const)aggregate[n]+=l[n];
  }
  // Pin at most the two existing derived generations when first detecting
  // unresolved legacy continuity. Later healthy appends retain the same
  // anchors and ordinary active/previous rotation, not unbounded history.
  const legacyAnchors=prior.reconciliationRequired?(manifest?.legacyAnchors??[old?.lastPublicationId,manifest?.previous].filter((id):id is string=>!!id)):undefined;
  const m:Manifest={schema:2,summary:aggregate,missing,invalidSidecars:manifest?.invalidSidecars??0,previous:old?.lastPublicationId??null,
   continuity:prior.reconciliationRequired?"unresolved-legacy-v1":"verified-contiguous-v1",missingExpectedSidecars:prior.missingExpectedSidecars,legacyAnchors,
   shardProofVersion:1,shardProofBasis:manifest?(manifest.shardProofBasis??"legacy-derived"):"bounded-replay",shardReceipts};
  if(!validManifest(m))return false;
  const json=JSON.stringify(m);
  const saved=await bucket.put(CHECKPOINT,json,{onlyIf:obj?{etagMatches:obj.etag}:{etagDoesNotMatch:"*"}});
  if(!saved)return false;
  const confirmed=await bucket.get(CHECKPOINT);
  const ok=!!confirmed&&JSON.stringify(await confirmed.json())===json;
  if(!ok)return false;
  cache.delete(bucket);receiptAuditCache.delete(bucket);
  // Best effort: only remove a generation that was already previous to the
  // old active manifest, and is referenced by neither new generation.
  const superseded=manifest?.previous;
  if(superseded&&superseded!==m.previous&&superseded!==last.publicationId&&!m.legacyAnchors?.includes(superseded)){
   for(let i=0;i<SHARDS;i++)await bucket.delete(shardKey(superseded,i)).catch(()=>{});
  }
  return true;
 }catch{return false;}
}
/** Repair only a genuinely committed current v2 stage through the ordinary
 * updater. No provider collection and no canonical/archive writes. A current
 * checkpoint is not repeatedly rewritten; invalid/unknown manifests are left
 * untouched. */
export async function recoverStagedCheckpoint(bucket:ReportBucket,a:DashboardData,read:Reader):Promise<boolean>{
 if(!isV2Archive(a)||!a.nativeDaily?.publicationId)return false;
 try{
  const end=a.nativeDaily.date,{manifest}=await checkpoint(bucket,read);
  if(manifest&&manifest.summary.lastDate!>=end)return false;
  if(!(await readStagedObservation(bucket,a)).batch)return false;
  return await updateLongitudinalCheckpoint(bucket,end,read);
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
/** Invalidate only the derived replay after genuine canonical publication.
 * No archive or staged data is written by public reads. */
export function invalidateLongitudinalReplay(bucket:ReportBucket){cache.delete(bucket);}
async function readProjection(bucket:ReportBucket,end:string,read:Reader,now:number){
 const existing=cache.get(bucket);
 if(existing?.end===end&&existing.expires>now){
  const retained=await existing.promise;
  // Recheck the requested end to catch a newly available/missing close and
  // the latest committed v2 witness for actual SHA/availability changes.
  // Earlier rows remain the bounded 15-minute replay, not an eternal audit.
  const latest=await loadDay(bucket,end,read);
  let same=evidenceWitness(latest)===retained.endWitness;
  if(same&&retained.latestV2&&retained.latestV2.date!==end){
   const proof=await loadDay(bucket,retained.latestV2.date,read);
   same=proof.v2?.identity===retained.latestV2.identity;
  }
  if(same)return retained;
  const replacement=cache.get(bucket);
  if(replacement===existing)cache.delete(bucket);
  else if(replacement?.end===end&&replacement.expires>now)return replacement.promise;
 }
 const promise=project(bucket,end,read);
 const entry={end,expires:now+TTL,promise};
 cache.set(bucket,entry);
 try{return await promise;}catch(e){if(cache.get(bucket)===entry)cache.delete(bucket);throw e;}
}
/** Explicit read-only endpoint. Normally reuses a bounded 15-minute replay,
 * rebuilding when end-day/latest v2 evidence changes. This is not a continuous
 * whole-history audit. Returns one CVE, never the entire ledger. */
export async function readLongitudinal(bucket:ReportBucket,reader:Reader,id:string|null,now=Date.now()){
 if(id!==null&&!validCve(id))throw Error("Invalid CVE");
 const end=madridDailyWindow(now).date;
 // The archive reader is deliberately clockless for historical callers. The
 // current longitudinal view cannot credit a same-day future publication or
 // generation beyond the same 60-second allowance used by health/dashboard.
 const read:Reader=async(b,date)=>{
  const archive=await reader(b,date);
  if(archive&&[archive.generatedAt,archive.nativeDaily?.publishedAt]
      .some(value=>typeof value==="string"&&Date.parse(value)>now+60_000))throw Error("Future archive observation");
  return archive;
 };
 let meta:Summary,entry=null,complete=true,source:"checkpoint"|"archive-replay"="archive-replay",missing=0,invalid=0;
 let missingExpectedSidecars=0,continuityGaps=0,pendingCloses=0,reconciliationRequired=false;
 let manifest:Manifest|undefined,lastArchive:DashboardData|undefined,manifestEtag:string|undefined;
 let checkpointIntegrity:"verified-receipts"|"legacy-uncommitted"|"unavailable"|"not-applicable"="not-applicable";
 let receiptAudit:ReceiptAudit|undefined,receiptBasis:ReceiptBasis|undefined;
 try{const c=await checkpoint(bucket,read);({manifest,lastArchive}=c);manifestEtag=c.obj?.etag;}
 catch{complete=false;reconciliationRequired=true;checkpointIntegrity="unavailable";}
 // A checkpoint from after this request's bounded observation window cannot
 // certify the historical replay. Do not expose future observations as current.
 if(manifest&&manifest.summary.lastDate!>end){complete=false;reconciliationRequired=true;checkpointIntegrity="unavailable";}
 if(manifest&&manifest.summary.lastDate!<=end){
  try{
   receiptAudit=await auditCheckpointReceipts(bucket,manifest,manifestEtag??"");
   if(id)entry=(await readShard(bucket,manifest,shardFor(id))).entries[id]??null;
   checkpointIntegrity=manifest.shardReceipts?"verified-receipts":"legacy-uncommitted";
   receiptBasis=manifest.shardProofBasis;
   const audit=await checkpointContinuity(bucket,manifest,read,lastArchive);
   meta=manifest.summary;source="checkpoint";missing=manifest.missing;invalid=manifest.invalidSidecars+(audit.latestInvalidSidecar?1:0);
   reconciliationRequired=audit.reconciliationRequired;missingExpectedSidecars=audit.missingExpectedSidecars;
   continuityGaps=representedGaps(meta);complete=complete&&!reconciliationRequired&&!audit.latestEvidenceUnavailable;
   // Retain the prior state whenever a newer canonical close has not yet
   // been appended. Inspect only the bounded tail, never reconstruct dates
   // older than the checkpoint or attribute absence to remediation.
   if(meta.lastDate!==end){
    const window=dates(end);
    if(meta.lastDate!<window[0]){complete=false;reconciliationRequired=true;}
    else{
     let gap=0;
     const publications=new Set(meta.lastPublicationId?[meta.lastPublicationId]:[]);
     for await(const row of loadDays(bucket,window.filter(d=>d>meta.lastDate!),read)){
      if(row.error||row.invalid||row.missingExpected)complete=false;
      if(row.invalid)invalid++;
      if(row.missingExpected)missingExpectedSidecars++;
      if(row.batch&&!publications.has(row.batch.publicationId)){
       publications.add(row.batch.publicationId);
       pendingCloses++;continuityGaps+=gap;gap=0;
      }else{
       if(row.batch){complete=false;reconciliationRequired=true;}
       gap++;
      }
     }
     if(pendingCloses>0)complete=false;
    }
   }
  }catch{manifest=undefined;complete=false;reconciliationRequired=true;checkpointIntegrity="unavailable";receiptAudit=undefined;receiptBasis=undefined;receiptAuditCache.delete(bucket);}
 }
 if(!manifest||source!=="checkpoint"){
  source="archive-replay";
  const r=await readProjection(bucket,end,read,now),l=r.ledger;
  meta=summary(l);entry=id?l.entries[id]??null:null;complete=complete&&r.complete;missing=r.missing;invalid=r.invalidSidecars;
  missingExpectedSidecars=r.missingExpectedSidecars;continuityGaps=r.continuityGaps;pendingCloses=0;
  reconciliationRequired=reconciliationRequired||r.duplicatePublications>0;
 }
 return {schema:1,source,complete,firstDate:meta!.firstDate,lastDate:meta!.lastDate,
  checkpointIntegrity,checkpointIntegrityCheckedAt:receiptAudit?new Date(receiptAudit.checkedAt).toISOString():null,
  checkpointIntegrityScope:receiptAudit?.scope??null,checkpointIntegrityBasis:receiptBasis??null,
  checkpointDetailDigestVerified:source==="checkpoint"&&checkpointIntegrity==="verified-receipts"&&id!==null,
  observedCount:meta!.observedCount,sampleCloses:meta!.sampleCloses,receivedCloses:meta!.receivedCloses,
  changes:meta!.changes,sampleExits:meta!.sampleExits,sampleReturns:meta!.sampleReturns,missingInReplay:missing,
  invalidSidecars:invalid,missingExpectedSidecars,continuityGaps,pendingCloses,reconciliationRequired,
  legacyCount:seed.count,legacyUpdatedAt:seed.source_updated_at,
  id,historical:id?historicalDate(id):null,entry};
}
