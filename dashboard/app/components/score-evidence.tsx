import type { Vulnerability } from "@/lib/types";
import { cvssEvidence, cvss4VectorScope, displayScore, type ScoreLanguage } from "@/lib/score-presentation";

export function ScoreEvidence({ item, language, native }: { item: Vulnerability; language: ScoreLanguage; native: boolean }) {
  const cvss = cvssEvidence(item, language);
  const es = language === "es";
  const vectorScope = item.cvssVersion === "4.0" ? cvss4VectorScope(item.cvssVector) : null;
  return (
    <div className="score-evidence" role="group" aria-label={es ? "Severidad técnica y prioridad de revisión, métricas separadas" : "Technical severity and review priority, separate metrics"}>
      <div className={`severity-marker score-evidence-cvss severity-${cvss.category.toLowerCase()}`} data-score-metric="cvss" data-score-state={cvss.status}>
        <small className="score-evidence-label">CVSS{cvss.version ? ` v${cvss.version}` : ""}</small>
        <span className="score-evidence-value">{cvss.value}{cvss.value !== "—" && <small className="score-evidence-unit">/10</small>}</span>
        <small className="score-evidence-category">{cvss.label}</small>
        {vectorScope && <small className="score-evidence-note">Vector: {vectorScope}</small>}
        {cvss.note && <small className="score-evidence-note">{cvss.note}</small>}
      </div>
      <div className="score-evidence-priority" data-score-metric="priority">
        <small className="score-evidence-label">{native ? (es ? "Prioridad CDL" : "CDL priority") : (es ? "Prioridad del informe" : "Report priority")}</small>
        <span className="score-evidence-value">{displayScore(item.priorityScore, language)}{displayScore(item.priorityScore, language) !== "—" && <small className="score-evidence-unit">/10</small>}</span>
      </div>
    </div>
  );
}
