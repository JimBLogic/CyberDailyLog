"use client";

import {useState} from "react";
import type { DashboardData } from "../../lib/types";
import { nativeReliability, nativeSample, RELIABILITY_TARGET, validatedReliability } from "../../lib/native-reliability";

export function NativeEvidencePanel({data,language,now}:{data:DashboardData;language:"es"|"en";now?:number|null}) {
 const es=language==="es",base=nativeReliability(data,now),sample=nativeSample(data),change=data.nativeSampleComparison;
 const key=[base?.end,data.nativeDaily?.publicationId,data.generatedAt].join("|");
 type Result=NonNullable<ReturnType<typeof nativeReliability>>;
 const [checked,setChecked]=useState<{key:string;result:Result}|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(false);
 const r=checked?.key===key?checked.result:base;
 const verify=async()=>{
  if(!base||busy)return;
  setBusy(true);setError(false);
  try{
   const response=await fetch("/api/reliability",{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(30000)});
   if(!response.ok)throw Error("Archive unavailable");
   const payload:unknown=await response.json();
   const result=validatedReliability(payload&&typeof payload==="object"&&"result" in payload?payload.result:null,base.end);
   if(!result)throw Error("Invalid archive verification");
   setChecked({key,result});
  }catch{setError(true);}
  finally{setBusy(false);}
 };
 const fmt=(n:number|null)=>n===null?"—":n.toLocaleString(es?"es-ES":"en-GB");
 const labels={
  "on-time":es?"En plazo":"On time","late":es?"Fuera de plazo":"Late",
  "untimed":es?"Cierre sin hora verificada":"Close without verified timing",
  "not-verified":es?"Sin cierre verificado":"No verified close",
 };
 const markers={"on-time":"✓","late":"!","untimed":"·","not-verified":"—"};
 return <div id="native-evidence" className="native-evidence">
  <section className="native-sample" aria-label={es?"Alcance de la muestra":"Sample scope"}>
   <h3>{es?"De las fuentes a la muestra de triaje":"From sources to the triage sample"}</h3>
   <div className="native-evidence-grid">
    <article><span>{es?"NVD recibidos · 48 h":"NVD received · 48h"}</span><strong>{fmt(sample.nvd)}</strong></article>
    <article><span>{es?"CISA KEV recibidos · catálogo":"CISA KEV received · catalog"}</span><strong>{fmt(sample.cisa)}</strong></article>
    <article><span>{es?"Candidatos en el informe":"Candidates in report"}</span><strong>{fmt(sample.assessed)}</strong><small>{es?"Máximo 160; selección por prioridad":"Maximum 160; priority selection"}</small></article>
    <article><span>{es?"Candidatos con EPSS":"Candidates with EPSS"}</span><strong>{fmt(sample.scored)} / {fmt(sample.assessed)}</strong><small>{fmt(sample.unscored)} {es?"sin puntuación EPSS":"without an EPSS score"}</small></article>
   </div>
   <p>{es?"NVD y KEV pueden solaparse; no se suman como CVE únicas. EPSS sin dato no equivale a riesgo cero. La muestra no es un inventario exhaustivo de vulnerabilidades.":"NVD and KEV can overlap; do not sum them as unique CVEs. Missing EPSS does not mean zero risk. The sample is not an exhaustive vulnerability inventory."}</p>
  </section>
  <section className="native-comparison" aria-label={es?"Cambios en la muestra archivada":"Archived sample changes"}>
   <h3>{es?"Qué ha cambiado en la muestra":"What changed in the sample"}</h3>
   {change?<><p>{es?"Comparación de cierres verificados":"Comparison of verified closes"}: <a href={`/api/daily?date=${change.previousDate}`}>{change.previousDate}</a> → <a href={`/api/daily?date=${change.currentDate}`}>{change.currentDate}</a>.</p>
    <div className="native-evidence-grid">
     <article><span>{es?"Entran en la selección":"Entered selection"}</span><strong>{fmt(change.entered)}</strong></article>
     <article><span>{es?"Salen de la selección":"Left selection"}</span><strong>{fmt(change.left)}</strong></article>
     <article><span>{es?"Se mantienen":"Retained"}</span><strong>{fmt(change.retained)}</strong></article>
     <article><span>{es?"Repriorizadas / evidencia modificada":"Reprioritized / evidence changed"}</span><strong>{fmt(change.changedPriority)} / {fmt(change.changedEvidence)}</strong><small>{es?"Dentro de las que se mantienen; pueden solaparse":"Among retained entries; may overlap"}</small></article>
    </div>
    <p>{es?"Entrar no significa que la CVE sea nueva; salir no significa que esté resuelta. Esta comparación de dos muestras de hasta 160 CVE no sustituye al CTI completo.":"Entering does not mean a CVE is new; leaving does not mean it is fixed. This comparison of two samples of up to 160 CVEs is not full CTI."}</p></>:
    <p>{es?"Sin dos archivos válidos para comparar la selección de hoy. No se presupone que no haya cambios.":"No two valid archives to compare today's selection. Missing evidence does not imply no changes."}</p>}
  </section>
  {r?<section className="native-reliability" aria-label={es?"Fiabilidad de los últimos 28 días":"Last 28 days reliability"}>
   <h3>{es?"Fiabilidad · objetivo de 28 días":"Reliability · 28-day target"}</h3>
   <div className="native-evidence-grid">
    <article><span>{es?"Cierres consecutivos en plazo verificados":"Verified consecutive on-time closes"}</span><strong data-reliability-streak={r.streak}>{r.streak} / {RELIABILITY_TARGET}</strong></article>
    <article><span>{es?"Archivos confirmados en la ventana":"Confirmed archives in window"}</span><strong>{r.closed} / {RELIABILITY_TARGET}</strong></article>
    <article><span>{es?"En plazo / fuera de plazo":"On time / late"}</span><strong>{r.counts["on-time"]} / {r.counts.late}</strong></article>
    <article><span>{es?"Sin hora / sin cierre verificado":"Untimed / no verified close"}</span><strong>{r.counts.untimed} / {r.counts["not-verified"]}</strong></article>
   </div>
   <p>{es?"Solo cuenta una publicación archivada y verificada por día, dentro del objetivo 05:00–06:00 Madrid. No equivale al SLO histórico de GitHub ni confirma por sí solo el disparador automático.":"Only one verified archived publication per day counts toward the 05:00–06:00 Madrid target. This is separate from historical GitHub SLO and does not by itself prove the automatic trigger."}</p>
   {r.counts.untimed>0?<div className="native-timing-notice"><p>{es?"En la siguiente actualización programada se incorporarán las horas que falten de archivos antiguos. Los cierres de otra política tampoco cuentan para este objetivo. La racha es un mínimo verificado.":"Missing timestamps from older archives will be added on the next scheduled update. Closes under another policy do not count toward this target. The streak is a verified minimum."}</p><button className="button compact" type="button" onClick={()=>void verify()} disabled={busy}>{busy?(es?"Verificando archivos…":"Verifying archives…"):(es?"Verificar ahora las horas guardadas":"Verify stored timestamps now")}</button><p>{es?"Solo lee los archivos existentes; no recopila fuentes ni guarda ediciones.":"Reads existing archives only; no source collection or new editions."}</p></div>:null}
   {error?<p role="status">{es?"No se completó la verificación. Se mantienen los datos anteriores.":"Verification did not complete. Previous evidence is retained."}</p>:null}
   {checked?.key===key&&!busy&&!error?<p role="status">{es?"Horas verificadas directamente en los archivos disponibles.":"Timestamps verified directly from available archives."}</p>:null}
   {!r.complete?<p>{es?"La lectura del archivo está incompleta. Los días sin evidencia no se clasifican como fallidos.":"Archive readback is incomplete. Days without evidence are not classified as failed."}</p>:null}
   <ol className="native-calendar" aria-label={es?"Calendario de cierres":"Close calendar"}>
    {r.days.map(d=><li key={d.date} data-close-status={d.status}>
     {d.status==="not-verified"?<span aria-label={d.date+" · "+labels[d.status]} title={d.date+" · "+labels[d.status]}><b>{d.date.slice(8)}</b><small aria-hidden="true">{markers[d.status]}</small></span>:
      <a href={`/api/daily?date=${d.date}`} aria-label={d.date+" · "+labels[d.status]} title={d.date+" · "+labels[d.status]}><b>{d.date.slice(8)}</b><small aria-hidden="true">{markers[d.status]}</small></a>}
    </li>)}
   </ol>
   <p className="native-calendar-legend">{Object.entries(labels).map(([key,label])=><span key={key}>{markers[key as keyof typeof markers]} {label}</span>)}</p>
   <small>{r.days[0].date} – {r.end}{r.end!==data.nativeRuntime?.historyWindowEnd?(es?" · Día actual aún dentro del plazo.":" · Current day still within its deadline."):""}</small>
  </section>:null}
 </div>;
}
