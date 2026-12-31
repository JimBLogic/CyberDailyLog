import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
const requireModule=createRequire(import.meta.url);
function load(path, imports={}) {
 const source=readFileSync(new URL(path,import.meta.url),"utf8");
 const context={exports:{},require(name){if(name in imports)return imports[name];if(name==="react/jsx-runtime")return requireModule(name);throw Error("unexpected import "+name)}};
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,context);
 return context.exports;
}
const metrics=load("../lib/score-presentation.ts");
const {ScoreEvidence}=load("../app/components/score-evidence.tsx",{"@/lib/score-presentation":metrics});
const triage=load("../app/components/native-triage.tsx");
const fixture={id:"CVE-2099-90001",cvssVersion:"3.1",cvssScore:9.8,severity:"CRITICAL",priorityScore:2.9,epssScore:.01626};
const expected=(n,v)=>v==="2.0"?n>=7?"HIGH":n>=4?"MEDIUM":"LOW":n===0?"NONE":n>=9?"CRITICAL":n>=7?"HIGH":n>=4?"MEDIUM":"LOW";
const render=(item,language,native=true)=>renderToStaticMarkup(createElement(ScoreEvidence,{item,language,native}));
for(const version of ["2.0","3.0","3.1","4.0"])test(`all 101 CVSS tenths for v${version} preserve official category boundaries`,()=>{
 for(let tenth=0;tenth<=100;tenth++){
  const n=tenth/10,c=expected(n,version);
  assert.equal(metrics.expectedCvssCategory(n,version),c);
  if(c!=="NONE")assert.equal(metrics.cvssEvidence({...fixture,cvssVersion:version,cvssScore:n,severity:c},"en").status,"consistent");
  else assert.equal(metrics.cvssEvidence({...fixture,cvssVersion:version,cvssScore:n,severity:"UNKNOWN"},"en").status,"zero");
 }
});
for(const language of ["en","es"])test(`review score and CVSS are distinct labelled units in ${language}, both native and historical`,()=>{
 for(const native of [true,false]){
  const item=Object.freeze({...fixture}),before=JSON.stringify(item),html=render(item,language,native);
  assert.equal(JSON.stringify(item),before);
  const a=html.indexOf('data-score-metric="cvss"'),b=html.indexOf('data-score-metric="priority"');
  assert.ok(a>=0&&b>a);const cvss=html.slice(a,b),priority=html.slice(b);
  assert.match(cvss,/CVSS v3\.1/);assert.match(cvss,language==="es"?/9,8/:/9\.8/);
  assert.match(cvss,language==="es"?/Crítica/:/Critical/);
  assert.doesNotMatch(cvss,language==="es"?/2,9/:/2\.9/);
  assert.match(priority,native?(language==="es"?/Prioridad CDL/:/CDL priority/):(language==="es"?/Prioridad del informe/:/Report priority/));
  assert.match(priority,language==="es"?/2,9/:/2\.9/);
  assert.doesNotMatch(priority,/Critical|Crítica|severity-critical|9[.,]8/);
  assert.equal((html.match(/\/10/g)||[]).length,2);
 }
});
test("CVSS unavailable, invalid, unknown-version and source conflicts never inherit Critical styling",()=>{
 for(const [value,version,severity,state] of [
  [null,"3.1","CRITICAL","unavailable"],[NaN,"3.1","CRITICAL","invalid"],[Infinity,"3.1","CRITICAL","invalid"],[-1,"3.1","CRITICAL","invalid"],[11,"3.1","CRITICAL","invalid"],["9.8","3.1","CRITICAL","invalid"],[8.9999,"3.1","CRITICAL","invalid"],[9.8,null,"CRITICAL","unversioned"],[9.8,"3.1","LOW","conflict"],[9.8,"2.0","CRITICAL","conflict"],[9.8,"4.0","UNKNOWN","unclassified"]
 ]){
  const item={...fixture,cvssScore:value,cvssVersion:version,severity};
  const e=metrics.cvssEvidence(item,"en");assert.equal(e.status,state);assert.equal(e.category,"UNKNOWN");
  assert.doesNotMatch(render(item,"en"),/severity-critical|NaN|Infinity|undefined/);
 }
});
test("CVSS zero (NONE) distinct from unavailable; v2 zero remains Low",()=>{
 const zero={...fixture,cvssScore:0,severity:"UNKNOWN",priorityScore:0};
 assert.match(render(zero,"en"),/None \(CVSS 0\)/);
 assert.match(render(zero,"es"),/Ninguna \(CVSS 0\)/);
 assert.match(render({...zero,cvssVersion:"2.0",severity:"LOW"},"en"),/Low/);
 assert.match(render({...zero,cvssScore:null},"en"),/No score/);
 for(const invalid of [null,undefined,NaN,Infinity,-1,11,"2.9"]) assert.equal(metrics.displayScore(invalid,"en"),"—");
});
test("EPSS unknown, zero, positive floor and tier-boundary formatting do not misstate probabilities",()=>{
 for(const invalid of [null,undefined,NaN,Infinity,-1,2,"0.5"])assert.equal(triage.percent(invalid),"—");
 assert.equal(triage.percent(0),"0%");
 assert.equal(triage.percent(.01626),"1.626%");assert.match(triage.percent(.01626,"es"),/^1,626\s*%$/);
 assert.equal(triage.percent(.000000001),"<0.001%");
 for(const threshold of [.01,.1,.5,1]){
  assert.equal(triage.percent(threshold-1e-12),"<"+triage.percent(threshold));
  assert.notEqual(triage.percent(threshold),"<"+triage.percent(threshold));
 }
});
test("numeric review queue is independent of KEV, invalid metric never counts and coverage requires actual probability",()=>{
 assert.ok(triage.inQueue(fixture,"critical",true));assert.ok(!triage.inQueue(fixture,"critical",false));
 for(const invalid of [null,undefined,NaN,Infinity,-1,11,"9.8",9.9999])assert.ok(!triage.inQueue({...fixture,cvssScore:invalid},"critical",true));
 assert.ok(!triage.inQueue({...fixture,cisaKev:true},"critical",true));
 const data={dataMode:"sites-native",generatedAt:"2026-01-01",sourceHealth:[{source:"official_cisa_backup",status:"healthy"}],vulnerabilities:[null,0,.5,2,undefined,"0.5"].map(epssScore=>({...fixture,epssScore}))};
 for(const language of ["en","es"]){
  const html=renderToStaticMarkup(createElement(triage.TriageQueues,{data,language,open(){}}));
  assert.match(html,language==="es"?/2 con EPSS/:/2 with EPSS/);
  assert.match(html,language==="es"?/CVSS ≥9 fuera de KEV/:/CVSS ≥9 outside KEV/);
 }
});

