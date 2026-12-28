import type { HistoryPoint } from "@/lib/types";

const DAY = 86_400_000;
const day = (date: string) => Date.parse(date + "T12:00:00Z") / DAY;
const archive = (date: string) => "/api/daily?date=" + date;

export function NativeHistory({ history, language }: { history: HistoryPoint[]; language: "es" | "en" }) {
  const es = language === "es";
  const title = es ? "CVE prioritarios por día" : "Priority CVEs per day";
  // A v1 index has verified counts even when it lacks publication timestamps.
  // Never connect a duplicate or unusable date to the surrounding points.
  const dates = new Set<string>();
  const repeated = new Set<string>();
  for (const { date } of history) {
    if (dates.has(date)) repeated.add(date);
    dates.add(date);
  }
  const points = history.filter(({ date, assessed, aboveThreshold }) =>
    !repeated.has(date) && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(day(date)) &&
    new Date(day(date) * DAY).toISOString().slice(0, 10) === date &&
    Number.isSafeInteger(assessed) && assessed >= 0 && assessed <= 160 &&
    Number.isSafeInteger(aboveThreshold) && aboveThreshold >= 0 && aboveThreshold <= assessed
  ).sort((a, b) => a.date.localeCompare(b.date));
  const latest = points.at(-1);
  const firstDay = points.length ? day(points[0].date) : 0;
  const span = latest ? day(latest.date) - firstDay : 0;
  const step = Math.max(1, Math.ceil(Math.max(0, ...points.map(p => p.aboveThreshold)) / 4));
  const x = (p: HistoryPoint) => 100 * (day(p.date) - firstDay) / Math.max(span, 1) + "%";
  const y = (count: number) => 100 - 25 * count / step + "%";
  function label(offset: number) {
    const iso = new Date((firstDay + offset) * DAY).toISOString();
    return es ? iso.slice(8, 10) + "/" + iso.slice(5, 7) : iso.slice(5, 7) + "/" + iso.slice(8, 10);
  }
  return <section className="paper-panel native-history">
    <h2>{title}</h2>
    <p>{es ? "Cierres verificados de los últimos 30 días naturales. Cada punto cuenta los CVE prioritarios de una muestra de hasta 160." : "Verified closes in the last 30 calendar days. Each point counts priority CVEs in a sample of up to 160."}</p>
    {!latest ? <p>{es ? "Sin archivos verificados para este periodo." : "No verified archives for this period."}</p> : <>
      <div className="native-history-latest">
        <a href={archive(latest.date)}>{es ? "Último cierre" : "Latest close"} · {latest.date}</a>
        <strong>{latest.aboveThreshold} / {latest.assessed} CVE</strong>
      </div>
      {span > 0 ? <>
        <div className="native-history-plot" role="img" aria-label={title + " · " + points[0].date + " – " + latest.date}>
          {[0, 1, 2, 3, 4].map(tick => (
            <span key={tick} style={{ top: y(tick * step) }}>{tick * step}</span>
          ))}
          <svg width="100%" height="100%" aria-hidden="true">
            {points.map((p, i) => {
              const prev = points[i - 1];
              if (!prev || day(p.date) - day(prev.date) !== 1) return null;
              return <line key={p.date} x1={x(prev)} x2={x(p)} y1={y(prev.aboveThreshold)} y2={y(p.aboveThreshold)} />;
            })}
            {points.map(p => (
              <circle key={p.date} cx={x(p)} cy={y(p.aboveThreshold)} r="3">
                <title>{p.date + " · " + p.aboveThreshold + " / " + p.assessed + " CVE"}</title>
              </circle>
            ))}
          </svg>
          <div className="native-history-dates">
            <span>{label(0)}</span>
            {span > 1 && <span style={{ left: 100 * Math.round(span / 2) / span + "%" }}>{label(Math.round(span / 2))}</span>}
            <span>{label(span)}</span>
          </div>
        </div>
        <p className="native-history-key">{es ? "CVE prioritarios · Los huecos indican días sin archivo verificado. Un punto en cero indica un cierre sin CVE prioritarios." : "Priority CVEs · Gaps indicate days without a verified archive. A point at zero means a close with no priority CVEs."}</p>
      </> : <p>{es ? "Se necesitan dos cierres para mostrar una tendencia." : "Two verified closes are needed for a trend."}</p>}
      <details className="history-data">
        <summary>{es ? "Consultar los datos de la gráfica" : "View chart data"}</summary>
        <table>
          <caption>{es ? "Valores del histórico diario" : "Daily history values"}</caption>
          <thead><tr>
            <th scope="col">{es ? "Archivo" : "Archive"}</th>
            <th scope="col">{es ? "Muestra" : "Sample"}</th>
            <th scope="col">{es ? "Prioridad" : "Priority"}</th>
          </tr></thead>
          <tbody>{points.slice().reverse().map(p => <tr key={p.date}>
            <th scope="row"><a href={archive(p.date)}>{p.date}</a>
              {p.degraded && <span>{es ? "Fuentes degradadas" : "Degraded sources"}</span>}
            </th>
            <td>{p.assessed}</td><td>{p.aboveThreshold}</td>
          </tr>)}</tbody>
        </table>
      </details>
    </>}
  </section>;
}
