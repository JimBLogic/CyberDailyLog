import { readPersistedDashboard, type ReportBucket } from "@/lib/sites-data";
import { nativeReliability } from "@/lib/native-reliability";

/** Explicit, bounded verification of stored archive metadata. Never collects or writes. */
export async function GET() {
 const headers={"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
 try {
  const {env}=await import("cloudflare:workers");
  const bucket=(env as unknown as {BUCKET?:ReportBucket}).BUCKET;
  if(!bucket)throw Error("Storage unavailable");
  const now=Date.now();
  const data=await readPersistedDashboard({bucket,now:()=>now,verifyTiming:true,includeComparison:false});
  const result=nativeReliability(data,now);
  if(!result)throw Error("Archive unavailable");
  return Response.json({checkedAt:new Date(now).toISOString(),result},{headers});
 }catch{return Response.json({error:"Archive timing not verified"},{status:503,headers});}
}
