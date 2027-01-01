import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import test from "node:test";
const hooks=registerHooks({
  resolve(specifier,context,next){
    if(specifier.startsWith(".")&&context.parentURL&&!/\.[a-z]+$/i.test(specifier)){
      const candidate=new URL(specifier+".ts",context.parentURL);
      if(existsSync(candidate)) return next(candidate.href,context);
    }
    return next(specifier,context);
  },
  load(url,context,next){
    if(url.endsWith("/lib/historical-first-seen.json")) return {format:"module",source:"export default "+readFileSync(new URL(url),"utf8"),shortCircuit:true};
    return next(url,context);
  },
});
const store=await import("../lib/native-longitudinal-store.ts");
hooks.deregister();
const prefix="cyberdailylog/native/longitudinal-v1/",manifestKey=prefix+"checkpoint.json",d1="2026-12-01",d2="2026-12-02";
// The last shard matters: rejecting it after writing the first 15 leaves an
// avoidable orphan generation that can block an exact retry.
const id=Array.from({length:100},(_,i)=>`CVE-2026-${123450+i}`).find(id=>store.shardFor(id)===store.SHARDS-1);
assert.ok(id);
const now=date=>Date.parse(date+"T12:00:00Z");
function memoryBucket(){
  let revision=0,writes=0;const objects=new Map;
  const get=key=>objects.get(key);
  return {objects,get writes(){return writes;},
    async head(key){const a=get(key);return a?{etag:a.etag,size:Buffer.byteLength(a.value)}:null;},
    async get(key){const a=get(key);return a?{etag:a.etag,size:Buffer.byteLength(a.value),text:async()=>a.value,json:async()=>JSON.parse(a.value)}:null;},
    async put(key,value,options){
      writes++;const old=get(key),condition=options?.onlyIf;
      if(condition?.etagDoesNotMatch==="*"&&old||condition?.etagMatches&&old?.etag!==condition.etagMatches)return null;
      const newValue={etag:String(++revision),value};objects.set(key,newValue);return newValue;
    },
    async delete(key){assert.match(key,/\/checkpoint\//);objects.delete(key);},
  };
}
function snapshot(bucket){return JSON.stringify([...bucket.objects.entries()].sort(([a],[b])=>a.localeCompare(b)));}
async function record(bucket,archives,date,epss){
  const publicationId="synthetic-"+date,generatedAt=date+"T04:05:00Z";
  const row={id,nvd:true,kev:false,ransomware:null,cvss:7.5,cvssVersion:"3.1",epss,withdrawn:false,modifiedAt:date+"T04:00:00Z"};
  const batch={schema:1,date,publicationId,generatedAt,scope:"received",rows:[row],sample:[id]};
  const archive={nativeRuntime:{longitudinalProjection:"received-v1"},nativeDaily:{date,publicationId,coreComplete:true},generatedAt,assessed:1,
    sourceHealth:[{source:"official_nvd_backup",status:"healthy",itemsReceived:1},{source:"official_cisa_backup",status:"healthy",itemsReceived:0}],
    vulnerabilities:[{id,sourceName:"NVD API 2.0",cvssScore:7.5,cvssVersion:"3.1",epssScore:epss,cisaKev:false,knownRansomwareUse:null}]};
  archives.set(date,archive);
  assert.equal(await store.saveObservationBatch(bucket,archive,batch),true);
}
async function legacy(){
  const bucket=memoryBucket(),archives=new Map,read=async(_b,date)=>archives.get(date)??null;
  await record(bucket,archives,d1,.1);
  assert.equal(await store.updateLongitudinalCheckpoint(bucket,d1,read),true);
  const manifest=JSON.parse(bucket.objects.get(manifestKey).value);
  // Recreate truthful old wire representation without assigning retroactive
  // receipt authority. This is exclusively a synthetic storage fixture.
  delete manifest.shardProofVersion;delete manifest.shardProofBasis;delete manifest.shardReceipts;
  await bucket.put(manifestKey,JSON.stringify(manifest));
  const key=prefix+"checkpoint/"+manifest.summary.lastPublicationId+"/"+store.shardFor(id)+".json";
  const shard=JSON.parse(bucket.objects.get(key).value);
  return {bucket,archives,read,key,shard};
}

test("legacy migration retains exact valid historical point, explicitly not retroactively proved",async()=>{
  const {bucket,archives,read}=await legacy();
  const before=await store.readLongitudinal(bucket,read,id,now(d1));
  assert.deepEqual(before.entry.epss,{date:d1,value:.1});
  assert.equal(before.checkpointIntegrity,"legacy-uncommitted");
  await record(bucket,archives,d2,null);
  assert.equal(await store.updateLongitudinalCheckpoint(bucket,d2,read),true);
  const after=await store.readLongitudinal(bucket,read,id,now(d2));
  assert.deepEqual(after.entry.epss,{date:d1,value:.1});
  assert.equal(after.checkpointIntegrity,"verified-receipts");
  assert.equal(after.checkpointIntegrityBasis,"legacy-derived");
});

test("invalid legacy metrics and events on final shard cannot be read as true or committed into a new generation",async()=>{
  const changes=[
    ["EPSS exceeds 1",entry=>{entry.epss.value=999;}],
    ["EPSS is a numeric string",entry=>{entry.epss.value="0.1";}],
    ["EPSS point after observation",entry=>{entry.epss.date=d2;}],
    ["EPSS point before observation",entry=>{entry.epss.date="2026-11-30";}],
    ["CVSS exceeds 10",entry=>{entry.cvss.value.score=42;}],
    ["CVSS score is boolean",entry=>{entry.cvss.value.score=true;}],
    ["KEV flag is string",entry=>{entry.kev.value="false";}],
    ["withdrawal flag is number",entry=>{entry.withdrawn.value=0;}],
    ["modified time is malformed",entry=>{entry.modified.value="tomorrow";}],
    ["unknown event kind",entry=>{entry.events[0].kind="sample-fixed";}],
    ["event occurs before known CVE",entry=>{entry.events[0].date="2026-11-30";}],
    ["observation count exceeds closes",entry=>{entry.observations=2;}],
  ];
  for(const [label,mutate] of changes){
    const {bucket,archives,read,key,shard}=await legacy();mutate(shard.entries[id]);
    await bucket.put(key,JSON.stringify(shard));
    const beforeRead=snapshot(bucket),beforeWrites=bucket.writes;
    const invalid=await store.readLongitudinal(bucket,read,id,now(d1));
    assert.equal(invalid.checkpointIntegrity,"unavailable",label);
    assert.equal(invalid.source,"archive-replay",label);
    assert.equal(invalid.complete,false,label);
    assert.deepEqual(invalid.entry.epss,{date:d1,value:.1},label);
    assert.equal(snapshot(bucket),beforeRead,label);assert.equal(bucket.writes,beforeWrites,label);
    await record(bucket,archives,d2,null);
    const beforeAppend=snapshot(bucket),appendWrites=bucket.writes;
    assert.equal(await store.updateLongitudinalCheckpoint(bucket,d2,read),false,label);
    assert.equal(snapshot(bucket),beforeAppend,`${label}: prior manifest and candidate shards unchanged`);
    assert.equal(bucket.writes,appendWrites,`${label}: no orphan generation may be written`);
  }
});
