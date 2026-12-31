import type { DashboardData, NativeSampleComparison, NativeSampleSignals, Vulnerability } from "@/lib/types";

type Language = "es" | "en";
export type Queue = "all" | "attention" | "critical";
export function kevAvailable(data:DashboardData) {
  const sources=data.sourceHealth.filter(s=>s.source==="official_cisa_backup");
  return data.dataMode!=="sites-native" || (sources.length===1 && sources[0].status==="healthy");
}

export function sameEdition(data: DashboardData) {
  const daily=data.nativeDaily;
  return !!daily?.publicationId && !!data.nativeRuntime?.runId && data.nativeSampleComparison?.currentDate===daily.date &&
    daily.attempts.some(a=>a.outcome==="published" && a.run_id===data.nativeRuntime?.runId && a.publication_id===daily.publicationId);
}

export const share = (count:number,total:number) => total>0 ? (count/total)*100 : 0;


export function inQueue(v: Vulnerability, queue: Queue, checked: boolean) {
  const attention = v.cisaKev || v.knownExploited || v.knownRansomwareUse;
  if (queue === "attention") return attention;
  if (queue === "critical") return checked && !attention && typeof v.cvssScore === "number" && Number.isFinite(v.cvssScore) && v.cvssScore >= 9 && v.cvssScore <= 10 && Math.abs(v.cvssScore * 10 - Math.round(v.cvssScore * 10)) <= 1e-8;
  return true;
}

export function percent(value: number | null, language: Language = "en") {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) return "—";
  const formatter = new Intl.NumberFormat(language === "es" ? "es-ES" : "en-US", {style:"percent", maximumSignificantDigits: 7});
  if (value > 0 && value < 0.00001) return "<" + formatter.format(0.00001);
  const rounded = Number(value.toPrecision(7));
  // Do not round a value across a model tier or imply certainty for a probability below one.
  for (const bound of [.01, .1, .5, 1]) {
    if (value < bound && rounded >= bound) return "<" + formatter.format(bound);
  }
  return formatter.format(value);
}

export function TriageQueues({data, language, open}: {
  data: DashboardData; language: Language; open: (q: Queue) => void;
}) {
  const es = language === "es", checked = kevAvailable(data);
  const items = data.vulnerabilities;
  const count = (q: Queue) => items.filter(v => inQueue(v, q, checked)).length;
  const attentionCount = count("attention");
  if (!items.length) return <p role="status">{!data.generatedAt
    ? (es ? "Muestra no disponible" : "Sample unavailable")
    : (es ? "La última muestra no contiene CVE." : "No CVEs in the latest sample.")}</p>;
  return <section className="triage-queues" aria-label={es ? "Colas de revisión" : "Review queues"}>
    <button onClick={() => open("attention")} disabled={!checked && !attentionCount}>
      <strong>{checked || attentionCount ? attentionCount : "—"}</strong>
      <span>{checked ? (es ? "Explotación conocida" : "Known exploitation") : attentionCount ? (es ? "Señales de explotación en la muestra" : "Exploitation signals in sample") : (es ? "KEV sin verificar" : "KEV unverified")}
        <small>{checked ? (es ? "En esta muestra · consultar CISA KEV" : "In this sample · review CISA KEV") : attentionCount ? (es ? "KEV sin verificar · ver muestra" : "KEV unverified · view sample") : (es ? "No se puede determinar la cola" : "Queue cannot be determined")}</small></span>
    </button>
    <button onClick={() => open("critical")} disabled={!checked}>
      <strong>{checked ? count("critical") : "—"}</strong>
      <span>{es ? "CVSS ≥9 fuera de KEV" : "CVSS ≥9 outside KEV"}
        <small>{checked ? (es ? "CVSS ≥ 9 · Revisar exposición" : "CVSS ≥ 9 · Check exposure") : (es ? "Falta verificar el catálogo" : "Catalog unverified")}</small></span>
    </button>
    <button onClick={() => open("all")}><strong>{items.length}</strong>
      <span>{es ? "Muestra completa" : "Full sample"}
        <small>{items.filter(v => typeof v.epssScore === "number" && Number.isFinite(v.epssScore) && v.epssScore >= 0 && v.epssScore <= 1).length} {es ? "con EPSS · Máximo 160 CVE" : "with EPSS · Up to 160 CVEs"}</small></span>
    </button>
  </section>;
}

