import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import vm from "node:vm";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import ts from "typescript";
const requireModule=createRequire(import.meta.url);
const load=(path,dependencies={},globals={})=>{
 const ctx={exports:{},Date,Intl,require(name){if(Object.hasOwn(dependencies,name))return dependencies[name];if(name==="react"||name==="react/jsx-runtime")return requireModule(name);throw Error(`Unexpected dependency ${name}`);},fetch(){throw Error("No network in rendering tests");},AbortController,...globals};
 const source=readFileSync(new URL(path,import.meta.url),"utf8");
 const c=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true});
 assert.equal(c.diagnostics?.length??0,0);
 vm.runInNewContext(c.outputText,ctx,{timeout:1000});return ctx.exports;
};
const triage=load("../app/components/native-triage.tsx");
const {NativeLongitudinalEvidence,validLongitudinalReport}=load("../app/components/native-longitudinal-panel.tsx",{"./native-triage":triage});
const id="CVE-2099-12345";
const base=()=>({schema:1,source:"checkpoint",complete:true,firstDate:"2026-11-30",lastDate:"2026-12-31",observedCount:6634,sampleCloses:28,receivedCloses:3,changes:8313,sampleExits:2768,sampleReturns:10,legacyCount:80525,invalidSidecars:0,missingInReplay:4,id:null,historical:null,entry:null});
const flags={missingExpectedSidecars:0,continuityGaps:4,pendingCloses:0,reconciliationRequired:true};
const render=(report,language="en")=>renderToStaticMarkup(createElement(NativeLongitudinalEvidence,{language,report,id:report.id}));
test("rolling v75 response stays readable but does not silently imply complete continuity",()=>{
 const old=base();assert.equal(validLongitudinalReport(old,null),true);
 for(const [language,c] of [["en",/does not report continuity status separately/],["es",/no informa del estado de continuidad por separado/]]){
  const html=render(old,language);assert.match(html,c);
  assert.match(html,/28/);assert.match(html,/25/);assert.match(html,/80[.,]525/);
  assert.match(html,language==="es"?/Evidencia histórica incompleta/:/Incomplete historical evidence/);
  assert.doesNotMatch(html,/undefined|NaN/);
 }
});
test("new response flags validate, mismatched and malformed optional flags fail closed",()=>{
 const report={...base(),...flags,complete:false};assert.equal(validLongitudinalReport(report,null),true);
 assert.equal(validLongitudinalReport(report,id),false);
 for(const v of [{...report,missingExpectedSidecars:-1},{...report,pendingCloses:0.5},{...report,continuityGaps:"4"},{...report,reconciliationRequired:0},{...report,receivedCloses:29}])assert.equal(validLongitudinalReport(v,null),false);
});
test("unresolved retained checkpoint distinguishes gap, pending close, absent and invalid sidecars in both languages",()=>{
 const r={...base(),...flags,complete:false,pendingCloses:1,missingExpectedSidecars:2,invalidSidecars:3};
 for(const language of ["en","es"]){const html=render(r,language);
  assert.match(html,/2026-11-30.*2026-12-31/);assert.match(html,/80[.,]525/);
  if(language==="en"){
   assert.match(html,/Gaps within the observed history: 4/);assert.match(html,/Verified closes awaiting incorporation: 1/);
   assert.match(html,/Expected observation files missing: 2/);assert.match(html,/Invalid observation files: 3/);
   assert.match(html,/Historical reconciliation is required/);assert.match(html,/Retained state through 2026-12-31/);
  }else{
   assert.match(html,/Huecos dentro del historial observado: 4/);assert.match(html,/Cierres verificados pendientes de incorporar: 1/);
   assert.match(html,/Archivos de observaciones esperados pero ausentes: 2/);assert.match(html,/Archivos de observaciones no válidos: 3/);
   assert.match(html,/Se requiere reconciliar el historial/);assert.match(html,/Se conserva el estado hasta 2026-12-31/);
  }
  assert.doesNotMatch(html,/undefined|NaN/);
 }
});
test("healthy contiguous state still names historical selected samples without unsupported warning",()=>{
 // Leading days outside the retained interval can be unavailable without an interior gap.
 const r={...base(),firstDate:"2026-12-04",missingInReplay:4,missingExpectedSidecars:0,continuityGaps:0,pendingCloses:0,reconciliationRequired:false};
 const html=render(r);assert.match(html,/With full received records: 3/);assert.match(html,/Sample only: 25/);
 assert.doesNotMatch(html,/Incomplete historical evidence|Historical reconciliation is required|Retained state through/);
});
for(const lang of ["en","es"])test(`EPSS event percent and genuine zero match current triage (${lang})`,()=>{
 const r={...base(),...flags,complete:false,id,entry:{first:"2026-12-30",last:"2026-12-31",inSample:true,observations:2,changes:2,events:[{date:"2026-12-30",kind:"epss-changed",before:.69753,after:0},{date:"2026-12-31",kind:"epss-changed",before:.69859,after:.69753}]}};
 const html=render(r,lang);assert.match(html,lang==="en"?/69\.859% → 69\.753%/:/69,859\s*% → 69,753\s*%/);assert.match(html,lang==="en"?/69\.753% → 0%/:/69,753\s*% → 0\s*%/);
 assert.doesNotMatch(html,/0\.699|0,699/);assert.match(html,/—/);
});

