import type { DashboardData } from "@/lib/types";

export function NativeMethodology({data, language}: {data: DashboardData; language: "es" | "en"}) {
  const es = language === "es";
  const phases = es ? [
    ["Recopilar", "NVD: publicaciones de las últimas 48 horas. CISA KEV: catálogo de explotación conocida; hasta 24 entradas recientes adicionales que no estén en NVD."],
    ["Normalizar", "Unificar por CVE, conservar sus referencias oficiales y enriquecer hasta 160 candidatos con EPSS. Los datos ausentes se mantienen como desconocidos."],
    ["Priorizar", "Ordenar por la puntuación heurística de 0 a 10 y, en empate, por fecha. Mostrar como máximo 160 CVE."],
    ["Verificar y actuar", "Contrastar producto y versión con el aviso original antes de decidir. SANS ISC y Hacker News aportan contexto, no puntos de riesgo."]
  ] : [
    ["Collect", "NVD: publications from the last 48 hours. CISA KEV: known exploitation catalog; up to 24 additional recent entries absent from NVD."],
    ["Normalize", "Unify by CVE, retain official references and enrich up to 160 candidates with EPSS. Missing values remain unknown."],
    ["Prioritize", "Rank by the 0–10 heuristic score and publication date as a tiebreaker. Display at most 160 CVEs."],
    ["Verify and act", "Check the affected product and version against the original advisory before acting. SANS ISC and Hacker News provide context, not risk points."]
  ];
  const weights = [
    [es ? "Base" : "Base", "+0.5"],
    ["CISA KEV", "+5"],
    [es ? "Uso conocido en ransomware" : "Known ransomware use", "+2"],
    ["CVSS ≥ 9 / ≥ 7 / ≥ 4", "+2 / +1.25 / +0.5"],
    ["EPSS ≥ 50% / ≥ 10% / ≥ 1%", "+2 / +1 / +0.35"]
  ];
  return <section className="view-section methodology-view" data-native-view="methodology">
    <div className="view-heading"><div><span className="eyebrow">{es ? "Método" : "Methodology"}</span>
      <h1>{es ? "De la fuente a la prioridad" : "From source to priority"}</h1>
      <p>{es ? "Cómo se construye la muestra de hoy, qué significa su puntuación y dónde termina la evidencia." : "How today's sample is built, what its score means and where the evidence ends."}</p></div>
      <a className="button primary compact" href={data.repositoryUrl + "/blob/main/dashboard/lib/official-backup.ts"} target="_blank" rel="noreferrer">{es ? "Ver cálculo en código" : "See scoring source"} ↗</a>
    </div>
    <div className="method-phases">{phases.map(([title, detail], i) => <article key={title}><span>0{i+1}</span><h2>{title}</h2><p>{detail}</p></article>)}</div>
    <div className="method-grid">
      <article className="paper-panel"><h2>{es ? "Cómo se calcula" : "How scoring works"}</h2>
        <div className="table-scroll"><table><thead><tr><th scope="col">{es ? "Señal" : "Signal"}</th><th scope="col">{es ? "Puntos" : "Points"}</th></tr></thead><tbody>{weights.map(([signal, weight]) => <tr key={signal}><th scope="row">{signal}</th><td>{weight}</td></tr>)}</tbody></table></div>
        <p>{es ? "Se toma un solo nivel por CVSS y EPSS. El resultado se limita a 10 y se redondea a una décima. Ejemplo: KEV + CVSS 9.0 + EPSS 12% = 0.5 + 5 + 2 + 1 = 8.5." : "Use only one tier each for CVSS and EPSS. Cap at 10 and round to one decimal. Example: KEV + CVSS 9.0 + EPSS 12% = 0.5 + 5 + 2 + 1 = 8.5."}</p>
        <p>{es ? "Un CVE entra en atención prioritaria con ≥5 puntos o evidencia de explotación/KEV/ransomware. No equivale a CVSS, probabilidad de compromiso ni riesgo de tu organización." : "A CVE receives priority attention at ≥5 points or with exploitation/KEV/ransomware evidence. This is not CVSS, compromise probability or organizational risk."}</p>
      </article>
      <article className="paper-panel"><h2>{es ? "Qué mide cada fuente" : "What each source measures"}</h2>
        <ul><li><a href="https://nvd.nist.gov/" target="_blank" rel="noreferrer">NVD / CVSS</a> · {es ? "descripción y severidad técnica." : "description and technical severity."}</li>
          <li><a href="https://www.cisa.gov/known-exploited-vulnerabilities-catalog" target="_blank" rel="noreferrer">CISA KEV</a> · {es ? "explotación conocida." : "known exploitation."}</li>
          <li><a href="https://www.first.org/epss/" target="_blank" rel="noreferrer">FIRST EPSS</a> · {es ? "probabilidad estimada de explotación en 30 días; ausencia no significa cero." : "estimated 30-day exploitation probability; missing is not zero."}</li></ul>
        <p>{es ? "La muestra cambia cada día: entrar o salir de ella no prueba que una vulnerabilidad sea nueva o esté corregida. GHSA y el modelo CTI histórico de Python no forman parte del cálculo nativo." : "The sample changes daily: entering or leaving it does not prove a vulnerability is new or fixed. GHSA and the historical Python CTI model are outside native scoring."}</p>
        <a href="/api/dashboard">{es ? "Consultar los datos utilizados (JSON)" : "Inspect the data used (JSON)"} ↗</a>
      </article>
    </div>
    <article className="paper-panel"><h2>{es ? "Distribución de la muestra actual" : "Current sample distribution"}</h2><p>{data.vulnerabilities.length} CVE · {es ? "no es un censo global de vulnerabilidades" : "not a global vulnerability census"}</p><div className="score-band-list">{data.scoreBands.map(band => <div key={band.label}><span>{band.label}</span><span className="score-band-track"><i style={{width: `${100*band.count/Math.max(1,...data.scoreBands.map(b=>b.count))}%`,background:"#f27622"}} /></span><strong>{band.count}</strong></div>)}</div></article>
  </section>;
}
