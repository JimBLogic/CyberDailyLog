import {readDailyArchive,type ReportBucket} from "@/lib/sites-data";
import {readLongitudinal} from "@/lib/native-longitudinal-store";
import {validCve} from "@/lib/native-longitudinal";

export async function GET(request:Request){
 const headers={"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
 const ids=new URL(request.url).searchParams.getAll("id");
 if(ids.length>1||ids.length===1&&!validCve(ids[0]))return Response.json({error:"Invalid CVE identifier"},{status:400,headers});
 try{
  const {env}=await import("cloudflare:workers");
  const bucket=(env as unknown as {BUCKET?:ReportBucket}).BUCKET;
  if(!bucket)throw Error("Storage unavailable");
  return Response.json(await readLongitudinal(bucket,readDailyArchive,ids[0]??null),{headers});
 }catch{return Response.json({error:"Longitudinal evidence unavailable"},{status:503,headers});}
}
