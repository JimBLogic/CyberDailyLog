import type { DashboardData } from "@/lib/types";

export function NativeMethodology({data, language}: {data: DashboardData; language: "es" | "en"}) {
  const es = language === "es";
  const sampleSize = data.vulnerabilities.length;
  const expectedBands = [[0,2.4],[2.5,4.9],[5,7.4],[7.5,8.9],[9,10]];
  const validBands = sampleSize > 0 && data.scoreBands.length === expectedBands.length &&
    data.vulnerabilities.every(row => typeof row.priorityScore === "number" && Number.isFinite(row.priorityScore) &&
      expectedBands.filter(([from,to]) => row.priorityScore >= from && row.priorityScore <= to).length === 1) &&
    expectedBands.every(([from,to], index) => {
      const band = data.scoreBands[index];
      return band.from === from && band.to === to && band.label === `${from}–${to}` &&
        band.count === data.vulnerabilities.filter(row => row.priorityScore >= from && row.priorityScore <= to).length;
    });
  const phases = es ? [
    ["Cruzar fuentes", "Cruzamos las publicaciones de NVD de las últimas 48 horas con CISA KEV por CVE. Añadimos hasta 24 altas recientes de KEV ausentes de esa ventana."],
    ["Preseleccionar", "Ordenamos por puntuación inicial sin EPSS y consultamos FIRST solo para los primeros 160 CVE. Un dato ausente queda como desconocido."],
    ["Priorizar", "Con el EPSS disponible recalculamos la puntuación y volvemos a ordenar. Mostramos hasta 160 CVE. En ambos pasos, la fecha más reciente desempata."],
    ["Verificar y actuar", "Contrasta el producto y la versión con el aviso original antes de decidir. SANS ISC y Hacker News aportan contexto y no suman puntos."]
  ] : [
    ["Match sources", "We match NVD publications from the last 48 hours against CISA KEV by CVE ID. We add up to 24 recent KEV entries missing from that window."],
    ["Shortlist", "We rank CVEs by initial score without EPSS and query FIRST only for the top 160. Missing values stay unknown."],
    ["Prioritize", "We recalculate scores with available EPSS data, rank again and display up to 160 CVEs. In both rankings the most recent date breaks ties."],
    ["Verify and act", "Check the affected product and version against the original advisory before acting. SANS ISC and Hacker News provide context and add no points."]
  ];
  const weights = [
    ["Base", es ? "+0,5" : "+0.5"],
    ["CISA KEV", "+5"],
    [es ? "Uso conocido en ransomware" : "Known ransomware use", "+2"],
    ["CVSS ≥ 9 / ≥ 7 / ≥ 4", es ? "+2 / +1,25 / +0,5" : "+2 / +1.25 / +0.5"],
    ["EPSS ≥ 50% / ≥ 10% / ≥ 1%", es ? "+2 / +1 / +0,35" : "+2 / +1 / +0.35"]
  ];
  return <section className="view-section methodology-view" data-native-view="methodology">
    <div className="view-heading"><div><span className="eyebrow">{es ? "Método" : "Methodology"}</span>
      <h1>{es ? "De la fuente a la prioridad" : "From source to priority"}</h1>
      <p>{es ? "Cómo se seleccionan los CVE, qué significa su puntuación y dónde termina la evidencia." : "How CVEs are selected, what their scores mean and where the evidence ends."}</p></div>
      <a className="button primary compact" href={data.repositoryUrl + "/blob/main/dashboard/lib/official-backup.ts"} target="_blank" rel="noreferrer">{es ? "Ver cálculo en código" : "See scoring source"}</a>
    </div>
    <div className="method-phases">{phases.map(([title, detail], i) => <article key={title}><span>0{i+1}</span><h2>{title}</h2><p>{detail}</p></article>)}</div>
    <div className="method-grid">
      <article className="paper-panel" style={{padding:"1.25rem", minWidth:0, lineHeight:1.55}}>
        <h2>{es ? "Cómo se calcula" : "How scoring works"}</h2>
        <div className="table-scroll" role="region" tabIndex={0} aria-label={es ? "Puntos por señal" : "Points by signal"}>
          <table><thead><tr><th scope="col">{es ? "Señal" : "Signal"}</th><th scope="col">{es ? "Puntos" : "Points"}</th></tr></thead>
          <tbody>{weights.map(([signal, weight]) => <tr key={signal}><th scope="row">{signal}</th><td>{weight}</td></tr>)}</tbody></table>
        </div>
        <p>{es ? "Se toma un solo nivel por CVSS y EPSS. El resultado se limita a 10 y se redondea a una décima. Ejemplo con KEV, CVSS 9,0 y EPSS 12%." : "Use one tier each for CVSS and EPSS. Cap at 10 and round to one decimal. Example with KEV, CVSS 9.0 and EPSS 12%."} <strong>{es ? "0,5 + 5 + 2 + 1 = 8,5" : "0.5 + 5 + 2 + 1 = 8.5"}</strong></p>
        <h3>{es ? "Qué implica el umbral de 5" : "What the threshold of 5 means"}</h3>
        <p>{es ? "Sin KEV el máximo es 4,5. Con KEV el mínimo es 5,5. En este modelo, la explotación y el uso de ransomware proceden de KEV. Por eso el grupo prioritario coincide con los CVE de la muestra que figuran en KEV." : "Without KEV the maximum is 4.5. With KEV the minimum is 5.5. In this model, exploitation and ransomware evidence both come from KEV. The priority group therefore matches KEV entries in the sample."}</p>
        <p>{es ? "Un CVE fuera de KEV puede requerir atención. Comprueba tu exposición incluso por debajo del umbral." : "CVEs outside KEV may still require attention. Check your exposure even below the threshold."}</p>
        <a href="#vulnerabilities">{es ? "Revisar prioridades" : "Review priorities"}</a>
      </article>
      <article className="paper-panel" style={{padding:"1.25rem", minWidth:0, lineHeight:1.55}}>
        <h2>{es ? "Qué mide cada fuente" : "What each source measures"}</h2>
        <ul><li><a href="https://nvd.nist.gov/" target="_blank" rel="noreferrer">NVD / CVSS</a> · {es ? "descripción y severidad técnica." : "description and technical severity."}</li>
          <li><a href="https://www.cisa.gov/known-exploited-vulnerabilities-catalog" target="_blank" rel="noreferrer">CISA KEV</a> · {es ? "explotación conocida." : "known exploitation."}</li>
          <li><a href="https://www.first.org/epss/" target="_blank" rel="noreferrer">FIRST EPSS</a> · {es ? "probabilidad estimada de explotación en 30 días. Un valor ausente no equivale a cero." : "estimated 30-day exploitation probability. A missing value does not mean zero."}</li></ul>
        <h3>{es ? "Cómo leer las fechas" : "How to read dates"}</h3>
        <p>{es ? "Usamos la fecha de publicación de NVD. Para los avisos que solo aporta KEV usamos la fecha de alta en el catálogo, que puede ser posterior a la publicación original del CVE." : "We use the NVD publication date. For KEV-only entries we use the date added to the catalog, which can be later than the original CVE publication."}</p>
        <p>{es ? "Entrar o salir de la muestra no prueba que una vulnerabilidad sea nueva o esté corregida. GHSA y el modelo CTI histórico de Python quedan fuera del cálculo nativo." : "Entering or leaving the sample does not prove a vulnerability is new or fixed. GHSA and the historical Python CTI model are outside native scoring."}</p>
        <a href="/api/dashboard">{es ? "Consultar los datos utilizados (JSON)" : "Inspect the data used (JSON)"}</a>
      </article>
    </div>
    <article className="paper-panel" style={{padding:"1.25rem", marginTop:"1rem"}}>
      <h2>{es ? "Distribución por puntuación de prioridad" : "Priority score distribution"}</h2>
      {validBands ? <>
        <p>{es ? `Cada barra representa la proporción de los ${sampleSize} CVE de la muestra en ese intervalo. La cifra indica cuántos CVE contiene.` : `Each bar shows the share of the ${sampleSize} sampled CVEs in that range. The number gives the CVE count.`}</p>
        <div className="score-band-list">
          {data.scoreBands.map(band => <div key={band.label} style={{fontSize:".875rem", gridTemplateColumns:"5rem minmax(0, 1fr) 3rem"}}>
            <span>{es ? band.label.replaceAll(".", ",") : band.label}</span>
            <span className="score-band-track" aria-hidden="true"><i style={{width: `${100*band.count/sampleSize}%`, background:"var(--blue)"}} /></span>
            <strong>{band.count}<span className="sr-only"> CVE</span></strong>
          </div>)}
        </div>
      </> : <p>{sampleSize === 0 && data.generatedAt
        ? (es ? "La muestra está vacía. No hay puntuaciones que representar." : "The sample is empty. There are no scores to plot.")
        : (es ? "Distribución no disponible. Faltan datos verificables." : "Distribution unavailable. There is insufficient verified data.")}</p>}
    </article>
  </section>;
}
