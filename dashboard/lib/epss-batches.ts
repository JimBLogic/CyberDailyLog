/** FIRST accepts at most 2,000 characters in cve; leave margin and bound each page. */
export function epssBatches(ids:string[]) {
 const batches:string[][]=[];let batch:string[]=[];let length=0;
 for(const id of [...new Set(ids)].slice(0,160)) {
  if(!/^CVE-\d{4}-\d{4,}$/.test(id)||id.length>64)continue;
  const extra=id.length+(batch.length?1:0);
  if(batch.length>=100||length+extra>1800){batches.push(batch);batch=[];length=0;}
  length+=id.length+(batch.length?1:0);batch.push(id);
 }
 if(batch.length)batches.push(batch);return batches;
}
export function validEpssBatch(value:unknown,ids:string[]) {
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const payload=value as Record<string,unknown>;
 if(payload.status!=='OK'||!Array.isArray(payload.data)||!Number.isSafeInteger(payload.total)||payload.total!==payload.data.length)return false;
 const seen=new Set<string>();
 return payload.data.every(raw=>{
   if(!raw||typeof raw!=='object')return false;
   const row=raw as Record<string,unknown>;
   if(typeof row.cve!=='string')return false;
   const id=row.cve.toUpperCase();
   if(!ids.includes(id)||seen.has(id))return false;seen.add(id);
   return ['epss','percentile'].every(key=>{
    const value=row[key];
    // FIRST documents decimal probabilities. Validate the string before
    // coercion so alternate radices, precision overflow and underflow
    // cannot manufacture a valid probability (especially a false zero).
    if(typeof value==='number')return Number.isFinite(value)&&value>=0&&value<=1;
    return typeof value==='string'&&value.length<=128&&value.trim()===value&&/^(?:0(?:\.[0-9]+)?|1(?:\.0+)?)$/.test(value);
   });
 });
}