type Change = NonNullable<NativeSampleComparison["changes"]>[number];
export function differences({before,after}:Change, language:Language) {
  const es = language === "es";
  const labels: Record<keyof NativeSampleSignals,string> = {
    priorityScore: es ? "Prioridad CDL" : "CDL priority", cvssScore:"CVSS", epssScore:"EPSS",
    cisaKev:"CISA KEV", knownExploited:es ? "Explotación" : "Exploitation", knownRansomwareUse:"Ransomware"
  };
  return (Object.keys(labels) as Array<keyof NativeSampleSignals>).flatMap(key => {
    if (before[key] === after[key]) return [];
    if (key === "knownExploited" && before.cisaKev === before.knownExploited && after.cisaKev === after.knownExploited) return [];
    const format = (v:number | boolean | null) => {
      if (v === null) return es ? "sin dato" : "unknown";
      if (typeof v === "boolean") return v ? (es ? "sí" : "yes") : (es ? "sin indicio" : "no signal");
      return key === "epssScore" ? percent(v, language) : new Intl.NumberFormat(es ? "es-ES" : "en-GB", {minimumFractionDigits:1, maximumFractionDigits:1}).format(v);
    };
    return [labels[key] + " · " + format(before[key]) + " → " + format(after[key])];
  });
}

export function ChangeLog({comparison,language,only,onOpen}:{
  comparison?:NativeSampleComparison; language:Language; only?:string; onOpen?:(id:string)=>void;
}) {
  if (!comparison?.changes) return null;
  const {changes,previousDate,currentDate}=comparison;
  const rows=changes.filter(c=>!only || c.id===only).sort((a,b)=>
    Number(b.before.priorityScore!==b.after.priorityScore)-Number(a.before.priorityScore!==a.after.priorityScore));
  if (!rows.length) return null;
  const gap = Math.round((Date.parse(currentDate)-Date.parse(previousDate))/86400000)-1;
  const es=language==="es";
  return <details className="sample-deltas" open={only ? true : undefined}>
    <summary>{only ? (es ? "Cambios entre cierres" : "Changes between closes") :
      (es ? "Cambios por CVE" : "Changes by CVE") + " · " + rows.length + (es ? " con cambios · " : " changed · ") +
      comparison.changedPriority + (es ? " de prioridad" : " reprioritized")}</summary>
    <p>{es ? "Muestras archivadas" : "Archived samples"} · <a href={"/api/daily?date="+previousDate}>{previousDate}</a> → <a href={"/api/daily?date="+currentDate}>{currentDate}</a></p>
    {gap>0 && <p>{es ? "Días intermedios sin comparar" : "Intervening days not compared"} · {gap}</p>}
    <p>{es ? "Solo se comparan CVE presentes en ambos cierres. Un EPSS recién disponible no demuestra que haya aumentado la probabilidad." : "Only CVEs in both closes are compared. A newly available EPSS does not establish a rise in probability."}</p>
    <p>{es ? "Esta comparación no incluye la versión CVSS: un cambio de valor no acredita una revisión de severidad comparable." : "This comparison does not include the CVSS version: a value change does not establish a comparable severity revision."}</p>
    <ul>{rows.map(row=><li key={row.id}>
      {onOpen ? <button onClick={()=>onOpen(row.id)}>{row.id}</button> : <strong>{row.id}</strong>}
      <div>{differences(row,language).map(s=><span key={s}>{s}</span>)}</div>
    </li>)}</ul>
  </details>;
}
