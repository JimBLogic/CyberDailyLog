import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import test from "node:test";

// Exercise the actual TypeScript modules and public read-only projections with
// in-memory storage; no provider requests, production reads or writes.
const hooks=registerHooks({
  resolve(specifier,context,next){
    if(specifier.startsWith(".")&&context.parentURL&&!/\.[a-z]+$/i.test(specifier)){
      const candidate=new URL(specifier+".ts",context.parentURL);
      if(existsSync(candidate)) return next(candidate.href,context);
    }
    return next(specifier,context);
  },
  load(url,context,next){
    if(url.endsWith("/lib/historical-first-seen.json")) return {
      format:"module",source:"export default "+readFileSync(new URL(url),"utf8"),shortCircuit:true,
    };
    return next(url,context);
  },
});
const sites=await import("../lib/sites-data.ts");
const longitudinal=await import("../lib/native-longitudinal-store.ts");
const {madridDailyWindow}=await import("../lib/sites-daily.ts");
const {nativeReliability}=await import("../lib/native-reliability.ts");
hooks.deregister();
const stateKey="cyberdailylog/native/state-v1.json";
const archivePrefix="cyberdailylog/native/daily/";
const at=Date.parse("2027-01-01T04:05:00Z"),day="2027-01-01";
const iso=(value)=>new Date(value).toISOString();

function closing(at=Date.parse("2027-01-01T04:05:00Z"),policy="sites-daily-v3"){
  const {date,scheduledFor,deadlineAt}=madridDailyWindow(at);
  const id="synthetic-publication-"+date;
  const fixture=sites.nativeDashboard({
    generatedAt:iso(at),coverageStart:iso(at-48*3600000),coverageEnd:iso(at),
    vulnerabilities:[{id:"CVE-2026-12345",title:"Synthetic",summary:"Synthetic fixture",severity:"HIGH",priorityScore:6.8,
      cvssScore:8.2,cvssVersion:"3.1",cvssVector:null,epssScore:null,epssPercentile:null,
      cisaKev:true,knownExploited:true,knownRansomwareUse:false,sourceName:"NVD API 2.0",publishedAt:iso(at-3600000)}],
    sourceHealth:["official_cisa_backup","official_nvd_backup","official_epss_backup"].map(source=>({
      source,label:source,status:"healthy",itemsReceived:1,itemsAccepted:1,itemsRejected:0,
      required:source!=="official_epss_backup",durationMs:1,finishedAt:iso(at),error:null,
    })),
  },null,at,true);
  fixture.nativeDaily={date,scheduledFor,deadlineAt,policy,status:"complete",coreComplete:true,
    publicationId:id,publishedAt:iso(at),attempts:[{run_id:fixture.nativeRuntime.runId,trigger:"http",
      started_at:scheduledFor,finished_at:iso(at),outcome:"published",recovered_from:null,publication_id:id}],recoverySeconds:null};
  fixture.nativeRuntime.policyVersion=policy;
  return fixture;
}
function storage(latest,archives={}){
  const objects=new Map([[stateKey,JSON.stringify({data:latest,expiresAt:at+86400000})],
    ...Object.entries(archives).map(([date,data])=>[archivePrefix+date+".json",JSON.stringify(data)])]);
  return {objects,async get(key){return objects.has(key)?{etag:"fixture",json:async()=>JSON.parse(objects.get(key))}:null;},
    async put(){assert.fail("read-only projection attempted a write");},async delete(){assert.fail("read-only projection attempted a delete");}};
}
async function readTriplet(latest,archives,now=at){
  const bucket=storage(latest,archives),before=JSON.stringify([...bucket.objects]);
  const archived=await sites.readDailyArchive(bucket,madridDailyWindow(now).date);
  const health=await sites.sitesHealth(bucket,now);
  const dashboard=await sites.readPersistedDashboard({bucket,now:()=>now});
  assert.equal(JSON.stringify([...bucket.objects]),before);
  return {archived,health,dashboard};
}
function assertNoClaim({health,dashboard}){
  assert.notEqual(health.status,"CURRENT");
  assert.equal(health.daily.coreComplete,false);
  assert.equal(health.daily.publicationId,null);
  assert.equal(health.daily.archiveUrl,null);
  assert.ok(dashboard.nativeDaily?.coreComplete!==true||dashboard.nativeDaily.date!==day,
    "mutable state must not claim today's complete close without canonical evidence");
  assert.ok(!dashboard.history.some(row=>row.date===day));
}

