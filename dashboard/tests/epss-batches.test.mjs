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
test('FIRST decimal strings cannot coerce alternate radices, rounding overflow or underflow into valid probabilities',()=>{
 const ids=['CVE-2026-12345'];
 const payload=(key,value)=>({status:'OK',total:1,data:[{cve:ids[0],epss:'0.012345678',percentile:'0.987654321',[key]:value}]});
 const accepted=[0,1,0.000000001,0.987654321,'0','1','0.000000000','1.000000000','0.999999999','0.'+'0'.repeat(125)+'1'];
 const rejected=['0x1','0b1','0o1','1e-1','1.',' .1','0.1 ',' 0.1','',true,null,-0.01,1.01,Infinity,NaN,'1.00000000000000001','0.'+'0'.repeat(400)+'1','0.'+'0'.repeat(127)];
 for(const key of ['epss','percentile']){
  for(const value of accepted)assert.equal(valid(payload(key,value),ids),true,`documented ${key}: ${value}`);
  for(const value of rejected)assert.equal(valid(payload(key,value),ids),false,`invalid ${key}: ${value}`);
 }
});
test("EPSS IDs and decimal strings cannot exploit implicit array or newline coercion",()=>{
 const ids=['CVE-2026-12345'],row={cve:ids[0],epss:'0.0',percentile:'0.0'};
 for(const patch of [{cve:ids},{cve:{toString:()=>ids[0]}},{epss:'0.1\n'},{percentile:'1.0\r\n'}]){
  assert.equal(valid({status:'OK',total:1,data:[{...row,...patch}]},ids),false);
 }
});
