/** LOCAL ONLY: disposable in-memory synthetic data, never imports production state. */
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import { makeScoreRows } from './score-fixture-rows.mjs';

const checkout = resolve(process.argv[2] ?? resolve(import.meta.dirname, '../../dashboard'));
const require = createRequire(resolve(checkout,'package.json'));
const ts = require('typescript');
const {Miniflare} = require('miniflare');
const root = resolve(checkout,'dist/server'), client = resolve(checkout,'dist/client');
const previousServer = process.env.CDL_QA_PREVIOUS_SERVER ? resolve(process.env.CDL_QA_PREVIOUS_SERVER) : null;
if(previousServer===root)throw new Error('Previous Worker must be a distinct compiled server directory');
const daily={exports:{},Intl,Date};
vm.runInNewContext(ts.transpileModule(await readFile(resolve(checkout,'lib/sites-daily.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,daily);
const native={exports:{},Intl,Date,crypto:webcrypto,require:name=>name==='./sites-daily'?daily.exports:{}};
vm.runInNewContext(ts.transpileModule(await readFile(resolve(checkout,'lib/sites-data.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,native);
const current=daily.exports.madridDailyWindow(Date.now());
const target=current.due?current:daily.exports.madridDailyWindow(Date.parse(current.date+'T12:00:00Z')-86400000);
const previousWindow=daily.exports.madridDailyWindow(Date.parse(target.date+'T12:00:00Z')-86400000);
const syntheticRow={id:'CVE-2099-90001',title:'Isolated QA fixture',summary:'No real vulnerability',priorityScore:8,cvssScore:8,cvssVersion:'3.1',cvssVector:null,severity:'HIGH',epssScore:null,epssPercentile:null,cisaKev:true,knownExploited:false,knownRansomwareUse:false,sourceName:'QA fixture',sourceUrl:'https://example.invalid/',products:['Synthetic product'],references:[],reasons:['QA fixture'],actions:[]};
function edition(window, previous=false) {
 const when=window.scheduledFor, now=Date.parse(when);
 const data=native.exports.nativeDashboard({generatedAt:when,coverageStart:new Date(now-48*3600000).toISOString(),coverageEnd:when,
 vulnerabilities:(process.env.CDL_QA_SCORE_FIXTURE==='1'?makeScoreRows(syntheticRow):[syntheticRow]).map(row=>({...row,publishedAt:when,...(previous?{priorityScore:Math.max(0,row.priorityScore-1),epssScore:0.1}:{})})),
 sourceHealth:['official_cisa_backup','official_nvd_backup','official_epss_backup','rss_sans_isc','hacker_news'].map((source,i)=>({source,label:source,status:'healthy',required:i<2,durationMs:1,itemsReceived:0,itemsAccepted:0,itemsRejected:0,finishedAt:when,error:null}))},null,now,true);
 data.nativeDaily=daily.exports.dailyRecord(null,{run_id:previous?'synthetic-prior':'synthetic-run',trigger:'http',started_at:when,finished_at:when,outcome:'partial',recovered_from:null,publication_id:null},true,now);
 return data;
}
async function makeWorker(serverRoot,label){
 const modules=Object.fromEntries(await Promise.all((await readdir(serverRoot,{recursive:true})).filter(n=>n.endsWith('.js')).map(async n=>[n.split(sep).join('/'),{type:'esm',contents:await readFile(resolve(serverRoot,n),'utf8')}])));
 const state={blockedOutbound:0,htmlRequests:0};
 const mf=new Miniflare({host:'127.0.0.1',port:0,cf:false,enableDevRegistry:false,telemetry:{enabled:false},workers:[{config:{name:'cdl-ui-'+label,env:{BUCKET:{type:'r2',name:'local-fixture-'+label}},compatibilityDate:'2026-10-16',compatibilityFlags:['nodejs_compat'],manifest:{mainModule:'index.js',modulesRoot:serverRoot,modules}},dev:{outboundService:{type:'fetcher',handler:async ()=>{
  state.blockedOutbound++;
  console.error('FORBIDDEN: local Worker attempted outbound network');
  throw new Error('Offline UI fixture prohibits every upstream request');
 }}}}]});
 return {mf,bucket:await mf.getR2Bucket('BUCKET'),state};
}
const active=await makeWorker(root,'current');
const historical=previousServer?await makeWorker(previousServer,'previous'):null;
const workers=historical?[active,historical]:[active];
const data=edition(target), previous=edition(previousWindow,true);
// Opt-in local-only adverse storage states. The saved observation remains
// available even if its canonical archive is absent or unusable.
const fixtureScenario=process.env.CDL_QA_CLOSE_FIXTURE??'valid';
if(!['valid','wrong-deadline','missing-archive','invalid-counts'].includes(fixtureScenario))throw Error('Unknown close fixture');
const archive=structuredClone(data);
if(fixtureScenario==='wrong-deadline'){
 const bad=new Date(Date.parse(data.nativeDaily.deadlineAt)+3600000).toISOString();
 data.nativeDaily.deadlineAt=bad;archive.nativeDaily.deadlineAt=bad;
}
if(fixtureScenario==='invalid-counts')archive.distribution.find(row=>row.key==='HIGH').count=99;
const seeded=new Map([
 ['cyberdailylog/native/daily/'+target.date+'.json',JSON.stringify(archive)],
 ['cyberdailylog/native/daily/'+previousWindow.date+'.json',JSON.stringify(previous)],
 ['cyberdailylog/native/state-v1.json',JSON.stringify({data,expiresAt:Date.parse(target.scheduledFor)+900000})],
]);
if(fixtureScenario==='missing-archive')seeded.delete('cyberdailylog/native/daily/'+target.date+'.json');
for(const worker of workers)for(const [key,value] of seeded)await worker.bucket.put(key,value);
async function readback(worker){
 const final=await worker.bucket.list();assert.deepEqual(final.objects.map(x=>x.key).sort(),[...seeded.keys()].sort());
 for(const[key,value] of seeded)assert.equal(await (await worker.bucket.get(key)).text(),value);
 assert.equal(worker.state.blockedOutbound,0,'unexpected outbound attempts');
 return {storedObjects:seeded.size,bytesUnchanged:true,blockedOutbound:worker.state.blockedOutbound};
}
const contentTypes={'.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.woff2':'font/woff2','.woff':'font/woff','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.ico':'image/x-icon','.txt':'text/plain; charset=utf-8'};
const origin='http://127.0.0.1:4173';
const server=createServer(async(request,response)=>{
 try{
 if(!['GET','HEAD'].includes(request.method)){response.writeHead(405).end();return;}
 const url=new URL(request.url,origin);
 // The proxy allows only explicitly named read-only UI/API endpoints and built static assets.
 if(url.origin!==origin || (url.pathname.startsWith('/api/')&&!['/api/dashboard','/api/health','/api/reliability','/api/longitudinal','/api/export'].includes(url.pathname))){
   response.writeHead(403).end('Offline fixture: blocked endpoint');return;
 }
 if(url.pathname==='/__fixture-check'){
   const report={synthetic:true,...await readback(active),...(process.env.CDL_QA_CLOSE_FIXTURE!==undefined?{fixtureScenario,targetDate:target.date,due:current.due}:{})};
   if(historical)report.previousWorker={...await readback(historical),htmlRequests:historical.state.htmlRequests};
   response.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(report));
   return;
 }
 const local=resolve(client,'.'+url.pathname);
 if(local.startsWith(client+sep)&&!url.pathname.split('/').some(part=>part.startsWith('.'))&&contentTypes[extname(local)]){
  try{if((await stat(local)).isFile()){
   const bytes=await readFile(local);
   response.writeHead(200,{'Content-Type':contentTypes[extname(local)],'Content-Length':bytes.length});
   response.end(request.method==='HEAD'?undefined:bytes);return;
  }}catch(error){if(error.code!=='ENOENT')throw error;}
 }
 // Never forward unknown app routes.
 // The compiled app's own RSC representation is read-only too. In newer
 // Chromium a same-origin history transition can request this exact route.
 // Do not turn a harness-level 404 into a client retry loop.
 const readOnlyRsc=['/.rsc','/privacidad.rsc','/privacy.rsc'].includes(url.pathname) && url.searchParams.has('_rsc');
 if(!readOnlyRsc&&!['/','/privacidad','/privacy','/api/dashboard','/api/health','/api/reliability','/api/longitudinal','/api/export'].includes(url.pathname)){
   response.writeHead(404).end('Offline fixture: unknown path');return;
 }
 const headers=new Headers();
 for(const [name,value] of Object.entries(request.headers))if(value!==undefined&&!['host','connection','accept-encoding'].includes(name))headers.set(name,Array.isArray(value)?value.join(', '):value);
 // An explicit harness-only switch selects the previous Worker for an HTML
 // document GET at root. RSC/other requests and every API use current only.
 const previousDocument=historical && request.method==='GET' && url.pathname==='/' &&
  url.searchParams.getAll('qa_previous').length===1 && url.searchParams.get('qa_previous')==='1' &&
  headers.get('accept')?.includes('text/html') && !headers.has('rsc') && !url.searchParams.has('_rsc');
 const chosen=previousDocument?historical:active;
 if(previousDocument)chosen.state.htmlRequests++;
 const result=await chosen.mf.dispatchFetch(url.href,{method:request.method,headers});
 for(const [name,value] of result.headers)if(!['content-length','transfer-encoding','connection','content-encoding'].includes(name))response.setHeader(name,value);
 response.setHeader('X-CDL-QA-SSR',previousDocument?'previous':'current');
 if(previousDocument)response.setHeader('Cache-Control','no-store');
 response.writeHead(result.status); response.end(request.method==='HEAD'?undefined:Buffer.from(await result.arrayBuffer()));
 }catch(error){console.error(error.message);response.writeHead(500).end('Fixture server error');}
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(4173,'127.0.0.1',resolve)});
console.log('READY: '+origin+' (disposable synthetic fixture; no collection)');
let stopping=false;
async function stop() {
 if(stopping)return;stopping=true;
 await new Promise(resolve=>server.close(resolve));
 try{
 for(const worker of workers)await readback(worker);
 console.log('PASS: all synthetic bucket objects unchanged');
 }catch(error){console.error(error.message);process.exitCode=1;}
 finally{await Promise.all(workers.map(worker=>worker.mf.dispose()));}
}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
