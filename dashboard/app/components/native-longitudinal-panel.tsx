"use client";
import {useEffect,useRef,useState} from "react";
import type {Entry,EventKind} from "@/lib/native-longitudinal";
type Report={
 schema:1; source:"checkpoint"|"archive-replay"; complete:boolean;
 firstDate:string|null;lastDate:string|null;observedCount:number;sampleCloses:number;receivedCloses:number;
 changes:number;sampleExits:number;sampleReturns:number;legacyCount:number;invalidSidecars:number;missingInReplay:number;
 id:string|null;historical:{date:string;basis:string}|null;entry:Entry|null;
};
const labels:Record<EventKind,[string,string]>={
 "sample-entered":["Primera entrada en la muestra","First sample entry"],
 "sample-left":["Salida de la muestra (no resolución)","Left sample (not remediation)"],
 "sample-returned":["Reentrada en la muestra","Returned to sample"],
 "cvss-changed":["Cambio de CVSS comparable","Comparable CVSS change"],
 "cvss-method-changed":["Cambio de versión CVSS (no comparable)","CVSS version changed (not comparable)"],
 "epss-changed":["Variación de EPSS","EPSS change"],
 "kev-observed":["KEV observado","KEV observed"],
 "kev-added":["Incorporación KEV observada","KEV addition observed"],
 "kev-not-listed":["Ya no consta en el catálogo observado","No longer listed in observed catalog"],
 "ransomware-changed":["Cambio del indicador ransomware","Ransomware indicator changed"],
 "withdrawal-changed":["Cambio de estado explícito NVD","Explicit NVD status change"],
 "nvd-modified":["Fecha de modificación NVD revisada","NVD modification date updated"],
};
function valid(value:unknown,id:string|null):value is Report{
 if(!value||typeof value!=="object")return false;
 const r=value as Report;
 return r.schema===1&&r.id===id&&typeof r.complete==="boolean"&&["checkpoint","archive-replay"].includes(r.source)&&
  [r.observedCount,r.sampleCloses,r.receivedCloses,r.changes,r.sampleExits,r.sampleReturns,r.legacyCount,r.invalidSidecars,r.missingInReplay].every(n=>Number.isSafeInteger(n)&&n>=0)&&
  (r.entry===null||!!r.entry&&Array.isArray(r.entry.events));
}
export function NativeLongitudinalPanel({language,id=null}:{language:"es"|"en";id?:string|null}){
 const es=language==="es",lang=es?0:1;
 const [report,setReport]=useState<Report|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const controller=useRef<AbortController|null>(null);
 useEffect(()=>()=>controller.current?.abort(),[]);
 async function load(){
  controller.current?.abort();const abort=new AbortController();controller.current=abort;
  setBusy(true);setError(false);setReport(null);
  try{
   const response=await fetch("/api/longitudinal"+(id?"?id="+encodeURIComponent(id):""),{signal:abort.signal,cache:"no-store"});
   if(!response.ok)throw Error("Unavailable");
   const result:unknown=await response.json();if(!valid(result,id))throw Error("Invalid evidence");
   if(!abort.signal.aborted)setReport(result);
  }catch{if(!abort.signal.aborted)setError(true);}
  finally{if(!abort.signal.aborted)setBusy(false);}
 }
 function display(v:number|string|boolean|undefined){return v===undefined?"":typeof v==="boolean"?(v?(es?"sí":"yes"):(es?"no":"no")):typeof v==="number"?new Intl.NumberFormat(es?"es-ES":"en").format(v):v;}
 return <section className="paper-panel native-longitudinal" aria-label={es?"Seguimiento longitudinal":"Longitudinal tracking"}>
  <h3>{es?"Historial de observaciones":"Observation history"}</h3>
  <p>{es?"Evidencia archivada, no un registro de resoluciones. Las observaciones del motor Python histórico permanecen separadas.":"Archived evidence, not a remediation log. Historical Python observations remain separate."}</p>
  <button type="button" className="button secondary compact" onClick={load} disabled={busy}>{busy?(es?"Verificando archivos…":"Verifying archives…"):report?(es?"Volver a consultar":"Check again"):(es?"Consultar historial":"Inspect history")}</button>
  <div aria-live="polite" aria-busy={busy}>
  {error&&<p role="status">{es?"No se pudo verificar el historial. No se muestran valores inferidos.":"History could not be verified. No inferred values are shown."}</p>}
  {report&&<>
   <p>{report.firstDate??"—"} → {report.lastDate??"—"} · {report.source==="checkpoint"?(es?"Estado persistente contrastado":"Verified persisted state"):(es?"Replay de archivos recientes":"Recent archive replay")}</p>
   <p>{es?"Cierres observados":"Observed closes"}: {report.sampleCloses} · {es?"Con registros recibidos completos":"With full received records"}: {report.receivedCloses} · {es?"Solo muestra":"Sample only"}: {report.sampleCloses-report.receivedCloses}</p>
   <p>{es?"Días sin archivo verificado durante el replay":"Days without a verified archive during replay"}: {report.missingInReplay}</p>
   {(!report.complete||report.invalidSidecars>0)&&<p role="status">{es?"Evidencia incompleta; los datos no verificados no se interpretan.":"Incomplete evidence; unverified data is not interpreted."}</p>}
   {id?<>
    {report.historical?<p>{es?"Motor anterior, primera fecha registrada":"Previous engine, first recorded date"}: <strong>{report.historical.date}</strong> · {report.historical.basis==="collector-observation"?(es?"observación directa":"direct observation"):(es?"informe conservado":"retained report")}</p>:<p>{es?"Sin fecha en el índice histórico conservado.":"No date in the retained historical index."}</p>}
    {report.entry?<><p>{es?"Primera / última observación nativa":"First / last native observation"}: <strong>{report.entry.first} / {report.entry.last}</strong> · {report.entry.observations} {es?"cierres":"closes"}</p>
      <p>{es?"Último CVSS conocido":"Last known CVSS"}: {report.entry.cvss?.value.score??"—"} {report.entry.cvss?.date?(" · "+report.entry.cvss.date):""}. {es?"No sustituye la cifra actual si falta el dato.":"Does not replace a currently missing score."}</p>
      <p>{es?"Eventos recientes (máx. 8)":"Recent events (max. 8)"} · {report.entry.changes} {es?"en total":"total"}</p>
      <ul>{report.entry.events.slice().reverse().map((e,i)=><li key={i}><strong>{e.date}</strong> · {labels[e.kind]?.[lang]??(es?"Observación":"Observation")}{e.before!==undefined||e.after!==undefined?(" · "+display(e.before)+" → "+display(e.after)):""}</li>)}</ul>
     </>:<p>{es?"No hay observaciones nativas verificadas de este CVE.":"No verified native observations for this CVE."}</p>}
   </>:<>
     <p><strong>{report.observedCount.toLocaleString(es?"es-ES":"en")}</strong> {es?"CVE distintos observados":"distinct observed CVEs"} · {report.sampleExits} {es?"salidas":"exits"} · {report.sampleReturns} {es?"reentradas":"returns"}</p>
     <p>{report.legacyCount.toLocaleString(es?"es-ES":"en")} {es?"fechas históricas separadas":"separate historical dates"}</p>
   </>}
  </>}
  </div>
 </section>;
}
