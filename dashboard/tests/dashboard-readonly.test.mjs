import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';
import ts from 'typescript';

const daily={exports:{},Intl,Date};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../lib/sites-daily.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,daily);
let upstream=0;
const context={exports:{},Intl,Date,crypto:webcrypto,
 fetch:()=>{upstream++;throw Error('A read must never contact upstream');},
 require:name=>name==='./sites-daily'?daily.exports:{collectOfficialSources:()=>{upstream++;throw Error('A read must never collect');},collectSitesContext:()=>{upstream++;throw Error('A read must never collect');}}};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../lib/sites-data.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,context);
const {readPersistedDashboard:read,nativeDashboard}=context.exports;
const at=Date.parse('2026-01-02T04:01:00Z');
const fixture=nativeDashboard({generatedAt:new Date(at).toISOString(),coverageStart:'2026-01-01T04:01:00Z',coverageEnd:new Date(at).toISOString(),vulnerabilities:[],
 sourceHealth:['official_cisa_backup','official_nvd_backup'].map(source=>({source,label:source,status:'healthy',required:true,durationMs:1,itemsReceived:0,itemsAccepted:0,itemsRejected:0,finishedAt:new Date(at).toISOString(),error:null}))},null,at,true);
fixture.nativeDaily={date:'2026-01-02',publicationId:'synthetic-publication',publishedAt:new Date(at).toISOString(),coreComplete:true};

for(const scenario of ['cold','expired','indexed','corrupt','unreadable','missing-binding'])test(`snapshot reader cannot mutate or collect: ${scenario}`,async()=>{
 let gets=0,writes=0;
 const storedData=scenario==='indexed'?{...fixture,nativeRuntime:{...fixture.nativeRuntime,historySource:'canonical-archives-v1',historyWindowEnd:'2026-01-05',historyReadComplete:true}}:fixture;
 const stored=JSON.stringify({data:storedData,expiresAt:at+60000});
 const bucket={
  async get(key){gets++;if(key!=='cyberdailylog/native/state-v1.json'){assert.match(key,/^cyberdailylog\/native\/daily\/\d{4}-\d{2}-\d{2}\.json$/);return null;}
   if(scenario==='unreadable')throw Error('Synthetic storage failure');
   if(scenario==='cold')return null;
   return {json:async()=>scenario==='corrupt'?{expiresAt:'bad',data:{}}:JSON.parse(stored)};
  },
  async put(){writes++;throw Error('Read attempted put');},
  async delete(){writes++;throw Error('Read attempted delete');},
 };
 const data=await read({bucket:scenario==='missing-binding'?null:bucket,now:()=>at+3*86400000});
 assert.equal(writes,0);assert.equal(upstream,0);assert.equal(gets,scenario==='missing-binding'?0:scenario==='expired'?31:scenario==='indexed'?2:1);
 if(scenario==='expired'||scenario==='indexed'){
  assert.equal(data.generatedAt,fixture.generatedAt);
  assert.equal(data.lastFetchAt,fixture.lastFetchAt);
  assert.equal(data.nativeRuntime.lastAttemptAt,fixture.nativeRuntime.lastAttemptAt);
  assert.equal(data.nativeRuntime.runId,fixture.nativeRuntime.runId);
  assert.equal(data.nativeDaily.publicationId,'synthetic-publication');
  assert.equal(data.nativeDaily.publishedAt,fixture.nativeDaily.publishedAt);
  assert.equal(JSON.stringify({data:storedData,expiresAt:at+60000}),stored,'the source object is not modified');
  assert.equal(data.history.length,0);assert.equal(data.nativeRuntime.historyReadComplete,true);
  assert.equal(data.deliveryChain[0].url,'/api/dashboard');
 }else{
  assert.equal(data.generatedAt,'');assert.equal(data.lastFetchAt,'');
  assert.equal(data.nativeRuntime.lastAttemptAt,'');assert.equal(data.nativeRuntime.runId,null);
  assert.equal(data.nativeRuntime.lastAttemptOutcome,'not-attempted');assert.equal(data.nativeDaily,undefined);
  assert.ok(data.sourceHealth.every(row=>row.status==='unknown'&&row.finishedAt===''));
 }
});
