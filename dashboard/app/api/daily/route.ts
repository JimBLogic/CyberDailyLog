import {validArchiveDate} from '@/lib/sites-daily';
import {readDailyArchive,type ReportBucket} from '@/lib/sites-data';
export async function GET(request:Request) {
 const date=new URL(request.url).searchParams.get('date')??'';
 if(!validArchiveDate(date))return Response.json({error:'Invalid date'},{status:400});
 try {
 const {env}=await import('cloudflare:workers');
 const bucket=(env as unknown as {BUCKET?:ReportBucket}).BUCKET;
 if(!bucket)throw Error('Storage unavailable');
 const data=await readDailyArchive(bucket,date);
 return Response.json(data??{error:'No verified daily close'},{status:data?200:404,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
 }catch{return Response.json({error:'Archive unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
