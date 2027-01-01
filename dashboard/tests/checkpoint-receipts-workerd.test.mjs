import assert from "node:assert/strict";
import test from "node:test";
import {createHash} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import {resolve,sep,join} from "node:path";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";

// The compiled Worker, real local Miniflare/workerd R2 HEAD/GET, isolated
// synthetic evidence, no provider collection. Seed yesterday to make this
// read-only verification independent of the current Madrid closing window.
const dashboard=resolve(process.env.CDL_DASHBOARD??fileURLToPath(new URL("../",import.meta.url)));
const {Miniflare}=createRequire(join(dashboard,"package.json"))("miniflare");
const root=resolve(dashboard,"dist/server");
const modules=Object.fromEntries(await Promise.all((await readdir(root,{recursive:true})).filter(n=>n.endsWith(".js")).map(async n=>[n.split(sep).join("/"),{type:"esm",contents:await readFile(resolve(root,n),"utf8")}])));
const base="cyberdailylog/native/",prefix=base+"longitudinal-v1/",checkpoint=prefix+"checkpoint.json";
const id="CVE-2026-123450",shards=16;
function shardFor(id){let h=2166136261;for(let i=0;i<id.length;i++)h=Math.imul(h^id.charCodeAt(i),16777619);return (h>>>0)%shards;}
function nowFixture(){
 const day=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const date=new Date(Date.parse(day+"T12:00:00Z")-86400000).toISOString().slice(0,10);
 const offset=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Madrid",timeZoneName:"shortOffset"}).formatToParts(new Date(date+"T12:00:00Z")).find(p=>p.type==="timeZoneName").value;
 const hours=Number(offset.replace("GMT",""));
 assert.ok(Number.isInteger(hours));
 const scheduledFor=new Date(Date.parse(date+"T05:00:00Z")-hours*3600000).toISOString();
 const deadlineAt=new Date(Date.parse(scheduledFor)+3600000).toISOString();
 const publishedAt=new Date(Date.parse(scheduledFor)+300000).toISOString();
 return {date,scheduledFor,deadlineAt,publishedAt};
}
function worker(name,handler){
 return new Miniflare({host:"127.0.0.1",port:0,cf:false,telemetry:{enabled:false},workers:[{config:{name,env:{BUCKET:{type:"r2",name:name+"-r2"}},compatibilityDate:"2026-10-16",compatibilityFlags:["nodejs_compat"],manifest:{mainModule:"index.js",modulesRoot:root,modules}},dev:{outboundService:{type:"fetcher",handler}}}]});
}
async function snapshot(bucket){
 return Object.fromEntries(await Promise.all((await bucket.list()).objects.map(x=>x.key).sort().map(async key=>[key,await(await bucket.get(key)).text()])));
}
async function get(mf,who){
 const response=await mf.dispatchFetch("https://native.invalid/api/longitudinal"+(who?"?id="+who:""));
 assert.equal(response.status,200);return response.json();
}
async function seed(bucket){
 const w=nowFixture(),date=w.date,publicationId="synthetic-receipt-"+date;
 const item={id,sourceName:"NVD API 2.0",priorityScore:7.5,severity:"HIGH",cisaKev:false,knownExploited:false,knownRansomwareUse:false,cvssScore:7.5,cvssVersion:"3.1\uFFFD",epssScore:.1};
 const archive={dataMode:"sites-native",nativeRuntime:{policyVersion:"sites-daily-v3"},generatedAt:w.publishedAt,assessed:1,aboveThreshold:1,immediateAttentionCount:0,minimumPriority:5,
  distribution:[{key:"CRITICAL",count:0},{key:"HIGH",count:1},{key:"MEDIUM",count:0},{key:"LOW",count:0},{key:"UNKNOWN",count:0}],
  nativeDaily:{...w,policy:"sites-daily-v3",status:"complete",coreComplete:true,publicationId,attempts:[{run_id:"synthetic",outcome:"published",publication_id:publicationId,started_at:w.scheduledFor,finished_at:w.publishedAt}]},
  sourceHealth:[{source:"official_nvd_backup",status:"healthy",itemsReceived:1},{source:"official_cisa_backup",status:"healthy",itemsReceived:0}],vulnerabilities:[item]};
 const archiveKey=base+"daily/"+date+".json";
 await bucket.put(archiveKey,JSON.stringify(archive));
 const summary={firstDate:date,lastDate:date,lastPublicationId:publicationId,sampleCloses:1,receivedCloses:0,observedCount:1,changes:1,sampleExits:0,sampleReturns:0};
 const entry={first:date,last:date,inSample:true,observations:1,changes:1,events:[{date,kind:"sample-entered"}],firstSample:date,lastSample:date,cvss:{date,value:{score:7.5,version:"3.1\uFFFD"}},epss:{date,value:.1},kev:{date,value:false}};
 const receipts=[],keys=[];
 for(let index=0;index<shards;index++){
  const present=shardFor(id)===index,counts={observedCount:present?1:0,changes:present?1:0,sampleExits:0,sampleReturns:0};
  const text=JSON.stringify({schema:1,...summary,...counts,entries:present?{[id]:entry}:{},sample:present?[id]:[]});
  const key=prefix+"checkpoint/"+publicationId+"/"+index+".json";keys.push(key);
  await bucket.put(key,text);
  const meta=await bucket.head(key);
  assert.equal(meta.size,Buffer.byteLength(text));
  receipts.push({index,digest:createHash("sha256").update(text).digest("hex"),byteLength:Buffer.byteLength(text),etag:meta.etag,...counts});
 }
 const manifest={schema:2,summary,missing:29,invalidSidecars:0,previous:null,continuity:"verified-contiguous-v1",missingExpectedSidecars:0,shardProofVersion:1,shardProofBasis:"bounded-replay",shardReceipts:receipts};
 await bucket.put(checkpoint,JSON.stringify(manifest));
 return {manifest,keys,archiveKey};
}
test("compiled Worker: local R2 metadata receipt and selected shard digest, corruption falls back without mutations",{timeout:90000},async()=>{
 let outbound=0;const mf=worker("checkpoint-receipts",async()=>{outbound++;return new Response("Unexpected provider request",{status:503});});
 try{
  const bucket=await mf.getR2Bucket("BUCKET"),{manifest,keys}=await seed(bucket);
  const healthy=await snapshot(bucket);
  // A direct public daily read must agree with the clock fence in the
  // dashboard and longitudinal routes. Insert a calendar-valid future
  // archive locally, query it, and remove only that synthetic test object.
  const archiveKey=Object.keys(healthy).find(key=>key.startsWith(base+"daily/"));
  const original=JSON.parse(healthy[archiveKey]);
  const date=new Date(Date.parse(original.nativeDaily.date+"T12:00:00Z")+2*86400000).toISOString().slice(0,10);
  const offset=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Madrid",timeZoneName:"shortOffset"}).formatToParts(new Date(date+"T12:00:00Z")).find(p=>p.type==="timeZoneName").value;
  const scheduledFor=new Date(Date.parse(date+"T05:00:00Z")-Number(offset.replace("GMT",""))*3600000).toISOString();
  const deadlineAt=new Date(Date.parse(scheduledFor)+3600000).toISOString(),publishedAt=new Date(Date.parse(scheduledFor)+1000).toISOString();
  const futureKey=base+"daily/"+date+".json",future=structuredClone(original);
  future.nativeDaily={...future.nativeDaily,date,scheduledFor,deadlineAt,publishedAt,attempts:[{...future.nativeDaily.attempts[0],started_at:scheduledFor,finished_at:publishedAt}]};
  future.generatedAt=publishedAt;
  await bucket.put(futureKey,JSON.stringify(future));
  const inserted=await snapshot(bucket);
  assert.equal((await mf.dispatchFetch("https://native.invalid/api/daily?date="+date)).status,404);
  assert.deepEqual(await snapshot(bucket),inserted);
  await bucket.delete(futureKey);
  assert.deepEqual(await snapshot(bucket),healthy);
  const agg=await get(mf,null);
  assert.equal(agg.complete,true);
  assert.equal(agg.source,"checkpoint");
  assert.equal(agg.checkpointIntegrity,"verified-receipts");
  assert.equal(agg.checkpointIntegrityScope,"metadata","real R2 binding exercises HEAD path");
  assert.equal(agg.checkpointDetailDigestVerified,false);
  assert.equal(agg.observedCount,1);
  assert.ok(Number.isFinite(Date.parse(agg.checkpointIntegrityCheckedAt)));
  const detail=await get(mf,id);
  assert.equal(detail.checkpointDetailDigestVerified,true);
  assert.equal(detail.entry.cvss.value.score,7.5);
  assert.deepEqual(await snapshot(bucket),healthy);

  const selected=keys[shardFor(id)];
  const changed=JSON.parse(healthy[selected]);changed.entries[id].cvss.value.score=0;
  await bucket.put(selected,JSON.stringify(changed));
  const corrupted=await snapshot(bucket);
  const bad=await get(mf,id);
  assert.equal(bad.complete,false);
  assert.equal(bad.checkpointIntegrity,"unavailable");
  assert.equal(bad.source,"archive-replay");
  assert.equal(bad.entry.cvss.value.score,7.5,"actual archive replay, not changed shard content");
  assert.deepEqual(await snapshot(bucket),corrupted);
  await bucket.delete(selected);
  const missing=await snapshot(bucket);
  const incomplete=await get(mf,null);
  assert.equal(incomplete.complete,false);
  assert.equal(incomplete.checkpointIntegrity,"unavailable");
  assert.deepEqual(await snapshot(bucket),missing);

  await bucket.put(selected,healthy[selected]);
  const m=structuredClone(manifest);m.summary.observedCount=2;
  await bucket.put(checkpoint,JSON.stringify(m));
  const wrongTotal=await snapshot(bucket);
  const rejected=await get(mf,null);
  assert.equal(rejected.complete,false);
  assert.equal(rejected.checkpointIntegrity,"unavailable");
  assert.equal(rejected.observedCount,1);
  assert.deepEqual(await snapshot(bucket),wrongTotal);
  await bucket.put(checkpoint,healthy[checkpoint]);
  const recovered=await get(mf,id);
  assert.equal(recovered.complete,true);
  assert.equal(recovered.checkpointDetailDigestVerified,true);
  assert.deepEqual(await snapshot(bucket),healthy);

  // The legacy-derived ledger may contain Unicode. Three malformed UTF-8
  // prefix bytes decode to a single U+FFFD in nonfatal decoders; length and
  // decoded JSON would match. Even if metadata was rewritten independently,
  // the exact selected shard must reject those noncanonical raw bytes.
  const raw=Buffer.from(healthy[selected]);
  const replacement=raw.indexOf(Buffer.from("\uFFFD"));
  assert.ok(replacement>=0);
  Buffer.from([0xf0,0x90,0x80]).copy(raw,replacement);
  assert.equal(raw.length,Buffer.byteLength(healthy[selected]));
  assert.equal(new TextDecoder().decode(raw),healthy[selected]);
  await bucket.put(selected,raw);
  const withRaw=structuredClone(manifest);
  withRaw.shardReceipts[shardFor(id)].etag=(await bucket.head(selected)).etag;
  await bucket.put(checkpoint,JSON.stringify(withRaw));
  const rawBefore=await snapshot(bucket);
  const rawRejected=await get(mf,id);
  assert.equal(rawRejected.complete,false);
  assert.equal(rawRejected.checkpointIntegrity,"unavailable");
  assert.deepEqual(await snapshot(bucket),rawBefore);
  await bucket.put(selected,healthy[selected]);
  await bucket.put(checkpoint,healthy[checkpoint]);
  assert.deepEqual(await snapshot(bucket),healthy);
  assert.equal(outbound,0);
 }finally{await mf.dispose();}
});
