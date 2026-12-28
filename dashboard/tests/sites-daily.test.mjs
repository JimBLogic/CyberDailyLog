import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
const context={exports:{},Intl,Date};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../lib/sites-daily.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,context);
const {madridDailyWindow:window,expiresAtDailyBoundary:expiry,dailyRecord:record,coreSourcesComplete:complete,validArchiveDate}=context.exports;
const at=x=>Date.parse(x);
const row=(id,start,finish,outcome='partial')=>({run_id:id,trigger:'http',started_at:start,finished_at:finish,outcome,recovered_from:null,publication_id:null});
test('05:00 respects both DST transitions and invalidates a pre-05:00 cache',()=>{
 for(const [before,noon] of [['2026-03-29T02:59:59Z','2026-03-29T03:00:00Z'],['2026-10-25T03:59:59Z','2026-10-25T04:00:00Z']]){
  assert.equal(window(at(before)).due,false);assert.equal(window(at(noon)).due,true);assert.equal(window(at(noon)).scheduledFor,new Date(noon).toISOString());
  assert.equal(expiry(at(before),900000),at(noon));
  assert.equal(window(at(noon)).deadlineAt,new Date(at(noon)+3600000).toISOString());
 }
});
test('only two unique, complete native core sources close a day',()=>{
 const health=['official_cisa_backup','official_nvd_backup'].map(source=>({source,status:'healthy'}));
 assert.equal(complete(health),true);assert.equal(complete(health.slice(0,1)),false);assert.equal(complete([...health,health[0]]),false);
 assert.equal(complete([{...health[0],status:'degraded'},health[1]]),false);
});
test('pre-05:00 collection cannot close today; partial attempts link to evidenced recovery',()=>{
 let d=record(null,row('morning','2026-11-06T03:50:00Z','2026-11-06T03:51:00Z'),true,at('2026-11-06T03:51:00Z'));
 assert.equal(d.status,'waiting');assert.equal(d.publicationId,null);
 d=record(null,row('failed','2026-11-06T04:00:00Z','2026-11-06T04:01:00Z','failed'),false,at('2026-11-06T04:01:00Z'));
 d=record(d,row('recovered','2026-11-06T04:02:00Z','2026-11-06T04:03:00Z'),true,at('2026-11-06T04:03:00Z'));
 assert.equal(d.coreComplete,true);assert.equal(d.attempts[1].outcome,'published');assert.equal(d.attempts[1].recovered_from,'failed');assert.equal(d.recoverySeconds,120);
 const original=d.publicationId;
 d=record(d,row('observation','2026-11-06T04:20:00Z','2026-11-06T04:21:00Z'),true,at('2026-11-06T04:21:00Z'));
 assert.equal(d.publicationId,original);assert.equal(d.publishedAt,'2026-11-06T04:03:00Z');assert.equal(d.attempts.at(-1).publication_id,null);
});
test('a new day does not reuse a prior publication or manufacture a recovery chain',()=>{
 const yesterday=record(null,row('first','2026-11-05T04:00:00Z','2026-11-05T04:01:00Z'),true,at('2026-11-05T04:01:00Z'));
 const today=record(yesterday,row('next','2026-11-06T04:00:00Z','2026-11-06T04:01:00Z'),true,at('2026-11-06T04:01:00Z'));
 assert.notEqual(today.publicationId,yesterday.publicationId);assert.equal(today.attempts.length,1);assert.equal(today.recoverySeconds,null);
});

test('a collection started before 05:00 cannot close the day merely by finishing after 05:00',()=>{
 const d=record(null,row('spanning','2026-11-06T03:59:59Z','2026-11-06T04:00:30Z'),true,at('2026-11-06T04:00:30Z'));
 assert.equal(d.coreComplete,false);assert.equal(d.publicationId,null);
});

test('the morning policy does not inherit a close from the previous noon policy',()=>{
 const previous={...record(null,row('old','2026-11-06T11:00:00Z','2026-11-06T11:01:00Z'),true,at('2026-11-06T11:01:00Z')),policy:'sites-daily-v2'};
 const current=record(previous,row('new','2026-11-06T11:20:00Z','2026-11-06T11:21:00Z'),true,at('2026-11-06T11:21:00Z'));
 assert.equal(current.policy,'sites-daily-v3');assert.notEqual(current.publicationId,previous.publicationId);
 assert.equal(current.scheduledFor,'2026-11-06T04:00:00.000Z');assert.equal(current.deadlineAt,'2026-11-06T05:00:00.000Z');
});

test('archive keys require an exact real calendar date from 2000 onward',()=>{
 for(const value of ['2000-02-29','2024-02-29','2026-12-07'])assert.equal(validArchiveDate(value),true,value);
 for(const value of ['1999-12-31','2026-02-29','2026-04-31','2026-13-01','2026-01-00','2026-2-01','2026-12-07T12:00:00Z',''])assert.equal(validArchiveDate(value),false,value);
});
