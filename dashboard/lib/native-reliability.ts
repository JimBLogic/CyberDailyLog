import type { DashboardData, HistoryPoint } from "./types";
import { madridDailyWindow, validArchiveDate } from "./sites-daily";

export const RELIABILITY_TARGET=28;
const dayMs=86_400_000;
type DayStatus="on-time"|"late"|"untimed"|"not-verified";
type Day={date:string;status:DayStatus};

function timing(point:HistoryPoint):DayStatus {
 const c=point.closure;
 if(!c||!c.publicationId||c.policy!=="sites-daily-v3")return "untimed";
 const window=madridDailyWindow(Date.parse(point.date+"T12:00:00Z"));
 const scheduled=Date.parse(c.scheduledFor),deadline=Date.parse(c.deadlineAt),published=Date.parse(c.publishedAt);
 if(scheduled!==Date.parse(window.scheduledFor)||deadline!==Date.parse(window.deadlineAt)||
    !Number.isFinite(published)||published<scheduled)return "untimed";
 return published<=deadline?"on-time":"late";
}

/** Count only the native archive index; we never derive punctuality from report generation. */
export function nativeReliability(data:DashboardData, now?:number|null) {
 let end=data.nativeRuntime?.historyWindowEnd;
 if(data.dataMode!=="sites-native"||!end||!validArchiveDate(end))return null;
 const trusted=data.nativeRuntime?.historyReadComplete===true&&
  (data.nativeRuntime.historySource==="canonical-archives-v1"||data.nativeRuntime.historySource==="canonical-archives-v2");
 const points=new Map<string,HistoryPoint>();
 const duplicates=new Set<string>();
 for(const point of data.history??[]){
   if(!point||!validArchiveDate(point.date))continue;
   if(points.has(point.date))duplicates.add(point.date);
   points.set(point.date,point);
 }
 // A day whose deadline has not arrived cannot break a previously evidenced
 // streak merely because its archive has yet to be published.
 if(typeof now==="number"&&Number.isFinite(now)){
   const current=madridDailyWindow(now);
   const p=points.get(end);
   if(current.date===end&&now<Date.parse(current.deadlineAt)&&(!p||duplicates.has(end)||timing(p)!=="on-time")){
     end=new Date(Date.parse(end+"T12:00:00Z")-dayMs).toISOString().slice(0,10);
   }
 }
 const limit=Date.parse(end+"T12:00:00Z");
 const days:Day[]=Array.from({length:RELIABILITY_TARGET},(_,i)=>{
   const date=new Date(limit-(RELIABILITY_TARGET-1-i)*dayMs).toISOString().slice(0,10);
   const p=points.get(date);
   // Partial indexes can still have exact timing from separately verified archive rows.
   return {date,status:!p||duplicates.has(date)||(!trusted&&!p.closure)?"not-verified":timing(p)};
 });
 const counts=Object.fromEntries((["on-time","late","untimed","not-verified"] as const).map(s=>[s,days.filter(d=>d.status===s).length])) as Record<DayStatus,number>;
 let streak=0;
 for(let i=days.length-1;i>=0&&days[i].status==="on-time";i--)streak++;
 return {end,days,counts,streak,complete:trusted&&duplicates.size===0,closed:counts["on-time"]+counts.late+counts.untimed};
}

/** Transport health and candidate enrichment coverage have different denominators. */
export function nativeSample(data:DashboardData) {
 const nvd=data.sourceHealth.find(s=>s.source==="official_nvd_backup");
 const cisa=data.sourceHealth.find(s=>s.source==="official_cisa_backup");
 const assessed=data.vulnerabilities.length;
 const scored=data.vulnerabilities.filter(v=>typeof v.epssScore==="number"&&Number.isFinite(v.epssScore)&&v.epssScore>=0&&v.epssScore<=1).length;
 return {assessed,scored,unscored:assessed-scored,
   nvd:nvd?.status==="healthy"&&Number.isSafeInteger(nvd.itemsReceived)&&nvd.itemsReceived>=0?nvd.itemsReceived:null,
   cisa:cisa?.status==="healthy"&&Number.isSafeInteger(cisa.itemsReceived)&&cisa.itemsReceived>=0?cisa.itemsReceived:null};
}

/** Fail closed if a public timing response disagrees with its own calendar.
 * The UI never turns arbitrary counts into verified punctuality. */
export function validatedReliability(input:unknown,expectedEnd:string) {
 if(!input||typeof input!=="object"||!validArchiveDate(expectedEnd))return null;
 const value=input as Partial<NonNullable<ReturnType<typeof nativeReliability>>>;
 if(value.end!==expectedEnd||typeof value.complete!=="boolean"||
    !Array.isArray(value.days)||value.days.length!==RELIABILITY_TARGET||!value.counts)return null;
 const states:DayStatus[]=["on-time","late","untimed","not-verified"];
 const end=Date.parse(expectedEnd+"T12:00:00Z");
 const counts:Record<DayStatus,number>={"on-time":0,late:0,untimed:0,"not-verified":0};
 const days:Day[]=[];
 for(let i=0;i<RELIABILITY_TARGET;i++){
  const row=value.days[i],date=new Date(end-(RELIABILITY_TARGET-1-i)*dayMs).toISOString().slice(0,10);
  if(!row||row.date!==date||!states.includes(row.status))return null;
  days.push({date,status:row.status});counts[row.status]++;
 }
 if(!states.every(s=>value.counts![s]===counts[s]))return null;
 let streak=0;for(let i=days.length-1;i>=0&&days[i].status==="on-time";i--)streak++;
 const closed=counts["on-time"]+counts.late+counts.untimed;
 if(value.streak!==streak||value.closed!==closed)return null;
 return {end:expectedEnd,days,counts,streak,closed,complete:value.complete};
}