test("reported native severity chart requires exact category counts, not merely an equal sum",()=>{
 const vulnerabilities=[fixture,{...fixture,severity:"UNKNOWN",cvssScore:null},{...fixture,severity:"HIGH",cvssScore:8}];
 const distribution=[["CRITICAL",1],["HIGH",1],["MEDIUM",0],["LOW",0],["UNKNOWN",1]].map(([key,count])=>({key,count}));
 const data={assessed:3,vulnerabilities,distribution};
 assert.ok(metrics.nativeSeverityDistributionValid(data));
 assert.ok(!metrics.nativeSeverityDistributionValid({...data,assessed:4}));
 assert.ok(!metrics.nativeSeverityDistributionValid({...data,distribution:distribution.map(x=>x.key==="HIGH"?{...x,count:2}:x.key==="CRITICAL"?{...x,count:0}:x)}));
 assert.ok(!metrics.nativeSeverityDistributionValid({...data,distribution:distribution.slice(1).concat(distribution[1])}));
});
test("v4 source vectors disclose whether threat/environment groups are supplied",()=>{
 const base="CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:H/SI:H/SA:H";
 for(const [suffix,scope] of [["","CVSS-B"],["/E:X","CVSS-B"],["/E:P","CVSS-BT"],["/CR:H","CVSS-BE"],["/E:P/CR:H","CVSS-BTE"]]){
  assert.equal(metrics.cvss4VectorScope(base+suffix),scope);
  assert.match(render({...fixture,cvssVersion:"4.0",cvssVector:base+suffix},"en"),new RegExp(scope));
 }
 assert.equal(metrics.cvss4VectorScope(base+"/E:P/E:A"),null);
 assert.equal(metrics.cvss4VectorScope(base+"/E:banana"),null);
 assert.equal(metrics.cvss4VectorScope(base+"/XX:N"),null);
 assert.equal(metrics.cvss4VectorScope(base+"/CR:H/E:P"),null);
 assert.equal(metrics.cvss4VectorScope("CVSS:4.0/AV:N"),null);
 assert.equal(metrics.cvss4VectorScope(null),null);
});

test("top review priority and tie order are distinct from source CVSS and cannot be corrupted by invalid numbers",()=>{
 const a={...fixture,publishedAt:"2099-01-01"};
 const b={...fixture,priorityScore:5.5,cvssScore:null,publishedAt:"2099-01-01"};
 const c={...fixture,publishedAt:"2099-01-02"};
 const d={...fixture,priorityScore:Infinity,publishedAt:"2099-01-03"};
 const input=[a,c,d,b],sorted=[...input].sort(metrics.reviewPriorityOrder);
 assert.deepEqual(sorted,[b,c,a,d]);assert.deepEqual(input,[a,c,d,b]);
});
