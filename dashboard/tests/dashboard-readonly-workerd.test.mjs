import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile,readdir} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import ts from 'typescript';
import {Miniflare} from 'miniflare';

const root=resolve(import.meta.dirname,'../dist/server');
const modules=Object.fromEntries(await Promise.all((await readdir(root,{recursive:true})).filter(n=>n.endsWith('.js')).map(async n=>[n.split(sep).join('/'),{type:'esm',contents:await readFile(resolve(root,n),'utf8')}])));
const daily={exports:{},Intl,Date};
vm.runInNewContext(ts.transpileModule(await readFile(new URL('../lib/sites-daily.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,daily);
const native={exports:{},Intl,Date,crypto:webcrypto,require:name=>name==='./sites-daily'?daily.exports:{}};
vm.runInNewContext(ts.transpileModule(await readFile(new URL('../lib/sites-data.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,native);
const at=Date.parse('2026-01-02T04:01:00Z');
const fixture=native.exports.nativeDashboard({generatedAt:new Date(at).toISOString(),coverageStart:'2026-01-01T04:01:00Z',coverageEnd:new Date(at).toISOString(),vulnerabilities:[],
 sourceHealth:['official_cisa_backup','official_nvd_backup'].map(source=>({source,label:source,status:'healthy',required:true,durationMs:1,itemsReceived:0,itemsAccepted:0,itemsRejected:0,finishedAt:new Date(at).toISOString(),error:null}))},null,at,true);

const syntheticId='CVE-2099-90001';
const syntheticRow={id:syntheticId,title:'Isolated QA fixture',summary:'No real vulnerability',priorityScore:8,cvssScore:8,cvssVersion:'3.1',cvssVector:null,severity:'HIGH',epssScore:null,epssPercentile:null,cisaKev:true,knownExploited:false,knownRansomwareUse:false,sourceName:'QA fixture',sourceUrl:'https://example.invalid/',publishedAt:fixture.generatedAt,products:['Synthetic product'],references:[],reasons:['QA fixture'],actions:[]};

for(const scenario of ['cold','expired','expired-populated'])test(`public dashboard reads never collect and preserve R2 objects: ${scenario}`,{timeout:60000},async()=>{
 const calls=[];
 const mf=new Miniflare({host:'127.0.0.1',port:0,cf:false,telemetry:{enabled:false},workers:[{config:{name:'dashboard-readonly-contract',env:{BUCKET:{type:'r2',name:'readonly-test'}},compatibilityDate:'2026-10-16',compatibilityFlags:['nodejs_compat'],manifest:{mainModule:'index.js',modulesRoot:root,modules}},dev:{outboundService:{type:'fetcher',handler:async request=>{calls.push(request.url);return new Response('Synthetic upstream unavailable',{status:503});}}}}]});
 try{
  const bucket=await mf.getR2Bucket('BUCKET');
  const hasSaved=scenario!=='cold', populated=scenario==='expired-populated';
  const dataToSave=populated?{...fixture,vulnerabilities:[syntheticRow],assessed:1,aboveThreshold:1,immediateAttentionCount:1}:fixture;
  const saved=JSON.stringify({data:dataToSave,expiresAt:at+15*60000});
  if(hasSaved)await bucket.put('cyberdailylog/native/state-v1.json',saved);
  const before=await bucket.list();
  const htmlResponse=await mf.dispatchFetch('https://readonly.invalid/',{headers:{accept:'text/html'}});
  assert.equal(htmlResponse.status,200);
  const html=await htmlResponse.text();
  assert.deepEqual(calls,[],'opening the dashboard must not contact any upstream, even before hydration');
  assert.match(html,/CyberDailyLog/);
  assert.doesNotMatch(html,/Archivo confirmado|Archive confirmed/,'SSR must not claim a fabricated close');
  // The freshness banner waits for hydration's clock; browser QA checks its visible wording.
  if(hasSaved)assert.ok(html.includes(fixture.generatedAt),'the expired edition keeps its real date');
  if(populated)assert.match(html,new RegExp(syntheticId),'the retained item is discoverable in SSR');
  for(const path of ['/api/dashboard','/api/export?format=json','/api/export?format=csv']){
   const response=await mf.dispatchFetch('https://readonly.invalid'+path);assert.equal(response.status,200,path);
   if(!path.endsWith('csv')){
    const data=await response.json();
    assert.equal(data.generatedAt,hasSaved?fixture.generatedAt:'');
    assert.equal(data.nativeRuntime.lastAttemptAt,hasSaved?fixture.nativeRuntime.lastAttemptAt:'');
    assert.equal(data.nativeRuntime.runId,hasSaved?fixture.nativeRuntime.runId:null);
    assert.equal(data.nativeDaily,undefined,'a read must never fabricate a daily close');
    if(populated)assert.equal(data.vulnerabilities[0]?.id,syntheticId);
   }else if(populated)assert.match(await response.text(),new RegExp(syntheticId));
  }
  assert.deepEqual(calls,[],'presentation must not contact any upstream');
  const after=await bucket.list();assert.deepEqual(after.objects.map(x=>x.key),before.objects.map(x=>x.key));
  if(hasSaved)assert.equal(await(await bucket.get('cyberdailylog/native/state-v1.json')).text(),saved,'stored edition bytes remain untouched');
 }finally{await mf.dispose();}
});

test('verified native archive renders a single calendar and accurate evidence without upstream or R2 writes',{timeout:60000},async()=>{
 const calls=[];
 const mf=new Miniflare({host:'127.0.0.1',port:0,cf:false,telemetry:{enabled:false},workers:[{config:{name:'dashboard-archive-evidence',env:{BUCKET:{type:'r2',name:'archive-test'}},compatibilityDate:'2026-10-16',compatibilityFlags:['nodejs_compat'],manifest:{mainModule:'index.js',modulesRoot:root,modules}},dev:{outboundService:{type:'fetcher',handler:async request=>{calls.push(request.url);return new Response('Synthetic upstream unavailable',{status:503});}}}}]});
 try{
  const bucket=await mf.getR2Bucket('BUCKET');
  const current=daily.exports.madridDailyWindow(Date.now());
  const target=current.due?current:daily.exports.madridDailyWindow(Date.parse(current.date+'T12:00:00Z')-86400000);
  const ts=target.scheduledFor,now=Date.parse(ts);
  const data=native.exports.nativeDashboard({generatedAt:ts,coverageStart:new Date(now-48*3600000).toISOString(),coverageEnd:ts,
   vulnerabilities:[{...syntheticRow,publishedAt:ts,epssScore:null}],
   sourceHealth:[...fixture.sourceHealth,...["official_epss_backup","rss_sans_isc","hacker_news"].map(source=>({source,label:source,status:"healthy",required:false,durationMs:1,itemsReceived:0,itemsAccepted:0,itemsRejected:0,finishedAt:ts,error:null}))].map(row=>({...row,finishedAt:ts}))},null,now,true);
  data.nativeDaily=daily.exports.dailyRecord(null,{run_id:'synthetic-run',trigger:'http',started_at:ts,finished_at:ts,outcome:'partial',recovered_from:null,publication_id:null},true,now);
  const key='cyberdailylog/native/daily/'+target.date+'.json',state='cyberdailylog/native/state-v1.json';
  await bucket.put(key,JSON.stringify(data));
  const previousWindow=daily.exports.madridDailyWindow(Date.parse(target.date+'T12:00:00Z')-86400000);
  const oldAt=previousWindow.scheduledFor,oldDate=Date.parse(oldAt);
  const previous=native.exports.nativeDashboard({generatedAt:oldAt,coverageStart:new Date(oldDate-48*3600000).toISOString(),coverageEnd:oldAt,
   vulnerabilities:[{...syntheticRow,publishedAt:oldAt,priorityScore:7,epssScore:0.1}],
   sourceHealth:fixture.sourceHealth.map(row=>({...row,finishedAt:oldAt}))},null,oldDate,true);
  previous.nativeDaily=daily.exports.dailyRecord(null,{run_id:'synthetic-prior',trigger:'http',started_at:oldAt,finished_at:oldAt,outcome:'partial',recovered_from:null,publication_id:null},true,oldDate);
  const previousKey='cyberdailylog/native/daily/'+previousWindow.date+'.json';
  await bucket.put(previousKey,JSON.stringify(previous));
  const previousBefore=await(await bucket.get(previousKey)).text();
  await bucket.put(state,JSON.stringify({data,expiresAt:now+900000}));
  const archiveBefore=await(await bucket.get(key)).text(),stateBefore=await(await bucket.get(state)).text();
  const response=await mf.dispatchFetch('https://readonly.invalid/?lang=es',{headers:{accept:'text/html'}});
  assert.equal(response.status,200);const html=await response.text();
  assert.match(html,/Archivo confirmado/);
  assert.match(html,/3<!-- -->\/<!-- -->3|3\/3/);
  assert.match(html,/Fuera del alcance/);
  assert.match(html,/05:00/);
  assert.match(html,/06:00/);
  assert.equal((html.match(/id="native-evidence"/g)||[]).length,1);
  assert.match(html,/data-reliability-streak="2"/);
  assert.match(html,/Repriorizadas \/ evidencia modificada/);
  assert.match(html,/Entrar no significa que la CVE sea nueva/);
  assert.equal((html.match(/data-close-status=/g)||[]).length,28);
  assert.match(html,/data-close-status="on-time"/);
  assert.match(html,/sin puntuación EPSS/);
  const responseTiming=await mf.dispatchFetch("https://readonly.invalid/api/reliability");
  assert.equal(responseTiming.status,200);
  const liveTiming=await responseTiming.json();
  assert.equal(liveTiming.result.streak,2);
  assert.equal(liveTiming.result.counts["on-time"],2);
  assert.equal(liveTiming.result.days.length,28);
  assert.deepEqual(calls,[]);
  assert.equal(await(await bucket.get(key)).text(),archiveBefore);
  assert.equal(await(await bucket.get(state)).text(),stateBefore);
  assert.equal(await(await bucket.get(previousKey)).text(),previousBefore);
 }finally{await mf.dispose();}
});
