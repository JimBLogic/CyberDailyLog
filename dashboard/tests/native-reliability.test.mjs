import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import ts from "typescript";
const require=createRequire(import.meta.url);
function load(path,resolve=()=>({})){
 const ctx={exports:{},Intl,Date,require:resolve};
 vm.runInNewContext(ts.transpileModule(readFileSync(new URL(path,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,ctx);
 return ctx.exports;
}
const daily=load("../lib/sites-daily.ts");
const mod=load("../lib/native-reliability.ts",()=>daily);
const panel=load("../app/components/native-evidence-panel.tsx",n=>n.endsWith("native-reliability")?mod:require(n));
const close=(date,delta=0,policy="sites-daily-v3")=>{
 const w=daily.madridDailyWindow(Date.parse(date+"T12:00:00Z"));
 return {date,closure:{policy,scheduledFor:w.scheduledFor,deadlineAt:w.deadlineAt,publishedAt:new Date(Date.parse(w.deadlineAt)+delta).toISOString(),publicationId:"synthetic-"+date}};
};
const base={dataMode:"sites-native",nativeRuntime:{historySource:"canonical-archives-v2",historyReadComplete:true,historyWindowEnd:"2026-12-28"},sourceHealth:[],vulnerabilities:[],history:[]};
test("archive-only rolling window distinguishes strict deadline, late, untimed, missing and consecutive streak",()=>{
 const data={...base,history:[close("2026-12-23",1),{date:"2026-12-25"},close("2026-12-26",-300000),close("2026-12-27",0),close("2026-12-28",-1000),close("2026-11-30")]};
 const result=mod.nativeReliability(data);
 assert.equal(result.days.length,28);
 assert.equal(result.days[0].date,"2026-12-01");
 assert.equal(result.closed,5);
 assert.equal(result.streak,3);
 assert.equal(result.counts["on-time"],3);
 assert.equal(result.counts.late,1);
 assert.equal(result.counts.untimed,1);
 assert.equal(result.counts["not-verified"],23);
});
test("wrong policy, fabricated schedule, duplicate rows and incomplete read cannot improve measured streak",()=>{
 const old=close("2026-12-27",0,"sites-daily-v2");
 const bad=close("2026-12-28");bad.closure.deadlineAt="2026-12-28T07:00:00Z";
 const r=mod.nativeReliability({...base,history:[old,bad]});
 assert.equal(r.streak,0);assert.equal(r.counts.untimed,2);
 const duplicate=mod.nativeReliability({...base,history:[close("2026-12-28"),close("2026-12-28")]});
 assert.equal(duplicate.streak,0);assert.equal(duplicate.complete,false);
 const partial=mod.nativeReliability({...base,nativeRuntime:{...base.nativeRuntime,historyReadComplete:false},history:[{date:"2026-12-27"},close("2026-12-28")]});
 assert.equal(partial.streak,1);assert.equal(partial.complete,false);assert.equal(partial.closed,1);
});
test("legacy index accurately counts archives but not unknown publication hours",()=>{
 const r=mod.nativeReliability({...base,nativeRuntime:{...base.nativeRuntime,historySource:"canonical-archives-v1"},history:[{date:"2026-12-26"},{date:"2026-12-27"},close("2026-12-28")]});
 assert.equal(r.closed,3);assert.equal(r.streak,1);assert.equal(r.counts.untimed,2);
 const summer=mod.nativeReliability({...base,nativeRuntime:{...base.nativeRuntime,historyWindowEnd:"2026-07-28"},history:[close("2026-07-28")]});
 assert.equal(summer.streak,1);
});
test("source sample separates transport and missing EPSS from a real zero score",()=>{
 const d={...base,sourceHealth:[{source:"official_nvd_backup",status:"healthy",itemsReceived:594},{source:"official_cisa_backup",status:"healthy",itemsReceived:1867}],vulnerabilities:[{epssScore:null},{epssScore:0},{epssScore:0.01},{epssScore:NaN}]};
 const r=mod.nativeSample(d);assert.equal(r.nvd,594);assert.equal(r.cisa,1867);assert.equal(r.assessed,4);assert.equal(r.scored,2);assert.equal(r.unscored,2);
 for(const language of ["es","en"]){
  const html=renderToStaticMarkup(createElement(panel.NativeEvidencePanel,{data:{...d,history:[close("2026-12-28")]},language}));
  assert.match(html,/data-reliability-streak="1"/);
  assert.equal((html.match(/data-close-status=/g)||[]).length,28);
  assert.match(html,/href="\/api\/daily\?date=2026-12-28"/);
  assert.doesNotMatch(html,/href="\/api\/daily\?date=2026-12-27"/);
  assert.match(html,language==="es"?/sin puntuación EPSS/:/without an EPSS score/);
 }
});
test("an unfinished day before its deadline does not reset yesterday’s verified streak",()=>{
 const data={...base,history:[close("2026-12-26"),close("2026-12-27")]};
 const before=mod.nativeReliability(data,Date.parse("2026-12-28T04:30:00Z"));
 assert.equal(before.end,"2026-12-27");assert.equal(before.streak,2);
 const after=mod.nativeReliability(data,Date.parse("2026-12-28T05:00:01Z"));
 assert.equal(after.end,"2026-12-28");assert.equal(after.streak,0);
 const closed=mod.nativeReliability({...data,history:[...data.history,close("2026-12-28",-1800000)]},Date.parse("2026-12-28T04:31:00Z"));
 assert.equal(closed.end,"2026-12-28");assert.equal(closed.streak,3);
});
test("manual timing response must agree with the dates, counts and computed streak",()=>{
 const valid=mod.nativeReliability({...base,history:[close("2026-12-27"),close("2026-12-28")]});
 const checked=mod.validatedReliability(valid,"2026-12-28");
 assert.equal(checked.streak,2);
 for(const bad of [{...valid,streak:28},{...valid,counts:{...valid.counts,"on-time":4}},
   {...valid,closed:28},{...valid,days:[valid.days[0],...valid.days.slice(0,-1)]},
   {...valid,days:valid.days.map((row,i)=>i===0?{...row,status:"fake"}:row)}]){
  assert.equal(mod.validatedReliability(bad,"2026-12-28"),null);
 }
 assert.equal(mod.validatedReliability(valid,"2026-12-27"),null);
});

test("native Methodology renders real scoring and is distinct from Engineering in both languages", () => {
 const method=load("../app/components/native-methodology.tsx",require);
 const source=readFileSync(new URL("../app/components/dashboard.tsx",import.meta.url),"utf8");
 const methodology=source.slice(source.indexOf("function MethodologyView("),source.indexOf("function EngineeringView("));
 const engineering=source.slice(source.indexOf("function EngineeringView("),source.indexOf("function ArchiveArt("));
 assert.match(methodology, /return <NativeMethodology /);
 assert.doesNotMatch(methodology, /return <SitesEngineering /);
 assert.match(engineering, /return <SitesEngineering /);
 for(const language of ["es","en"]){
  const html=renderToStaticMarkup(createElement(method.NativeMethodology,{language,data:{...base,repositoryUrl:"https://github.com/JimBLogic/CyberDailyLog",scoreBands:[{label:"0–2",count:4}]}}));
  assert.match(html,/data-native-view="methodology"/);
  assert.match(html,language==="es"?/0,5 \+ 5 \+ 2 \+ 1 = 8,5/:/0\.5 \+ 5 \+ 2 \+ 1 = 8\.5/);
  assert.match(html,/EPSS/);
  assert.doesNotMatch(html,/data-native-view="engineering"|Sites runtime/);
 }
});
