import type { DashboardData, Severity, Vulnerability } from "./types";

export type ScoreLanguage = "en" | "es";
type ScoreEvidence = Pick<Vulnerability, "cvssScore" | "cvssVersion" | "severity">;

const categoryLabel: Record<ScoreLanguage, Record<Severity, string>> = {
  en: { CRITICAL: "Critical", HIGH: "High", MEDIUM: "Medium", LOW: "Low", UNKNOWN: "Unknown" },
  es: { CRITICAL: "Crítica", HIGH: "Alta", MEDIUM: "Media", LOW: "Baja", UNKNOWN: "Desconocida" },
};

export function boundedDisplayScore(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 10;
}
export function displayScore(value: unknown, language: ScoreLanguage): string {
  if (!boundedDisplayScore(value)) return "—";
  return new Intl.NumberFormat(language === "es" ? "es-ES" : "en-GB", {
    minimumFractionDigits: 1, maximumFractionDigits: 1,
  }).format(value);
}
export function expectedCvssCategory(score: number, version: string | null): Severity | "NONE" | null {
  if (!boundedDisplayScore(score) || Math.abs(score * 10 - Math.round(score * 10)) > 1e-8) return null;
  if (version === "2.0" || version === "2") return score >= 7 ? "HIGH" : score >= 4 ? "MEDIUM" : "LOW";
  if (version !== "3.0" && version !== "3.1" && version !== "4.0") return null;
  return score === 0 ? "NONE" : score >= 9 ? "CRITICAL" : score >= 7 ? "HIGH" : score >= 4 ? "MEDIUM" : "LOW";
}

export function cvssEvidence(item: ScoreEvidence, language: ScoreLanguage) {
  const es = language === "es";
  const version = ["2", "2.0", "3.0", "3.1", "4.0"].includes(item.cvssVersion ?? "") ? item.cvssVersion : null;
  const expected = boundedDisplayScore(item.cvssScore) ? expectedCvssCategory(item.cvssScore, version) : null;
  const value = displayScore(item.cvssScore, language);
  const reported = categoryLabel[language][item.severity] ?? categoryLabel[language].UNKNOWN;
  // Do not alter source evidence or silently derive a conflicting source category.
  // CVSS zero is valid; the stored schema has no NONE enum. UNKNOWN is not a synonym for zero.
  if (item.cvssScore === null) return {value, version, category: "UNKNOWN" as Severity, label: es ? "Sin puntuación" : "No score", note: item.severity !== "UNKNOWN" ? (es ? "Categoría comunicada: " : "Reported category: ") + reported : null, status: "unavailable"};
  if (!boundedDisplayScore(item.cvssScore) || Math.abs(item.cvssScore * 10 - Math.round(item.cvssScore * 10)) > 1e-8) return {value: "—", version, category: "UNKNOWN" as Severity, label: es ? "Puntuación inválida" : "Invalid score", note: null, status: "invalid"};
  if (!expected) return {value, version, category: "UNKNOWN" as Severity, label: es ? "Versión no verificada" : "Version unverified", note: item.severity !== "UNKNOWN" ? (es ? "Categoría comunicada: " : "Reported category: ") + reported : null, status: "unversioned"};
  if (expected === "NONE" && item.severity === "UNKNOWN") return {value, version, category: "UNKNOWN" as Severity, label: es ? "Ninguna (CVSS 0)" : "None (CVSS 0)", note: es ? "Categoría de origen sin clasificar" : "Source category unclassified", status: "zero"};
  if (item.severity === "UNKNOWN") return {value, version, category: "UNKNOWN" as Severity, label: es ? "Sin categoría de origen" : "Source category unknown", note: null, status: "unclassified"};
  if (expected !== item.severity) return {value, version, category: "UNKNOWN" as Severity, label: es ? "Revisar conflicto" : "Review conflict", note: (es ? "Categoría comunicada: " : "Reported category: ") + reported, status: "conflict"};
  return {value, version, category: item.severity, label: reported, note: null, status: "consistent"};
}

