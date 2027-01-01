export type NativeAttempt = {run_id:string;trigger:'http';started_at:string;finished_at:string;outcome:'published'|'partial'|'failed'|'observed';recovered_from:string|null;publication_id:string|null};
export type NativeDaily = {policy:'sites-daily-v2'|'sites-daily-v3';date:string;scheduledFor:string;deadlineAt:string;status:'waiting'|'partial'|'complete';coreComplete:boolean;publishedAt:string|null;publicationId:string|null;attempts:NativeAttempt[];recoverySeconds:number|null};
export function validArchiveDate(value: string) {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'2000-01-01')return false;
 const date=new Date(value+'T12:00:00Z');
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
const calendar=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
export function madridDailyWindow(now=Date.now()) {
 const parts=Object.fromEntries(calendar.formatToParts(new Date(now)).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
 const date=`${parts.year}-${parts.month}-${parts.day}`;
 const targetWall=Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day),5);
 const offsetParts=Object.fromEntries(calendar.formatToParts(new Date(targetWall)).filter(x=>x.type!=='literal').map(x=>[x.type,Number(x.value)]));
 const offset=Date.UTC(offsetParts.year,offsetParts.month-1,offsetParts.day,offsetParts.hour,offsetParts.minute,offsetParts.second)-targetWall;
 const target=targetWall-offset;
 return {date,scheduledFor:new Date(target).toISOString(),deadlineAt:new Date(target+3600000).toISOString(),due:now>=target};
}
/** V3 has a fixed Madrid civil-day target and deadline. A late same-day
 * publication is valid evidence, but an archive cannot claim another day. */
export function validV3CloseTiming(date:string, scheduledFor:string, deadlineAt:string, publishedAt:string) {
 if(typeof date!=='string'||!validArchiveDate(date)||
    [scheduledFor,deadlineAt,publishedAt].some(value=>typeof value!=='string'))return false;
 const times=[scheduledFor,deadlineAt,publishedAt].map(value=>Date.parse(value));
 if(!times.every(Number.isFinite))return false;
 const [scheduled,deadline,published]=times;
 const window=madridDailyWindow(Date.parse(date+'T12:00:00Z'));
 return scheduled===Date.parse(window.scheduledFor)&&deadline===Date.parse(window.deadlineAt)&&
   published>=scheduled&&madridDailyWindow(published).date===date;
}
export function expiresAtDailyBoundary(now:number,ttl:number) {
 const window=madridDailyWindow(now);
 return !window.due ? Math.min(now+ttl,Date.parse(window.scheduledFor)) : now+ttl;
}
export function coreSourcesComplete(health:Array<{source:string;status:string}>) {
 return ['official_cisa_backup','official_nvd_backup'].every(source=>{
   const rows=health.filter(x=>x.source===source);return rows.length===1&&rows[0].status==='healthy';
 });
}
export function dailyRecord(previous:NativeDaily|null, attempt:NativeAttempt, coreComplete:boolean, now:number):NativeDaily {
 const window=madridDailyWindow(now);
 const prior=previous?.date===window.date && previous.policy==='sites-daily-v3'?previous:null;
 const previousAttempt=prior?.attempts.at(-1);
 const recoverable=window.due&&previousAttempt&&['failed','partial'].includes(previousAttempt.outcome)&&previousAttempt.finished_at<=attempt.started_at;
 attempt.recovered_from=recoverable?previousAttempt.run_id:null;
 const publishedAlready=!!prior?.coreComplete && !!prior.publicationId;
 const closing=window.due&&attempt.started_at>=window.scheduledFor&&coreComplete&&!publishedAlready;
 attempt.outcome=closing?'published':coreComplete?'observed':attempt.outcome;
 const publicationId=publishedAlready?prior.publicationId:closing?`sites-${window.date}-${attempt.run_id}`:null;
 attempt.publication_id=closing?publicationId:null;
 let recoverySeconds=prior?.recoverySeconds??null;
 if(closing&&recoverable) {
   const attempts=prior!.attempts;let first=attempts.length-1;
   while(first>0&&attempts[first].recovered_from===attempts[first-1].run_id)first--;
   recoverySeconds=(Date.parse(attempt.finished_at)-Date.parse(attempts[first].finished_at))/1000;
 }
 return {policy:'sites-daily-v3',date:window.date,scheduledFor:window.scheduledFor,deadlineAt:window.deadlineAt,
   status:!window.due?'waiting':publishedAlready||closing?'complete':'partial',coreComplete:publishedAlready||closing,
   publishedAt:publishedAlready?prior.publishedAt:closing?attempt.finished_at:null,publicationId,
   attempts:[...(prior?.attempts??[]),attempt].slice(-100),recoverySeconds};
}