test("exact same Madrid v3 close is accepted by archive, health and dashboard",async()=>{
  const e=closing(),r=await readTriplet(e,{[day]:e});
  assert.equal(r.archived.nativeDaily.publicationId,e.nativeDaily.publicationId);
  assert.equal(r.health.status,"CURRENT");
  assert.equal(r.health.daily.coreComplete,true);
  assert.equal(r.dashboard.nativeDaily.coreComplete,true);
  assert.equal(r.dashboard.history.at(-1).assessed,1);
  assert.equal(r.dashboard.history.at(-1).high,1);
});

test("wrong v3 Madrid deadline cannot produce canonical publication success",async()=>{
  const e=closing();
  const wrong={...e,nativeDaily:{...e.nativeDaily,deadlineAt:"2027-01-01T07:00:00Z"}};
  const r=await readTriplet(e,{[day]:wrong});
  assert.equal(r.archived,null);
  assertNoClaim(r);
});

test("malformed canonical CTI summary fails closed, without erasing independently valid timing receipt",async()=>{
  const e=closing();
  for(const patch of [
    {distribution:e.distribution.map(x=>x.key==="CRITICAL"?{...x,count:500}:x)},
    {distribution:e.distribution.map(x=>x.key==="HIGH"?{...x,count:2}:x)},
    {distribution:e.distribution.map(x=>x.key==="HIGH"?{...x,count:0}:x)},
    {distribution:e.distribution.map(x=>x.key==="HIGH"?{...x,key:"CRITICAL"}:x)},
    {distribution:e.distribution.map(x=>x.key==="HIGH"?{...x,count:0}:x.key==="LOW"?{...x,count:1}:x)},
    {aboveThreshold:0,immediateAttentionCount:0}, // plausible counts, false for the single flagged item
    {immediateAttentionCount:0},
    {assessed:2},
  ]){
    const r=await readTriplet(e,{[day]:{...e,...patch}});
    assert.equal(r.archived,null,JSON.stringify(patch));
    assertNoClaim(r);
    assert.equal(r.health.daily.receiptValid,true);
    assert.equal(r.health.daily.archiveIntegrity,"invalid");
    assert.equal(r.dashboard.nativeRuntime.historyReadComplete,false);
    assert.ok(!r.dashboard.history.some(row=>row.date===day));
    assert.equal(nativeReliability(r.dashboard)?.days.find(row=>row.date===day)?.status,"not-verified");
  }
});

test("missing today's canonical archive invalidates mutable state closure only, retaining the CVE snapshot",async()=>{
  const e=closing();const r=await readTriplet(e,{});
  assert.equal(r.archived,null);
  assertNoClaim(r);
  assert.equal(r.dashboard.generatedAt,e.generatedAt);
  assert.deepEqual(r.dashboard.vulnerabilities,e.vulnerabilities);
});

test("previous date close remains distinct from today's missing close",async()=>{
  const e=closing(at-86400000),previous=e.nativeDaily.date;
  const r=await readTriplet(e,{[previous]:e});
  assertNoClaim(r);
  assert.equal(r.dashboard.generatedAt,e.generatedAt);
  assert.equal(r.dashboard.history.at(-1).date,previous);
});

test("v3 archive cannot claim a prior date when attempt finishes on a new Madrid date",async()=>{
  const e=closing(),publishedAt="2027-01-01T23:00:00.000Z"; // midnight January 2 in Madrid
  const crossed={...e,nativeDaily:{...e.nativeDaily,publishedAt,attempts:[{...e.nativeDaily.attempts[0],finished_at:publishedAt}]}};
  const bucket=storage(e,{[day]:crossed});
  assert.equal(await sites.readDailyArchive(bucket,day),null);
  const report=await sites.readPersistedDashboard({bucket,now:()=>Date.parse("2027-01-02T01:00:00Z")});
  const reliability=nativeReliability(report);
  assert.equal(reliability?.days.find(row=>row.date===day)?.status,"not-verified");
});

