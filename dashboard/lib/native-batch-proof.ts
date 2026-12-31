/** Versioned content commitment for the exact full received observation batch.
 * The canonical archive is the trusted commitment anchor, not a signature.
 * A simultaneous rewrite of archive and sidecar is outside this proof. */
import {validateBatch,type Batch,type Observation} from "./native-longitudinal";

export const MAX_BATCH_PROOF_BYTES=2*1024*1024;
const DOMAIN="CyberDailyLog/native-received-batch/v1\0";
export type BatchProof={schema:1;algorithm:"SHA-256";digest:string;byteLength:number};
const BATCH_KEYS=["schema","date","publicationId","generatedAt","scope","rows","sample"] as const;
const ROW_KEYS=["id","nvd","kev","ransomware","cvss","cvssVersion","epss","withdrawn","modifiedAt"] as const;
const PROOF_KEYS=["schema","algorithm","digest","byteLength"] as const;
const encoder=new TextEncoder();

/** Reject extra/hidden keys, accessor fields and non-JSON data. Key insertion
 * order is irrelevant at the object API; array order is deliberately exact. */
function exactKeys(v:unknown,keys:readonly string[]):v is Record<string,unknown>{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;
 const own=Reflect.ownKeys(v);
 if(own.length!==keys.length)return false;
 return keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return !!d&&d.enumerable&&"value" in d;});
}
function denseArray(v:unknown,max:number):v is unknown[]{
 if(!Array.isArray(v)||v.length>max||Reflect.ownKeys(v).length!==v.length+1)return false;
 for(let i=0;i<v.length;i++){
  const d=Object.getOwnPropertyDescriptor(v,String(i));
  if(!d||!d.enumerable||!("value" in d))return false;
 }
 return true;
}
function exactIsoTime(v:unknown):boolean{
 if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(v))return false;
 const t=Date.parse(v);
 return Number.isFinite(t)&&new Date(t).toISOString()===(v.length===20?v.slice(0,-1)+".000Z":v);
}
function exactRow(row:unknown):row is Observation{
 if(!exactKeys(row,ROW_KEYS))return false;
 return !Object.is(row.cvss,-0)&&!Object.is(row.epss,-0)&&
  (row.cvssVersion===null||typeof row.cvssVersion==="string"&&/^[ -~]{0,16}$/.test(row.cvssVersion))&&
  (row.modifiedAt===null||exactIsoTime(row.modifiedAt));
}
function strictReceivedBatch(v:unknown):v is Batch{
 if(!exactKeys(v,BATCH_KEYS)||v.scope!=="received"||!exactIsoTime(v.generatedAt)||
  typeof v.publicationId!=="string"||!/^[A-Za-z0-9._-]{1,150}$/.test(v.publicationId)||
  !denseArray(v.rows,10_000)||!denseArray(v.sample,160)||!v.rows.every(exactRow))return false;
 return validateBatch(v);
}

/** Fixed field order, ECMAScript JSON number/boolean/null serialization, ASCII
 * identifiers/versions and exact ISO timestamp strings. All row and sample
 * array positions are bound; no sorting, normalization or omitted fields. */
export function canonicalBatchText(v:unknown):string{
 if(!strictReceivedBatch(v))throw Error("Invalid full observation batch");
 const json=JSON.stringify({
  schema:v.schema,date:v.date,publicationId:v.publicationId,generatedAt:v.generatedAt,scope:v.scope,
  rows:v.rows.map(r=>({id:r.id,nvd:r.nvd,kev:r.kev,ransomware:r.ransomware,cvss:r.cvss,
   cvssVersion:r.cvssVersion,epss:r.epss,withdrawn:r.withdrawn,modifiedAt:r.modifiedAt})),sample:v.sample.slice()
 });
 if(encoder.encode(json).byteLength>MAX_BATCH_PROOF_BYTES)throw Error("Observation batch capacity reached");
 return json;
}
/** For v2 stored sidecars, require the exact canonical spelling, not just
 * parsed object equality. Duplicate keys, whitespace, alternate escapes,
 * key order, number aliases and invalid UTF-8 replacement cannot pass. */
export function parseCanonicalBatchText(text:unknown):Batch{
 if(typeof text!=="string"||text.length>MAX_BATCH_PROOF_BYTES||
  encoder.encode(text).byteLength>MAX_BATCH_PROOF_BYTES)throw Error("Invalid observation batch bytes");
 const parsed:unknown=JSON.parse(text);
 if(canonicalBatchText(parsed)!==text)throw Error("Noncanonical observation batch bytes");
 return parsed as Batch;
}
export function isBatchProof(v:unknown):v is BatchProof{
 return exactKeys(v,PROOF_KEYS)&&v.schema===1&&v.algorithm==="SHA-256"&&typeof v.digest==="string"&&
  /^[a-f0-9]{64}$/.test(v.digest)&&typeof v.byteLength==="number"&&Number.isSafeInteger(v.byteLength)&&
  v.byteLength>0&&v.byteLength<=MAX_BATCH_PROOF_BYTES;
}
export async function createBatchProof(v:unknown):Promise<BatchProof>{
 const text=canonicalBatchText(v),payload=encoder.encode(text),domain=encoder.encode(DOMAIN);
 const bytes=new Uint8Array(domain.length+payload.length);
 bytes.set(domain);bytes.set(payload,domain.length);
 const hash=await crypto.subtle.digest("SHA-256",bytes);
 const digest=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join("");
 return {schema:1,algorithm:"SHA-256",digest,byteLength:payload.byteLength};
}
export async function verifyBatchProof(v:unknown,proof:unknown):Promise<boolean>{
 try{
  if(!isBatchProof(proof))return false;
  const actual=await createBatchProof(v);
  return actual.byteLength===proof.byteLength&&actual.digest===proof.digest;
 }catch{return false;}
}
