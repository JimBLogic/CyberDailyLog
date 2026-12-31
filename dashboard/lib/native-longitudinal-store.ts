import {applyBatch,emptyLedger,encodeLedger,sampleBatch,validateBatch,validCve,observationFromSample,type Batch,type Ledger} from "./native-longitudinal";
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
type Projection={ledger:Ledger;complete:boolean;source:"checkpoint"|"archive-replay";missing:number;invalidSidecars:number;missingExpectedSidecars:number;continuityGaps:number;endWitness?:string;latestV2?:ReplayWitness};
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
 let missing=0,invalidSidecars=0,missingExpectedSidecars=0,complete=true,continuityGaps=0,gap=0,started=!!start;
 let endWitness:string|undefined,latestV2:ReplayWitness|undefined;
 for await(const row of loadDays(bucket,needed,read)){
  endWitness=evidenceWitness(row); // generator is strictly chronological
  if(row.v2)latestV2=row.v2;
  if(row.error||row.invalid||row.missingExpected)complete=false;
  if(row.invalid)invalidSidecars++;
  if(row.missingExpected)missingExpectedSidecars++;
  if(row.batch){if(started)continuityGaps+=gap;gap=0;started=true;applyBatch(ledger,row.batch);}
  else{missing++;if(started)gap++;}
 }
 return {ledger,complete:complete&&!!ledger.lastDate&&continuityGaps===0,source:initial?"checkpoint":"archive-replay",missing,invalidSidecars,missingExpectedSidecars,continuityGaps,endWitness,latestV2};
}
type Summary=Pick<Ledger,"firstDate"|"lastDate"|"lastPublicationId"|"sampleCloses"|"receivedCloses"|"observedCount"|"changes"|"sampleExits"|"sampleReturns">;
type Continuity="verified-contiguous-v1"|"unresolved-legacy-v1";
type Manifest={schema:2;summary:Summary;missing:number;invalidSidecars:number;previous:string|null;
 continuity?:Continuity;missingExpectedSidecars?:number;legacyAnchors?:string[]};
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
   (m.previous===null||typeof m.previous==="string"&&/^[A-Za-z0-9._-]{1,150}$/.test(m.previous)&&m.previous!==x.lastPublicationId);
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
  const {obj,manifest,lastArchive}=await checkpoint(bucket,read);
  const old=manifest?.summary;
  const prior=manifest?await checkpointContinuity(bucket,manifest,read,lastArchive):{reconciliationRequired:false,missingExpectedSidecars:0,latestEvidenceUnavailable:false,latestInvalidSidecar:false};
  if(prior.latestEvidenceUnavailable)return false;
  if(old?.lastDate===end)return !prior.reconciliationRequired;
  const available=dates(end);
  if(old?.lastDate&&(old.lastDate<available[0]||old.lastDate>end))return false;
  const needed=available.filter(d=>!old?.lastDate||d>old.lastDate);
  const batches:Batch[]=[];let missing=manifest?.missing??0,started=!!old?.lastDate,gap=false;
  // Fail before writing any shard on an unavailable expected sidecar or
  // a new interior gap. If the genuine late artifact later arrives, the
  // unchanged earlier checkpoint can still append these dates in order.
  for await(const row of loadDays(bucket,needed,read)){
   if(row.error||row.invalid||row.missingExpected)return false;
   if(row.batch){if(gap)return false;started=true;batches.push(row.batch);}
   else{missing++;if(started)gap=true;}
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
  // Pin at most the two existing derived generations when first detecting
  // unresolved legacy continuity. Later healthy appends retain the same
  // anchors and ordinary active/previous rotation, not unbounded history.
  const legacyAnchors=prior.reconciliationRequired?(manifest?.legacyAnchors??[old?.lastPublicationId,manifest?.previous].filter((id):id is string=>!!id)):undefined;
  const m:Manifest={schema:2,summary:aggregate,missing,invalidSidecars:manifest?.invalidSidecars??0,previous:old?.lastPublicationId??null,
   continuity:prior.reconciliationRequired?"unresolved-legacy-v1":"verified-contiguous-v1",missingExpectedSidecars:prior.missingExpectedSidecars,legacyAnchors};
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
export async function readLongitudinal(bucket:ReportBucket,read:Reader,id:string|null,now=Date.now()){
 if(id!==null&&!validCve(id))throw Error("Invalid CVE");
 const end=madridDailyWindow(now).date;
 let meta:Summary,entry=null,complete=true,source:"checkpoint"|"archive-replay"="archive-replay",missing=0,invalid=0;
 let missingExpectedSidecars=0,continuityGaps=0,pendingCloses=0,reconciliationRequired=false;
 let manifest:Manifest|undefined,lastArchive:DashboardData|undefined;
 try{({manifest,lastArchive}=await checkpoint(bucket,read));}
 catch{complete=false;reconciliationRequired=true;}
 // A checkpoint from after this request's bounded observation window cannot
 // certify the historical replay. Do not expose future observations as current.
 if(manifest&&manifest.summary.lastDate!>end){complete=false;reconciliationRequired=true;}
 if(manifest&&manifest.summary.lastDate!<=end){
  try{
   if(id)entry=(await readShard(bucket,manifest,shardFor(id))).entries[id]??null;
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
     for await(const row of loadDays(bucket,window.filter(d=>d>meta.lastDate!),read)){
      if(row.error||row.invalid||row.missingExpected)complete=false;
      if(row.invalid)invalid++;
      if(row.missingExpected)missingExpectedSidecars++;
      if(row.batch){pendingCloses++;continuityGaps+=gap;gap=0;}
      else gap++;
     }
     if(pendingCloses>0)complete=false;
    }
   }
  }catch{manifest=undefined;complete=false;reconciliationRequired=true;}
 }
 if(!manifest||source!=="checkpoint"){
  source="archive-replay";
  const r=await readProjection(bucket,end,read,now),l=r.ledger;
  meta=summary(l);entry=id?l.entries[id]??null:null;complete=complete&&r.complete;missing=r.missing;invalid=r.invalidSidecars;
  missingExpectedSidecars=r.missingExpectedSidecars;continuityGaps=r.continuityGaps;pendingCloses=0;
 }
 return {schema:1,source,complete,firstDate:meta!.firstDate,lastDate:meta!.lastDate,
  observedCount:meta!.observedCount,sampleCloses:meta!.sampleCloses,receivedCloses:meta!.receivedCloses,
  changes:meta!.changes,sampleExits:meta!.sampleExits,sampleReturns:meta!.sampleReturns,missingInReplay:missing,
  invalidSidecars:invalid,missingExpectedSidecars,continuityGaps,pendingCloses,reconciliationRequired,
  legacyCount:seed.count,legacyUpdatedAt:seed.source_updated_at,
  id,historical:id?historicalDate(id):null,entry};
}
