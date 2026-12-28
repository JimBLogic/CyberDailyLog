import {sitesHealth,type ReportBucket} from '@/lib/sites-data';
export async function GET() {
 try {
 const {env}=await import('cloudflare:workers');
 const bucket=(env as unknown as {BUCKET?:ReportBucket}).BUCKET;
 if(!bucket)throw Error('Storage unavailable');
 const data=await sitesHealth(bucket);
 return Response.json(data,{status:data.status==='UNAVAILABLE'?503:200,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
 }catch{return Response.json({service:'cyberdailylog',status:'UNAVAILABLE',persistence:{status:'unavailable'}},{status:503,headers:{'Cache-Control':'no-store'}});}
}