test("same-day future receipts outside the one-minute clock tolerance cannot confirm a close",async()=>{
  const e=closing();
  for(const delta of [60001,5*60000]){
    const future=closing(at+delta),r=await readTriplet(e,{[day]:future});
    // Historical read without an evaluation clock validates the calendar
    // and receipt format; only a time-aware projection establishes currentness.
    assert.ok(r.archived);
    assertNoClaim(r);
    assert.equal(nativeReliability(r.dashboard)?.days.find(row=>row.date===day)?.status??"not-verified","not-verified");
  }
  const withinTolerance=closing(at+60000),ok=await readTriplet(e,{[day]:withinTolerance});
  assert.equal(ok.health.status,"CURRENT");
  assert.equal(ok.dashboard.nativeDaily.coreComplete,true);
  assert.equal(ok.dashboard.nativeDaily.publicationId,withinTolerance.nativeDaily.publicationId);
});

test("Madrid summer time uses 03:00Z schedule and 04:00Z deadline, not fixed winter hours",async()=>{
  const now=Date.parse("2027-07-01T04:00:00Z"),e=closing(now),date=e.nativeDaily.date;
  assert.equal(e.nativeDaily.scheduledFor,"2027-07-01T03:00:00.000Z");
  assert.equal(e.nativeDaily.deadlineAt,"2027-07-01T04:00:00.000Z");
  const r=await readTriplet(e,{[date]:e},now);
  assert.equal(r.health.daily.metrics.withinDeadline,true);
  assert.equal(nativeReliability(r.dashboard).days.at(-1).status,"on-time");
  const wrong={...e,nativeDaily:{...e.nativeDaily,deadlineAt:"2027-07-01T05:00:00Z"}};
  const bad=await readTriplet(e,{[date]:wrong},now);
  assert.equal(bad.archived,null);
  assert.equal(bad.health.daily.coreComplete,false);
  assert.equal(nativeReliability(bad.dashboard)?.days.find(row=>row.date===date)?.status??"not-verified","not-verified");
});

test("calendar matrix: exact and tampered v3 receipts at winter, summer, DST transitions and year end",async()=>{
  // Europe/Madrid known transitions: 27 Mar 2027 CET; 28 Mar 2027 CEST;
  // 30 Oct 2027 CEST; 31 Oct 2027 CET. Expected UTC hour is fixed here,
  // independent of the application's timezone conversion implementation.
  const dates=[
    ["2026-12-31",4],["2027-01-01",4],["2027-02-28",4],["2027-03-27",4],
    ["2027-03-28",3],["2027-07-01",3],["2027-10-30",3],["2027-10-31",4],
  ];
  for(const [date,hour] of dates){
    const scheduled=Date.parse(`${date}T0${hour}:00:00Z`),deadline=scheduled+3600000;
    for(const delta of [0,3600000,3600001]){
      const now=scheduled+delta,e=closing(now),valid=await readTriplet(e,{[date]:e},now);
      assert.equal(e.nativeDaily.scheduledFor,iso(scheduled),date);
      assert.equal(e.nativeDaily.deadlineAt,iso(deadline),date);
      assert.equal(valid.health.daily.metrics.withinDeadline,delta<=3600000,`${date} ${delta}`);
      assert.equal(nativeReliability(valid.dashboard).days.at(-1).status,delta<=3600000?"on-time":"late");
      const bad={...e,nativeDaily:{...e.nativeDaily,deadlineAt:iso(deadline+1)}};
      const rejected=await readTriplet(e,{[date]:bad},now);
      assert.equal(rejected.archived,null,`${date} tampered deadline`);
      assert.equal(rejected.health.daily.coreComplete,false);
      assert.ok(!rejected.dashboard.history.some(row=>row.date===date));
    }
  }
});

test("duplicate published attempt cannot create two receipts for one canonical closure",async()=>{
  const e=closing();const attempt=e.nativeDaily.attempts[0];
  for(const duplicate of [attempt,{...attempt,run_id:"synthetic-duplicate"},{...attempt,publication_id:"synthetic-other"}]){
    const corrupted={...e,nativeDaily:{...e.nativeDaily,attempts:[attempt,duplicate]}};
    const r=await readTriplet(e,{[day]:corrupted});
    assert.equal(r.archived,null);
    assertNoClaim(r);
    assert.equal(r.health.daily.receiptValid,false);
  }
});

