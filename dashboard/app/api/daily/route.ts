import {validArchiveDate,madridDailyWindow} from '@/lib/sites-daily';
import {readDailyArchive,type ReportBucket} from '@/lib/sites-data';
export async function GET(request:Request) {
 const date=new URL(request.url).searchParams.get('date')??'';
 if(!validArchiveDate(date))return Response.json({error:'Invalid date'},{status:400});
 try {
 const {env}=await import('cloudflare:workers');
 const bucket=(env as unknown as {BUCKET?:ReportBucket}).BUCKET;
 if(!bucket)throw Error('Storage unavailable');
 const now=Date.now();
 // A stored archive may be calendar-valid but still in the future of this
 // read. It must not be accessible as a verified public report yet.
 const archived=date<=madridDailyWindow(now).date?await readDailyArchive(bucket,date):null;
 const data=archived&&Date.parse(archived.nativeDaily!.publishedAt!)<=now+60_000?archived:null;
 return Response.json(data??{error:'No verified daily close'},{status:data?200:404,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
 }catch{return Response.json({error:'Archive unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
