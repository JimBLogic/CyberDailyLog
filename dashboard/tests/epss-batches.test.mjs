import assert from 'node:assert/strict';import test from 'node:test';import {readFileSync} from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
const context={exports:{}};vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../lib/epss-batches.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,context);
const {epssBatches:batches,validEpssBatch:valid}=context.exports;
test('all 160 selected IDs fit valid bounded FIRST queries without losing candidates',()=>{
 const ids=Array.from({length:160},(_,i)=>`CVE-2026-${100000+i}`);const rows=batches(ids);
 assert.ok(ids.join(',').length>2000,'reproduce the production query-length failure');assert.ok(rows.length>1);
 assert.equal(rows.flat().join(','),ids.join(','));assert.ok(rows.every(row=>row.join(',').length<=1800&&row.length<=100));
});
test('a truncated, malformed or duplicate EPSS payload cannot become healthy',()=>{
 const ids=['CVE-2026-12345'];const row={cve:ids[0],epss:'0.9',percentile:'0.99'};
 assert.equal(valid({status:'OK',total:1,data:[row]},ids),true);
 assert.equal(valid({status:'OK',total:2,data:[row]},ids),false);
 assert.equal(valid({status:'OK',total:2,data:[row,row]},ids),false);
 assert.equal(valid({status:'OK',total:1,data:[{...row,epss:'NaN'}]},ids),false);
 assert.equal(valid({status:'OK',total:0,data:[]},ids),true,'a documented missing score stays unknown');
});
