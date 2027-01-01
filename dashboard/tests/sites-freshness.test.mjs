import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
const daily={exports:{},Intl,Date};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../lib/sites-daily.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,daily);
const context={exports:{},Intl,Date,require:()=>daily.exports};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../lib/sites-freshness.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,context);
const {sitesFreshness:freshness,sitesCollectedAt:at,verifiedNativeClose}=context.exports;
const now=Date.parse('2026-11-10T06:00:00Z');
const current={generatedAt:'2026-11-10T04:01:00Z',nativeRuntime:{storage:'persistent',lastAttemptOutcome:'collected'},nativeDaily:{date:'2026-11-10',policy:'sites-daily-v3',scheduledFor:'2026-11-10T04:00:00Z',deadlineAt:'2026-11-10T05:00:00Z',status:'complete',coreComplete:true,publicationId:'pub-1',publishedAt:'2026-11-10T04:01:01Z'},history:[{date:'2026-11-10',closure:{policy:'sites-daily-v3',scheduledFor:'2026-11-10T04:00:00Z',deadlineAt:'2026-11-10T05:00:00Z',publicationId:'pub-1',publishedAt:'2026-11-10T04:01:01Z'}}]};
test('the November 6 report cannot appear current on November 10',()=>{
 assert.equal(freshness({...current,generatedAt:'2026-11-06T04:00:00Z'},now),'stale');
 assert.equal(freshness({...current,generatedAt:''},now),'unavailable');
 assert.equal(freshness({...current,generatedAt:'2026-11-11T04:00:00Z'},now),'stale');
});
test('a recent observation cannot conceal a missing daily close',()=>{
 assert.equal(freshness(current,now),'current');
 for(const nativeDaily of [undefined,{...current.nativeDaily,date:'2026-11-09'},{...current.nativeDaily,coreComplete:false},{...current.nativeDaily,publicationId:null},{...current.nativeDaily,publishedAt:'2026-11-10T03:59:00Z'}]) {
  assert.equal(freshness({...current,nativeDaily},now),'pending');
 }
});
test('storage and collector failures remain visible even after a successful close',()=>{
 for(const nativeRuntime of [{storage:'unavailable',lastAttemptOutcome:'collected'},{storage:'persistent',lastAttemptOutcome:'failed'}]) assert.equal(freshness({...current,nativeRuntime},now),'failed');
 assert.equal(freshness({...current,nativeRuntime:{storage:'persistent',lastAttemptOutcome:'busy'}},now),'current');
});
test('no pending close before 05:00; Madrid timestamps honor CET and CEST',()=>{
 assert.equal(freshness({...current,generatedAt:'2026-11-10T03:00:00Z',nativeDaily:null},Date.parse('2026-11-10T03:30:00Z')),'current');
 assert.match(at('2026-11-10T06:07:32Z','es'),/07:07/);
 assert.match(at('2026-07-10T06:07:32Z','en'),/08:07/);
 assert.equal(at('invalid','es'),'—');
});

test('mutable state alone cannot establish a close without matching verified archive timing',()=>{
 assert.equal(verifiedNativeClose(current),true);
 for(const history of [[],[{date:'2026-11-10'}],[{...current.history[0],closure:{...current.history[0].closure,publicationId:'wrong'}}], [...current.history,...current.history]]) {
  assert.equal(verifiedNativeClose({...current,history}),false);
  assert.equal(freshness({...current,history},now),'pending');
 }
});
test('a confirmed archive cannot relabel a previous-day visible CVE sample as current',()=>{
 assert.equal(freshness({...current,generatedAt:'2026-11-09T05:00:00Z'},now),'stale');
 assert.equal(freshness(current,NaN),'unavailable');
});
test('a matching but forged close cannot establish current v3 timing, and historical policy never certifies it',()=>{
 const withClose=(patch)=>({...current,nativeDaily:{...current.nativeDaily,...patch},history:[{date:patch.date??current.nativeDaily.date,closure:{...current.history[0].closure,...patch}}]});
 for(const patch of [
  {scheduledFor:'2026-11-10T03:00:00Z'},
  {deadlineAt:'2026-11-10T20:00:00Z'},
  {status:'partial'},
  {date:'2026-11-31'},
  {publishedAt:'2026-11-10T23:01:00Z'},
 ]){
  assert.equal(verifiedNativeClose(withClose(patch)),false,JSON.stringify(patch));
  assert.equal(freshness(withClose(patch),now),'pending',JSON.stringify(patch));
 }
 const historical=withClose({policy:'sites-daily-v2'});
 assert.equal(verifiedNativeClose(historical),true,'historical archive can be verified without a v3 target claim');
 assert.equal(freshness(historical,now),'pending');
});
test('the display clock rejects a future receipt beyond the same bounded drift allowance',()=>{
 const withTime=t=>({...current,nativeDaily:{...current.nativeDaily,publishedAt:t},history:[{...current.history[0],closure:{...current.history[0].closure,publishedAt:t}}]});
 assert.equal(verifiedNativeClose(withTime('2026-11-10T06:01:00Z'),now),true);
 assert.equal(verifiedNativeClose(withTime('2026-11-10T06:01:00.001Z'),now),false);
});
