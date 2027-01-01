/** Offline replay of explicitly captured public archive evidence through the
 * actual native readers. No network, collector, filesystem writes, or R2
 * credentials. Missing files are errors; only an observed HTTP 404 sentinel
 * may represent an absent daily archive. Same-edition captures required. */
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {existsSync, readFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {createHash} from "node:crypto";
const [folder,...extra]=process.argv.slice(2);
assert.ok(folder&&!extra.length,"Usage: node qa/verify_archive_replay.mjs /path/to/capture");
const root=resolve(folder),hash=text=>createHash("sha256").update(text).digest("hex");
const inputs={};
function load(name){
 const bytes=readFileSync(join(root,name));assert.ok(bytes.length>0&&bytes.length<=10*1024*1024,"Unexpected capture size");
 inputs[name]=hash(bytes);
 return JSON.parse(bytes.toString("utf8"));
}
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
const sites=await import("../dashboard/lib/sites-data.ts");
const {nativeReliability}=await import("../dashboard/lib/native-reliability.ts");
const {validArchiveDate,madridDailyWindow}=await import("../dashboard/lib/sites-daily.ts");
hook.deregister();
const health=load("health.json"),dashboard=load("dashboard.json"),reliability=load("reliability.json");
const now=Date.parse(health.checkedAt),day=health.daily.date;
assert.ok(Number.isFinite(now)&&validArchiveDate(day)&&madridDailyWindow(now).date===day);
assert.equal(health.daily.coreComplete,true,"Need a confirmed same-day baseline");
const dateAt=i=>new Date(Date.parse(day+"T12:00:00Z")-(29-i)*86400000).toISOString().slice(0,10);
const prefix="cyberdailylog/native/daily/",stateKey="cyberdailylog/native/state-v1.json";
const objects=new Map(),reports=new Map(),absent=[];
for(let i=0;i<30;i++){
 const date=dateAt(i),report=load("daily/"+date+".json");
 if(report.http===404&&Object.keys(report).length===1){absent.push(date);continue;}
 assert.equal(report.nativeDaily?.date,date);
 reports.set(date,report);objects.set(prefix+date+".json",JSON.stringify(report));
}
const today=reports.get(day);assert.ok(today,"No end-date archive");
assert.equal(today.generatedAt,dashboard.generatedAt,"Visible observation changed; capture matching edition to replay");
assert.deepEqual(today.vulnerabilities,dashboard.vulnerabilities,"Visible sample differs from archive");
assert.deepEqual(today.nativeDaily,dashboard.nativeDaily,"Visible receipt differs from archive");
assert.equal(health.daily.publicationId,today.nativeDaily.publicationId);
assert.equal(health.daily.publishedAt,today.nativeDaily.publishedAt);
assert.deepEqual(health.sources,today.sourceHealth);
objects.set(stateKey,JSON.stringify({data:today,expiresAt:Date.parse(today.nextRefreshAt)}));
let reads=0,writes=0;
const bucket={
 async get(key){reads++;const text=objects.get(key);return text===undefined?null:{etag:hash(text),json:async()=>JSON.parse(text),text:async()=>text};},
 async put(){writes++;throw Error("Read-only replay attempted put");},
 async delete(){writes++;throw Error("Read-only replay attempted delete");},
};
const before=hash(JSON.stringify([...objects]));
const ids=new Set();
for(const [date,report] of reports){
 const checked=await sites.readDailyArchive(bucket,date);assert.deepEqual(checked,report,"Candidate rejected/changed archive "+date);
 const id=report.nativeDaily.publicationId;assert.ok(!ids.has(id),"Repeated archived publication");ids.add(id);
}
for(const date of absent)assert.equal(await sites.readDailyArchive(bucket,date),null);
const h=await sites.sitesHealth(bucket,now);
assert.equal(h.status,"CURRENT");assert.equal(h.daily.coreComplete,true);assert.equal(h.daily.receiptValid,true);
assert.equal(h.daily.archiveIntegrity,"valid");assert.equal(h.daily.publicationId,health.daily.publicationId);
assert.equal(h.daily.publishedAt,health.daily.publishedAt);assert.deepEqual(h.sources,health.sources);
const projected=await sites.readPersistedDashboard({bucket,now:()=>now,verifyTiming:true});
assert.deepEqual(projected.vulnerabilities,dashboard.vulnerabilities);
assert.deepEqual(projected.nativeSampleComparison,dashboard.nativeSampleComparison);
assert.deepEqual(projected.history.map(row=>row.date),[...reports.keys()]);
assert.equal(projected.nativeRuntime.historyReadComplete,true);
const timing=nativeReliability(projected,now);assert.deepEqual(timing,reliability.result);
assert.equal(writes,0);assert.equal(hash(JSON.stringify([...objects])),before);
console.log(JSON.stringify({schema:"cdl-native-public-capture-replay-v1",checkedAt:health.checkedAt,day,
 scope:"public JSON captured at matching edition; simulated in-memory storage, not real R2",
 archivedDates:reports.size,absentDates:absent,sampleRows:reports.size?Array.from(reports.values()).reduce((sum,r)=>sum+r.vulnerabilities.length,0):0,
 visibleRows:projected.vulnerabilities.length,visibleSampleSha256:hash(JSON.stringify(projected.vulnerabilities)),
 reliability:{counts:timing.counts,streak:timing.streak},reads,writes,fixtureBytesUnchanged:true,inputs},null,2));
