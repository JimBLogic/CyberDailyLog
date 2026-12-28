/** Defensive CTI observation ledger. The native heuristic and historical Python
 * scoring are intentionally not combined. Missing data never becomes a negative fact. */
import type { DashboardData, Vulnerability } from "./types";
import {validArchiveDate} from "./sites-daily";

export type Observation = {
  id:string; nvd:boolean; kev:boolean|null; ransomware:boolean|null;
  cvss:number|null; cvssVersion:string|null; epss:number|null;
  withdrawn:boolean|null; modifiedAt:string|null;
};
export type Batch = {
  schema:1; date:string; publicationId:string; generatedAt:string;
  scope:"received"|"sample"; rows:Observation[]; sample:string[];
};
type Point<T> = {date:string; value:T};
export type EventKind = "sample-entered"|"sample-left"|"sample-returned"|"cvss-changed"|"cvss-method-changed"|"epss-changed"|"kev-observed"|"kev-added"|"kev-not-listed"|"ransomware-changed"|"withdrawal-changed"|"nvd-modified";
export type LedgerEvent = {date:string;kind:EventKind; before?:number|string|boolean;after?:number|string|boolean;previousDate?:string};
export type Entry = {
  first:string; last:string; firstSample?:string; lastSample?:string; inSample:boolean;
  observations:number; changes:number; events:LedgerEvent[];
  cvss?:Point<{score:number;version:string}>; epss?:Point<number>; kev?:Point<boolean>;
  ransomware?:Point<boolean>; withdrawn?:Point<boolean>; modified?:Point<string>;
};
export type Ledger = {
  schema:1; firstDate:string|null; lastDate:string|null; lastPublicationId:string|null;
  sampleCloses:number; receivedCloses:number; observedCount:number; changes:number;
  sampleExits:number; sampleReturns:number; entries:Record<string,Entry>; sample:string[];
};
export const MAX_BATCH_ROWS=10_000;
export const MAX_LEDGER_BYTES=4*1024*1024;
const MAX_EVENTS=8;
export function validCve(id:unknown):id is string {
  return typeof id==="string"&&/^CVE-\d{4}-\d{4,12}$/.test(id);
}
export function finite(value:unknown,max:number):number|null {
  return typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=max?value:null;
}
export function observationFromSample(item:Vulnerability):Observation {
  const nvd=item.sourceName==="NVD API 2.0";
  const kev=typeof item.cisaKev==="boolean"?item.cisaKev:null;
  return {id:item.id,nvd,kev,ransomware:kev===true&&typeof item.knownRansomwareUse==="boolean"?item.knownRansomwareUse:null,
    cvss:nvd?finite(item.cvssScore,10):null,cvssVersion:nvd&&typeof item.cvssVersion==="string"?item.cvssVersion:null,
    epss:finite(item.epssScore,1),withdrawn:null,modifiedAt:null};
}
export function sampleBatch(data:DashboardData):Batch|null {
  const day=data.nativeDaily;
  if(!day?.publicationId||!day.coreComplete||!validArchiveDate(day.date)||
     !Array.isArray(data.vulnerabilities)||data.vulnerabilities.length!==data.assessed||data.assessed>160)return null;
  const rows=data.vulnerabilities.map(observationFromSample);
  const batch:Batch={schema:1,date:day.date,publicationId:day.publicationId,generatedAt:data.generatedAt,scope:"sample",rows,sample:rows.map(x=>x.id)};
  return validateBatch(batch)?batch:null;
}
function boolNull(v:unknown){return v===null||typeof v==="boolean";}
function time(v:unknown){return typeof v==="string"&&Number.isFinite(Date.parse(v));}
export function validateBatch(b:unknown):b is Batch {
  if(!b||typeof b!=="object")return false;
  const x=b as Batch;
  if(x.schema!==1||!validArchiveDate(x.date)||typeof x.publicationId!=="string"||x.publicationId.length<1||x.publicationId.length>150||
    !time(x.generatedAt)||!["received","sample"].includes(x.scope)||!Array.isArray(x.rows)||x.rows.length>MAX_BATCH_ROWS||
    !Array.isArray(x.sample)||x.sample.length>160)return false;
  const ids=new Set<string>();
  for(const row of x.rows){
    if(!row||!validCve(row.id)||ids.has(row.id)||typeof row.nvd!=="boolean"||
      !boolNull(row.kev)||!boolNull(row.ransomware)||!boolNull(row.withdrawn)||
      !(row.cvss===null||finite(row.cvss,10)!==null)||!(row.epss===null||finite(row.epss,1)!==null)||
      !(row.cvssVersion===null||typeof row.cvssVersion==="string"&&row.cvssVersion.length<=16)||
      !(row.modifiedAt===null||time(row.modifiedAt))||
      (!row.nvd&&(row.cvss!==null||row.cvssVersion!==null||row.withdrawn!==null||row.modifiedAt!==null)))return false;
    ids.add(row.id);
  }
  return new Set(x.sample).size===x.sample.length&&x.sample.every(id=>ids.has(id))&&
    (x.scope!=="sample"||x.rows.length===x.sample.length);
}
export function emptyLedger():Ledger {
  return {schema:1,firstDate:null,lastDate:null,lastPublicationId:null,sampleCloses:0,receivedCloses:0,
    observedCount:0,changes:0,sampleExits:0,sampleReturns:0,entries:{},sample:[]};
}
function event(l:Ledger,e:Entry,x:LedgerEvent){
  e.changes++;l.changes++;
  e.events.push(x);
  if(e.events.length>MAX_EVENTS)e.events.shift();
}
function update<T extends number|string|boolean>(l:Ledger,e:Entry,date:string,last:Point<T>|undefined,value:T|null,kind:EventKind){
  if(value===null)return last;
  if(last&&last.value!==value)event(l,e,{date,kind,before:last.value,after:value,previousDate:last.date});
  return {date,value};
}
/** Mutates a private working copy only. An exact last publication is a no-op;
 * conflicting or out-of-order input is rejected before any mutation. */