test("same-tick repeated activation cannot start a second request; unmount aborts",async()=>{
 let cleanup,resolveFetch,count=0,signal;
 // The handler's ref is shared between calls from one rendered control. Stub
 // only the hooks to exercise the exact async handler without a browser.
 const hooks={useState(value){return [value,()=>{}];},useRef(current){return {current};},useEffect(effect){cleanup=effect();}};
 const {NativeLongitudinalPanel}=load("../app/components/native-longitudinal-panel.tsx",{"./native-triage":triage,react:hooks},{fetch(_url,options){count++;signal=options.signal;return new Promise(resolve=>{resolveFetch=resolve;});}});
 const tree=NativeLongitudinalPanel({language:"en"});
 const button=tree.props.children.find(child=>child?.type==="button");assert.ok(button);
 const first=button.props.onClick(),second=button.props.onClick();
 assert.equal(count,1);await second;
 cleanup();assert.equal(signal.aborted,true);
 resolveFetch({ok:true,json:async()=>base()});await first;
 assert.equal(count,1);
});
test("generation receipt metadata never implies all digests or legacy truth in either language",()=>{
 const r={...base(),checkpointIntegrity:"verified-receipts",checkpointIntegrityScope:"metadata",checkpointIntegrityCheckedAt:"2027-01-01T04:05:00.000Z",
  checkpointIntegrityBasis:"legacy-derived",checkpointDetailDigestVerified:false};
 assert.equal(validLongitudinalReport(r,null),true);
 for(const language of ["en","es"]){
  const html=render(r,language);
  assert.match(html,/data-checkpoint-integrity="verified-receipts"/);
  assert.match(html,language==="en"?/not all hashes were recomputed/:/no se han vuelto a calcular todos los hashes/);
  assert.match(html,language==="en"?/does not retroactively verify/:/no acredita retroactivamente/);
  assert.doesNotMatch(html,/Verified checkpoint|Punto de control verificado/);
 }
 for(const patch of [{checkpointIntegrityScope:"bad"},{checkpointIntegrityCheckedAt:"bad"},{checkpointIntegrityBasis:null},
  {checkpointDetailDigestVerified:true},{source:"archive-replay"},{checkpointIntegrity:"legacy-uncommitted"}]){
  assert.equal(validLongitudinalReport({...r,...patch},null),false);
 }
 const old=base();assert.equal(validLongitudinalReport(old,null),true);
 assert.match(render(old),/No verified hash commitment/);
});
test("unavailable checkpoint must be incomplete and fall back to replay",()=>{
 const r={...base(),source:"archive-replay",complete:false,checkpointIntegrity:"unavailable",checkpointIntegrityScope:null,
  checkpointIntegrityBasis:null,checkpointIntegrityCheckedAt:null,checkpointDetailDigestVerified:false};
 assert.equal(validLongitudinalReport(r,null),true);
 assert.equal(validLongitudinalReport({...r,complete:true},null),false);
 assert.equal(validLongitudinalReport({...r,source:"checkpoint"},null),false);
 assert.match(render(r),/checkpoint could not be verified/);
 assert.match(render(r,"es"),/No se pudo verificar el punto de control/);
});
test("an older server cannot render impossible values from a retained uncommitted entry",()=>{
 const r={...base(),id,entry:{first:"2026-12-30",last:"2026-12-31",inSample:true,observations:2,changes:1,
  cvss:{date:"2026-12-31",value:{version:"3.1",score:0}},events:[{date:"2026-12-31",kind:"epss-changed",before:.1,after:0}]}};
 assert.equal(validLongitudinalReport(r,id),true);
 for(const patch of [{cvss:{date:"2026-12-31",value:{version:"3.1",score:999}}},{cvss:{date:"2026-12-32",value:{score:1}}},
  {events:[{date:"2026-12-31",kind:"epss-changed",before:.1,after:999}]},{events:[null]},{observations:-1}]){
  assert.equal(validLongitudinalReport({...r,entry:{...r.entry,...patch}},id),false);
 }
});
