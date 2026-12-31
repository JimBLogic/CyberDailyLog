import assert from "node:assert/strict";
import {createHash,webcrypto} from "node:crypto";
import {readFileSync} from "node:fs";
import test from "node:test";
import ts from "typescript";
import vm from "node:vm";
const load=(path,require=()=>({}))=>{const ctx={exports:{},require,Date,Intl,TextEncoder,crypto:webcrypto};vm.runInNewContext(ts.transpileModule(readFileSync(new URL(path,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,ctx);return ctx.exports;};
const daily=load("../lib/sites-daily.ts"),mod=load("../lib/native-longitudinal.ts",()=>daily),proofs=load("../lib/native-batch-proof.ts",()=>mod);
const a="CVE-2026-12345",b="CVE-2026-12346";
const batch=()=>({schema:1,date:"2026-12-31",publicationId:"sites-test-2026-12-31",generatedAt:"2026-12-31T05:10:00Z",scope:"received",
 rows:[{id:a,nvd:true,kev:false,ransomware:null,cvss:7.5,cvssVersion:"3.1",epss:0,withdrawn:false,modifiedAt:"2026-12-31T03:00:00.000Z"},
 {id:b,nvd:false,kev:true,ransomware:true,cvss:null,cvssVersion:null,epss:null,withdrawn:null,modifiedAt:null}],sample:[a]});
const canonical='{"schema":1,"date":"2026-12-31","publicationId":"sites-test-2026-12-31","generatedAt":"2026-12-31T05:10:00Z","scope":"received","rows":[{"id":"CVE-2026-12345","nvd":true,"kev":false,"ransomware":null,"cvss":7.5,"cvssVersion":"3.1","epss":0,"withdrawn":false,"modifiedAt":"2026-12-31T03:00:00.000Z"},{"id":"CVE-2026-12346","nvd":false,"kev":true,"ransomware":true,"cvss":null,"cvssVersion":null,"epss":null,"withdrawn":null,"modifiedAt":null}],"sample":["CVE-2026-12345"]}';
const repr=x=>JSON.stringify(x);
test("domain-separated canonical commitment matches fixed external Node SHA256 vector",async()=>{
 const p=await proofs.createBatchProof(batch());
 const expected="bb11735d34e95a86838f045ee2384220e9b46d2d1ee03edb1286d1f0478e1f7b";
 assert.equal(proofs.canonicalBatchText(batch()),canonical);
 assert.equal(p.byteLength,471);assert.equal(p.digest,expected);
 assert.equal(p.digest,createHash("sha256").update("CyberDailyLog/native-received-batch/v1\0").update(canonical).digest("hex"));
 assert.notEqual(p.digest,createHash("sha256").update(canonical).digest("hex"));
 assert.equal(await proofs.verifyBatchProof(batch(),p),true);
 assert.equal(repr(proofs.parseCanonicalBatchText(canonical)),canonical);
});
test("insertion order is canonicalized at object API; array positions and every field are bound",async()=>{
 const p=await proofs.createBatchProof(batch()),v=batch(),reverseKeys=o=>Object.fromEntries(Object.entries(o).reverse());
 const shuffled=reverseKeys({...v,rows:v.rows.map(reverseKeys)});
 assert.equal(proofs.canonicalBatchText(shuffled),canonical);
 assert.equal(await proofs.verifyBatchProof(shuffled,p),true);
 const edits=[
  v=>{v.date="2026-12-30";},v=>{v.publicationId="sites-other";},v=>{v.generatedAt="2026-12-31T05:10:00.000Z";},
  v=>{v.rows.reverse();},v=>{v.sample=[b];},v=>{v.rows.pop();},
  v=>{v.rows[1].id="CVE-2026-12347";},v=>{v.rows[1].nvd=true;},v=>{v.rows[1].kev=false;},
  v=>{v.rows[1].ransomware=false;},v=>{v.rows[1].epss=.33;},v=>{v.rows[0].cvss=7.6;},
  v=>{v.rows[0].cvssVersion="4.0";},v=>{v.rows[0].withdrawn=true;},v=>{v.rows[0].modifiedAt="2026-12-31T04:00:00.000Z";},
  v=>{v.rows[0].epss=null;},v=>{v.rows[0].kev=null;},v=>{v.scope="sample";},v=>{v.schema=2;}
 ];
 for(const change of edits){const changed=batch();change(changed);assert.equal(await proofs.verifyBatchProof(changed,p),false,repr(changed));}
});
test("raw sidecar parsing rejects ambiguous or noncanonical bytes",()=>{
 for(const bad of [
  " "+canonical,canonical+"\n",canonical.replace('"schema":1','"schema":1,"schema":1'),
  canonical.replace('"epss":0','"epss":0,"epss":0'),canonical.replace('"epss":0','"epss":0.0'),
  canonical.replace('"epss":0','"epss":-0'),canonical.replace('"cvss":7.5','"cvss":75e-1'),
  canonical.replace('CVE-2026-12345','CVE-2026-1234\\u0035'),
  repr(Object.fromEntries(Object.entries(batch()).reverse())),
  canonical.replace('3.1','\\uD800'),canonical.replace('3.1','\uFFFD'),"["+canonical+"]"
 ])assert.throws(()=>proofs.parseCanonicalBatchText(bad),undefined,bad.slice(0,100));
});
test("strict batch shape rejects duplicate rows/samples, hidden fields, accessors, sparse arrays and invalid timestamps",async()=>{
 const p=await proofs.createBatchProof(batch()),invalid=[
  v=>{v.rows.push(v.rows[0]);},v=>{v.sample.push(a);},v=>{v.extra=1;},v=>{v.rows[1].extra=1;},
  v=>{delete v.rows[1].epss;},v=>{v.rows.extra=0;},v=>{delete v.rows[0];},v=>{delete v.sample[0];},
  v=>{Object.defineProperty(v,"invisible",{value:1});},v=>{Object.defineProperty(v.rows[0],"kev",{get:()=>false,enumerable:true});},
  v=>{v.rows[0].epss=-0;},v=>{v.rows[0].cvss=NaN;},v=>{v.rows[0].cvssVersion="\uD800";},
  v=>{v.rows[0].modifiedAt="2026-02-31T00:00:00Z";},v=>{v.generatedAt="2026-02-29T05:10:00Z";},
  v=>{v.publicationId="../escape";}
 ];
 for(const edit of invalid){const v=batch();edit(v);assert.throws(()=>proofs.canonicalBatchText(v));assert.equal(await proofs.verifyBatchProof(v,p),false);}
});
test("proof shape rejects digest, length, algorithm, version, extras and case changes",async()=>{
 const p=await proofs.createBatchProof(batch());
 for(const bad of [
  {...p,digest:"0".repeat(64)},{...p,digest:p.digest.toUpperCase()},{...p,digest:p.digest.slice(1)},
  {...p,byteLength:p.byteLength+1},{...p,byteLength:0},{...p,byteLength:1.5},
  {...p,byteLength:proofs.MAX_BATCH_PROOF_BYTES+1},{...p,schema:2},{...p,algorithm:"sha256"},{...p,extra:true}
 ])assert.equal(await proofs.verifyBatchProof(batch(),bad),false);
});
test("bounded canonical parser and hashing enforce row and byte caps before accepting",async()=>{
 assert.throws(()=>proofs.parseCanonicalBatchText(" ".repeat(proofs.MAX_BATCH_PROOF_BYTES+1)),/bytes/);
 const tooMany=batch();tooMany.rows=new Array(10_001).fill(tooMany.rows[0]);assert.throws(()=>proofs.canonicalBatchText(tooMany),/Invalid/);
 const large=batch();large.rows=Array.from({length:10_000},(_,i)=>({...large.rows[0],id:"CVE-2026-"+String(i).padStart(12,"0"),cvssVersion:"abcdefghijklmnop",cvss:9.123456789012345,epss:.12345678901234567}));large.sample=[];
 assert.throws(()=>proofs.canonicalBatchText(large),/capacity/);
});
