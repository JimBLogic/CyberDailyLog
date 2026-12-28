/** Synthetic sizing only, no network or disk writes. 80,000 distinct records,
 * partitioned exactly as the production checkpoint, with multiple observations. */
import fs from "node:fs";
import ts from "typescript";
import vm from "node:vm";
import {performance} from "node:perf_hooks";
const load=(file,require=()=>({}))=>{const ctx={exports:{},require,Date,Intl,TextEncoder};vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL(file,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,ctx);return ctx.exports;};
const daily=load("../lib/sites-daily.ts"),mod=load("../lib/native-longitudinal.ts",()=>daily);
const seed=JSON.parse(fs.readFileSync(new URL("../lib/historical-first-seen.json",import.meta.url)));
const storage=load("../lib/native-longitudinal-store.ts",n=>n.endsWith(".json")?seed:n.endsWith("sites-daily")?daily:mod);
const count=80000;const sizes=[],records=[];const start=performance.now();
for(let shard=0;shard<storage.SHARDS;shard++){
 const l=mod.emptyLedger();
 for(let day=1;day<=8;day++){
  const date="2026-12-"+String(day).padStart(2,"0"),ids=[];
  for(let i=0;i<count/8;i++){
   const id="CVE-2099-"+String(day*10000+i).padStart(5,"0");
   if(storage.shardFor(id)===shard)ids.push(id);
  }
  const rows=ids.map(id=>({id,nvd:true,kev:false,ransomware:null,cvss:7.8,cvssVersion:"3.1",epss:.1,withdrawn:false,modifiedAt:date+"T05:10:00Z"}));
  mod.applyBatch(l,{schema:1,date,publicationId:"synthetic-"+date,generatedAt:date+"T05:10:00Z",scope:"received",rows,sample:ids.slice(0,8)});
 }
 sizes.push(Buffer.byteLength(mod.encodeLedger(l)));records.push(l.observedCount);
}
console.log(JSON.stringify({syntheticOnly:true,distinct:records.reduce((a,b)=>a+b,0),shards:storage.SHARDS,largestShardRecords:Math.max(...records),largestShardBytes:Math.max(...sizes),totalCheckpointBytes:sizes.reduce((a,b)=>a+b,0),maxShardBytes:mod.MAX_LEDGER_BYTES,elapsedMs:Math.round(performance.now()-start),peakRssKiB:process.resourceUsage().maxRSS,limitations:"local Node synthetic sizing only; no live R2 latency, provider load or production Worker memory claim"},null,2));