export function applyBatch(l:Ledger,b:Batch):boolean {
  if(!validateBatch(b))throw Error("Invalid observation batch");
  if(b.date===l.lastDate&&b.publicationId===l.lastPublicationId)return false;
  if(l.lastDate&&b.date<=l.lastDate)throw Error("Out-of-order or conflicting publication");
  const nextSample=new Set(b.sample);
  for(const id of l.sample){
    if(nextSample.has(id))continue;
    const e=l.entries[id]; if(!e)throw Error("Invalid ledger sample");
    e.inSample=false;l.sampleExits++;event(l,e,{date:b.date,kind:"sample-left",previousDate:e.lastSample});
  }
  for(const row of b.rows){
    let e=l.entries[row.id];
    if(!e){e=l.entries[row.id]={first:b.date,last:b.date,inSample:false,observations:0,changes:0,events:[]};l.observedCount++;}
    e.last=b.date;e.observations++;
    if(nextSample.has(row.id)){
      if(!e.inSample){
        if(e.firstSample){l.sampleReturns++;event(l,e,{date:b.date,kind:"sample-returned",previousDate:e.lastSample});}
        else {e.firstSample=b.date;event(l,e,{date:b.date,kind:"sample-entered"});}
      }
      e.inSample=true;e.lastSample=b.date;
    }
    // A CVSS missing from a CISA-only observation cannot erase a known NVD
    // value. Version changes are a change of measurement, not a severity revision.
    if(row.nvd&&row.cvss!==null&&row.cvssVersion){
      const old=e.cvss;
      if(old&&old.value.version!==row.cvssVersion)event(l,e,{date:b.date,kind:"cvss-method-changed",before:old.value.version,after:row.cvssVersion,previousDate:old.date});
      else if(old&&old.value.score!==row.cvss)event(l,e,{date:b.date,kind:"cvss-changed",before:old.value.score,after:row.cvss,previousDate:old.date});
      e.cvss={date:b.date,value:{score:row.cvss,version:row.cvssVersion}};
    }
    e.epss=update(l,e,b.date,e.epss,row.epss,"epss-changed");
    if(row.kev!==null){
      const old=e.kev;
      if(row.kev===true&&old?.value!==true)event(l,e,{date:b.date,kind:old?"kev-added":"kev-observed",previousDate:old?.date});
      else if(old?.value===true&&row.kev===false)event(l,e,{date:b.date,kind:"kev-not-listed",previousDate:old.date});
      e.kev={date:b.date,value:row.kev};
    }
    e.ransomware=update(l,e,b.date,e.ransomware,row.ransomware,"ransomware-changed");
    e.withdrawn=update(l,e,b.date,e.withdrawn,row.withdrawn,"withdrawal-changed");
    e.modified=update(l,e,b.date,e.modified,row.modifiedAt,"nvd-modified");
  }
  l.firstDate??=b.date;l.lastDate=b.date;l.lastPublicationId=b.publicationId;
  l.sample=b.sample.slice();l.sampleCloses++;if(b.scope==="received")l.receivedCloses++;
  return true;
}
export function encodeLedger(l:Ledger):string {
  const json=JSON.stringify(l);
  if(new TextEncoder().encode(json).length>MAX_LEDGER_BYTES)throw Error("Longitudinal checkpoint capacity reached");
  return json;
}