/** Validate the native severity chart against exactly the displayed sample.
 * The reported source classification is deliberately distinct from the card's
 * evidence warning. Never silently recalculate archived categories. */
export function nativeSeverityDistributionValid(data: Pick<DashboardData, "assessed" | "distribution" | "vulnerabilities">): boolean {
  const keys: Severity[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"];
  if (data.assessed !== data.vulnerabilities.length || data.distribution.length !== keys.length) return false;
  if (!data.vulnerabilities.every(row => keys.includes(row.severity))) return false;
  return keys.every(key => {
    const matches = data.distribution.filter(point => point.key === key);
    return matches.length === 1 && Number.isSafeInteger(matches[0].count) && matches[0].count >= 0 &&
      matches[0].count === data.vulnerabilities.filter(row => row.severity === key).length;
  });
}

/** CVSS v4 distinguishes the metric groups actually supplied by a vector.
 * This describes the source vector, not an independent attestation of the score. */
export function cvss4VectorScope(vector: unknown): "CVSS-B" | "CVSS-BT" | "CVSS-BE" | "CVSS-BTE" | null {
  if (typeof vector !== "string" || !vector.startsWith("CVSS:4.0/")) return null;
  // FIRST v4 metric vector grammar: source annotation only, not a calculator.
  const allowed: Record<string, string[]> = {
    AV:["N","A","L","P"], AC:["L","H"], AT:["N","P"], PR:["N","L","H"], UI:["N","P","A"],
    VC:["H","L","N"], VI:["H","L","N"], VA:["H","L","N"], SC:["H","L","N"], SI:["H","L","N"], SA:["H","L","N"],
    E:["X","A","P","U"], CR:["X","H","M","L"], IR:["X","H","M","L"], AR:["X","H","M","L"],
    MAV:["X","N","A","L","P"], MAC:["X","L","H"], MAT:["X","N","P"], MPR:["X","N","L","H"], MUI:["X","N","P","A"],
    MVC:["X","H","L","N"], MVI:["X","H","L","N"], MVA:["X","H","L","N"], MSC:["X","H","L","N"], MSI:["X","S","H","L","N"], MSA:["X","S","H","L","N"],
    S:["X","N","P"], AU:["X","N","Y"], R:["X","A","U","I"], V:["X","D","C"], RE:["X","L","M","H"], U:["X","Clear","Green","Amber","Red"],
  };
  const keys = Object.keys(allowed), baseKeys = keys.slice(0,11), env = keys.slice(12,26);
  const pairs = vector.slice("CVSS:4.0/".length).split("/").map(part => part.split(":"));
  let previous = -1;
  for (const pair of pairs) {
    if (pair.length !== 2) return null;
    const [key,value] = pair, index = keys.indexOf(key);
    if (index <= previous || !allowed[key]?.includes(value)) return null;
    previous = index;
  }
  const fields = new Map(pairs.map(([key,value]) => [key,value]));
  if (!baseKeys.every(key => fields.has(key))) return null;
  const threat = fields.has("E") && fields.get("E") !== "X";
  const environment = env.some(key => fields.has(key) && fields.get(key) !== "X");
  return threat ? environment ? "CVSS-BTE" : "CVSS-BT" : environment ? "CVSS-BE" : "CVSS-B";
}

/** Sort a copy at the presentation boundary. Invalid scores cannot become a
 * top priority; the collector's ordering and exported evidence remain intact. */
export function reviewPriorityOrder(a: Pick<Vulnerability, "priorityScore" | "publishedAt">, b: Pick<Vulnerability, "priorityScore" | "publishedAt">): number {
  const x = boundedDisplayScore(a.priorityScore) ? a.priorityScore : -1;
  const y = boundedDisplayScore(b.priorityScore) ? b.priorityScore : -1;
  if (x !== y) return y - x;
  const aTime = Date.parse(a.publishedAt), bTime = Date.parse(b.publishedAt);
  return (Number.isFinite(bTime) ? bTime : -1) - (Number.isFinite(aTime) ? aTime : -1);
}
