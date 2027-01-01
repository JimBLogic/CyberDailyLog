import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile,readdir} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {Miniflare} from 'miniflare';
import {madridDailyWindow} from '../lib/sites-daily.ts';
const root=resolve(import.meta.dirname,'../dist/server');
const modules=Object.fromEntries(await Promise.all((await readdir(root,{recursive:true})).filter(n=>n.endsWith('.js')).map(async n=>[n.split(sep).join('/'),{type:'esm',contents:await readFile(resolve(root,n),'utf8')}])));
for (const scenario of ['healthy','slow-recovery','unavailable']) test(`native compiled Worker, R2 persistence and zero GitHub calls: ${scenario}`,{timeout:60000},async()=>{
 const fail=scenario==='unavailable', recovery=scenario==='slow-recovery';
 const calls=[];const now=new Date().toISOString();let nvdRequests=0;
 const mf=new Miniflare({host:'127.0.0.1',port:0,cf:false,telemetry:{enabled:false},workers:[{config:{name:'native-sites-contract',env:{BUCKET:{type:'r2',name:'native-test'}},compatibilityDate:'2026-10-16',compatibilityFlags:['nodejs_compat'],manifest:{mainModule:'index.js',modulesRoot:root,modules}},dev:{outboundService:{type:'fetcher',handler:async request=>{
  const u=new URL(request.url);calls.push(u.hostname);assert.ok(['www.cisa.gov','services.nvd.nist.gov','api.first.org','isc.sans.edu','hn.algolia.com'].includes(u.hostname));
  if(fail)return new Response('Unavailable',{status:503});
  if(u.hostname==='isc.sans.edu')return new Response(`<rss><channel><item><title>Test security diary</title><pubDate>${new Date(now).toUTCString()}</pubDate><link>https://isc.sans.edu/diary/123</link><description>Trusted context</description></item></channel></rss>`);
  if(u.hostname==='hn.algolia.com')return Response.json({hits:[{objectID:'123',title:'Security analysis',points:12,num_comments:3,created_at:now,url:'https://isc.sans.edu/diary/123'}]});
  if(u.hostname==='services.nvd.nist.gov'){
   if(recovery && ++nvdRequests===1)return new Response('Try again',{status:503,headers:{'Retry-After':'1'}});
   if(recovery)await new Promise(resolve=>setTimeout(resolve,7_000));
   return Response.json({totalResults:1,startIndex:0,resultsPerPage:2000,vulnerabilities:[{cve:{id:'CVE-2026-12345',published:now,descriptions:[{lang:'en',value:'Runtime vulnerability fixture'}],metrics:{cvssMetricV31:[{cvssData:{baseScore:9.8,baseSeverity:'CRITICAL',version:'3.1'}}]}}}]});
  }
  if(u.hostname==='www.cisa.gov')return Response.json({count:1,vulnerabilities:[{cveID:'CVE-2026-12345',vulnerabilityName:'Native runtime fixture',dateAdded:now.slice(0,10)}]});
  return Response.json({status:'OK',total:1,data:[{cve:'CVE-2026-12345',epss:'0.8',percentile:'0.99'}]});
 }}}}]});
 try{
  const responses=await Promise.all([mf.dispatchFetch('https://native.invalid/api/intelligence'),mf.dispatchFetch('https://native.invalid/api/intelligence')]);
  const data=await responses[0].json();assert.equal(responses[0].status,200);assert.equal(data.dataMode,'sites-native');assert.equal(data.deliveryOrigin,'sites-native');assert.equal(data.nativeRuntime.storage,'persistent');
  assert.equal(data.publicationReliability,null);assert.equal(data.vulnerabilities.length,fail?0:1);assert.equal(data.nativeRuntime.lastAttemptOutcome,fail?'failed':'collected');assert.equal(data.generatedAt.length>0,!fail);
  const expectedCalls=recovery?6:5;
  assert.equal(calls.length,expectedCalls,`unexpected requests: ${calls.join(', ')}; ${data.sourceHealth.map(row=>`${row.source}: ${row.error}`).join(', ')}`);
  assert.equal(calls.filter(host=>host==='services.nvd.nist.gov').length,fail||recovery?2:1);
  const bucket=await mf.getR2Bucket('BUCKET');const stored=await (await bucket.get('cyberdailylog/native/state-v1.json')).json();assert.equal(stored.data.nativeRuntime.runId,data.nativeRuntime.runId);
  assert.equal(await bucket.get('cyberdailylog/native/refresh-lock-v1.json'),null);
  const html=await(await mf.dispatchFetch('https://native.invalid/?lang=es',{headers:{accept:'text/html'}})).text();
  if(fail)assert.match(html,/Todavía no hay una recopilación válida/);
  else {
   assert.doesNotMatch(html,/<dialog\b[^>]*class="service-notice-dialog"/,'recovered service must suppress both opening notices');
   assert.doesNotMatch(html,/Informe actualizado · Sites independiente/,'the old banner must not occupy the page');
   assert.ok(html.includes(data.generatedAt),'the report timestamp remains available');
  }
  assert.match(html,/hora de Madrid/);assert.match(html,/Objetivo diario: 05:00/);assert.doesNotMatch(html,/Conectado al repositorio/);
  const healthResponse=await mf.dispatchFetch('https://native.invalid/api/health');
  // A healthy observation before 05:00 Madrid is persisted but cannot close the day.
  // Fixed-clock unit tests cover both sides of 05:00; this real Worker uses wall time.
  const shouldClose=!fail&&data.nativeDaily.attempts[0].started_at>=data.nativeDaily.scheduledFor;
  const health=await healthResponse.json();assert.equal(health.daily.coreComplete,shouldClose);assert.equal(calls.length,expectedCalls,'health must not collect');
  const archive=await mf.dispatchFetch('https://native.invalid/api/daily?date='+data.nativeDaily.date);assert.equal(archive.status,shouldClose?200:404);
  if(shouldClose)assert.equal((await archive.json()).nativeDaily.publicationId,data.nativeDaily.publicationId);
  if(scenario==='healthy'){
   // Actual compiled Worker integration, synthetic upstream and real local R2.
   const before=(await bucket.list()).objects.map(x=>x.key).sort();
   const longitudinal=await mf.dispatchFetch('https://native.invalid/api/longitudinal?id=CVE-2026-12345');
   assert.equal(longitudinal.status,200);const long=await longitudinal.json();
   if(shouldClose){
    assert.equal(long.source,'checkpoint');assert.equal(long.sampleCloses,1);assert.equal(long.receivedCloses,1);
    assert.equal(long.entry.cvss.value.score,9.8);assert.equal(long.entry.epss.value,.8);
    assert.equal(data.nativeRuntime.longitudinalProjection,'received-v1');
    assert.equal(data.nativeRuntime.longitudinalProofVersion,2);
    const proof=data.nativeRuntime.longitudinalProof;
    assert.ok([0,1,2].includes(proof.slot));
    assert.equal(proof.batch.algorithm,'SHA-256');
    assert.ok(before.includes('cyberdailylog/native/longitudinal-v2/stage/'+data.nativeDaily.date+'/'+proof.slot+'.json'));
   }
   const invalid=await mf.dispatchFetch('https://native.invalid/api/longitudinal?id=invalid');assert.equal(invalid.status,400);
   const after=(await bucket.list()).objects.map(x=>x.key).sort();assert.deepEqual(before,after);
   assert.equal(calls.length,expectedCalls,'longitudinal read must not recollect');
   assert.equal(data.pipelineStatus,'operational');assert.equal(data.coverageState,'limited');
   const dashboard=await mf.dispatchFetch('https://native.invalid/api/dashboard');const displayed=await dashboard.json();
   assert.equal(dashboard.status,200);assert.equal(displayed.pipelineStatus,'operational');assert.equal(displayed.coverageState,'limited');
   const invalidDay=await mf.dispatchFetch('https://native.invalid/api/daily?date=2026-02-30');
   assert.equal(invalidDay.status,400);
   const missingDay=await mf.dispatchFetch('https://native.invalid/api/daily?date=2024-02-29');
   assert.equal(missingDay.status,404);
   assert.equal(calls.length,expectedCalls,'archive reads must not recollect');
   if(shouldClose){
    // Reproduce pre-promotion crash storage shape using only disposable local R2.
    // The full close fixture was genuine; remove only its bound stage and derived checkpoint.
    const p='cyberdailylog/native/longitudinal-v1/';
    const archiveKey='cyberdailylog/native/daily/'+data.nativeDaily.date+'.json';
    const published=await(await bucket.get(archiveKey)).text();
    const canonical=JSON.parse(published);
    assert.equal(canonical.nativeRuntime.longitudinalProjection,'received-v1');
    assert.equal(canonical.nativeRuntime.longitudinalProofVersion,2);
    const descriptor=canonical.nativeRuntime.longitudinalProof;
    assert.ok([0,1,2].includes(descriptor.slot));
    const stageKey='cyberdailylog/native/longitudinal-v2/stage/'+data.nativeDaily.date+'/'+descriptor.slot+'.json';
    assert.ok(await bucket.get(stageKey));
    const derived=(await bucket.list()).objects.map(x=>x.key).filter(k=>k===p+'checkpoint.json'||k.startsWith(p+'checkpoint/'));
    assert.ok(derived.includes(p+'checkpoint.json'));
    await bucket.delete(stageKey);
    for(const k of derived)await bucket.delete(k);
    const snapshot=async()=>Object.fromEntries(await Promise.all((await bucket.list()).objects.map(x=>x.key).sort().map(async k=>[k,await(await bucket.get(k)).text()])));
    const unchanged=await snapshot(), beforeCalls=calls.length;
    const brokenResponse=await mf.dispatchFetch('https://native.invalid/api/longitudinal?id=CVE-2026-12345');
    assert.equal(brokenResponse.status,200);const broken=await brokenResponse.json();
    assert.equal(broken.source,'archive-replay');assert.equal(broken.complete,false);
    assert.equal(broken.receivedCloses,0);assert.ok(broken.missingExpectedSidecars>=1);
    const core=await mf.dispatchFetch('https://native.invalid/api/health');assert.equal(core.status,200);assert.equal((await core.json()).daily.coreComplete,true);
    const retained=await mf.dispatchFetch('https://native.invalid/api/daily?date='+data.nativeDaily.date);assert.equal(retained.status,200);assert.equal((await retained.json()).nativeDaily.publicationId,data.nativeDaily.publicationId);
    assert.equal(await(await bucket.get(archiveKey)).text(),published);
    assert.deepEqual(await snapshot(),unchanged,'read APIs must not repair or mutate storage');
    assert.equal(calls.length,beforeCalls,'no collector requests during regression reads');
    // A genuine timing receipt cannot turn an impossible retained sample
    // count into a currently usable CTI close. Exercise actual read APIs and
    // bilingual SSR before restoring the original synthetic archive bytes.
    const corrupted={...canonical,distribution:canonical.distribution.map(row=>row.key==='CRITICAL'?{...row,count:500}:row)};
    await bucket.put(archiveKey,JSON.stringify(corrupted));
    const corruptBefore=await snapshot(),corruptCalls=calls.length;
    const badHealth=await(await mf.dispatchFetch('https://native.invalid/api/health')).json();
    assert.equal(badHealth.status,'DEGRADED');assert.equal(badHealth.daily.coreComplete,false);
    assert.equal(badHealth.daily.receiptValid,true);assert.equal(badHealth.daily.archiveIntegrity,'invalid');
    const badDay=await mf.dispatchFetch('https://native.invalid/api/daily?date='+data.nativeDaily.date);
    assert.equal(badDay.status,404);
    const badDashboard=await(await mf.dispatchFetch('https://native.invalid/api/dashboard')).json();
    assert.equal(badDashboard.nativeDaily.coreComplete,false);
    assert.equal(badDashboard.generatedAt,data.generatedAt);
    assert.equal(badDashboard.nativeRuntime.historyReadComplete,false);
    assert.ok(!badDashboard.history.some(row=>row.date===data.nativeDaily.date));
    for(const language of ['en','es']){
     const page=await(await mf.dispatchFetch('https://native.invalid/?lang='+language,{headers:{accept:'text/html'}})).text();
     assert.match(page,/data-brief-close="unverified"/);
     assert.match(page,/data-brief-timing="unknown"/);
     assert.doesNotMatch(page,/data-brief-close="verified"/);
    }
    assert.deepEqual(await snapshot(),corruptBefore,'read APIs cannot repair corrupt archive');
    assert.equal(calls.length,corruptCalls,'no provider requests while inspecting corruption');
    await bucket.put(archiveKey,published);
    const restored=await(await mf.dispatchFetch('https://native.invalid/api/health')).json();
    assert.equal(restored.daily.coreComplete,true);assert.equal(restored.daily.archiveIntegrity,'valid');
    assert.equal(await(await bucket.get(archiveKey)).text(),published);
   }
   // Seed two dated synthetic archives like the detected 04/12 and 09/12 discrepancies,
   // deliberately retaining the wrong nested history. Keep this regression relative to wall time.
   const current=displayed.nativeDaily.date;
   const days=[19,14,5,4].map(ago=>new Date(Date.parse(current+'T12:00:00Z')-ago*86400000).toISOString().slice(0,10));
   const previousRaw=await (await bucket.get('cyberdailylog/native/state-v1.json')).json();
   const fakeRows=days.map((date,index)=>({date,assessed:160,aboveThreshold:index===0?28:index===1?27:99,immediateAttention:25,critical:135,high:1,degraded:false}));
   const keys=[];
   for(const date of days.slice(0,2)) {
    const {scheduledFor,deadlineAt}=madridDailyWindow(Date.parse(date+'T12:00:00Z'));
    const generatedAt=new Date(Date.parse(scheduledFor)+10*60000).toISOString();
    const id='synthetic-'+date;
    // Exact 160-row source sample: 135 Critical, 1 High, 24 Unknown;
    // only 25 known-exploited rows exceed the review threshold. The nested
    // historical counts above intentionally remain wrong, not these counts.
    const vulnerabilities=Array.from({length:160},(_,i)=>({
     ...previousRaw.data.vulnerabilities[0],id:`CVE-2026-${200000+i}`,
     severity:i<135?'CRITICAL':i===135?'HIGH':'UNKNOWN',
     cvssScore:i<135?9.8:i===135?8.2:null,cvssVersion:i<136?'3.1':null,cvssVector:null,
     priorityScore:i<25?7.5:i<135?2.5:i===135?1.8:0.5,
     cisaKev:i<25,knownExploited:i<25,knownRansomwareUse:false,
     epssScore:null,epssPercentile:null,publishedAt:generatedAt,
    }));
    const evidence={...previousRaw.data,generatedAt,assessed:vulnerabilities.length,aboveThreshold:25,immediateAttentionCount:25,vulnerabilities,history:fakeRows,
      nativeRuntime:{...previousRaw.data.nativeRuntime,longitudinalProjection:undefined,longitudinalProofVersion:undefined,longitudinalProof:undefined},
      sourceHealth:previousRaw.data.sourceHealth.map(row=>row.source==='official_cisa_backup'?{...row,itemsReceived:25,itemsAccepted:25}:row.source==='official_nvd_backup'?{...row,itemsReceived:160,itemsAccepted:160}:row),
      distribution:previousRaw.data.distribution.map(row=>({...row,count:vulnerabilities.filter(v=>v.severity===row.key).length})),
      nativeDaily:{...previousRaw.data.nativeDaily,date,scheduledFor,deadlineAt,status:'complete',coreComplete:true,publishedAt:generatedAt,publicationId:id,
       attempts:[{run_id:id,trigger:'http',started_at:scheduledFor,finished_at:generatedAt,outcome:'published',recovered_from:null,publication_id:id}]}};
    const key='cyberdailylog/native/daily/'+date+'.json';await bucket.put(key,JSON.stringify(evidence));keys.push(key);
   }
   const legacy={...previousRaw,data:{...previousRaw.data,history:fakeRows,pipelineStatus:'degraded',nativeRuntime:{...previousRaw.data.nativeRuntime,historySource:undefined,historyWindowEnd:undefined,historyReadComplete:undefined}}};
   const rawText=JSON.stringify(legacy);await bucket.put('cyberdailylog/native/state-v1.json',rawText);
   const originals=await Promise.all(keys.map(async key=>await(await bucket.get(key)).text()));
   const fixed=await(await mf.dispatchFetch('https://native.invalid/api/dashboard')).json();
   for(const date of days.slice(0,2))assert.equal(fixed.history.find(point=>point.date===date)?.aboveThreshold,25);
   for(const date of days.slice(2))assert.equal(fixed.history.some(point=>point.date===date),false);
   assert.equal(fixed.pipelineStatus,'operational');assert.equal(fixed.coverageState,'limited');
   assert.equal(await(await bucket.get('cyberdailylog/native/state-v1.json')).text(),rawText);
   assert.deepEqual(await Promise.all(keys.map(async key=>await(await bucket.get(key)).text())),originals);
   const fixedPage=await(await mf.dispatchFetch('https://native.invalid/?lang=es',{headers:{accept:'text/html'}})).text();
   assert.match(fixedPage,/Cierres verificados de los últimos 30 días naturales/);
   assert.equal(calls.length,expectedCalls,'dashboard projection must never recollect');
  }
  if(!fail){assert.equal(data.analystBriefs.length,1);assert.equal(data.communitySignals.length,1);}
  const csv=await mf.dispatchFetch('https://native.invalid/api/export?format=csv');assert.equal(csv.status,200);if(!fail)assert.match(await csv.text(),/CVE-2026-12345/);
  assert.equal(calls.length,expectedCalls);
 }finally{await mf.dispose();}
});
