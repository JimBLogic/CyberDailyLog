import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

function load(path, imports=createRequire(import.meta.url), suffix="") {
  const context={exports:{}, require:imports};
  const source=readFileSync(new URL(path,import.meta.url),"utf8")+suffix;
  vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{
    target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX
  }}).outputText,context);
  return context.exports;
}
const {TriageQueues,ChangeLog,kevAvailable,inQueue,share,percent,sameEdition}=load("../app/components/native-triage.tsx");
const healthy={source:"official_cisa_backup",status:"healthy"};
const data={dataMode:"sites-native",sourceHealth:[healthy],generatedAt:"2026-12-28T04:02:06Z",
  vulnerabilities:[{cvssScore:9,cisaKev:false,epssScore:null},{cvssScore:null,cisaKev:true,epssScore:0}]};
test("triage separates exploitation and critical severity and respects missing KEV coverage",()=>{
  assert.ok(kevAvailable(data));
  for (const sourceHealth of [[],[healthy,healthy],[{...healthy,status:"failed"}]]) {
    assert.equal(kevAvailable({...data,sourceHealth}),false);
  }
  for(const [row,expected] of [[data.vulnerabilities[0],true],[{cvssScore:8.9},false],[{cvssScore:10,knownExploited:true},false],[{cvssScore:10,cisaKev:true},false],[{cvssScore:null},false]]) {
    assert.equal(inQueue(row,"critical",true),expected);
    assert.equal(inQueue(row,"critical",false),false);
  }
  const render=d=>renderToStaticMarkup(createElement(TriageQueues,{data:d,language:"es"}));
  assert.match(render({...data,sourceHealth:[],vulnerabilities:data.vulnerabilities.slice(0,1)}),/KEV sin verificar/);
  assert.match(render({...data,generatedAt:"",vulnerabilities:[]}),/Muestra no disponible/);
  assert.match(render({...data,vulnerabilities:[]}),/no contiene CVE/);
  assert.match(render(data),/1 con EPSS/);
});
test("severity widths use total sample, preserving zero and empty values",()=>{
  assert.equal(share(0,160),0);assert.equal(share(0,0),0);assert.equal(share(30,160),18.75);
});
test("FIRST precision distinguishes unknown, zero and tier boundaries",()=>{
  assert.deepEqual([null,0,0.00001,0.00999,0.09999,0.49999,1].map(percent),["—","0%","0.001%","0.999%","9.999%","49.999%","100%"]);
});
test("two dated archives distinguish unknown to zero, gaps and unrelated visible editions",()=>{
  const comparison={previousDate:"2026-12-21",currentDate:"2026-12-23",changedPriority:0,changes:[
    {id:"CVE-2026-1234",before:{epssScore:null},after:{epssScore:0}}]};
  const html=renderToStaticMarkup(createElement(ChangeLog,{comparison,language:"es"}));
  assert.match(html,/sin dato → 0\s*%/);assert.match(html,/intermedios sin comparar · 1/);
  assert.equal((html.match(/api\/daily/g)||[]).length,2);
  const closed={nativeSampleComparison:comparison,nativeDaily:{date:comparison.currentDate,publicationId:"p",attempts:[
    {outcome:"published",publication_id:"p",run_id:"r"}]},nativeRuntime:{runId:"r"}};
  assert.ok(sameEdition(closed));assert.equal(sameEdition({...closed,nativeRuntime:{runId:"other"}}),false);
});
test("native freshness uses daily cadence while fallback retains two hours",()=>{
  const {sourceExpectedIntervalMs}=load("../lib/source-labels.ts");
  for (const id of ["official_nvd_backup","official_epss_backup","official_cisa_backup"]) {
    assert.equal(sourceExpectedIntervalMs(id,true),86400000);
    assert.equal(sourceExpectedIntervalMs(id),7200000);
  }
});
test("native scoring ceilings, floors, rounding, saturation and tier boundaries",()=>{
  const score=load("../lib/official-backup.ts",()=>({}),"\nexport { initialPriority };").initialPriority;
  const row={cisaKev:false,knownRansomwareUse:false,epssScore:null,cvssScore:null};
  assert.equal(score({...row,cvssScore:10,epssScore:1}),4.5);
  assert.equal(score({...row,cisaKev:true}),5.5);
  assert.equal(score({...row,cisaKev:true,knownRansomwareUse:true,cvssScore:9,epssScore:0.5}),10);
  assert.deepEqual([3.9,4,7,9].map(cvssScore=>score({...row,cvssScore})),[0.5,1,1.8,2.5]);
  assert.deepEqual([0.00999,0.01,0.1,0.5].map(epssScore=>score({...row,epssScore})),[0.5,0.9,1.5,2.5]);
});
