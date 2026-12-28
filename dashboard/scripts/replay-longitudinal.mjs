/** Offline audit of verified dated archive JSON exports; no network or writes. */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import vm from "node:vm";
import {performance} from "node:perf_hooks";
const dir=process.argv[2];if(!dir)throw Error("Supply a directory of dated JSON exports.");
const load=(file,require=()=>({}))=>{const ctx={exports:{},require,Date,Intl,TextEncoder};vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL(file,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,ctx);return ctx.exports;};
const daily=load("../lib/sites-daily.ts"),mod=load("../lib/native-longitudinal.ts",()=>daily);
const seed=JSON.parse(fs.readFileSync(new URL("../lib/historical-first-seen.json",import.meta.url)));
const ids=new Set(seed.groups.flatMap(([, ,year,items])=>items.split(",").map(suffix=>"CVE-"+year+"-"+suffix)));
const archive=load("../lib/sites-data.ts",name=>name.endsWith("sites-daily")?daily:{});
const l=mod.emptyLedger();let sourceLoss=0,comparable=0,prev;
const start=performance.now();
for(const name of fs.readdirSync(dir).filter(x=>/^\d{4}-\d{2}-\d{2}\.json$/.test(x)).sort()){
 const date=name.slice(0,10),raw=JSON.parse(fs.readFileSync(path.join(dir,name),"utf8"));
 // Require the same core publication predicate as the native production archive reader.
 const bucket={get:async()=>({json:async()=>raw})};
 const data=await archive.readDailyArchive(bucket,date);if(!data)throw Error("Unverified archive "+date);
 const b=mod.sampleBatch(data);if(!b)throw Error("Invalid sample "+date);
 if(prev){
  const before=new Map(prev.rows.map(row=>[row.id,row]));
  for(const row of b.rows){const old=before.get(row.id);if(!old)continue;
   if(old.cvss!==row.cvss&&(old.cvss===null||row.cvss===null))sourceLoss++;
   else if(old.cvss!==row.cvss&&old.cvssVersion===row.cvssVersion)comparable++;
  }
 }
 mod.applyBatch(l,b);prev=b;
}
const encoded=mod.encodeLedger(l);
console.log(JSON.stringify({firstDate:l.firstDate,lastDate:l.lastDate,closes:l.sampleCloses,receivedCloses:l.receivedCloses,distinct:l.observedCount,
 exits:l.sampleExits,returns:l.sampleReturns,comparableAdjacentCvss:comparable,unavailableAdjacentCvss:sourceLoss,
 legacyDates:seed.count,legacyOverlap:Object.keys(l.entries).filter(x=>ids.has(x)).length,
 currentLegacyOverlap:l.sample.filter(x=>ids.has(x)).length,bytes:Buffer.byteLength(encoded),elapsedMs:Math.round(performance.now()-start),
 limits:"replay of preserved 160-CVE samples, not all original source records; new full observations only on a future daily close"},null,2));
