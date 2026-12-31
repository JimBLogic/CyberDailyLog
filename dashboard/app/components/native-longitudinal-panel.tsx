"use client";
import {useEffect,useRef,useState} from "react";
import type {Entry,EventKind} from "@/lib/native-longitudinal";
import {percent} from "./native-triage";
type Report={
 schema:1; source:"checkpoint"|"archive-replay"; complete:boolean;
 firstDate:string|null;lastDate:string|null;observedCount:number;sampleCloses:number;receivedCloses:number;
 changes:number;sampleExits:number;sampleReturns:number;legacyCount:number;invalidSidecars:number;missingInReplay:number;
 // Optional only for a v75 server during rolling client compatibility.
 missingExpectedSidecars?:number;continuityGaps?:number;pendingCloses?:number;reconciliationRequired?:boolean;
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
export function validLongitudinalReport(value:unknown,id:string|null):value is Report{
 if(!value||typeof value!=="object")return false;
 const r=value as Report;
 return r.schema===1&&r.id===id&&typeof r.complete==="boolean"&&["checkpoint","archive-replay"].includes(r.source)&&
  [r.observedCount,r.sampleCloses,r.receivedCloses,r.changes,r.sampleExits,r.sampleReturns,r.legacyCount,r.invalidSidecars,r.missingInReplay].every(n=>Number.isSafeInteger(n)&&n>=0)&&
  r.receivedCloses<=r.sampleCloses&&
  [r.missingExpectedSidecars,r.continuityGaps,r.pendingCloses].every(n=>n===undefined||Number.isSafeInteger(n)&&n>=0)&&
  (r.reconciliationRequired===undefined||typeof r.reconciliationRequired==="boolean")&&
  (r.entry===null||!!r.entry&&Array.isArray(r.entry.events));
}
export function NativeLongitudinalPanel({language,id=null}:{language:"es"|"en";id?:string|null}){
 const es=language==="es";
 const [report,setReport]=useState<Report|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const controller=useRef<AbortController|null>(null);
 useEffect(()=>()=>controller.current?.abort(),[]);
 async function load(){
  // Keep the focused control available to assistive technology while loading.
  // The ref is synchronous, preventing repeat activations before React commits.
  if(controller.current)return;
  const abort=new AbortController();controller.current=abort;
  setBusy(true);setError(false);setReport(null);
  try{
   const response=await fetch("/api/longitudinal"+(id?"?id="+encodeURIComponent(id):""),{signal:abort.signal,cache:"no-store"});
   if(!response.ok)throw Error("Unavailable");
   const result:unknown=await response.json();if(!validLongitudinalReport(result,id))throw Error("Invalid evidence");
   if(!abort.signal.aborted)setReport(result);
  }catch{if(!abort.signal.aborted)setError(true);}
  finally{if(controller.current===abort){controller.current=null;if(!abort.signal.aborted)setBusy(false);}}
 }
 return <section className="paper-panel native-longitudinal" aria-label={es?"Seguimiento longitudinal":"Longitudinal tracking"}>
  <h3>{es?"Historial de observaciones":"Observation history"}</h3>
  <p>{es?"Evidencia archivada, no un registro de resoluciones. Las observaciones del motor Python histórico permanecen separadas.":"Archived evidence, not a remediation log. Historical Python observations remain separate."}</p>
  <button type="button" className="button secondary compact" onClick={load} aria-disabled={busy}>{busy?(es?"Verificando archivos…":"Verifying archives…"):report?(es?"Volver a consultar":"Check again"):(es?"Consultar historial":"Inspect history")}</button>
  <div aria-live="polite" aria-busy={busy}>
  {error&&<p role="status">{es?"No se pudo verificar el historial. No se muestran valores inferidos.":"History could not be verified. No inferred values are shown."}</p>}
  {report&&<NativeLongitudinalEvidence report={report} language={language} id={id}/>}
  </div>
 </section>;
}

// Separate render-only evidence for deterministic fixtures and the loaded panel.
export function NativeLongitudinalEvidence({language,report,id}:{language:"es"|"en";report:Report;id:string|null}){
 const es=language==="es",lang=es?0:1;
 const hasContinuity=report.missingExpectedSidecars!==undefined&&report.continuityGaps!==undefined&&report.pendingCloses!==undefined&&report.reconciliationRequired!==undefined;
 const incomplete=!report.complete||report.invalidSidecars>0||(!hasContinuity&&report.missingInReplay>0)||
  (report.missingExpectedSidecars??0)>0||(report.continuityGaps??0)>0||(report.pendingCloses??0)>0||!!report.reconciliationRequired;
 function display(v:number|string|boolean|undefined,kind:EventKind){
  if(v===undefined)return "";
  if(kind==="epss-changed")return percent(typeof v==="number"?v:null,language);
  return typeof v==="boolean"?(v?(es?"sí":"yes"):"no"):typeof v==="number"?new Intl.NumberFormat(es?"es-ES":"en").format(v):v;
 }
 return <>
   <p>{report.firstDate??"—"} → {report.lastDate??"—"} · {report.source==="checkpoint"?(es?"Punto de control verificado":"Verified checkpoint"):(es?"Reconstrucción de archivos recientes":"Recent archive replay")}</p>
   <p>{es?"Cierres observados":"Observed closes"}: {report.sampleCloses} · {es?"Con registros recibidos completos":"With full received records"}: {report.receivedCloses} · {es?"Solo muestra":"Sample only"}: {report.sampleCloses-report.receivedCloses}</p>
   <p>{es?"Días sin archivo verificado durante la reconstrucción":"Days without a verified archive during replay"}: {report.missingInReplay}</p>
   {hasContinuity&&<p>{es?"Huecos dentro del historial observado":"Gaps within the observed history"}: {report.continuityGaps} · {es?"Cierres verificados pendientes de incorporar":"Verified closes awaiting incorporation"}: {report.pendingCloses}</p>}
   {report.missingExpectedSidecars!==undefined&&<p>{es?"Archivos de observaciones esperados pero ausentes":"Expected observation files missing"}: {report.missingExpectedSidecars} · {es?"Archivos de observaciones no válidos":"Invalid observation files"}: {report.invalidSidecars}</p>}
   {!hasContinuity&&<p>{es?"La versión del servidor no informa del estado de continuidad por separado.":"This server version does not report continuity status separately."}</p>}
   {incomplete&&<p role="status">{es?"Evidencia histórica incompleta; los datos no verificados no se interpretan.":"Incomplete historical evidence; unverified data is not interpreted."}</p>}
   {report.reconciliationRequired&&<p role="status">{es?"Se requiere reconciliar el historial. Conservar datos verificados no acredita continuidad completa.":"Historical reconciliation is required. Retained verified data does not establish complete continuity."}</p>}
   {!!report.pendingCloses&&<p role="status">{es?"Hay cierres posteriores verificados, pero aún no incorporados al historial. Se conserva el estado hasta":"Later verified closes are not yet incorporated into the history. Retained state through"} {report.lastDate??"—"}.</p>}
   {id?<>
    {report.historical?<p>{es?"Motor anterior, primera fecha registrada":"Previous engine, first recorded date"}: <strong>{report.historical.date}</strong> · {report.historical.basis==="collector-observation"?(es?"observación directa":"direct observation"):(es?"informe conservado":"retained report")}</p>:<p>{es?"Sin fecha en el índice histórico conservado.":"No date in the retained historical index."}</p>}
    {report.entry?<><p>{es?"Primera / última observación nativa":"First / last native observation"}: <strong>{report.entry.first} / {report.entry.last}</strong> · {report.entry.observations} {es?"cierres":"closes"}</p>
      <p>{es?"Último CVSS conocido":"Last known CVSS"}: {report.entry.cvss?.value.score??"—"} {report.entry.cvss?.date?(" · "+report.entry.cvss.date):""}. {es?"No sustituye la cifra actual si falta el dato.":"Does not replace a currently missing score."}</p>
      <p>{es?"Eventos recientes (máx. 8)":"Recent events (max. 8)"} · {report.entry.changes} {es?"en total":"total"}</p>
      <ul>{report.entry.events.slice().reverse().map((e,i)=><li key={i}><strong>{e.date}</strong> · {labels[e.kind]?.[lang]??(es?"Observación":"Observation")}{e.before!==undefined||e.after!==undefined?(" · "+display(e.before,e.kind)+" → "+display(e.after,e.kind)):""}</li>)}</ul>
     </>:<p>{es?"No hay observaciones nativas verificadas de este CVE.":"No verified native observations for this CVE."}</p>}
   </>:<>
     <p><strong>{report.observedCount.toLocaleString(es?"es-ES":"en")}</strong> {es?"CVE distintos observados":"distinct observed CVEs"} · {report.sampleExits} {es?"salidas":"exits"} · {report.sampleReturns} {es?"reentradas":"returns"}</p>
     <p>{report.legacyCount.toLocaleString(es?"es-ES":"en")} {es?"fechas históricas separadas":"separate historical dates"}</p>
   </>}
 </>;
}