function futureFixture(){
  const previous=closing(at-86400000),current=closing(at+5*60000);
  current.vulnerabilities[0]={...current.vulnerabilities[0],cvssScore:9.8,severity:"CRITICAL",priorityScore:7.5};
  current.distribution=current.distribution.map(row=>({...row,count:row.key==="CRITICAL"?1:0}));
  return {previous,current};
}
function writableBucket(latest,archives){
  let revision=0,writes=0;const objects=new Map;
  const b={objects,get writes(){return writes;},
    async get(k){const a=objects.get(k);return a?{etag:a.etag,size:Buffer.byteLength(a.value),text:async()=>a.value,json:async()=>JSON.parse(a.value)}:null;},
    async head(k){const a=objects.get(k);return a?{etag:a.etag,size:Buffer.byteLength(a.value)}:null;},
    async put(k,value,o){writes++;const prior=objects.get(k);if(o?.onlyIf?.etagDoesNotMatch==="*"&&prior||o?.onlyIf?.etagMatches&&prior?.etag!==o.onlyIf.etagMatches)return null;const fresh={etag:String(++revision),value};objects.set(k,fresh);return fresh;},
    async delete(k){writes++;assert.match(k,/\/checkpoint\//);objects.delete(k);},
  };
  return {b,async seed(){await b.put(stateKey,JSON.stringify({data:latest,expiresAt:at+86400000}));for(const [date,data] of Object.entries(archives))await b.put(archivePrefix+date+".json",JSON.stringify(data));}};
}
function assertRetainedPrior(result,previous){
  assert.equal(result.complete,false);
  assert.equal(result.lastDate,previous.nativeDaily.date);
  assert.equal(result.entry.observations,1);
  assert.deepEqual(result.entry.cvss.value,{score:8.2,version:"3.1"});
  assert.ok(result.entry.events.every(event=>event.date!==day));
}

test("future archive cannot enter longitudinal replay; observed clock catches up without cache reset or writes",async()=>{
  const {previous,current}=futureFixture(),id=current.vulnerabilities[0].id;
  const bucket=storage(previous,{[previous.nativeDaily.date]:previous,[day]:current}),before=JSON.stringify([...bucket.objects]);
  const first=await longitudinal.readLongitudinal(bucket,sites.readDailyArchive,id,at);
  assertRetainedPrior(first,previous);
  const caughtUp=await longitudinal.readLongitudinal(bucket,sites.readDailyArchive,id,at+5*60000);
  assert.equal(caughtUp.complete,true);assert.equal(caughtUp.lastDate,day);
  assert.equal(caughtUp.entry.observations,2);assert.equal(caughtUp.entry.cvss.value.score,9.8);
  assert.equal(JSON.stringify([...bucket.objects]),before);
  // Without earlier valid evidence a future close must not fabricate a CVE.
  const onlyFuture=await longitudinal.readLongitudinal(storage(previous,{[day]:current}),sites.readDailyArchive,id,at);
  assert.equal(onlyFuture.complete,false);assert.equal(onlyFuture.lastDate,null);assert.equal(onlyFuture.entry,null);
});

test("future current-day checkpoint is not authoritative to an earlier read clock; later exact receipt is usable",async()=>{
  const {previous,current}=futureFixture(),id=current.vulnerabilities[0].id;
  const {b,seed}=writableBucket(previous,{[previous.nativeDaily.date]:previous,[day]:current});await seed();
  assert.equal(await longitudinal.updateLongitudinalCheckpoint(b,day,sites.readDailyArchive),true);
  const snapshot=JSON.stringify([...b.objects]),writes=b.writes;
  const first=await longitudinal.readLongitudinal(b,sites.readDailyArchive,id,at);
  assertRetainedPrior(first,previous);assert.equal(first.source,"archive-replay");assert.equal(first.checkpointIntegrity,"unavailable");
  const caughtUp=await longitudinal.readLongitudinal(b,sites.readDailyArchive,id,at+5*60000);
  assert.equal(caughtUp.complete,true);assert.equal(caughtUp.source,"checkpoint");
  assert.equal(caughtUp.entry.observations,2);assert.equal(caughtUp.entry.cvss.value.score,9.8);
  assert.equal(JSON.stringify([...b.objects]),snapshot);assert.equal(b.writes,writes);
});
