"use client";

import Image from "next/image";
import { ThemeToggle } from "./theme-toggle";
import { availableSeverityOptions, resolveSeverityFilter } from "@/lib/severity-filters";
import { deadlineLabel } from "@/lib/deadlines";
import { sitesFreshness, sitesCollectedAt, verifiedNativeClose } from "@/lib/sites-freshness";
import { coreSourcesComplete } from "@/lib/sites-daily";
import { NativeHistory } from "./native-history";
import { ScoreEvidence } from "./score-evidence";
import { boundedDisplayScore, cvssEvidence, cvss4VectorScope, displayScore, nativeSeverityDistributionValid, reviewPriorityOrder } from "@/lib/score-presentation";
import { ChangeLog, sameEdition, share, inQueue, kevAvailable, percent, TriageQueues, type Queue } from "./native-triage";
import { NativeMethodology } from "./native-methodology";
import { SourceAttribution } from "./source-attribution";
import { NativeLongitudinalPanel } from "./native-longitudinal-panel";
import { NativeEvidencePanel } from "./native-evidence-panel";
import { OperationalStatus, CtiHistory } from "./operational-status";
import { ServiceNoticeDialog } from "./service-notice-dialog";
import { serviceNoticesActive } from "@/lib/service-notices";

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { isNormalUiClick, resolveUiLanguage, resolveUiView, uiLocation, type UiView, type UiLanguage } from "@/lib/ui-navigation";
import Link from "next/link";
import {
  SOURCE_PROFILES,
  SOURCE_SHORT_LABELS,
  SOURCE_URLS,
  sourceExpectedIntervalMs,
} from "@/lib/source-labels";
import type {
  SourceProvenance,
  SourceTrustLane,
} from "@/lib/source-labels";
import type {
  DashboardData,
  HistoryPoint,
  Severity,
  SourceHealth,
  Vulnerability,
} from "@/lib/types";
import {
  clearLocalPreferences,
  readLanguagePreference,
  readWatchlistPreference,
  saveLanguagePreference,
  saveWatchlistPreference,
} from "@/lib/local-preferences";

type View = UiView;
type Language = UiLanguage;

const SALITY_RADAR = {
  en: {
    title: "Sality: its P2P resilience became the weakness",
    excerpt:
      "CrowdStrike and international authorities neutralized Sality’s command channel after 23 years by sinkholing and manipulating peer lists, alongside domain seizures. Existing malware remains on infected devices. Watch next: any attempt to rebuild or regain control.",
  },
  es: {
    title: "Sality: su resiliencia P2P se convirtió en la debilidad",
    excerpt:
      "CrowdStrike y autoridades internacionales neutralizaron el canal de mando de Sality tras 23 años mediante sinkholing y manipulación de listas de pares, junto con incautaciones de dominios. El malware existente sigue en los equipos. A vigilar: intentos de reconstrucción o recuperación del control.",
  },
} as const;

const SALITY_SOURCE =
  "https://www.crowdstrike.com/en-us/blog/inside-sality-botnet-disruption-operation";
const SALITY_DOJ_SOURCE =
  "https://www.justice.gov/usao-cdca/pr/sality-malware-disrupted-international-cyber-takedown";

const COPY = {
  en: {
    overview: "Today",
    vulnerabilities: "Briefing",
    sources: "Sources",
    methodology: "Methodology",
    engineering: "Project",
    morning: "Daily threat brief",
    eyebrow: "Daily Blue Team intelligence",
    heroA: "Read the signals.",
    heroB: "Follow the evidence.",
    heroText:
      "CyberDailyLog gathers trusted sources, separates evidence from noise and shows defenders what to review first.",
    openBrief: "View priorities",
    how: "How it works",
    operational: "From source to action",
    collect: "Collect",
    normalize: "Normalize",
    score: "Score",
    publish: "Publish",
    live: "Live",
    updated: "Updated",
    coverage: "24-hour coverage",
    topPriority: "Top priority",
    why: "Why it matters",
    action: "Defensive action",
    primarySource: "Open primary source",
    noConfirmed: "No confirmed exploitation",
    notKev: "Not in CISA KEV",
    assessed: "assessed",
    above: "above threshold",
    core: "Core sources",
    optional: "Optional sources",
    healthy: "healthy",
    healthySingle: "healthy",
    riskDistribution: "Risk distribution",
    total: "of security items",
    sourceHealth: "Source health",
    sourceFreshness: "Status from the latest collection run",
    historical: "Daily history",
    historicalText:
      "Daily volume, high-impact items and pipeline status from the repository archive.",
    humanContext: "Analyst context",
    community: "Community pulse",
    verify: "Treat community interest as a lead, not verified intelligence.",
    readSource: "Read at source",
    openDiscussion: "Open discussion",
    allIntel: "Prioritized advisories",
    intelIntro:
      "Search and triage up to 80 prioritized advisories from the latest pipeline run.",
    search: "Search CVE, product or description",
    allSeverities: "All severities",
    attentionOnly: "Exploitation / KEV only",
    watchlistOnly: "Watchlist only",
    priority: "Priority",
    newest: "Newest",
    cvss: "CVSS",
    exportJson: "Export JSON",
    exportCsv: "Export CSV",
    showing: "Showing",
    items: "items",
    empty: "No intelligence items match these filters.",
    watch: "Add to watchlist",
    unwatch: "Remove from watchlist",
    details: "Open details",
    sourceOperations: "Collector operations",
    sourceIntro:
      "Inspect trust tier, latency, acceptance and failure state for every source in the run.",
    required: "Core",
    optionalLabel: "Optional",
    received: "Received",
    accepted: "Accepted",
    latency: "Latency",
    status: "Status",
    coverageLimits: "Coverage & limits",
    coverageLimitsText:
      "See what this run can support, which sources need attention and how every signal is used.",
    whatWeSee: "What we can see",
    currentSource: "source reported recently and without collection errors.",
    currentSources: "sources reported recently and without collection errors.",
    intelligenceGaps: "Intelligence gaps",
    noGaps: "No source gaps detected in this run.",
    gapSource: "source is late, degraded, unavailable or only using test data.",
    gapSources: "sources are late, degraded, unavailable or only using test data.",
    coverageCaveat:
      "A healthy collector confirms access to that source, not complete coverage of the internet.",
    fresh: "Recent",
    aging: "Aging",
    staleSource: "Stale",
    criticalSource: "Critically stale",
    unavailableSource: "No reliable timestamp",
    coverageConfidence: "Coverage confidence",
    confidenceHigh: "High",
    confidenceMedium: "Medium",
    confidenceLow: "Low",
    sufficientCoverage: "All core sources are current and live.",
    limitedCoverage: "Useful evidence is available, but one or more core lanes are limited.",
    insufficientCoverage: "Only an old or incomplete safety net is available.",
    sourceUse: "How we use it",
    provenanceGovernment: "Official public body",
    provenanceAdvisoryRegistry: "Coordinated advisory registry",
    provenanceProbabilityModel: "Independent probability model",
    provenanceFirstParty: "First-party release",
    provenanceSpecialist: "Specialist publisher",
    provenanceCommunity: "Community discussion",
    resiliencePath: "Resilient delivery path",
    resilienceText:
      "The dashboard changes route without hiding which source is currently in use.",
    used: "In use",
    available: "Available",
    skipped: "On standby",
    unavailableRoute: "Unavailable",
    cooldownRoute: "Cooling down",
    methodTitle: "Transparent by design",
    methodIntro:
      "A reproducible collection and curation pipeline, with claims, context and community interest kept in separate trust lanes.",
    collection: "1. Collect",
    collectionText:
      "CISA KEV, NVD, GitHub Advisories and FIRST EPSS provide structured evidence. Curated RSS and Hacker News add explicitly labelled context.",
    normalization: "2. Normalize",
    normalizationText:
      "Records are mapped to a stable schema, deduplicated and correlated without executing proof-of-concept code or downloading malware.",
    scoring: "3. Score",
    scoringText:
      "Deterministic weights prioritize exploitation, KEV, ransomware use, CVSS, EPSS, attack conditions and defensive relevance.",
    publication: "4. Publish",
    publicationText:
      "The human brief, complete evidence, compact API feed, source health and historical archive are validated before publication.",
    trustBoundaries: "Trust boundaries",
    evidence: "Evidence",
    evidenceText: "CVE, KEV, EPSS and official advisories.",
    expert: "Expert context",
    expertText: "Short, attributed excerpts from allowlisted publishers.",
    communityLane: "Community signal",
    communityText: "Engagement is never presented as verified risk.",
    portable: "One project, two useful surfaces",
    portableText:
      "The repository remains independently runnable. Its generated JSON powers this backend, while the dashboard code and data contract return to the repository for local or alternative hosting.",
    repo: "Open repository",
    runLocal: "Standalone instructions",
    dataContract: "Inspect JSON contract",
    close: "Close",
    references: "References",
    reasons: "Priority reasons",
    actions: "Recommended actions",
    published: "Published",
    fetched: "Dashboard fetch",
    dataMode: "Data source",
    liveRepo: "Live repository data",
    snapshot: "Repository snapshot fallback",
    refreshing: "Refreshing…",
    refresh: "Refresh data",
    refreshFailed: "Live refresh failed; the verified snapshot remains visible.",
    refreshed: "Dashboard state checked.",
    fallbackRetained:
      "The primary report is unavailable. A labelled backup remains visible.",
    primaryNavigation: "Primary navigation",
    language: "Language",
    runSummary: "Run summary",
    sort: "Sort intelligence",
    critical: "Critical",
    high: "High",
    medium: "Medium",
    low: "Low",
    unknown: "Unclassified",
    exploited: "Exploitation reported",
    ransomware: "Ransomware linked",
    yes: "Yes",
    no: "No",
    comments: "comments",
    points: "points",
    reference: "Reference",
    totalCollectorTime: "total collector time",
    immediateAttention: "Immediate attention",
    noImmediate:
      "No item in this run has confirmed exploitation, CISA KEV or ransomware use.",
    immediateCount:
      "items require immediate review because they include exploitation, KEV or ransomware signals.",
    scoreLabel: "Priority score · 0–10",
    scoreFormula:
      "CISA KEV +50 · confirmed exploitation +40 · ransomware +25 · critical CVSS +20 · very high EPSS +25 · official source +5",
    statusOperational: "Operational",
    statusDegraded: "Degraded",
    statusHealthy: "Healthy",
    statusFailed: "Failed",
    statusFixture: "Test fixture",
    statusUnknown: "Unknown",
    signalDesk: "Signal desk",
    signalDeskTitle: "More than CVEs: today’s analyst reading",
    signalDeskText:
      "Operational diaries and community leads collected in the same daily run, clearly separated by evidence level.",
    analystBriefs: "Analyst & publisher briefings",
    communitySignals: "Community signals",
    originalSource: "Original source content",
    originalSourceNote:
      "Titles and excerpts remain in the publisher’s original language to preserve accuracy.",
    verifiedSummary: "CyberDailyLog verified summary",
    officialAction: "DOJ action",
    viewSignal: "Open signal",
    interviewEyebrow: "Interview-ready proof of work",
    interviewTitle: "I did not just follow the news. I built the workflow.",
    interviewQuote:
      "When asked where I stay current, CyberDailyLog is my answer: a reproducible Blue Team pipeline that collects, validates, prioritizes and publishes a daily briefing.",
    proofProblem: "Problem",
    proofProblemText:
      "Security information is fragmented, noisy and difficult to turn into a defensible daily routine.",
    proofBuild: "Build",
    proofBuildText:
      "Python collectors, deterministic scoring, source-health checks, tests and GitHub Actions.",
    proofResult: "Result",
    proofResultText:
      "A traceable morning brief, analyst dashboard, API-ready JSON and historical evidence.",
    dailyAutomation: "Daily automation",
    primaryRun: "Primary run",
    recoveryRun: "Recovery run",
    madridTime: "Europe/Madrid",
    scheduleWindow:
      "Sites targets 05:00 Madrid time, with verification and recovery at 06:00. The saved report records its actual publication time.",
    generatedOutputs: "Validated outputs",
    outputKinds: "MD · JSON · API · HEALTH · HISTORY",
    openWorkflow: "Inspect GitHub workflow",
    portableEyebrow: "GitHub ↔ Full-stack dashboard",
    sourceBackedFallback: "Source-backed defensive relevance",
    inventoryFallback:
      "Inventory affected products, verify exposure and follow vendor guidance.",
    calculating: "Checking…",
    unavailable: "Not scheduled",
    clearFilters: "Clear filters",
    privacy: "Privacy and local storage",
    clearPreferences: "Clear local preferences",
    preferencesCleared: "Local preferences cleared.",
  },
  es: {
    overview: "Hoy",
    vulnerabilities: "Prioridades",
    sources: "Fuentes",
    methodology: "Método",
    engineering: "Proyecto",
    morning: "Resumen diario de amenazas",
    eyebrow: "Inteligencia Blue Team diaria",
    heroA: "Lee las señales.",
    heroB: "Actúa con criterio.",
    heroText:
      "CyberDailyLog reúne fuentes fiables, separa la evidencia del ruido y te muestra qué conviene revisar primero.",
    openBrief: "Ver prioridades",
    how: "Cómo funciona",
    operational: "De la fuente a la acción",
    collect: "Recopilar",
    normalize: "Normalizar",
    score: "Puntuar",
    publish: "Publicar",
    live: "Activo",
    updated: "Actualizado",
    coverage: "Cobertura de 24 horas",
    topPriority: "Prioridad destacada",
    why: "Por qué importa",
    action: "Acción defensiva",
    primarySource: "Abrir fuente primaria",
    noConfirmed: "Sin explotación confirmada",
    notKev: "No consta en CISA KEV",
    assessed: "evaluados",
    above: "sobre el umbral",
    core: "Fuentes principales",
    optional: "Fuentes opcionales",
    healthy: "operativas",
    healthySingle: "operativa",
    riskDistribution: "Distribución del riesgo",
    total: "de elementos de seguridad",
    sourceHealth: "Salud de las fuentes",
    sourceFreshness: "Estado según la última recopilación",
    historical: "Histórico diario",
    historicalText:
      "Volumen diario, elementos de alto impacto y estado del proceso desde el archivo.",
    humanContext: "Contexto de analistas",
    community: "Pulso de la comunidad",
    verify: "El interés comunitario es una pista, no inteligencia verificada.",
    readSource: "Leer en la fuente",
    openDiscussion: "Abrir debate",
    allIntel: "Avisos priorizados",
    intelIntro:
      "Busca y clasifica una selección de hasta 80 avisos priorizados de la última ejecución.",
    search: "Buscar CVE, producto o descripción",
    allSeverities: "Todas las severidades",
    attentionOnly: "Solo explotación / KEV",
    watchlistOnly: "Solo seguimiento",
    priority: "Prioridad",
    newest: "Más reciente",
    cvss: "CVSS",
    exportJson: "Exportar JSON",
    exportCsv: "Exportar CSV",
    showing: "Mostrando",
    items: "elementos",
    empty: "Ningún elemento coincide con estos filtros.",
    watch: "Añadir a seguimiento",
    unwatch: "Quitar de seguimiento",
    details: "Abrir detalle",
    sourceOperations: "Operación de recopiladores",
    sourceIntro:
      "Inspecciona nivel de confianza, latencia, aceptación y fallos de cada fuente.",
    required: "Principal",
    optionalLabel: "Opcional",
    received: "Recibidos",
    accepted: "Aceptados",
    latency: "Latencia",
    status: "Estado",
    coverageLimits: "Cobertura y límites",
    coverageLimitsText:
      "Comprueba qué respalda esta ejecución, qué fuentes necesitan atención y cómo usamos cada señal.",
    whatWeSee: "Qué podemos ver",
    currentSource: "fuente ha respondido recientemente y sin errores de recopilación.",
    currentSources: "fuentes han respondido recientemente y sin errores de recopilación.",
    intelligenceGaps: "Huecos de inteligencia",
    noGaps: "No se detectan huecos de fuente en esta ejecución.",
    gapSource: "fuente está desactualizada, degradada, caída o solo aporta datos de prueba.",
    gapSources: "fuentes están desactualizadas, degradadas, caídas o solo aportan datos de prueba.",
    coverageCaveat:
      "Un recopilador operativo confirma acceso a esa fuente; no garantiza una visión completa de Internet.",
    fresh: "Reciente",
    aging: "Envejeciendo",
    staleSource: "Desactualizada",
    criticalSource: "Desactualización crítica",
    unavailableSource: "Sin fecha fiable",
    coverageConfidence: "Confianza de cobertura",
    confidenceHigh: "Alta",
    confidenceMedium: "Media",
    confidenceLow: "Baja",
    sufficientCoverage: "Todas las fuentes principales están al día y en vivo.",
    limitedCoverage: "Hay evidencia útil, pero una o más fuentes principales están limitadas.",
    insufficientCoverage: "Solo hay un respaldo antiguo o incompleto disponible.",
    sourceUse: "Cómo la usamos",
    provenanceGovernment: "Organismo público oficial",
    provenanceAdvisoryRegistry: "Registro coordinado de avisos",
    provenanceProbabilityModel: "Modelo independiente de probabilidad",
    provenanceFirstParty: "Publicación de primera parte",
    provenanceSpecialist: "Editor especializado",
    provenanceCommunity: "Debate comunitario",
    resiliencePath: "Ruta de entrega resiliente",
    resilienceText:
      "El panel cambia de ruta sin ocultar qué fuente está usando en cada momento.",
    used: "En uso",
    available: "Disponible",
    skipped: "En espera",
    unavailableRoute: "No disponible",
    cooldownRoute: "En pausa temporal",
    methodTitle: "Transparente por diseño",
    methodIntro:
      "Un proceso reproducible que mantiene las afirmaciones, el contexto y el interés comunitario en niveles de confianza separados.",
    collection: "1. Recopilar",
    collectionText:
      "CISA KEV, NVD, GitHub Advisories y FIRST EPSS aportan evidencia estructurada. RSS y Hacker News añaden contexto etiquetado.",
    normalization: "2. Normalizar",
    normalizationText:
      "Los registros se adaptan a un esquema estable, se deduplican y correlacionan sin ejecutar exploits ni descargar malware.",
    scoring: "3. Puntuar",
    scoringText:
      "Pesos deterministas priorizan explotación, KEV, ransomware, CVSS, EPSS, condiciones de ataque y relevancia defensiva.",
    publication: "4. Publicar",
    publicationText:
      "El informe, la evidencia completa, el canal de datos, la salud de las fuentes y el archivo se validan antes de publicarse.",
    trustBoundaries: "Límites de confianza",
    evidence: "Evidencia",
    evidenceText: "CVE, KEV, EPSS y avisos oficiales.",
    expert: "Contexto experto",
    expertText: "Extractos breves y atribuidos de editores permitidos.",
    communityLane: "Señal comunitaria",
    communityText: "La popularidad nunca se presenta como riesgo verificado.",
    portable: "Un proyecto, dos formas de usarlo",
    portableText:
      "El repositorio funciona por sí solo. Sus datos alimentan esta web y el panel también puede ejecutarse en local o alojarse en otro servicio.",
    repo: "Abrir repositorio",
    runLocal: "Instrucciones autónomas",
    dataContract: "Inspeccionar contrato JSON",
    close: "Cerrar",
    references: "Referencias",
    reasons: "Razones de prioridad",
    actions: "Acciones recomendadas",
    published: "Publicado",
    fetched: "Consulta del panel",
    dataMode: "Fuente de datos",
    liveRepo: "Datos vivos del repositorio",
    snapshot: "Copia verificada de respaldo",
    refreshing: "Actualizando…",
    refresh: "Actualizar datos",
    refreshFailed: "Falló la actualización; se mantiene la copia verificada.",
    refreshed: "Estado del panel consultado.",
    fallbackRetained:
      "El informe principal no está disponible. Se mantiene un respaldo claramente etiquetado.",
    primaryNavigation: "Navegación principal",
    language: "Idioma",
    runSummary: "Resumen de la ejecución",
    sort: "Ordenar inteligencia",
    critical: "Crítica",
    high: "Alta",
    medium: "Media",
    low: "Baja",
    unknown: "Sin clasificar",
    exploited: "Explotación reportada",
    ransomware: "Vinculada a ransomware",
    yes: "Sí",
    no: "No",
    comments: "comentarios",
    points: "puntos",
    reference: "Referencia",
    totalCollectorTime: "tiempo total de recopilación",
    immediateAttention: "Atención inmediata",
    noImmediate:
      "Ningún elemento de esta ejecución tiene explotación confirmada, consta en CISA KEV o está vinculado a ransomware.",
    immediateCount:
      "elementos requieren revisión inmediata por señales de explotación, KEV o ransomware.",
    scoreLabel: "Puntuación de prioridad · 0–10",
    scoreFormula:
      "CISA KEV +50 · explotación confirmada +40 · ransomware +25 · CVSS crítico +20 · EPSS muy alto +25 · fuente oficial +5",
    statusOperational: "Operativo",
    statusDegraded: "Degradado",
    statusHealthy: "Operativa",
    statusFailed: "Fallida",
    statusFixture: "Datos de prueba",
    statusUnknown: "Desconocido",
    signalDesk: "Radar diario",
    signalDeskTitle: "Más allá de los CVE: qué merece la pena leer hoy",
    signalDeskText:
      "Diarios operativos y pistas de la comunidad recopilados en la misma ejecución, separados claramente por nivel de evidencia.",
    analystBriefs: "Informes de analistas y editores",
    communitySignals: "Señales de la comunidad",
    originalSource: "Contenido original de la fuente",
    originalSourceNote:
      "Los títulos y extractos se mantienen en el idioma original del editor para preservar su precisión.",
    verifiedSummary: "Resumen contrastado por CyberDailyLog",
    officialAction: "Acción del DOJ",
    viewSignal: "Abrir señal",
    interviewEyebrow: "Un proyecto demostrable en entrevistas",
    interviewTitle: "No solo sigo las noticias. Construí el sistema.",
    interviewQuote:
      "CyberDailyLog demuestra cómo trabajo: un sistema Blue Team reproducible que recopila, valida, prioriza y publica un informe diario.",
    proofProblem: "Problema",
    proofProblemText:
      "La información de seguridad está fragmentada, genera ruido y cuesta convertirla en una rutina diaria defendible.",
    proofBuild: "Construcción",
    proofBuildText:
      "Recopiladores en Python, priorización determinista, controles de salud, pruebas y GitHub Actions.",
    proofResult: "Resultado",
    proofResultText:
      "Informe diario trazable, panel de análisis, JSON integrable e histórico verificable.",
    dailyAutomation: "Automatización diaria",
    primaryRun: "Ejecución principal",
    recoveryRun: "Ejecución de recuperación",
    madridTime: "Europa/Madrid",
    scheduleWindow:
      "Sites tiene como objetivo las 05:00 de Madrid, con comprobación y recuperación a las 06:00. El informe guardado indica su hora real de publicación.",
    generatedOutputs: "Salidas validadas",
    outputKinds: "MD · JSON · API · SALUD · HISTÓRICO",
    openWorkflow: "Ver automatización en GitHub",
    portableEyebrow: "GitHub ↔ Panel web",
    sourceBackedFallback: "Relevancia defensiva respaldada por la fuente",
    inventoryFallback:
      "Inventaría los productos afectados, verifica la exposición y sigue las indicaciones del proveedor.",
    calculating: "Comprobando…",
    unavailable: "Sin programar",
    clearFilters: "Limpiar filtros",
    privacy: "Privacidad y almacenamiento local",
    clearPreferences: "Borrar preferencias locales",
    preferencesCleared: "Preferencias locales borradas.",
  },
} as const;


const MIN_VALID_TIMESTAMP = Date.UTC(2000, 0, 1);
const MONTHS = {
  en: {
    short: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    long: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  },
  es: {
    short: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"],
    long: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  },
} as const;

function parseTimestamp(value: string) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && timestamp >= MIN_VALID_TIMESTAMP
    ? timestamp
    : null;
}

function formatDate(value: string, language: Language, short = false) {
  const timestamp = parseTimestamp(value);
  if (timestamp === null) return "—";
  const date = new Date(timestamp);
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = MONTHS[language][short ? "short" : "long"][date.getUTCMonth()];
  const year = date.getUTCFullYear();
  if (short) return `${day} ${month} ${year}`;
  const time = `${String(date.getUTCHours()).padStart(2, "0")}:${String(date.getUTCMinutes()).padStart(2, "0")}`;
  return language === "es"
    ? `${day} de ${month} de ${year} · ${time}`
    : `${day} ${month} ${year} · ${time}`;
}

function formatRelative(value: string, language: Language, now: number | null) {
  const timestamp = parseTimestamp(value);
  if (timestamp === null || now === null) return COPY[language].calculating;
  const milliseconds = now - timestamp;
  const minutes = Math.max(0, Math.round(milliseconds / 60_000));
  if (minutes < 60) return language === "es" ? `hace ${minutes} min` : `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return language === "es" ? `hace ${hours} h` : `${hours}h ago`;
  const days = Math.round(hours / 24);
  return language === "es" ? `hace ${days} d` : `${days}d ago`;
}

function formatCountdown(value: string, now: number | null, language: Language) {
  const target = parseTimestamp(value);
  if (target === null || now === null) return COPY[language].calculating;
  const remaining = Math.max(0, target - now);
  if (remaining <= 0) {
    return language === "es" ? "ahora" : "now";
  }
  const totalSeconds = Math.ceil(remaining / 1_000);
  const hours = Math.floor(totalSeconds / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

function RefreshCountdown({ value, language }: { value: string; language: Language }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => { if (!document.hidden) setNow(Date.now()); };
    const timer = window.setInterval(tick, 1_000);
    return () => window.clearInterval(timer);
  }, []);
  return <>{formatCountdown(value, now, language)}</>;
}

function nextMadridRunLabel(now: number | null, language: Language) {
  if (now === null) return COPY[language].calculating;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(now));
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  const currentMinutes = value("hour") * 60 + value("minute");
  const primaryMinutes = 12 * 60;
  const recoveryMinutes = 13 * 60 + 30;
  const useRecovery =
    currentMinutes >= primaryMinutes && currentMinutes < recoveryMinutes;
  const useNextDay = currentMinutes >= recoveryMinutes;
  const nextHour = useRecovery ? 13 : 12;
  const nextMinute = useRecovery ? 30 : 0;
  const wallDate = new Date(
    Date.UTC(
      value("year"),
      value("month") - 1,
      value("day") + Number(useNextDay),
      nextHour,
      nextMinute,
    ),
  );
  const date = new Intl.DateTimeFormat(language === "es" ? "es-ES" : "en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(wallDate);
  return `${date} · ${String(nextHour).padStart(2, "0")}:${String(nextMinute).padStart(2, "0")}`;
}

function isStaleSnapshot(value: string, now: number | null) {
  const generatedAt = parseTimestamp(value);
  return generatedAt === null || (now !== null && now - generatedAt > 36 * 3_600_000);
}

function compactNumber(value: number, language: Language = "en") {
  if (value < 1_000) return String(value);

  const divisor = value >= 1_000_000 ? 1_000_000 : 1_000;
  const suffix = value >= 1_000_000 ? "M" : language === "es" ? " mil" : "k";
  const scaled = Math.round((value / divisor) * 10) / 10;
  const formatted = Number.isInteger(scaled)
    ? String(scaled)
    : String(scaled).replace(".", language === "es" ? "," : ".");

  return `${formatted}${suffix}`;
}

function severityLabel(severity: Severity, language: Language) {
  const t = COPY[language];
  return {
    CRITICAL: t.critical,
    HIGH: t.high,
    MEDIUM: t.medium,
    LOW: t.low,
    UNKNOWN: t.unknown,
  }[severity];
}

function statusLabel(status: SourceHealth["status"], language: Language) {
  const t = COPY[language];
  return {
    healthy: t.statusHealthy,
    degraded: t.statusDegraded,
    failed: t.statusFailed,
    fixture_only: t.statusFixture,
    unknown: t.statusUnknown,
  }[status];
}

function trustLaneLabel(lane: SourceTrustLane, language: Language) {
  const t = COPY[language];
  return {
    evidence: t.evidence,
    expert: t.expert,
    community: t.communityLane,
  }[lane];
}

function provenanceLabel(provenance: SourceProvenance, language: Language) {
  const t = COPY[language];
  return {
    government: t.provenanceGovernment,
    advisory_registry: t.provenanceAdvisoryRegistry,
    probability_model: t.provenanceProbabilityModel,
    first_party: t.provenanceFirstParty,
    specialist: t.provenanceSpecialist,
    community: t.provenanceCommunity,
  }[provenance];
}

type SourceFreshness = "fresh" | "aging" | "stale" | "critical" | "unknown";

function sourceFreshness(source: SourceHealth, now: number | null, daily=false): SourceFreshness {
  const finishedAt = parseTimestamp(source.finishedAt);
  if (finishedAt === null || now === null) return finishedAt === null ? "unknown" : "fresh";
  const age = Math.max(0, now - finishedAt);
  const cadence = sourceExpectedIntervalMs(source.source, daily);
  if (age <= cadence * 1.25) return "fresh";
  if (age <= cadence * 2) return "aging";
  if (age <= cadence * 4) return "stale";
  return "critical";
}

function hasRecentHealthyRun(source: SourceHealth, now: number | null, daily=false) {
  const freshness = sourceFreshness(source, now, daily);
  return source.status === "healthy" && ["fresh", "aging"].includes(freshness);
}

function sourceFreshnessLabel(
  source: SourceHealth,
  language: Language,
  now: number | null,
  daily=false,
) {
  const t = COPY[language];
  return {
    fresh: t.fresh,
    aging: t.aging,
    stale: t.staleSource,
    critical: t.criticalSource,
    unknown: t.unavailableSource,
  }[sourceFreshness(source, now,daily)];
}

function deliveryStatusLabel(
  status: DashboardData["deliveryChain"][number]["status"],
  language: Language,
) {
  const t = COPY[language];
  return {
    used: t.used,
    available: t.available,
    skipped: t.skipped,
    failed: t.unavailableRoute,
    cooldown: t.cooldownRoute,
  }[status];
}

function deliveryLabel(
  id: DashboardData["deliveryChain"][number]["id"],
  language: Language,
) {
  const labels = {
    en: {
      "sites-native": "Sites · direct collection",
      "github-raw": "Repository report",
      "jsdelivr-cdn": "Repository CDN mirror",
      "official-apis": "NVD + CISA KEV + FIRST EPSS",
      "bundled-snapshot": "Verified bundled snapshot",
    },
    es: {
      "sites-native": "Sites · recopilación directa",
      "github-raw": "Informe del repositorio",
      "jsdelivr-cdn": "Espejo CDN del repositorio",
      "official-apis": "NVD + CISA KEV + FIRST EPSS",
      "bundled-snapshot": "Copia verificada incluida",
    },
  } as const;
  return labels[language][id];
}

function pipelineLabel(
  status: DashboardData["pipelineStatus"],
  language: Language,
) {
  return status === "operational"
    ? COPY[language].statusOperational
    : COPY[language].statusDegraded;
}

function dashboardDocumentTitle(language: Language) {
  return language === "es"
    ? "CyberDailyLog — Inteligencia Blue Team diaria"
    : "CyberDailyLog — Daily Blue Team intelligence";
}

function lastAttemptDisplayLabel(outcome: NonNullable<DashboardData["nativeRuntime"]>["lastAttemptOutcome"] | undefined, language: Language) {
  if (outcome === undefined) return "—";
  const labels = {
    en: { collected: "Collected", partial: "Partial", failed: "Failed", busy: "In progress", "not-attempted": "Not attempted" },
    es: { collected: "Recopilado", partial: "Parcial", failed: "Fallido", busy: "En curso", "not-attempted": "Sin intento" },
  } as const;
  return labels[language][outcome] ?? "—";
}

function nativeHealthLabel(data: DashboardData, language: Language) {
  const es = language === "es";
  if (data.nativeRuntime?.storage !== "persistent") return es ? "Persistencia no confirmada" : "Storage unconfirmed";
  if (data.nativeRuntime?.lastAttemptOutcome === "busy") return es ? "Consulta en curso · último resultado conservado" : "Collection in progress · previous result retained";
  if (data.nativeRuntime?.lastAttemptOutcome === "failed") return es ? "Último intento fallido · colección no confirmada" : "Latest attempt failed · collection unconfirmed";
  if (data.nativeRuntime?.lastAttemptOutcome === "not-attempted" || !data.nativeRuntime?.lastAttemptOutcome) return es ? "Último intento sin confirmar" : "Latest attempt unconfirmed";
  if (!coreSourcesComplete(data.sourceHealth)) return es ? "Núcleo incompleto" : "Incomplete core";
  if (data.nativeRuntime?.lastAttemptOutcome === "partial") return es ? "Último intento parcial · revisar fuentes" : "Latest attempt partial · review sources";
  if (data.pipelineStatus === "degraded") return es ? "Núcleo completo · fuentes opcionales degradadas" : "Core complete · optional sources degraded";
  return es ? "Operativo · alcance nativo" : "Operational · native scope";
}

function localizedReason(value: string, language: Language) {
  if (language === "en") return value;
  return value
    .replace(/official source/gi, "fuente oficial")
    .replace(/detection opportunity/gi, "oportunidad de detección")
    .replace(/confirmed exploitation/gi, "explotación confirmada")
    .replace(/priority technology/gi, "tecnología prioritaria")
    .replace(/critical CVSS/gi, "CVSS crítico")
    .replace(/source-backed defensive relevance/gi, "relevancia defensiva respaldada por la fuente");
}

function localizedAction(value: string, language: Language) {
  if (language === "en") return value;
  if (
    /inventory affected products.*verify exposure.*vendor/i.test(value)
  ) {
    return COPY.es.inventoryFallback;
  }
  return value;
}

function attentionItem(item: Vulnerability) {
  return item.cisaKev || item.knownExploited || item.knownRansomwareUse;
}

function Icon({
  name,
  size = 20,
}: {
  name:
    | "arrow"
    | "calendar"
    | "check"
    | "database"
    | "download"
    | "external"
    | "filter"
    | "pulse"
    | "refresh"
    | "search"
    | "shield"
    | "star"
    | "x";
  size?: number;
}) {
  const paths = {
    arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    database: (
      <>
        <ellipse cx="12" cy="5" rx="8" ry="3" />
        <path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7" />
      </>
    ),
    download: (
      <>
        <path d="M12 3v12m-5-5 5 5 5-5" />
        <path d="M5 21h14" />
      </>
    ),
    external: <path d="M14 4h6v6m0-6L10 14M8 6H4v14h14v-4" />,
    filter: <path d="M4 6h16M7 12h10m-7 6h4" />,
    pulse: <path d="M3 12h4l2-7 4 14 2-7h6" />,
    refresh: (
      <>
        <path d="M20 7v5h-5" />
        <path d="M19 12a7 7 0 1 0-2 5" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </>
    ),
    shield: <path d="M12 3 4 6v6c0 5 3.4 8.3 8 10 4.6-1.7 8-5 8-10V6l-8-3Zm-3 9 2 2 4-5" />,
    star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z" />,
    x: <path d="m6 6 12 12M18 6 6 18" />,
  };
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function Pipeline({
  language,
  status,
  dataMode,
}: {
  language: Language;
  status: DashboardData["pipelineStatus"];
  dataMode: DashboardData["dataMode"];
}) {
  const t = COPY[language];
  if (dataMode === "sites-native") return null;
  const state =
    dataMode === "repository-snapshot"
      ? language === "es"
        ? "Respaldo"
        : "Fallback"
      : dataMode === "official-backup"
        ? language === "es"
          ? "API oficial"
          : "Official API"
      : status === "degraded"
        ? language === "es"
          ? "Degradado"
          : "Degraded"
        : t.live;
  const steps = [
    [t.collect, "↓"],
    [t.normalize, "≡"],
    [t.score, "◇"],
    [t.publish, "↗"],
  ];
  return (
    <div className="pipeline" aria-label={t.operational}>
      <div className="section-label">{t.operational}</div>
      <div className="pipeline-steps">
        {steps.map(([label, glyph], index) => (
          <div className="pipeline-step" key={label}>
            <span className="pipeline-icon">{glyph}</span>
            <strong>{label}</strong>
            <small className={dataMode === "live" ? status : dataMode}>
              {state}
            </small>
            {index < steps.length - 1 ? (
              <span className="pipeline-arrow" aria-hidden="true">
                →
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function DataDelivery({
  data,
  language,
  now,
}: {
  data: DashboardData;
  language: Language;
  now: number | null;
}) {
  const stale = isStaleSnapshot(data.generatedAt, now);
  if (data.dataMode === "sites-native") return <SitesStatus data={data} language={language} now={now} compact />;
  const copy =
    language === "es"
      ? {
          label: "Estado de los datos",
          published: "Informe generado",
          recheck: "Nueva comprobación",
          daily: "Publicación prevista",
          live: "Conectado al repositorio",
          official: "Respaldo oficial activo",
          fallback: "Informe de respaldo verificado",
          stale: "El informe necesita actualizarse",
          note: "Actualización desde Sites a las 05:00 y recuperación a las 06:00 si falta el informe. El horario es Europe/Madrid; la puntualidad se comprueba con la publicación real.",
        }
      : {
          label: "Data status",
          published: "Report generated",
          recheck: "Next check",
          daily: "Expected publication",
          live: "Connected to the repository",
          official: "Official backup active",
          fallback: "Verified backup report",
          stale: "The report needs an update",
          note: "Sites update at 05:00, with recovery at 06:00 if the report is missing. Times use Europe/Madrid; timeliness is measured from actual publication.",
        };

  return (
    <section className={`delivery-card ${stale ? "stale" : ""}`}>
      <div className="delivery-heading">
        <span className="section-label">{copy.label}</span>
        <span className={`delivery-mode ${data.dataMode}`}>
          <i />
          {data.dataMode === "live" && !stale
            ? copy.live
            : data.dataMode === "official-backup"
              ? copy.official
            : data.dataMode === "repository-snapshot"
              ? copy.fallback
              : copy.stale}
        </span>
      </div>
      <div className="delivery-grid">
        <div>
          <span>{copy.published}</span>
          <strong>{formatDate(data.generatedAt, language, true)}</strong>
          <small>{formatRelative(data.generatedAt, language, now)}</small>
        </div>
        <div>
          <span>{copy.recheck}</span>
          <strong><RefreshCountdown value={data.nextRefreshAt} language={language} /></strong>
          <small>{language === "es" ? `cada ${data.refreshIntervalMinutes} min` : `every ${data.refreshIntervalMinutes} min`}</small>
        </div>
        <div>
          <span>{copy.daily}</span>
          <strong>{nextMadridRunLabel(now, language)}</strong>
          <small>{language === "es" ? "hora de Madrid" : "Madrid time"}</small>
        </div>
      </div>
      <p>{copy.note}</p>
    </section>
  );
}

function FreshnessBanner({
  data,
  language,
  now,
  refreshing,
  onRefresh,
}: {
  data: DashboardData;
  language: Language;
  now: number | null;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const stale = isStaleSnapshot(data.generatedAt, now);
  if (data.dataMode === "sites-native") {
    const state = sitesFreshness(data, now ?? Date.parse(data.lastFetchAt));
    const titles = language === "es" ? {
      current: "Informe disponible con fuentes degradadas", pending: "Falta confirmar el cierre de hoy",
      stale: "Datos antiguos · actualización pendiente", failed: "Última actualización fallida · datos conservados",
      unavailable: "Todavía no hay una recopilación válida",
    } : {
      current: "Report available with degraded sources", pending: "Today's daily close is still pending",
      stale: "Old data · update pending", failed: "Last update failed · previous data retained",
      unavailable: "No valid collection available yet",
    };
    return <aside className="freshness-banner limited" role="status"><span className="freshness-icon" aria-hidden="true">{state === "current" ? "i" : "!"}</span><div>
      <strong>{titles[state]}</strong>
      <p>{language === "es" ? "Última recopilación" : "Last collection"}: <time dateTime={data.generatedAt || undefined}>{sitesCollectedAt(data.generatedAt, language)}</time> · {language === "es" ? "hora de Madrid" : "Madrid time"}.</p>
      <p>{language === "es" ? "CISA KEV, NVD, EPSS, SANS y comunidad se consultan desde Sites, sin GitHub Actions. Objetivo diario 05:00 y recuperación 06:00, hora de Madrid. Cobertura reducida: GHSA y CTI original siguen fuera del alcance." : "Sites collects CISA KEV, NVD, EPSS, SANS and community signals without GitHub Actions. Daily target 05:00 and recovery 06:00, Madrid time. Reduced coverage: GHSA and original CTI remain outside scope."}{data.nativeRuntime?.lastError ? (language==="es"? ` ${data.nativeRuntime.lastError}` : " Check source health and the latest attempt.") : ""}</p>
    </div><button onClick={onRefresh} disabled={refreshing}>{refreshing ? COPY[language].refreshing : COPY[language].refresh}</button></aside>;
  }
  const limited = data.coverageState !== "sufficient" || data.pipelineStatus !== "operational" || data.publicationReliability?.coreComplete === false;
  if (data.dataMode === "live" && !stale && !limited) return null;
  if (data.dataMode === "live" && !stale && limited) {
    const gaps = data.sourceHealth.filter(source => source.status !== "healthy").map(source => source.label);
    return <aside className="freshness-banner limited" role="status">
      <span className="freshness-icon" aria-hidden="true">!</span>
      <div><strong>{language === "es" ? "Informe disponible con cobertura limitada" : "Report available with limited coverage"}</strong>
      <p>{language === "es" ? "La publicación es reciente, pero hay limitaciones de cobertura. Consulta Fuentes y las mediciones del cierre antes de usarla como informe completo." : "The publication is recent, but coverage is limited. Check Sources and close measurements before treating it as a complete report."}{gaps.length ? ` ${language === "es" ? "Fuentes afectadas" : "Affected sources"}: ${gaps.join(", ")}.` : ""}</p></div>
      <button onClick={onRefresh} disabled={refreshing}>{refreshing ? COPY[language].refreshing : COPY[language].refresh}</button>
    </aside>;
  }
  const copy =
    language === "es"
      ? data.dataMode === "official-backup"
        ? {
            title: "Respaldo oficial en uso",
            text: "El informe del repositorio no estaba disponible o actualizado. Mostramos NVD y CISA KEV, con EPSS cuando responde; el contexto editorial queda fuera.",
            action: "Comprobar ruta principal",
          }
        : data.dataMode === "repository-snapshot"
          ? {
              title: "Mostrando el último informe verificado",
              text: `No respondió ninguna fuente en vivo. Conservamos el informe del ${formatDate(data.generatedAt, language, true)} para no dejarte sin contexto.`,
              action: "Comprobar ahora",
            }
          : {
              title: "El informe necesita actualizarse",
              text: `La última publicación fue el ${formatDate(data.generatedAt, language, true)}. Los datos siguen visibles, pero deben tratarse como antiguos.`,
              action: "Actualizar",
            }
      : data.dataMode === "official-backup"
        ? {
            title: "Official backup in use",
            text: "The repository report was unavailable or out of date. NVD and CISA KEV are shown, with EPSS when available; editorial context is omitted.",
            action: "Check primary route",
          }
        : data.dataMode === "repository-snapshot"
          ? {
              title: "Showing the last verified report",
              text: `No live source responded. The ${formatDate(data.generatedAt, language, true)} report remains visible so the page still has context.`,
              action: "Check now",
            }
          : {
              title: "The report needs an update",
              text: `The last publication was ${formatDate(data.generatedAt, language, true)}. It remains visible but should be treated as old.`,
              action: "Refresh",
            };
  return (
    <aside className={`freshness-banner ${data.dataMode}`} role="status">
      <span className="freshness-icon" aria-hidden="true">!</span>
      <div>
        <strong>{copy.title}</strong>
        <p>{copy.text}</p>
      </div>
      <button onClick={onRefresh} disabled={refreshing}>
        <span className={refreshing ? "spinning" : ""}><Icon name="refresh" size={17} /></span>
        {refreshing ? COPY[language].refreshing : copy.action}
      </button>
    </aside>
  );
}

function RiskDistribution({
  data,
  language,
}: {
  data: DashboardData;
  language: Language;
}) {
  const t = COPY[language];

  const native = data.dataMode === "sites-native";
  const valid = !native || nativeSeverityDistributionValid(data);
  const total = valid ? data.distribution.reduce((sum, item) => sum + item.count, 0) : 0;
  return (
    <section className="paper-panel risk-panel" aria-labelledby="risk-title">
      <div className="panel-heading">
        <div>
          <span className="section-label" id="risk-title">
            {native ? (language==="es" ? "Severidad CVSS comunicada" : "Reported CVSS severity") : t.riskDistribution}
          </span>
          <span className="heading-stat">
            <strong>{native ? data.vulnerabilities.length : data.assessed}</strong> {t.assessed}
          </span>
        </div>
        {data.dataMode !== "sites-native" && <span className="threshold-stat">
          <strong>{data.aboveThreshold}</strong> {t.above}
        </span>}
      </div>
      {!valid ? <p role="status">{language === "es" ? "Distribución no disponible: los recuentos no coinciden con la muestra." : "Distribution unavailable: counts do not match the sample."}</p> : <div className="risk-bars">
        {data.distribution.map((item) => (
          <div className="risk-row" key={item.key}>
            <span className="risk-label">
              <i style={{ background: `var(--chart-${item.key.toLowerCase()}, ${item.color})` }} />
              {severityLabel(item.key, language)}
            </span>
            <span className="risk-track">
              <span
                className="risk-fill"
                style={{
                  width: `${share(item.count,total)}%`,
                  background: `var(--chart-${item.key.toLowerCase()}, ${item.color})`,
                }}
              />
            </span>
            <strong>{item.count}</strong>
            <span className="risk-percent">
              {total ? new Intl.NumberFormat(language === "es" ? "es-ES" : "en-GB", {style:"percent",minimumFractionDigits:1,maximumFractionDigits:1}).format(item.count / total) : "—"}
            </span>
          </div>
        ))}
      </div>}
    </section>
  );
}

function recordDate(item: Vulnerability, language:Language, short=false) {
  return item.sourceName==="CISA KEV JSON" ? (language==="es"?"Alta KEV · ":"KEV added · ")+(item.kevDateAdded ?? "—") : formatDate(item.publishedAt,language,short);
}

function PriorityCard({
  checked,
  native,
  item,
  language,
  onOpen,
}: {
  item: Vulnerability;
  language: Language;
  checked: boolean;
  native: boolean;
  onOpen: () => void;
}) {
  const t = COPY[language];
  return (
    <article className="priority-card">
      <div className="priority-ribbon">
        <span aria-hidden="true">△</span>
        {t.topPriority}
      </div>
      <button className="priority-title-button" onClick={onOpen}>
        <span>{item.id}</span>
      </button>
      <div className="priority-score-row">
        <ScoreEvidence item={item} language={language} native={native} />
        <div>
          <h2>{item.title}</h2>
        </div>
      </div>
      <div className="priority-facts">

        <span>
          <i>⌁</i>
          {item.cisaKev ? "CISA KEV" : checked ? (native ? (language === "es" ? "No constaba en esta edición" : "Not listed in this edition") : t.notKev) : (native ? (language === "es" ? "KEV sin verificar" : "KEV unverified") : "KEV —")}
        </span>
        <span>
          <i>◎</i>
          {item.knownExploited ? t.exploited : checked ? (native ? (language==="es"?"Sin señal KEV/explotación en esta edición":"No KEV/exploitation signal in this edition") : t.noConfirmed) : (language==="es"?"Sin verificar":"Unverified")}
        </span>
        <span>
          <i>□</i>
          {recordDate(item, language, true)}
        </span>
      </div>
      <p>{deadlineLabel(item.cisaDueDate, language)}{native && item.cisaDueDate && !deadlineLabel(item.cisaDueDate, language).includes("CISA") ? " · CISA" : ""}{item.triageRequired ? (native ? (language === "es" ? " · Triaje forense indicado por CISA" : " · Forensic triage indicated by CISA") : (language === "es" ? " · Triaje forense requerido" : " · Forensics triage required")) : ""}</p>
      <p className="priority-summary">{item.summary}</p>
      <div className="priority-footer">
        <button className="text-action" onClick={onOpen}>
          {t.details} <Icon name="arrow" size={17} />
        </button>
        <a href={item.sourceUrl} target="_blank" rel="noreferrer">
          {t.primarySource} <Icon name="external" size={16} />
        </a>
      </div>
    </article>
  );
}

const nativeScopeSource=(source:SourceHealth)=>source.source!=="github_advisories";
const excludedNativeSource=(source:SourceHealth)=>source.source==="github_advisories"&&source.error==="Not collected in the Sites-native phase";
const outsideScopeLabel=(language:Language)=>language==="es"?"Fuera del alcance":"Out of scope";

function sourceDisplayLabel(source: SourceHealth, language: Language) {
  return language === "en" && excludedNativeSource(source)
    ? "GitHub Advisories · outside independent collection scope"
    : source.label;
}

function MetricStrip({
  data,
  language,
  now,
}: {
  data: DashboardData;
  language: Language;
  now: number | null;
}) {
  const t = COPY[language];
  const measured=data.dataMode==="sites-native"?data.sourceHealth.filter(nativeScopeSource):data.sourceHealth;
  const core = measured.filter((source) => source.required);
  const optional = measured.filter((source) => !source.required);
  const coreHealthy = core.filter((source) =>
    hasRecentHealthyRun(source, now,data.dataMode==="sites-native"),
  ).length;
  const optionalHealthy = optional.filter((source) =>
    hasRecentHealthyRun(source, now,data.dataMode==="sites-native"),
  ).length;
  return (
    <section className="metric-strip" aria-label={t.runSummary}>
      <div className="metric">
        <span className="metric-icon blue">
          <Icon name="database" />
        </span>
        <strong>{data.assessed}</strong>
        <span>{t.assessed}</span>
      </div>
      <div className="metric">
        <span className="metric-icon orange">
          <Icon name="pulse" />
        </span>
        <strong>{data.aboveThreshold}</strong>
        <span>{t.above}</span>
      </div>
      <div className="metric">
        <span className="metric-icon green">
          <Icon name="shield" />
        </span>
        <strong>
          {coreHealthy}/{core.length}
        </strong>
        <span>{t.core}</span>
      </div>
      <div className="metric">
        <span className="metric-icon green">
          <Icon name="pulse" />
        </span>
        <strong>{optionalHealthy}/{optional.length}</strong>
        <span>{t.optional} · {t.healthy}</span>
      </div>
    </section>
  );
}

function SourceRail({
  sources,
  language,
  now,
}: {
  sources: SourceHealth[];
  language: Language;
  now: number | null;
}) {
  const t = COPY[language];
  return (
    <section className="paper-panel source-rail" aria-labelledby="source-rail-title">
      <div className="panel-heading">
        <span className="section-label" id="source-rail-title">
          {t.sourceHealth}
        </span>
        <span className="panel-note">{t.sourceFreshness}</span>
      </div>
      <div className="source-rail-grid">
        {sources.map((source) => (
          <a
            className="source-rail-item"
            href={SOURCE_URLS[source.source] ?? "#"}
            key={source.source}
            target="_blank"
            rel="noreferrer"
          >
            <span className="source-monogram">
              {SOURCE_SHORT_LABELS[source.source]?.slice(0, 2) ??
                source.label.slice(0, 2)}
            </span>
            <span>
              <strong>
                {SOURCE_SHORT_LABELS[source.source] ?? source.label}
              </strong>
              <small>
                <i className={`health-dot ${source.status}`} />
                {excludedNativeSource(source)?outsideScopeLabel(language):source.status === "healthy"
                  ? formatRelative(source.finishedAt, language, now)
                  : statusLabel(source.status, language)}
              </small>
            </span>
          </a>
        ))}
      </div>
    </section>
  );
}

function HistoryChart({
  history,
  language,
  native = false,
}: {
  history: HistoryPoint[];
  language: Language;
  native?: boolean;
}) {
  const t = COPY[language];
  if (history.length < 2) {
    const point = history[0];
    const copy =
      language === "es"
        ? {
            title: "Histórico sin fabricar",
            text: native ? "Sites muestra únicamente los cierres diarios contrastados con su archivo. Todavía no hay dos días confirmados para representar una tendencia." : "El repositorio conserva el histórico diario, pero todavía no publica una serie de datos acotada para esta gráfica. Mostramos solo el punto actual en vez de inventar una tendencia.",
            open: "Abrir archivo diario",
          }
        : {
            title: "History without guesswork",
            text: native ? "Sites shows only daily closes verified against their archives. Two confirmed days are needed to display a trend." : "The repository preserves its daily archive, but it does not yet publish a bounded feed for this chart. Only the current point is shown instead of inventing a trend.",
            open: "Open daily archive",
          };
    return (
      <section className="paper-panel history-panel history-empty">
        <div>
          <span className="section-label">{copy.title}</span>
          <p>{copy.text}</p>
        </div>
        {point ? (
          <div className="history-current-point">
            <span>{point.date}</span>
            <strong>{point.assessed}</strong>
            <small>{t.assessed}</small>
            <b>{point.aboveThreshold} {t.above}</b>
          </div>
        ) : null}
        <a
          href={native ? "/api/export?format=json" : "https://github.com/JimBLogic/CyberDailyLog/tree/main/reports/archive"}
          target="_blank"
          rel="noreferrer"
        >
          {copy.open} <Icon name="external" size={15} />
        </a>
      </section>
    );
  }
  const width = 760;
  const height = 260;
  const padX = 40;
  const padY = 30;
  const maximum = native ? Math.max(10, Math.ceil(Math.max(...history.map(point => point.aboveThreshold), 1) / 10) * 10) : Math.max(...history.map((point) => point.assessed), 1);
  const dayNumber = (date: string) => Date.parse(`${date}T12:00:00Z`) / 86_400_000;
  const firstDay=dayNumber(history[0].date), lastDay=dayNumber(history[history.length-1].date);
  const gap = (index:number) => native && index>0 && dayNumber(history[index].date)-dayNumber(history[index-1].date)>1;
  const x = (index: number) =>
    padX + (native ? (dayNumber(history[index].date)-firstDay)/Math.max(lastDay-firstDay,1) : index/Math.max(history.length-1,1)) * (width-padX*2);
  const y = (value: number) =>
    height - padY - (value / maximum) * (height - padY * 2);
  const assessedPath = history
    .map((point, index) => `${index && !gap(index) ? "L" : "M"} ${x(index)} ${y(point.assessed)}`)
    .join(" ");
  const abovePath = history
    .map(
      (point, index) =>
        `${index && !gap(index) ? "L" : "M"} ${x(index)} ${y(point.aboveThreshold)}`,
    )
    .join(" ");
  return (
    <section className="paper-panel history-panel">
      <div className="panel-heading">
        <div>
          <span className="section-label">{t.historical}</span>
          <p>{native ? (language === "es" ? "Cierres verificados de los últimos 30 días naturales: CVE sobre el umbral en cada muestra diaria (máximo 160 evaluados). Los huecos significan archivos no verificados, no cero CVE. El tamaño de cada muestra figura en la tabla." : "Verified closes from the last 30 calendar days: CVEs above threshold in each daily sample (at most 160 assessed). Gaps mean unverified archives, not zero CVEs. Sample sizes are in the table.") : t.historicalText}</p>
        </div>
        <div className="chart-legend">
          {!native ? <span><i className="legend-blue" />{t.assessed}</span> : null}
          <span><i className="legend-red" />{t.above}</span>
        </div>
      </div>
      <svg
        className="history-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${t.historical}: ${history.length} ${t.points}`}
      >
        {(native ? [0, 0.2, 0.4, 0.6, 0.8, 1] : [0, 0.25, 0.5, 0.75, 1]).map((ratio) => (
          <g key={ratio}>
            <line
              x1={padX}
              y1={y(maximum * ratio)}
              x2={width - padX}
              y2={y(maximum * ratio)}
              className="chart-grid-line"
            />
            <text x={4} y={y(maximum * ratio) + 4} className="chart-label">
              {compactNumber(Math.round(maximum * ratio), language)}
            </text>
          </g>
        ))}
        {!native ? <path d={assessedPath} className="chart-line assessed-line" /> : null}
        <path d={abovePath} className="chart-line above-line" />
        {history.map((point, index) => (
          <g key={point.date}>
            {!native ? <circle
              cx={x(index)}
              cy={y(point.assessed)}
              r="4"
              className="chart-dot assessed-dot"
            >
              <title>{`${point.date}: ${point.assessed} ${t.assessed}`}</title>
            </circle> : null}
            <circle
              cx={x(index)}
              cy={y(point.aboveThreshold)}
              r="4"
              className="chart-dot above-dot"
            >
              <title>{`${point.date}: ${point.aboveThreshold} ${t.above}`}</title>
            </circle>
            {(index === 0 || index === history.length - 1 || (native ? (dayNumber(point.date)-firstDay)%5===0 && lastDay-dayNumber(point.date)>=4 : index%5===0 && history.length-1-index>=4)) ? <text
              x={x(index)}
              y={height - 6}
              textAnchor="middle"
              className="chart-label chart-date"
            >
              {language === "es" ? point.date.slice(8)+"/"+point.date.slice(5,7) : point.date.slice(5).replace("-", "/")}
            </text> : null}
          </g>
        ))}
      </svg>
      <details className="history-data">
        <summary>{language === "es" ? "Consultar los datos de la gráfica" : "View chart data"}</summary>
        <div className="table-scroll" role="region" tabIndex={0} aria-label={language === "es" ? "Tabla del histórico diario" : "Daily history table"}>
          <table><caption>{language === "es" ? "Valores del histórico diario" : "Daily history values"}</caption>
            <thead><tr><th scope="col">{language === "es" ? "Fecha" : "Date"}</th><th scope="col">{t.assessed}</th><th scope="col">{t.above}</th><th scope="col">{t.status}</th></tr></thead>
            <tbody>{history.map(point => <tr key={point.date}><th scope="row">{point.date}</th><td>{point.assessed}</td><td>{point.aboveThreshold}</td><td>{point.degraded ? (native ? (language === "es" ? "Cierre válido · fuentes degradadas" : "Valid close · source degradation") : (language === "es" ? "Degradado" : "Degraded")) : (native ? (language === "es" ? "Cierre válido · operativo" : "Valid close · operational") : (language === "es" ? "Operativo" : "Operational"))}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

function SourceArtwork({ community = false }: { community?: boolean }) {
  return (
    <div className="source-artwork signal-symbol" aria-hidden="true">
      <Icon name={community ? "pulse" : "shield"} size={28} />
    </div>
  );
}

function SignalDesk({
  data,
  language,
}: {
  data: DashboardData;
  language: Language;
}) {
  const t = COPY[language];

  const collectedAnalysts =
    data.analystBriefs.length > 0
      ? data.analystBriefs
      : data.humanContext
        ? [data.humanContext]
        : [];
  const analysts = data.dataMode === "sites-native" ? collectedAnalysts : [
    {
      title: SALITY_RADAR[language].title,
      sourceName: "CrowdStrike · DOJ/FBI",
      author: null,
      excerpt: SALITY_RADAR[language].excerpt,
      sourceUrl: SALITY_SOURCE,
      publishedAt: "2026-09-01T00:00:00Z",
    },
    ...collectedAnalysts.filter((item) => item.sourceUrl !== SALITY_SOURCE),
  ];
  const community =
    data.communitySignals.length > 0
      ? data.communitySignals
      : data.communityPulse
        ? [data.communityPulse]
        : [];
  const communityHealth = data.sourceHealth.find(item => item.source === "hacker_news");
  const communityChecked = communityHealth?.status === "healthy";
  return (
    <section className="signal-desk" aria-labelledby="signal-desk-title">
      <div className="signal-desk-heading">
        <div>
          <span className="eyebrow">{t.signalDesk}</span>
          <h2 id="signal-desk-title">{t.signalDeskTitle}</h2>
          <p>{t.signalDeskText}</p>
        </div>
        <div className="original-language-note">
          <strong>{t.originalSource}</strong>
          <span>{t.originalSourceNote}</span>
        </div>
      </div>
      <div className="signal-columns">
        <div className="signal-column">
          <div className="signal-column-title">
            <span>{t.analystBriefs}</span>
            <strong>{analysts.length}</strong>
          </div>
          <div className="signal-list">
            {analysts.map((item, index) => (
              <article
                className={`signal-card analyst-signal ${index === 0 ? "featured" : ""}`}
                key={`${item.sourceUrl}-${item.publishedAt}`}
              >
                <SourceArtwork />
                <div className="signal-card-copy">
                  <span className="context-kicker">
                    {item.sourceUrl === SALITY_SOURCE
                      ? t.verifiedSummary
                      : t.humanContext}
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.excerpt}</p>
                  <div className="signal-meta">
                    <span>
                      {item.sourceName} ·{" "}
                      {formatDate(item.publishedAt, language, true)}
                    </span>
                    <div className="signal-links">
                      <a href={item.sourceUrl} target="_blank" rel="noreferrer">
                        {t.readSource} <Icon name="external" size={14} />
                      </a>
                      {item.sourceUrl === SALITY_SOURCE ? (
                        <a href={SALITY_DOJ_SOURCE} target="_blank" rel="noreferrer">
                          {t.officialAction} <Icon name="external" size={14} />
                        </a>
                      ) : null}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
        <div className="signal-column community-column">
          <div className="signal-column-title">
            <span>{t.communitySignals}</span>
            <strong>{community.length}</strong>
          </div>
          <div className="signal-list">
            {community.length === 0 ? <article className="community-empty">
              <SourceArtwork community />
              <div>
                <span className="context-kicker">{language === "es" ? "Hacker News · última recopilación" : "Hacker News · latest collection"}</span>
                <h3>{communityChecked
                  ? (language === "es" ? "Sin señales que cumplan los filtros" : "No qualifying community signals")
                  : (language === "es" ? "Sin señales comunitarias verificables en esta edición" : "No verifiable community signals in this edition")}</h3>
                <p>{communityChecked
                  ? (language === "es" ? `${communityHealth.itemsReceived} entradas revisadas; ninguna seleccionada para este informe. La fuente respondió correctamente.` : `${communityHealth.itemsReceived} entries reviewed; none selected for this report. The source responded successfully.`)
                  : (language === "es" ? "Esta edición no conserva señales comunitarias válidas. Consulta Fuentes para comprobar su estado." : "This edition contains no valid community signals. Check Sources for collection status.")}</p>
                <dl>
                  <div><dt>{language === "es" ? "Selección" : "Selection"}</dt><dd>{language === "es" ? "Relevancia en seguridad y actividad suficiente" : "Security relevance and sufficient engagement"}</dd></div>
                  <div><dt>{language === "es" ? "Edición" : "Edition"}</dt><dd>{formatDate(data.generatedAt, language)}</dd></div>
                </dl>
                <a href="https://news.ycombinator.com/" target="_blank" rel="noreferrer">{language === "es" ? "Explorar Hacker News" : "Explore Hacker News"} <Icon name="external" size={14} /></a>
                <small>{t.verify}</small>
              </div>
            </article> : null}
            {community.map((item, index) => (
              <article
                className={`signal-card community-signal ${index === 0 ? "featured" : ""}`}
                key={`${item.discussionUrl}-${item.publishedAt}`}
              >
                <SourceArtwork community />
                <div className="signal-card-copy">
                  <span className="context-kicker">{t.community}</span>
                  <h3>{item.title}</h3>
                  <p>{t.verify}</p>
                  <div className="community-metrics">
                    <span>
                      <strong>{item.score}</strong> {t.points}
                    </span>
                    <span>
                      <strong>{item.comments}</strong> {t.comments}
                    </span>
                  </div>
                  <div className="signal-meta">
                    <span>{item.sourceName} · {formatDate(item.publishedAt, language, true)}</span>
                    <a
                      href={item.discussionUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t.openDiscussion} <Icon name="external" size={14} />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function InterviewProof({
  data,
  language,
}: {
  data: DashboardData;
  language: Language;
}) {
  const t = COPY[language];
  const cards = [
    [t.proofProblem, t.proofProblemText, "01"],
    [t.proofBuild, t.proofBuildText, "02"],
    [t.proofResult, t.proofResultText, "03"],
  ];
  return (
    <section className="interview-proof">
      <div className="proof-story">
        <span className="eyebrow">{t.interviewEyebrow}</span>
        <h2>{t.interviewTitle}</h2>
        <blockquote>{t.interviewQuote}</blockquote>
        <div className="proof-cards">
          {cards.map(([title, text, number]) => (
            <article key={title}>
              <span>{number}</span>
              <strong>{title}</strong>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </div>
      <aside className="automation-card">
        <span className="section-label">{t.dailyAutomation}</span>
        <div>
          <span>{t.primaryRun}</span>
          <strong>05:00</strong>
          <small>{t.madridTime}</small>
        </div>
        <div>
          <span>{t.recoveryRun}</span>
          <strong>06:00</strong>
          <small>{t.madridTime}</small>
        </div>
        <div>
          <span>{t.generatedOutputs}</span>
          <strong>5</strong>
          <small>{t.outputKinds}</small>
        </div>
        <p className="automation-window-note">{t.scheduleWindow}</p>
        <a
          href={`${data.repositoryUrl}/actions/workflows/daily-intelligence.yml`}
          target="_blank"
          rel="noreferrer"
        >
          {t.openWorkflow} <Icon name="external" size={15} />
        </a>
      </aside>
    </section>
  );
}

function useTriageFilters() {
  const [query, setQuery] = useState("");
  const [severity, setSeverity] = useState<Severity | "ALL">("ALL");
  const [queue, setQueue] = useState<Queue>("all");
  const [watchOnly, setWatchOnly] = useState(false);
  const [sort, setSort] = useState<"priority" | "newest" | "cvss">("priority");
  function reset(next: Queue = "all") {
    setQuery(""); setSeverity("ALL"); setQueue(next); setWatchOnly(false); setSort("priority");
  }
  return {query, setQuery, severity, setSeverity, queue, setQueue, watchOnly, setWatchOnly, sort, setSort, reset};
}

function VulnerabilityList({
  filters,
  data,
  language,
  watchlist,
  onWatchlist,
  onOpen,
}: {
  data: DashboardData;
  language: Language;
  watchlist: Set<string>;
  onWatchlist: (id: string) => void;
  filters: ReturnType<typeof useTriageFilters>;
  onOpen: (item: Vulnerability) => void;
}) {
  const t = COPY[language];
  const {query,setQuery,severity,setSeverity,queue,setQueue,watchOnly,setWatchOnly,sort,setSort,reset}=filters;
  const attention=queue==="attention", checked=kevAvailable(data);
  const searchRef = useRef<HTMLInputElement>(null);
  const watchFilterRef = useRef<HTMLButtonElement>(null);
  const severityOptions = useMemo(() => availableSeverityOptions(data.vulnerabilities), [data.vulnerabilities]);
  const activeSeverity = resolveSeverityFilter(severity, severityOptions);
  useEffect(() => {
    if (activeSeverity === severity) return;
    const frame = window.requestAnimationFrame(() => setSeverity("ALL"));
    return () => window.cancelAnimationFrame(frame);
  }, [activeSeverity, severity, setSeverity]);
  const items = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return data.vulnerabilities
      .filter((item) => activeSeverity === "ALL" || item.severity === activeSeverity)
      .filter((item) => inQueue(item,queue,checked))
      .filter((item) => !watchOnly || watchlist.has(item.id))
      .filter(
        (item) =>
          !needle ||
          [item.id, item.title, item.summary, ...item.products]
            .join(" ")
            .toLowerCase()
            .includes(needle),
      )
      .sort((a, b) => {
        if (sort === "newest") {
          return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
        }
        if (sort === "cvss") {
          return (boundedDisplayScore(b.cvssScore) ? b.cvssScore : -1) - (boundedDisplayScore(a.cvssScore) ? a.cvssScore : -1);
        }
        return reviewPriorityOrder(a,b);
      });
  }, [activeSeverity, queue, checked, data.vulnerabilities, query, sort, watchOnly, watchlist]);

  return (
    <section className="view-section">
      <div className="view-heading">
        <div>
          <span className="eyebrow">{t.eyebrow}</span>
          <h1>{t.allIntel}</h1>
          <p>{data.dataMode === "sites-native" ? (language === "es" ? "Busca y clasifica hasta 160 avisos de la recopilación directa en Sites." : "Search and triage up to 160 advisories collected directly by Sites.") : t.intelIntro}</p>
        </div>
        <div className="export-actions">
          <a className="button secondary compact" aria-describedby="export-scope" href="/api/export?format=json">
            <Icon name="download" size={17} /> {t.exportJson}
          </a>
          <a className="button secondary compact" aria-describedby="export-scope" href="/api/export?format=csv">
            <Icon name="download" size={17} /> {t.exportCsv}
          </a>
        </div>
      </div>
      <p className="export-scope" id="export-scope">{language === "es" ? "Las exportaciones incluyen todos los avisos de esta selección, sin aplicar filtros." : "Exports include every advisory in this selection, without applying filters."}</p>
      <div className="filter-bar">
        <label className="search-field">
          <span className="sr-only">{t.search}</span>
          <Icon name="search" size={18} />
          <input
            ref={searchRef}
            type="search"
            maxLength={200}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t.search}
          />
        </label>
        <label className="select-field">
          <span className="sr-only">{t.allSeverities}</span>
          <select
            value={activeSeverity}
            aria-describedby="severity-scope"
            onChange={(event) =>
              setSeverity(event.target.value as Severity | "ALL")
            }
          >
            <option value="ALL">{t.allSeverities} ({data.vulnerabilities.length})</option>
            {severityOptions.map(({ severity: value, count }) => (
              <option value={value} key={value}>
                {severityLabel(value, language)} ({count})
              </option>
            ))}
          </select>
        </label>
        <button
          className={`filter-toggle ${attention ? "active" : ""}`}
          onClick={() => setQueue(attention ? "all" : "attention")}
          disabled={!checked && !attention && !data.immediateAttentionCount}
          aria-pressed={attention}
        >
          <Icon name="filter" size={17} /> {t.attentionOnly}
        </button>
        {data.dataMode==="sites-native" && <button type="button" className={`filter-toggle ${queue==="critical" ? "active" : ""}`}
          aria-pressed={queue==="critical"} disabled={!checked && queue!=="critical"}
          onClick={()=>setQueue(queue==="critical"?"all":"critical")}>
          {language==="es"?"CVSS ≥9 fuera de KEV":"CVSS ≥9 outside KEV"}
        </button>}
        <button
          ref={watchFilterRef}
          className={`filter-toggle ${watchOnly ? "active" : ""}`}
          onClick={() => setWatchOnly((value) => !value)}
          aria-pressed={watchOnly}
        >
          <Icon name="star" size={17} /> {t.watchlistOnly}
        </button>
        <div className="sort-group" role="group" aria-label={t.sort}>
          {(["priority", "newest", "cvss"] as const).map((value) => (
            <button
              className={sort === value ? "active" : ""}
              onClick={() => setSort(value)}
              aria-pressed={sort === value}
              key={value}
            >
              {t[value]}
            </button>
          ))}
        </div>
      </div>
      <div className="list-summary" role="status" aria-live="polite">
        <span>{t.showing} <strong>{items.length}</strong> / {data.vulnerabilities.length} {t.items}</span>
        <span className="dataset-scope" id="severity-scope">{language === "es" ? "CVSS = severidad técnica. Prioridad = orden de revisión (0–10); no es CVSS. EPSS = probabilidad a 30 días. Los filtros usan la categoría comunicada por la fuente." : "CVSS = technical severity. Priority = review ranking (0–10), not CVSS. EPSS = 30-day probability. Filters use the source-reported category."}</span>
        {(query || severity !== "ALL" || queue !== "all" || watchOnly) ? (
          <button type="button" className="reset-filters" onClick={() => { reset(); searchRef.current?.focus(); }}>
            {language === "es" ? "Limpiar filtros" : "Clear filters"}
          </button>
        ) : null}
      </div>
      <div className="vulnerability-list">
        {items.map((item) => (
          <article className="vulnerability-row" key={item.id}>
            <button
              className={`watch-button ${watchlist.has(item.id) ? "active" : ""}`}
              onClick={() => { if (watchOnly) watchFilterRef.current?.focus(); onWatchlist(item.id); }}
              aria-label={`${watchlist.has(item.id) ? t.unwatch : t.watch}: ${item.id}`}
              aria-pressed={watchlist.has(item.id)}
              title={watchlist.has(item.id) ? t.unwatch : t.watch}
            >
              <Icon name="star" size={18} />
            </button>
            <ScoreEvidence item={item} language={language} native={data.dataMode === "sites-native"} />
            <button className="vulnerability-main" aria-label={`${t.details}: ${item.id} — ${item.title}`} onClick={() => onOpen(item)}>
              <span className="vulnerability-id">{item.id}</span>
              <strong>{item.title}</strong>
              <span className="vulnerability-summary">{item.summary}</span>
              <span className="vulnerability-meta">
                <span>EPSS {percent(item.epssScore, language)}{percent(item.epssScore, language) === "—" ? (language === "es" ? " (sin dato)" : " (unknown)") : ""}</span>
                <i />
                {item.sourceName}
                <i />
                {recordDate(item, language, true)}
              </span>
            </button>
            <div className="vulnerability-flags">
              {item.cisaDueDate ? <span className="flag critical">{deadlineLabel(item.cisaDueDate, language)}{data.dataMode === "sites-native" && !deadlineLabel(item.cisaDueDate, language).includes("CISA") ? " · CISA" : ""}</span> : null}
              {item.triageRequired ? <span className="flag critical">{data.dataMode === "sites-native" ? (language === "es" ? "Triaje indicado por CISA" : "Triage indicated by CISA") : (language === "es" ? "Triaje requerido" : "Triage required")}</span> : null}
              {item.cisaKev ? <span className="flag critical">KEV{item.kevDateAdded ? ` · ${item.kevDateAdded}` : ""}</span> : null}
              {item.knownExploited ? <span className="flag critical">{t.exploited}</span> : null}
              {item.knownRansomwareUse ? <span className="flag critical">{t.ransomware}</span> : null}
              {!attentionItem(item) ? <span className="flag neutral">{checked ? (data.dataMode === "sites-native" ? (language === "es" ? "Sin señal KEV/explotación en esta edición" : "No KEV/exploitation signal in this edition") : t.noConfirmed) : (language==="es"?"KEV sin verificar":"KEV unverified")}</span> : null}
            </div>
          </article>
        ))}
        {!items.length ? <div className="empty-state">{!data.generatedAt ? (language==="es"?"Muestra no disponible":"Sample unavailable") :
          queue==="critical" && !checked ? (language==="es"?"Falta verificar KEV. Cambia a la muestra completa para revisar CVSS.":"KEV unverified. Browse the full sample to review CVSS.") :
          !data.vulnerabilities.length ? (language==="es"?"Muestra vacía":"Empty sample") : t.empty}</div> : null}
      </div>
    </section>
  );
}

function SourcesView({
  data,
  language,
  now,
}: {
  data: DashboardData;
  language: Language;
  now: number | null;
}) {
  const t = COPY[language];
  const maxLatency = Math.max(...data.sourceHealth.map((source) => source.durationMs), 1);
  const measured=data.dataMode==="sites-native"?data.sourceHealth.filter(nativeScopeSource):data.sourceHealth;
  const currentSources = measured.filter((source) =>
    hasRecentHealthyRun(source, now,data.dataMode==="sites-native"),
  );
  const gapSources = measured.filter(
    (source) => !hasRecentHealthyRun(source, now,data.dataMode==="sites-native"),
  );
  const currentCore = currentSources.filter((source) => source.required).length;
  const currentOptional = currentSources.filter((source) => !source.required).length;
  return (
    <section className="view-section">
      <div className="view-heading">
        <div>
          <span className="eyebrow">{t.sourceHealth}</span>
          <h1>{t.sourceOperations}</h1>
          <p>{data.dataMode==="sites-native" ? (language==="es"?"NVD y KEV sostienen el cierre. EPSS aporta una estimación. SANS ISC y Hacker News son contexto.":"NVD and KEV underpin the close. EPSS adds an estimate. SANS ISC and Hacker News provide context.") : t.sourceIntro}</p>
        </div>
        <div className={`pipeline-state ${data.pipelineStatus}`}>
          <i /> {data.dataMode === "sites-native" ? nativeHealthLabel(data, language) : pipelineLabel(data.pipelineStatus, language)}
        </div>
      </div>
      <div className="source-summary-grid">
        <div className="summary-tile">
          <span>{t.required}</span>
          <strong>{measured.filter((source) => source.required).length}</strong>
          <small>{currentCore} {currentCore === 1 ? t.healthySingle : t.healthy}</small>
        </div>
        <div className="summary-tile">
          <span>{t.optionalLabel}</span>
          <strong>{measured.filter((source) => !source.required).length}</strong>
          <small>{currentOptional} {currentOptional === 1 ? t.healthySingle : t.healthy}{data.dataMode==="sites-native"?(language==="es"?" · GHSA fuera del alcance":" · GHSA out of scope"):""}</small>
        </div>
        <div className="summary-tile">
          <span>{t.received}</span>
          <strong>{compactNumber(data.sourceHealth.reduce((sum, source) => sum + source.itemsReceived, 0), language)}</strong>
          <small>{data.dataMode === "sites-native" ? (language === "es" ? "Registros de distintos tipos; no son CVE únicas" : "Different record types; not unique CVEs") : t.coverage}</small>
        </div>
        <div className="summary-tile">
          <span>{t.latency}</span>
          <strong>{(data.sourceHealth.reduce((sum, source) => sum + source.durationMs, 0) / 1000).toFixed(1)}s</strong>
          <small>{t.totalCollectorTime}</small>
        </div>
      </div>
      <section className="resilience-panel" aria-labelledby="resilience-title">
        <div className="resilience-heading">
          <span className="section-label" id="resilience-title">{t.resiliencePath}</span>
          <p>{data.dataMode==="sites-native" ? (language==="es"?"El panel lee el informe guardado en Sites. Visitarlo no inicia una recopilación.":"The dashboard reads a saved Sites report. Visits do not start collection.") : t.resilienceText}</p>
        </div>
        <ol className="delivery-chain">
          {data.deliveryChain.map((attempt, index) => (
            <li className={attempt.status} key={attempt.id}>
              <span className="delivery-step">{String(index + 1).padStart(2, "0")}</span>
              <a href={data.dataMode==="sites-native"?"/api/dashboard":attempt.url} target="_blank" rel="noreferrer">
                <strong>{deliveryLabel(attempt.id, language)}</strong>
                <small>{deliveryStatusLabel(attempt.status, language)}</small>
                {attempt.reason && attempt.status !== "skipped" ? (
                  <em>
                    {attempt.reason}
                    {attempt.retryAt && parseTimestamp(attempt.retryAt) !== null
                      ? ` · ${language === "es" ? "reintento" : "retry"} ${formatDate(attempt.retryAt, language, true)}`
                      : ""}
                  </em>
                ) : null}
              </a>
            </li>
          ))}
        </ol>
      </section>
      <section className="coverage-audit" aria-labelledby="coverage-audit-title">
        <div className="coverage-audit-heading">
          <span className="section-label" id="coverage-audit-title">{t.coverageLimits}</span>
          <p>{t.coverageLimitsText}</p>
        </div>
        <div className="coverage-audit-grid">
          <article className={`coverage-status confidence-${data.coverageConfidence}`}>
            <span>{t.coverageConfidence}</span>
            <strong>
              {{ high: t.confidenceHigh, medium: t.confidenceMedium, low: t.confidenceLow }[data.coverageConfidence]}
            </strong>
            <p>
              {data.dataMode==="sites-native" ? (coreSourcesComplete(data.sourceHealth) ?
                (language==="es"?"CISA y NVD disponibles. Muestra limitada a 160 CVE.":"CISA and NVD available. Sample capped at 160 CVEs.") : t.insufficientCoverage) : { sufficient: t.sufficientCoverage, limited: t.limitedCoverage, insufficient: t.insufficientCoverage }[data.coverageState]}
            </p>
            <small>{currentSources.length} / {measured.length} {language === "es" ? "fuentes al día" : "sources current"}</small>
          </article>
          <article className={`coverage-status ${gapSources.length ? "gap" : "available"}`}>
            <span>{t.intelligenceGaps}</span>
            <strong>{gapSources.length}</strong>
            <p>
              {gapSources.length
                ? gapSources.length === 1
                  ? t.gapSource
                  : t.gapSources
                : t.noGaps}
            </p>
            {gapSources.length ? <small>{gapSources.map((source) => source.label).join(" · ")}</small> : null}
          </article>
          <div className="coverage-lanes" aria-label={t.sourceUse}>
            {(["evidence", "expert", "community"] as SourceTrustLane[]).map((lane) => (
              <span className={`trust-lane ${lane}`} key={lane}>
                <i /> {trustLaneLabel(lane, language)}
              </span>
            ))}
            <p>{t.coverageCaveat}</p>
          </div>
        </div>
      </section>
      <div className="source-table" role="region" tabIndex={0} aria-label={t.sourceOperations}>
        <div className="source-table-head" aria-hidden="true">
          <span>{t.sources}</span>
          <span>{t.status}</span>
          <span>{t.received}</span>
          <span>{t.accepted}</span>
          <span>{t.latency}</span>
        </div>
        {data.sourceHealth.map((source) => {
          const profile = SOURCE_PROFILES[source.source];
          const freshness = sourceFreshness(source, now,data.dataMode==="sites-native");
          const freshnessClass = freshness === "fresh"
            ? "healthy"
            : freshness === "aging"
              ? "degraded"
              : "failed";
          return (
            <a
              className="source-table-row"
              href={SOURCE_URLS[source.source] ?? data.repositoryUrl}
              target="_blank"
              rel="noreferrer"
              key={source.source}
            >
              <span className="source-name-cell">
                <b>{SOURCE_SHORT_LABELS[source.source]?.slice(0, 2) ?? source.label.slice(0, 2)}</b>
                <span>
                  <strong>{sourceDisplayLabel(source, language)}</strong>
                  <small>
                    {excludedNativeSource(source)?outsideScopeLabel(language):source.required ? t.required : t.optionalLabel}
                    {profile ? ` · ${provenanceLabel(profile.provenance, language)}` : ""}
                  </small>
                  {profile ? (
                    <em className={`source-lane-label ${profile.lane}`}>
                      {trustLaneLabel(profile.lane, language)}
                    </em>
                  ) : null}
                </span>
              </span>
              <span className={`status-pill ${source.status === "healthy" ? freshnessClass : source.status}`}>
                <i /> {excludedNativeSource(source)?outsideScopeLabel(language):source.status === "healthy" ? sourceFreshnessLabel(source, language, now,data.dataMode==="sites-native") : statusLabel(source.status, language)}
              </span>
              <strong><span className="sr-only">{t.received}: </span>{excludedNativeSource(source)?"—":source.itemsReceived.toLocaleString()}</strong>
              <strong><span className="sr-only">{t.accepted}: </span>{excludedNativeSource(source)?"—":source.itemsAccepted.toLocaleString()}</strong>
              <span className="latency-cell">
                <span className="latency-track">
                  <i style={{ width: `${(source.durationMs / maxLatency) * 100}%` }} />
                </span>
                <strong><span className="sr-only">{t.latency}: </span>{excludedNativeSource(source)?"—":`${source.durationMs}ms`}</strong>
              </span>
            </a>
          );
        })}
      </div>
    </section>
  );
}

function MethodologyView({
  data,
  language,
}: {
  data: DashboardData;
  language: Language;
}) {
  const t = COPY[language];
  if (data.dataMode === "sites-native") return <NativeMethodology data={data} language={language} />;
  const phases = [
    [t.collection, t.collectionText, "01"],
    [t.normalization, t.normalizationText, "02"],
    [t.scoring, t.scoringText, "03"],
    [t.publication, t.publicationText, "04"],
  ];
  return (
    <section className="view-section methodology-view">
      <div className="view-heading">
        <div>
          <span className="eyebrow">{t.methodology}</span>
          <h1>{t.methodTitle}</h1>
          <p>{t.methodIntro}</p>
        </div>
        <a className="button primary compact" href={data.repositoryUrl} target="_blank" rel="noreferrer">
          <Icon name="external" size={18} /> {t.repo}
        </a>
      </div>
      <div className="method-phases">
        {phases.map(([title, text, number]) => (
          <article key={title}>
            <span>{number}</span>
            <h2>{title}</h2>
            <p>{text}</p>
          </article>
        ))}
      </div>
      <div className="method-grid">
        <article className="paper-panel trust-panel">
          <span className="section-label">{t.trustBoundaries}</span>
          <div>
            <span className="trust-number">01</span>
            <strong>{t.evidence}</strong>
            <p>{t.evidenceText}</p>
          </div>
          <div>
            <span className="trust-number">02</span>
            <strong>{t.expert}</strong>
            <p>{t.expertText}</p>
          </div>
          <div>
            <span className="trust-number">03</span>
            <strong>{t.communityLane}</strong>
            <p>{t.communityText}</p>
          </div>
        </article>
        <article className="paper-panel score-panel">
          <span className="section-label">{t.scoreLabel}</span>
          <div className="score-band-list">
            {data.scoreBands.map((band, index) => {
              const maximum = Math.max(...data.scoreBands.map((point) => point.count), 1);
              return (
                <div key={band.label}>
                  <span>{band.label}</span>
                  <span className="score-band-track">
                    <i
                      style={{
                        width: `${(band.count / maximum) * 100}%`,
                        background: index >= 4 ? "#c9342f" : index >= 2 ? "#f27622" : "#1747d1",
                      }}
                    />
                  </span>
                  <strong>{band.count}</strong>
                </div>
              );
            })}
          </div>
          <p>{t.scoreFormula}</p>
        </article>
      </div>
      <article className="portable-panel">
        <div>
          <span className="eyebrow">{t.portableEyebrow}</span>
          <h2>{t.portable}</h2>
          <p>{t.portableText}</p>
        </div>
        <div className="portable-actions">
          <a href={`${data.repositoryUrl}#run-locally`} target="_blank" rel="noreferrer">
            {t.runLocal} <Icon name="arrow" size={17} />
          </a>
          <a
            href="https://raw.githubusercontent.com/JimBLogic/CyberDailyLog/main/schemas/portfolio-feed.schema.json"
            target="_blank"
            rel="noreferrer"
          >
            {t.dataContract} <Icon name="arrow" size={17} />
          </a>
        </div>
      </article>
    </section>
  );
}

function EngineeringView({
  data,
  language,
  now,
}: {
  data: DashboardData;
  language: Language;
  now: number | null;
}) {
  const copy =
    language === "es"
      ? {
          eyebrow: "Reproducibilidad y DevSecOps",
          title: "Auditable desde el clon.",
          intro:
            "La calidad no depende de una demo bonita: el repositorio separa runtime, contratos, salidas e histórico, y valida un recorrido offline sin publicar nada.",
          openCi: "Ver CI",
          baseline: [
            ["Python", "3.12", "Runtime fijado"],
            ["Cobertura", "≥85 %", "El umbral no se rebaja"],
            ["Automatización", "2 vías", "Sites 05:00 y recuperación 06:00 · Europe/Madrid"],
            ["Modo local", "Offline", "Fixtures sin secretos ni publicación"],
          ],
          mapTitle: "Mapa autorizado del repositorio",
          map: [
            ["src/cyberdailylog/", "Runtime activo y lógica de publicación"],
            ["tests/", "Pruebas unitarias, contratos y regresiones"],
            ["config/", "Fuentes, priorización y configuración mantenida"],
            ["reports/", "Salidas actuales generadas del producto"],
            ["reports/archive/", "Histórico diario activo, no legado"],
            ["schemas/", "Contratos JSON públicos y versionados"],
            ["docs/", "Arquitectura, integración y operación"],
            ["legacy/personal-progress/", "Contexto conservado fuera del proceso"],
          ],
          guardTitle: "Invariantes de publicación",
          guards: [
            "La comprobación de frescura impide dos publicaciones del mismo día.",
            "El quorum obligatorio no se debilita y los fallos opcionales quedan visibles.",
            "El JSON completo conserva los registros aunque el resumen aplique umbral.",
            "El informe anterior se archiva antes de sustituir los archivos latest.",
            "CI y ejecución local no publican ni modifican main.",
            "No se ejecutan PoC, no se descarga malware y no se imprimen secretos.",
          ],
          matrixTitle: "Matriz real de validación",
          matrix:
            "Ruff lint + formato · MyPy · Pytest con cobertura · fixtures offline · JSON Schema · wheel smoke test · pip-audit · escaneo ligero de secretos",
          commandsTitle: "Clon limpio → informe offline validado",
          commandsNote:
            "Estos comandos generan en tmp/reports y no tocan los informes publicados.",
          historyTitle: "Dos archivos, dos responsabilidades",
          productHistory: "Histórico del producto",
          productHistoryText:
            "reports/archive/ participa en la trazabilidad diaria y nunca debe usarse como cajón de código viejo.",
          repoHistory: "Legado consultable",
          repoHistoryText:
            "archive/repository-history/ solo se crea si existe material útil que retirar; queda explícitamente fuera de runtime, CI y publicación.",
          currentSource: "Fuente autorizada",
          docs: "Abrir guía de integración",
          reliability: ["Fiabilidad operativa", "Medición basada únicamente en el histórico publicado; las lagunas se declaran, no se maquillan.", "Ejecuciones esperadas", "Ejecuciones correctas", "Tasa de duplicados", "Frescura", "Recuperación", "Sin telemetría", "1 publicación por día observado", "días únicos con informe", "fechas repetidas ÷ informes", "desde el último informe", "Falta exponer intento primario, reintento y tiempo de recuperación.", "Ventana", "días", "Medido", "Objetivo <36 h", "Siguiente contrato: run_id · trigger · started_at · finished_at · outcome · recovered_from · publication_id."],
        }
      : {
          eyebrow: "Reproducibility & DevSecOps",
          title: "Auditable from a fresh clone.",
          intro:
            "Quality does not depend on a polished demo: the repository separates runtime, contracts, outputs and history, then validates a fully offline path without publishing anything.",
          openCi: "Inspect CI",
          baseline: [
            ["Python", "3.12", "Pinned runtime"],
            ["Coverage", "≥85%", "The threshold is not lowered"],
            ["Automation", "2 routes", "Sites 05:00 and recovery 06:00 · Europe/Madrid"],
            ["Local mode", "Offline", "Fixtures, no secrets or publishing"],
          ],
          mapTitle: "Authoritative repository map",
          map: [
            ["src/cyberdailylog/", "Active runtime and publication logic"],
            ["tests/", "Unit, contract and regression tests"],
            ["config/", "Maintained source and scoring configuration"],
            ["reports/", "Current generated product outputs"],
            ["reports/archive/", "Active daily history, not legacy"],
            ["schemas/", "Versioned public JSON contracts"],
            ["docs/", "Architecture, integration and operations"],
            ["legacy/personal-progress/", "Preserved context outside the pipeline"],
          ],
          guardTitle: "Publication invariants",
          guards: [
            "The freshness gate prevents two publications for one day.",
            "Required-source quorum stays strict; optional failures remain visible.",
            "The complete JSON keeps records even when the brief applies a threshold.",
            "The previous report is archived before latest files are replaced.",
            "CI and local runs never publish or mutate main.",
            "No PoC execution, malware download or secret output is allowed.",
          ],
          matrixTitle: "Real validation matrix",
          matrix:
            "Ruff lint + format · MyPy · Pytest with coverage · offline fixtures · JSON Schema · wheel smoke test · pip-audit · lightweight secret scan",
          commandsTitle: "Fresh clone → validated offline report",
          commandsNote:
            "These commands generate into tmp/reports and leave published reports untouched.",
          historyTitle: "Two archives, two responsibilities",
          productHistory: "Product history",
          productHistoryText:
            "reports/archive/ is part of daily traceability and must never become a dumping ground for old code.",
          repoHistory: "Consultable legacy",
          repoHistoryText:
            "archive/repository-history/ is created only when useful retired material exists; it stays outside runtime, CI and daily publication.",
          currentSource: "Authoritative source",
          docs: "Open integration guide",
          reliability: ["Operational reliability", "Measurement uses published history only; gaps are declared, not disguised.", "Expected runs", "Successful runs", "Duplicate rate", "Freshness", "Recovery", "No telemetry", "1 publication per observed day", "unique days with a report", "repeated dates ÷ reports", "since the latest report", "Primary attempt, retry and recovery time are not exposed yet.", "Window", "days", "Measured", "Target <36 h", "Next contract: run_id · trigger · started_at · finished_at · outcome · recovered_from · publication_id."],
        };
  const dates = data.history.map((point) => point.date.slice(0, 10)).filter((date) => Number.isFinite(Date.parse(`${date}T00:00:00Z`)));
  const uniqueDates = new Set(dates);
  const orderedDates = [...uniqueDates].sort();
  const observedDays = orderedDates.length
    ? Math.round((Date.parse(`${orderedDates.at(-1)}T00:00:00Z`) - Date.parse(`${orderedDates[0]}T00:00:00Z`)) / 86_400_000) + 1
    : 0;
  const duplicateRate = dates.length ? ((dates.length - uniqueDates.size) / dates.length) * 100 : 0;
  const generatedAt = parseTimestamp(data.generatedAt);
  const freshnessHours = generatedAt !== null && now !== null ? Math.max(0, (now - generatedAt) / 3_600_000) : null;
  const r = copy.reliability;
  const recovery = data.publicationReliability?.recovery;
  if (data.dataMode === "sites-native") return <SitesEngineering data={data} language={language} now={now} />;
  const commands = `git clone https://github.com/JimBLogic/CyberDailyLog.git
cd CyberDailyLog
python -m venv .venv
# macOS / Linux:  . .venv/bin/activate
# Windows:        .venv\\Scripts\\activate
python -m pip install . -r requirements-dev.txt
make lint && make typecheck && make test
make offline-report && make validate
python -m cyberdailylog.portfolio_feed \\
  --report tmp/reports/latest.json \\
  --output tmp/reports/portfolio-feed.json`;

  return (
    <section className="view-section engineering-view">
      <div className="view-heading">
        <div>
          <span className="eyebrow">{copy.eyebrow}</span>
          <h1>{copy.title}</h1>
          <p>{copy.intro}</p>
        </div>
        <a
          className="button primary compact"
          href={`${data.repositoryUrl}/actions/workflows/ci.yml`}
          target="_blank"
          rel="noreferrer"
        >
          <Icon name="check" size={18} /> {copy.openCi}
        </a>
      </div>

      <div className="engineering-baseline">
        {copy.baseline.map(([label, value, note]) => (
          <article key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
            <small>{note}</small>
          </article>
        ))}
      </div>

      <section className="reliability-panel" aria-labelledby="reliability-title">
        <div className="reliability-heading">
          <div><span className="eyebrow">SLO · archive evidence</span><h2 id="reliability-title">{r[0]}</h2><p>{r[1]}</p></div>
          <span className="evidence-window">{r[13]} · {observedDays} {r[14]}</span>
        </div>
        <div className="reliability-grid">
          {[
            [r[2], observedDays || "—", r[8]],
            [r[3], `${uniqueDates.size}/${observedDays || "—"}`, r[9]],
            [r[4], `${duplicateRate.toFixed(1)}%`, r[10]],
            [r[5], freshnessHours === null ? "—" : `${freshnessHours.toFixed(1)}h`, r[11]],
          ].map(([label, value, note], index) => <article key={label}><span>{label}</span><strong>{value}</strong><small>{note}</small><em className={index === 3 && (freshnessHours === null || freshnessHours >= 36) ? "warn" : ""}>{index === 3 ? r[16] : r[15]}</em></article>)}
          <article className={recovery?.attempts.length ? "recovery-metric" : "instrumentation-gap"}><span>{r[6]}</span>
            <strong>{recovery?.attempts.length ? (recovery.recovery_seconds == null ? (language === "es" ? "Sin recuperación acreditada" : "No evidenced recovery") : `${recovery.recovery_seconds.toFixed(1)} s`) : r[7]}</strong>
            <small>{recovery?.attempts.length ? `${recovery.attempts.length} ${language === "es" ? "intentos observados" : "observed attempts"} · ${recovery.retry_count} ${language === "es" ? "reintentos enlazados" : "linked retries"}` : r[12]}</small>
            <em>{recovery?.attempts.length ? (language === "es" ? "Telemetría observada" : "Observed telemetry") : (language === "es" ? "Brecha declarada" : "Declared gap")}</em>
          </article>
        </div>
        {recovery?.attempts.length ? <details className="recovery-details"><summary>{language === "es" ? "Intento inicial observado y reintentos" : "First observed attempt and retries"}</summary>
          <p>{language === "es" ? "Solo evidencia conservada. Un intento omitido no es una publicación. Las fechas o vínculos ausentes se muestran como desconocidos." : "Retained evidence only. A skipped attempt is not a publication. Missing timestamps or links remain unknown."}</p>
          <div role="region" aria-label={language === "es" ? "Telemetría de recuperación" : "Recovery telemetry"} tabIndex={0} className="table-scroll"><table>
            <caption>{language === "es" ? "Contrato de recuperación por intento" : "Per-attempt recovery contract"}</caption>
            <thead><tr>{["run_id","trigger","started_at","finished_at","outcome","recovered_from","publication_id"].map(key=><th scope="col" key={key}>{key}</th>)}</tr></thead>
            <tbody>{recovery.attempts.map(row=><tr key={`${row.run_id}:${row.run_attempt}`}>
              <th scope="row"><a href={`https://github.com/JimBLogic/CyberDailyLog/actions/runs/${row.run_id}`} target="_blank" rel="noreferrer">{row.run_id} · #{row.run_attempt}</a></th>
              <td>{row.trigger}</td><td>{row.started_at ? formatDate(row.started_at,language) : "—"}</td><td>{row.finished_at ? formatDate(row.finished_at,language) : "—"}</td><td>{row.outcome}</td>
              <td>{row.recovered_from ? `${row.recovered_from.run_id} · #${row.recovered_from.run_attempt}` : "—"}</td>
              <td>{row.publication_id ? <a href={`https://github.com/JimBLogic/CyberDailyLog/commit/${row.publication_id}`} target="_blank" rel="noreferrer">{row.publication_id.slice(0,12)}</a> : "—"}</td>
            </tr>)}</tbody>
          </table></div></details> : <code>{r[17]}</code>}
      </section>

      <div className="engineering-grid">
        <article className="paper-panel repository-map">
          <span className="section-label">{copy.mapTitle}</span>
          <div>
            {copy.map.map(([path, purpose]) => (
              <div key={path}>
                <code>{path}</code>
                <span>{purpose}</span>
              </div>
            ))}
          </div>
        </article>
        <article className="paper-panel invariant-panel">
          <span className="section-label">{copy.guardTitle}</span>
          <ol>
            {copy.guards.map((guard) => (
              <li key={guard}>
                <Icon name="check" size={16} />
                <span>{guard}</span>
              </li>
            ))}
          </ol>
          <div className="validation-matrix">
            <strong>{copy.matrixTitle}</strong>
            <p>{copy.matrix}</p>
          </div>
        </article>
      </div>

      <article className="command-panel">
        <div>
          <span className="eyebrow">{copy.commandsTitle}</span>
          <p>{copy.commandsNote}</p>
          <a
            href={`${data.repositoryUrl}/blob/main/docs/INTEGRATION.md`}
            target="_blank"
            rel="noreferrer"
          >
            {copy.docs} <Icon name="external" size={15} />
          </a>
        </div>
        <pre aria-label={copy.commandsTitle}>
          <code>{commands}</code>
        </pre>
      </article>

      <article className="archive-policy">
        <span className="section-label">{copy.historyTitle}</span>
        <div>
          <section>
            <span>ACTIVE</span>
            <h2>{copy.productHistory}</h2>
            <code>reports/archive/</code>
            <p>{copy.productHistoryText}</p>
          </section>
          <section>
            <span>NON-RUNTIME</span>
            <h2>{copy.repoHistory}</h2>
            <code>archive/repository-history/</code>
            <p>{copy.repoHistoryText}</p>
          </section>
        </div>
        <a href={data.repositoryUrl} target="_blank" rel="noreferrer">
          {copy.currentSource} <Icon name="external" size={16} />
        </a>
      </article>
    </section>
  );
}

function ArchiveArt({ name, eager = false }: { name: string; eager?: boolean }) {
  return <Image unoptimized className="archive-art" src={`/illustrations/${name}.webp`} alt="" width={768} height={512} loading={eager ? "eager" : "lazy"} decoding="async" />;
}

function ArchiveIntro({ view, language }: { view: View; language: Language }) {
  const es = language === "es";
  const entries = {
    vulnerabilities: ["02-prioridades", es ? "El archivo de prioridades" : "The priority archive", es ? "Busca una tecnología. Contrasta la evidencia. Decide qué revisar." : "Find a technology. Check the evidence. Decide what to review."],
    sources: ["04-fuentes", es ? "Sigue el hilo hasta la fuente" : "Follow the thread to the source", es ? "Procedencia, cobertura y límites de cada señal, a la vista." : "Provenance, coverage and limits of every signal, in view."],
    methodology: ["10-aprendizaje", es ? "Entender antes de actuar" : "Understand before you act", es ? "Cómo recogemos, priorizamos y verificamos la información." : "How we collect, prioritize and verify information."],
    engineering: ["07-fiabilidad", es ? "La fiabilidad deja rastro" : "Reliability leaves a trail", es ? "Consulta el código, las mediciones y sus límites." : "Explore the code, measurements and their limits."],
    overview: ["01-briefing", "", ""],
  };
  const [art, title, text] = entries[view];
  return <aside className="archive-intro"><div><span className="eyebrow">CyberDailyLog / {es ? "Archivo de señales" : "Signal archive"}</span><p className="archive-title">{title}</p><p>{text}</p></div><ArchiveArt name={art} eager /></aside>;
}

function DetailDialog({
  native,
  kevChecked,
  comparison,
  item,
  language,
  onClose,
  watched,
  onWatchlist,
}: {
  item: Vulnerability;
  language: Language;
  onClose: () => void;
  native: boolean;
  kevChecked: boolean;
  comparison?: DashboardData["nativeSampleComparison"];
  watched: boolean;
  onWatchlist: () => void;
}) {
  const t = COPY[language];
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    closeRef.current?.focus();
    document.body.classList.add("modal-open");
    return () => {
      dialog?.close();
      document.body.classList.remove("modal-open");
      (previousFocus?.isConnected ? previousFocus : document.getElementById("main-content"))?.focus({ preventScroll: true });
    };
  }, []);

  return (
      <dialog
        ref={dialogRef}
        className="detail-dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], summary, input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          )).filter(element => element.getClientRects().length > 0 && element.tabIndex >= 0);
          const first = controls[0];
          const last = controls[controls.length - 1];
          if (!first || !last) { event.preventDefault(); event.currentTarget.focus(); return; }
          if (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget)) {
            event.preventDefault(); last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault(); first.focus();
          }
        }}
        onCancel={(event) => { event.preventDefault(); onClose(); }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const rect = event.currentTarget.getBoundingClientRect();
          if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
        }}
      >
        <div className="dialog-header">
          <div>
            <h2 id="dialog-title">{item.id}</h2>
          </div>
          <div>
            <button
              className={`icon-button ${watched ? "active" : ""}`}
              onClick={onWatchlist}
              aria-label={`${watched ? t.unwatch : t.watch}: ${item.id}`}
              aria-pressed={watched}
            >
              <Icon name="star" />
            </button>
            <button ref={closeRef} className="icon-button" onClick={onClose} aria-label={t.close} autoFocus>
              <Icon name="x" />
            </button>
          </div>
        </div>
        <div className="dialog-scoreline">
          <ScoreEvidence item={item} language={language} native={native} />
          <div>
            <span>EPSS · {language === "es" ? "30 días" : "30 days"}</span>
            <strong>{percent(item.epssScore, language)}</strong>
            {percent(item.epssScore, language) === "—" && <small>{language === "es" ? "Sin dato" : "Unknown"}</small>}
          </div>
          <div>
            <span>CISA KEV</span>
            <strong>{item.cisaKev ? (native ? (language === "es" ? "Sí · en esta edición" : "Yes · in this edition") : t.yes) : native ? (kevChecked ? (language === "es" ? "No constaba en esta edición" : "Not listed in this edition") : (language === "es" ? "Sin verificar" : "Unverified")) : "—"}</strong>
            {native && item.cisaKev && !kevChecked && <small className="dialog-kev-scope">{language === "es" ? "KEV sin verificar en el último intento" : "KEV unverified in latest attempt"}</small>}
          </div>
        </div>
        <div className="dialog-body">
          <h3>{item.title}</h3>
          <p className="dialog-summary">{item.summary}</p>
          <details className="evidence-guide"><summary>{language === "es" ? "Cómo leer estas señales" : "How to read these signals"}</summary><p>{language === "es" ? `CVSS describe severidad técnica. La ${native ? "prioridad CDL" : "prioridad del informe"} (0–10) ordena la revisión; no es CVSS. EPSS estima probabilidad de explotación a 30 días. CISA KEV registra explotación conocida. Ninguna señal confirma por sí sola que tu versión esté afectada: contrasta producto y versión con el aviso original.` : `CVSS describes technical severity. ${native ? "CDL priority" : "Report priority"} (0–10) ranks review; it is not CVSS. EPSS estimates exploitation probability over 30 days. CISA KEV records known exploitation. No signal alone confirms that your version is affected: check the product and version in the original advisory.`}</p></details>
          {native && <p className="evidence-note">{language === "es" ? "El informe no acredita la fecha de referencia de cada probabilidad EPSS. La hora de recopilación no es la fecha del modelo." : "This report does not verify each EPSS probability's reference date. Collection time is not the model date."}</p>}
          <details className="evidence-guide cvss-vector"><summary>{language === "es" ? "Vector CVSS de origen" : "Source CVSS vector"}</summary><p>{language === "es" ? "Valor comunicado por la fuente; no recalculado por CyberDailyLog." : "Source-reported value; not recalculated by CyberDailyLog."} {item.cvssVersion ? `CVSS v${item.cvssVersion}` : ""}</p>{item.cvssVersion === "4.0" && <p>{language === "es" ? "Alcance del vector: " : "Vector scope: "}{cvss4VectorScope(item.cvssVector) ?? (language === "es" ? "No acreditado" : "Unconfirmed")}. {language === "es" ? "B: base; T: amenaza; E: entorno. El vector suministrado puede incluir métricas adicionales." : "B: base; T: threat; E: environmental. The supplied vector may include additional metrics."}</p>}{item.cvssVector ? <code>{item.cvssVector}</code> : <p>{language === "es" ? "Vector no disponible" : "Vector unavailable"}</p>} <a href="https://www.first.org/cvss/" target="_blank" rel="noreferrer">FIRST CVSS</a></details>
          <ChangeLog comparison={comparison} language={language} only={item.id} />
          {native && <NativeLongitudinalPanel key={item.id} id={item.id} language={language} />}
          <CtiHistory item={item} language={language} />
          <div className="dialog-section">
            <span>{t.reasons}</span>
            <ul>
              {(item.reasons.length ? item.reasons : [t.sourceBackedFallback]).map((reason) => (
                <li key={reason}><Icon name="check" size={16} />{localizedReason(reason, language)}</li>
              ))}
            </ul>
          </div>
          <div className="dialog-section">
            <span>{t.actions}</span>
            <ul>
              {(item.actions.length
                ? item.actions
                : [t.inventoryFallback]
              ).map((action) => (
                <li key={action}><Icon name="shield" size={16} />{localizedAction(action, language)}</li>
              ))}
            </ul>
          </div>
          {item.references.length ? (
            <div className="dialog-section">
              <span>{t.references}</span><ArchiveArt name="03-evidencia" />
              <div className="reference-links">
                {item.references.map((reference, index) => (
                  <a href={reference} target="_blank" rel="noreferrer" key={reference}>
                    {t.reference} {index + 1} · {reference.replace(/^https?:\/\//, "").split("/")[0]} <Icon name="external" size={14} />
                  </a>
                ))}
              </div>
            </div>
          ) : null}
        </div>
        <div className="dialog-footer">
          <span>{item.sourceName} · {recordDate(item, language)}</span>
          <a className="button primary compact" href={item.sourceUrl} target="_blank" rel="noreferrer">
            {t.primarySource} <Icon name="external" size={16} />
          </a>
        </div>
      </dialog>
  );
}

/** Compact opening brief, drawing only on the current render input and archived comparisons. */
function NativeFirstBrief({
  data, language, freshness, closeConfirmed, health, onReview, onView, hrefForView, onAdvanced, advancedOpen,
}: {
  data: DashboardData;
  language: Language;
  freshness: ReturnType<typeof sitesFreshness>;
  closeConfirmed: boolean;
  health: string;
  onReview: (queue: Queue) => void;
  onView: (event: MouseEvent<HTMLAnchorElement>, view: View) => void;
  hrefForView: (view: View) => string;
  onAdvanced: () => void;
  advancedOpen: boolean;
}) {
  const es = language === "es";
  const labels = es ? {
    current: "Recopilación vigente", pending: "Cierre pendiente", stale: "Datos anteriores",
    failed: "Actualización sin confirmar", unavailable: "Sin recopilación válida",
  } : {
    current: "Current collection", pending: "Close pending", stale: "Older data",
    failed: "Update unconfirmed", unavailable: "No valid collection",
  };
  const comparison = data.nativeSampleComparison?.basis === "verified-daily-samples" ? data.nativeSampleComparison : undefined;
  const timed = closeConfirmed && data.nativeDaily?.policy === "sites-daily-v3";
  const late = timed && !!data.nativeDaily?.publishedAt &&
    Date.parse(data.nativeDaily.publishedAt) > Date.parse(data.nativeDaily.deadlineAt);
  return (
    <section className="native-first-brief" aria-labelledby="daily-triage-title">
      <header className="native-first-heading">
        <div>
          <span className="eyebrow">{es ? "Lectura simple · Blue Team" : "Simple view · Blue Team"}</span>
          <h1 id="daily-triage-title">{es ? "Revisión diaria de vulnerabilidades" : "Daily vulnerability review"}</h1>
          <p>{es ? "Revisa primero la explotación conocida y contrasta tus productos y versiones con los avisos originales." : "Review known exploitation first and compare your products and versions with the original advisories."}</p>
          <p className="native-first-compact-scope">{es ? "Hasta 160 CVE · no es un escaneo de tus dispositivos." : "Up to 160 CVEs · not a scan of your devices."}</p>
          <p className="native-first-at-a-glance" data-compact-status={freshness}><strong>{labels[freshness]}</strong> · {sitesCollectedAt(data.generatedAt, language)} (Madrid). {closeConfirmed ? (es ? "Cierre archivado verificado." : "Archived close verified.") : (es ? "Cierre sin confirmar." : "Close unconfirmed.")}</p>
        </div>
      </header>
      <TriageQueues data={data} language={language} open={onReview} />
      <dl className="native-first-status" aria-label={es ? "Estado y alcance del informe" : "Report status and scope"}>
        <div data-brief-status={freshness}>
          <dt>{es ? "Recopilación" : "Collection"}</dt>
          <dd><strong>{labels[freshness]}</strong><small>{sitesCollectedAt(data.generatedAt, language)} (Madrid)</small></dd>
        </div>
        <div data-brief-close={closeConfirmed ? "verified" : "unverified"} data-brief-timing={timed ? (late ? "late" : "on-time") : "unknown"}>
          <dt>{es ? "Cierre archivado" : "Archived close"}</dt>
          <dd><strong>{closeConfirmed ? (!timed ? (es ? "Verificado · política histórica" : "Verified · historical policy") : late ? (es ? "Verificado · fuera de plazo de la edición" : "Verified · after edition deadline") : (es ? "Verificado · en plazo de la edición" : "Verified · within edition deadline")) : (es ? "Sin confirmar" : "Unconfirmed")}</strong>
            <small>{closeConfirmed && data.nativeDaily?.publishedAt
              ? sitesCollectedAt(data.nativeDaily.publishedAt, language) + " (Madrid)"
              : (es ? "La recopilación no acredita el cierre." : "Collection does not prove a close.")}</small>
          </dd>
        </div>
        <div>
          <dt>{es ? "Salud de las fuentes" : "Source health"}</dt>
          <dd><strong>{health}</strong><small>{es ? "Estado del último intento de recopilación; no en tiempo real." : "Latest collection attempt status; not real-time."}</small></dd>
        </div>
      </dl>
      <details className="native-first-legend">
        <summary>{es ? "¿Qué significan KEV, CVSS y EPSS?" : "What do KEV, CVSS and EPSS mean?"}</summary>
        <p>{es ? "KEV registra explotación conocida; CVSS describe severidad técnica; EPSS estima probabilidad de explotación durante los próximos 30 días. Ninguna señal confirma por sí sola que tu equipo esté afectado." : "KEV records known exploitation; CVSS describes technical severity; EPSS estimates exploitation probability over the next 30 days. No signal alone confirms that your device is affected."}</p>
        <p>{es ? "El informe selecciona hasta 160 registros CVE (identificadores públicos de vulnerabilidades conocidas), no escanea tus dispositivos. — en una métrica significa sin dato, no cero." : "The report selects up to 160 CVE records (public identifiers for known vulnerabilities); it does not scan your devices. — in a metric means unavailable, not zero."}</p>
      </details>
      <section className="native-first-changes" aria-labelledby="brief-changes-title" data-brief-comparison={comparison ? "verified" : "unavailable"}>
        <h2 id="brief-changes-title">{es ? "Cambios entre cierres verificados" : "Changes between verified closes"}</h2>
        {comparison ? <>
          <p><time dateTime={comparison.previousDate}>{comparison.previousDate}</time> → <time dateTime={comparison.currentDate}>{comparison.currentDate}</time></p>
          <dl className="native-first-counts">
            <div><dt>{es ? "Entran" : "Entered"}</dt><dd>{comparison.entered}</dd></div>
            <div><dt>{es ? "Salen" : "Left"}</dt><dd>{comparison.left}</dd></div>
            <div><dt>{es ? "Evidencia modificada" : "Evidence changed"}</dt><dd>{comparison.changedEvidence}</dd></div>
          </dl>
          <p>{es ? "Comparación de dos selecciones archivadas, no de todo el catálogo. Salir de la selección no implica resolución." : "Comparison of two archived selections, not the entire catalog. Leaving the selection does not mean a CVE is fixed."}</p>
        </> : <p>{es ? "No hay una comparación verificada disponible; los cambios son desconocidos." : "No verified comparison available; changes are unknown."}</p>}
        {data.nativeRuntime?.historyReadComplete === false && <p>{es ? "Verificación del histórico incompleta; solo se muestran archivos contrastados." : "History verification incomplete; only verified archives are shown."}</p>}
      </section>
      <nav className="native-first-links" aria-label={es ? "Profundizar en la evidencia" : "Explore the evidence"}>
        <button type="button" className="button primary compact" aria-controls="native-advanced" aria-expanded={advancedOpen} onClick={onAdvanced}>{es ? "Abrir panel avanzado" : "Open advanced panel"}</button>
        <a href={hrefForView("sources")} className="button secondary compact" onClick={event => onView(event, "sources")}>{es ? "Fuentes y cobertura" : "Sources and coverage"}</a>
        <a href={hrefForView("methodology")} className="button secondary compact" onClick={event => onView(event, "methodology")}>{es ? "Metodología" : "Methodology"}</a>
        <a href={hrefForView("engineering")} className="button secondary compact" onClick={event => onView(event, "engineering")}>{es ? "Histórico y proyecto" : "History and project"}</a>
      </nav>
    </section>
  );
}

export function Dashboard({ initialData, renderedAt, initialLanguage = "en" }: { initialData: DashboardData; renderedAt: number; initialLanguage?: Language }) {
  const [data, setData] = useState(initialData);
  const [view, setView] = useState<View>("overview");
  const viewRef = useRef<View>("overview");
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [locationPath, setLocationPath] = useState("/");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = selectedId ? data.vulnerabilities.find(v => v.id === selectedId) : null;
  const filters = useTriageFilters();
  function setSelected(v: Vulnerability | null) { setSelectedId(v?.id ?? null); }
  function review(queue: Queue) { filters.reset(queue); navigate("vulnerabilities"); }
  const [watchlist, setWatchlist] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState("");
  const [serviceNoticesDismissed, setServiceNoticesDismissed] = useState(false);
  const dismissServiceNotices = useCallback(() => setServiceNoticesDismissed(true), []);
  const [clock, setClock] = useState<number | null>(renderedAt);
  const [refreshAttempt, setRefreshAttempt] = useState(0);
  const requestInFlight = useRef(false);
  const contentRef = useRef<HTMLElement>(null);
  const advancedRef = useRef<HTMLDetailsElement>(null);
  const t = COPY[language];

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const currentPath = window.location.pathname + window.location.search + window.location.hash;
      const resolved = resolveUiLanguage(window.location.search, readLanguagePreference());
      const canonical = uiLocation(currentPath, resolved);
      if (canonical !== currentPath) window.history.replaceState(window.history.state, "", canonical);
      setLocationPath(canonical);
      setLanguage(resolved);
      const currentView = resolveUiView(window.location.hash);
      viewRef.current = currentView;
      setView(currentView);
      setWatchlist(new Set(readWatchlistPreference()));
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const syncView = () => {
      const currentPath = window.location.pathname + window.location.search + window.location.hash;
      const resolved = resolveUiLanguage(window.location.search, readLanguagePreference());
      const canonical = uiLocation(currentPath, resolved);
      if (canonical !== currentPath) window.history.replaceState(window.history.state, "", canonical);
      setLocationPath(canonical);
      setLanguage(resolved);
      if (window.location.hash === "#main-content") return;
      const next = resolveUiView(window.location.hash);
      if (next !== viewRef.current) {
        viewRef.current = next;
        setSelectedId(null);
        setAdvancedOpen(false);
        setView(next);
        window.requestAnimationFrame(() => contentRef.current?.focus({ preventScroll: true }));
      }
    };
    window.addEventListener("hashchange", syncView);
    window.addEventListener("popstate", syncView);
    return () => {
      window.removeEventListener("hashchange", syncView);
      window.removeEventListener("popstate", syncView);
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = dashboardDocumentTitle(language);
  }, [language]);

  useEffect(() => {
    const initialTick = window.setTimeout(() => setClock(Date.now()), 0);
    const timer = window.setInterval(() => { if (!document.hidden) setClock(Date.now()); }, 60_000);
    return () => {
      window.clearTimeout(initialTick);
      window.clearInterval(timer);
    };
  }, []);

  function changeLanguage(next: Language) {
    const currentPath = window.location.pathname + window.location.search + window.location.hash;
    const actualLanguage = resolveUiLanguage(window.location.search, language);
    const canonicalCurrent = uiLocation(currentPath, actualLanguage);
    if (canonicalCurrent !== currentPath) window.history.replaceState(window.history.state, "", canonicalCurrent);
    const nextPath = uiLocation(canonicalCurrent, next);
    if (nextPath !== canonicalCurrent) window.history.pushState(null, "", nextPath);
    setLocationPath(nextPath);
    setLanguage(next);
    saveLanguagePreference(next);
  }

  function toggleWatchlist(id: string) {
    setWatchlist((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      saveWatchlistPreference(next);
      return next;
    });
  }

  function clearPreferences() {
    clearLocalPreferences();
    const nextPath = uiLocation(window.location.pathname + window.location.search + window.location.hash, "en");
    window.history.replaceState(window.history.state, "", nextPath);
    setLocationPath(nextPath);
    setLanguage("en");
    setWatchlist(new Set());
    setNotice(COPY.en.preferencesCleared);
    window.setTimeout(() => setNotice(""), 4_000);
  }

  const refreshData = useCallback(async (showNotice = true) => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setRefreshing(true);
    if (showNotice) setNotice("");
    try {
      const response = await fetch("/api/dashboard", {
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(95_000),
      });
      if (!response.ok) throw new Error("refresh failed");
      const next = (await response.json()) as DashboardData;
      if (next?.project !== "CyberDailyLog" || next.schemaVersion !== 1 ||
          !Array.isArray(next.vulnerabilities) || !Array.isArray(next.sourceHealth) ||
          !Array.isArray(next.deliveryChain) || !Array.isArray(next.history) ||
          !Array.isArray(next.distribution) || !Array.isArray(next.scoreBands) ||
          (next.generatedAt !== "" && parseTimestamp(next.generatedAt) === null) || parseTimestamp(next.nextRefreshAt) === null) {
        throw new Error("Invalid dashboard response");
      }
      setSelectedId(id=>id && next.vulnerabilities.some(v=>v.id===id) ? id : null);
      setData(next);
      if (showNotice) {
        setNotice(
          next.dataMode === "repository-snapshot" ? t.fallbackRetained : t.refreshed,
        );
      }
    } catch {
      if (showNotice) setNotice(t.refreshFailed);
    } finally {
      requestInFlight.current = false;
      setRefreshing(false);
      setRefreshAttempt((attempt) => attempt + 1);
      if (showNotice) window.setTimeout(() => setNotice(""), 4_000);
    }
  }, [t.fallbackRetained, t.refreshFailed, t.refreshed]);

  useEffect(() => {
    const target = parseTimestamp(data.nextRefreshAt);
    const delay = target !== null
      ? Math.max(60_000, target - Date.now() + 1_000)
      : 60_000;
    const timer = window.setTimeout(() => {
      if (document.hidden || !navigator.onLine) {
        setRefreshAttempt((attempt) => attempt + 1);
        return;
      }
      void refreshData(false);
    }, Math.min(delay, 2_147_000_000));
    return () => window.clearTimeout(timer);
  }, [data.nextRefreshAt, refreshData, refreshAttempt]);

  useEffect(() => {
    const resume = () => {
      const target = parseTimestamp(data.nextRefreshAt);
      if (!document.hidden && navigator.onLine && (target === null || Date.now() >= target)) void refreshData(false);
    };
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [data.nextRefreshAt, refreshData]);

  function hrefForView(next: View) {
    return uiLocation(locationPath, language, next);
  }

  function navigate(next: View) {
    const currentPath = window.location.pathname + window.location.search + window.location.hash;
    const actualLanguage = resolveUiLanguage(window.location.search, language);
    const canonicalCurrent = uiLocation(currentPath, actualLanguage);
    if (canonicalCurrent !== currentPath) window.history.replaceState(window.history.state, "", canonicalCurrent);
    const nextPath = uiLocation(canonicalCurrent, actualLanguage, next);
    if (nextPath !== canonicalCurrent) window.history.pushState(null, "", nextPath);
    setLocationPath(nextPath);
    setLanguage(actualLanguage);
    viewRef.current = next;
    setView(next);
    if (next !== "overview") setAdvancedOpen(false);
    window.requestAnimationFrame(() => contentRef.current?.focus({ preventScroll: true }));
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  function followView(event: MouseEvent<HTMLAnchorElement>, next: View) {
    if (!isNormalUiClick(event)) return;
    event.preventDefault();
    navigate(next);
  }

  const topItem = [...data.vulnerabilities].filter(item => boundedDisplayScore(item.priorityScore)).sort(reviewPriorityOrder)[0];
  const native = data.dataMode==="sites-native";
  const es = language==="es";
  const unavailable = native && !data.generatedAt;
  const comparison = native ? data.nativeSampleComparison : undefined;
  const tabs: Array<[View, string]> = [
    ["overview", t.overview],
    ["vulnerabilities", t.vulnerabilities],
    ["sources", t.sources],
    ["methodology", t.methodology],
    ["engineering", t.engineering],
  ];

  const nativeOverview = native && view === "overview";
  const freshness = native ? sitesFreshness(data, clock ?? renderedAt) : null;
  const showFreshness = native && (freshness !== "current" || data.pipelineStatus !== "operational");
  const dailyPicks = view === "overview" && !!topItem && (<section className="daily-picks" aria-labelledby="daily-picks-title">
            <div className="daily-picks-heading"><div><span className="eyebrow">01 / {language === "es" ? "Lectura rápida" : "Quick read"}</span><h2 id="daily-picks-title">{language === "es" ? "En el foco" : "In focus"}</h2><p>{language === "es" ? "Selección por prioridad del último informe disponible. Abre cada expediente para comprobar sus fuentes." : "Ranked selection from the latest available report. Open each case to check its sources."}</p></div><button className="button secondary compact" onClick={() => review("all")}>{t.allIntel} <Icon name="arrow" size={16} /></button></div>
            <div className="daily-picks-grid">{[...data.vulnerabilities].filter(item => boundedDisplayScore(item.priorityScore)).sort(reviewPriorityOrder).slice(0,3).map((item,index) => <button className="daily-pick" key={item.id} onClick={() => setSelected(item)}><span className="pick-number">0{index+1}</span><span className="pick-content"><span className="pick-id">{item.id}</span><strong>{item.title}</strong><span className="pick-signals"><span>CVSS{cvssEvidence(item, language).version ? ` v${cvssEvidence(item, language).version}` : ""} {cvssEvidence(item, language).value}{cvssEvidence(item, language).value !== "—" ? "/10" : ""} · {cvssEvidence(item, language).label}</span><span>{native ? (es ? "Prioridad CDL" : "CDL priority") : (es ? "Prioridad del informe" : "Report priority")} {displayScore(item.priorityScore, language)}{displayScore(item.priorityScore, language) !== "—" ? "/10" : ""}</span><span>EPSS {percent(item.epssScore, language)}</span><span>{item.cisaKev ? `KEV ${t.yes}` : native ? (kevAvailable(data) ? (es ? "No constaba en KEV en esta edición" : "Not listed in KEV in this edition") : (es ? "KEV sin verificar" : "KEV unverified")) : "KEV —"}</span></span><span className="pick-open">{t.details} ↗</span></span></button>)}</div>
          </section>);
  const overviewDetails = view === "overview" ? (<>
          <section className={native ? "hero-grid native-overview-context" : "hero-grid"}>
            <div className="hero-left">
              <div className="hero-top">
                <div className="hero-copy">
                  <span className="eyebrow">{t.eyebrow}</span>
                  {native ? <h2>{es ? "Contexto y distribución" : "Context and distribution"}</h2> : <h1>{t.heroA}<br />{t.heroB}</h1>}
                  <p>{native ? (es ? "Comprueba qué productos usas, contrasta la versión afectada y revisa primero la explotación conocida." : "Check the products you use, verify affected versions and review known exploitation first.") : t.heroText}</p>
                  <div className="hero-actions">
                    <button className="button primary" onClick={() => review("all")}>
                      <Icon name="database" /> {t.openBrief}
                    </button>
                    <button className="button secondary" onClick={() => navigate("methodology")}>
                      <span className="button-info">i</span> {t.how}
                    </button>
                  </div>
                </div>
                <div className="briefing-art"><ArchiveArt name="01-briefing" eager={!native} /><span>{language === "es" ? "ARCHIVO DE SEÑALES / EDICIÓN DIARIA" : "SIGNAL ARCHIVE / DAILY EDITION"}</span></div>
              </div>
              {!unavailable && <RiskDistribution data={data} language={language} />}
            </div>
            {topItem ? (
              <PriorityCard checked={kevAvailable(data)} native={native} item={topItem} language={language} onOpen={() => setSelected(topItem)} />
            ) : null}
          </section>
          {native ? <ChangeLog comparison={comparison} language={language}
            onOpen={sameEdition(data) ? setSelectedId : undefined} /> : null}
          {!unavailable && <MetricStrip data={data} language={language} now={clock} />}
          {!native && dailyPicks}
          <details className="operations-disclosure"><summary><span>{language === "es" ? "Estado y cobertura del informe" : "Report status and coverage"}</span><span>{language === "es" ? "Ver mediciones" : "View measurements"} +</span></summary><div className="operations-content"><Pipeline language={language} status={data.pipelineStatus} dataMode={data.dataMode} /><DataDelivery data={data} language={language} now={clock} /><OperationalStatus data={data} language={language} now={clock} /></div></details>
          <SourceRail sources={data.sourceHealth} language={language} now={clock} />
          <div className="below-fold-grid">
            {native ? <NativeHistory history={data.history} language={language} /> : <HistoryChart
              history={
                data.dataMode === "live" ? data.history : data.history.slice(-1)
              }
              language={language}
            />}
            {!unavailable && <aside className="attention-panel">
              <span className="section-label">{t.immediateAttention}</span>
              <strong>{kevAvailable(data) || data.immediateAttentionCount ? data.immediateAttentionCount : "—"}</strong>
              <p>
                {data.immediateAttentionCount
                  ? `${data.immediateAttentionCount} ${t.immediateCount}`
                  : !kevAvailable(data) || (native && data.coverageState === "insufficient") ? (language === "es" ? "Cobertura insuficiente para descartar señales de explotación." : "Insufficient coverage to rule out exploitation signals.") : native ? (language === "es" ? "No se observaron señales de explotación en esta muestra; no descarta explotación." : "No exploitation signals were observed in this sample; exploitation is not ruled out.") : t.noImmediate}
              </p>
              <button disabled={!kevAvailable(data) && !data.immediateAttentionCount} onClick={() => review("attention")}>
                {t.attentionOnly} <Icon name="arrow" size={17} />
              </button>
            </aside>}
          </div>
          {!native && <SignalDesk data={data} language={language} />}
          {data.dataMode === "sites-native" ? <SitesStatus data={data} language={language} now={clock} /> : <InterviewProof data={data} language={language} />}
  </>) : null;

  return (
    <>
      <a className="skip-link" lang={language} href="#main-content" onClick={e=>{e.preventDefault();contentRef.current?.focus();}}>
        {language === "es" ? "Saltar al contenido" : "Skip to content"}
      </a>
      <div className="site-shell" lang={language} data-native-triage={native ? "true" : undefined}>
      <header className="masthead">
        <a href={hrefForView("overview")} className="wordmark" onClick={event => followView(event, "overview")}>
          CyberDailyLog
        </a>
        <nav aria-label={t.primaryNavigation}>
          {tabs.map(([key, label]) => (
            <a
              href={hrefForView(key)}
              className={view === key ? "active" : ""}
              onClick={event => followView(event, key)}
              aria-current={view === key ? "page" : undefined}
              key={key}
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="masthead-meta">
          <span className="date-chip">
            <Icon name="calendar" size={19} />
            {formatDate(data.generatedAt, language, true)}
          </span>
          <span className="briefing-chip">
            <span aria-hidden="true">☼</span>
            {t.morning}
          </span>
          <ThemeToggle language={language} />
          <span className="language-toggle" role="group" aria-label={t.language}>
            <button
              type="button"
              className={language === "en" ? "active" : ""}
              lang="en"
              aria-label="English"
              aria-pressed={language === "en"}
              onClick={() => changeLanguage("en")}
            >
              EN
            </button>
            <button
              type="button"
              className={language === "es" ? "active" : ""}
              lang="es"
              aria-label="Español"
              aria-pressed={language === "es"}
              onClick={() => changeLanguage("es")}
            >
              ES
            </button>
          </span>
          <button
            type="button"
            className="refresh-button"
            onClick={() => void refreshData(true)}
            disabled={refreshing}
            aria-label={refreshing ? t.refreshing : t.refresh}
            title={refreshing ? t.refreshing : t.refresh}
          >
            <span className={refreshing ? "spinning" : ""}><Icon name="refresh" size={18} /></span>
          </button>
        </div>
      </header>

      <main id="main-content" ref={contentRef} tabIndex={-1}>
      {!nativeOverview && <SourceAttribution language={language} native={native} />}
      {notice ? <div className="toast" role="status">{notice}</div> : null}

      {!nativeOverview && showFreshness &&
          <FreshnessBanner data={data} language={language} now={clock} refreshing={refreshing} onRefresh={() => void refreshData(true)} />}
      {view === "overview" ? (
        <div className="overview-view">
          {native && freshness && <>
            <NativeFirstBrief data={data} language={language} freshness={freshness} closeConfirmed={verifiedNativeClose(data, clock ?? renderedAt)} health={nativeHealthLabel(data, language)} onReview={review} onView={followView} hrefForView={hrefForView} advancedOpen={advancedOpen} onAdvanced={() => {
              const panel = advancedRef.current;
              if (panel) {
                panel.open = true;
                setAdvancedOpen(true);
                panel.querySelector("summary")?.focus();
              }
            }} />
            <SourceAttribution language={language} native={native} />
            {showFreshness && <FreshnessBanner data={data} language={language} now={clock} refreshing={refreshing} onRefresh={() => void refreshData(true)} />}
            {dailyPicks}
          </>}
          {native ? <details id="native-advanced" ref={advancedRef} className="native-advanced-details" onToggle={event => setAdvancedOpen(event.currentTarget.open)}>
            <summary>{es ? "Avanzado · gráficos, histórico y mediciones" : "Advanced · charts, history and measurements"}</summary>
            {overviewDetails}
          </details> : overviewDetails}
          {native && <SignalDesk data={data} language={language} />}
        </div>
      ) : null}

      {!native && view !== "overview" ? <ArchiveIntro view={view} language={language} /> : null}
      {view === "vulnerabilities" ? (
        <VulnerabilityList
          filters={filters}
          data={data}
          language={language}
          watchlist={watchlist}
          onWatchlist={toggleWatchlist}
          onOpen={setSelected}
        />
      ) : null}
      {view === "sources" ? <SourcesView data={data} language={language} now={clock} /> : null}
      {view === "methodology" ? <MethodologyView data={data} language={language} /> : null}
      {view === "engineering" ? <EngineeringView data={data} language={language} now={clock} /> : null}
      </main>

      <footer className="dashboard-footer">
        <div className="dashboard-footer-metrics">
          {data.dataMode==="sites-native"?<>
            <span>{language==="es"?"Recopilación":"Collection"}: {sitesCollectedAt(data.generatedAt,language)} (Madrid)</span>
            <span>{language==="es"?"Cierre archivado":"Archived close"}: {verifiedNativeClose(data, clock ?? renderedAt)?sitesCollectedAt(data.nativeDaily!.publishedAt!,language):"—"} (Madrid)</span>
          </>:<>
            <span>{t.published}: {formatDate(data.generatedAt, language)} UTC</span>
            <span>{t.fetched}: {formatDate(data.lastFetchAt, language)} UTC</span>
          </>}
        </div>
        <nav className="dashboard-footer-actions" aria-label={t.privacy}>
          <Link href={`/privacidad?lang=${language}`}>{t.privacy}</Link>
          <button type="button" onClick={clearPreferences}>
            {t.clearPreferences}
          </button>
          <a href={data.repositoryUrl} target="_blank" rel="noreferrer">
            <Icon name="external" size={16} /> JimBLogic/CyberDailyLog
          </a>
        </nav>
      </footer>

      {!serviceNoticesDismissed && serviceNoticesActive(data, clock) ? (
        <ServiceNoticeDialog language={language} onClose={dismissServiceNotices}>
          <section className="service-notice-history" aria-labelledby="service-incident-title">
            <h3 id="service-incident-title">{language === "es" ? "Incidencias de actualización del 5 al 16 de noviembre" : "Update issues from November 5 to 16"}</h3>
            <p>{language === "es"
              ? "Las actualizaciones sufrieron incidencias durante ese periodo (11 días entre ambas fechas). GitHub Actions bloqueó ejecuciones por un problema de facturación de la cuenta. La recopilación completa en Sites se verificó el 16 de noviembre; durante el periodo afectado la web pudo seguir mostrando informes anteriores."
              : "Updates experienced issues during this period (11 days between the two dates). GitHub Actions blocked runs because of an account billing issue. A complete collection in Sites was verified on November 16; the website may have continued displaying older reports during the affected period."}</p>
            <a href="https://github.com/JimBLogic/CyberDailyLog/actions/runs/42015347526" target="_blank" rel="noopener noreferrer">{language === "es" ? "Ver registro de la incidencia ↗" : "View incident record ↗"}</a>
          </section>

        </ServiceNoticeDialog>
      ) : null}

      {selected ? (
        <DetailDialog
          native={native}
          kevChecked={kevAvailable(data)}
          item={selected}
          comparison={sameEdition(data) ? comparison : undefined}
          language={language}
          watched={watchlist.has(selected.id)}
          onWatchlist={() => toggleWatchlist(selected.id)}
          onClose={() => setSelected(null)}
        />
      ) : null}
      </div>
    </>
  );
}

function SitesStatus({data, language, now, compact=false}: {data: DashboardData; language: Language; now?:number|null; compact?:boolean}) {
  const es = language === "es";
  return <section className="delivery-card collection-summary" role="status">
    <span className="section-label">{es ? "Recopilación en Sites · sin GitHub Actions" : "Sites collection · no GitHub Actions"}</span>
    <h2>{es ? "Fuentes oficiales consultadas desde esta web" : "Official sources collected by this website"}</h2>
    <p>{es ? "CISA KEV y NVD paginado, con EPSS para hasta 160 candidatos. SANS ISC y Hacker News aportan contexto etiquetado. El cierre diario de esta etapa exige CISA y NVD completos; no incluye GHSA ni el modelo CTI original." : "CISA KEV and paginated NVD, with EPSS for up to 160 candidates. SANS ISC and Hacker News provide labelled context. A daily close in this phase requires complete CISA and NVD; GHSA and the original CTI model are excluded."}</p>
    <div className="delivery-grid">
      <div><span>{es ? "Datos recopilados" : "Collected at"}</span><strong>{sitesCollectedAt(data.generatedAt, language)}</strong><small>{es ? "hora de Madrid" : "Madrid time"}</small></div>
      <div><span>{es ? "Conservación" : "Storage"}</span><strong>{data.nativeRuntime?.storage === "persistent" ? "Sites" : (es ? "No disponible" : "Unavailable")}</strong></div>
      <div><span>{es ? "Salud operativa" : "Operational health"}</span><strong>{nativeHealthLabel(data,language)}</strong><small>{es ? "Cobertura limitada por el alcance nativo (sin GHSA ni CTI Python)." : "Coverage limited by native scope (no GHSA or Python CTI)."}</small></div>
      <div><span>{es ? "Último intento" : "Last attempt"}</span><strong>{lastAttemptDisplayLabel(data.nativeRuntime?.lastAttemptOutcome, language)}</strong><small>{data.nativeRuntime?.lastAttemptAt ? sitesCollectedAt(data.nativeRuntime.lastAttemptAt, language) : "—"}</small></div>
    </div>
    <p>{es ? "Objetivo diario: 05:00 de Madrid, con comprobación y recuperación a las 06:00. La caché vence a las 05:00 aunque hubiera una consulta reciente. Solo un archivo guardado y leído de nuevo acredita el cierre; la ejecución automática se comprueba en el historial de la tarea." : "Daily target: 05:00 Madrid time, with verification and recovery at 06:00. The cache expires at 05:00 even after a recent request. Only a stored and read-back archive proves a close; unattended execution is verified in task history."}</p>
    <NativeDailyPanel data={data} language={language} now={now} />
    {compact?<a className="button compact" href="#native-evidence">{es?"Ver fiabilidad y muestra":"View reliability and sample"}</a>:<NativeEvidencePanel data={data} language={language} now={now} />}
    {data.nativeRuntime?.historyReadComplete===false?<p role="status">{es ? "Comprobación del histórico incompleta: se muestran solo los cierres que se han podido verificar." : "History verification incomplete: showing only independently verified closes."}</p>:null}
    {data.nativeRuntime?.lastError ? <p>{es ? data.nativeRuntime.lastError : "Check the last attempt and source availability in the saved report."}</p> : null}
    <a className="button compact" href="/api/export?format=json">{es ? "Exportar informe" : "Export report"}</a>
  </section>;
}

function SitesEngineering({data, language, now}: {data: DashboardData; language: Language; now:number|null}) {
  const es = language === "es";
  return <section className="view-section engineering-view" data-native-view="engineering"><div className="view-heading"><div>
    <span className="eyebrow">{es ? "Ejecución en Sites" : "Sites runtime"}</span><h1>{es ? "Ejecución independiente de GitHub" : "Execution independent of GitHub"}</h1>
    <p>{es ? "El Worker de Sites consulta las fuentes oficiales y conserva la última recopilación en almacenamiento persistente de Sites. No necesita Actions, token GitHub ni un despliegue por informe." : "The Sites Worker queries official sources and retains the latest collection in persistent Sites storage. It requires no Actions, GitHub token or per-report deployment."}</p>
    </div><a className="button secondary compact" href={data.repositoryUrl + "/blob/main/docs/DASHBOARD.md"} target="_blank" rel="noreferrer">{es?"Arquitectura y pruebas":"Architecture and tests"}</a></div>
    <ol className="native-flow">{(es ? ["NVD y CISA KEV","Triaje en Sites","Archivo diario en R2","Panel y exportación"] : ["NVD and CISA KEV","Sites triage","Daily R2 archive","Dashboard and export"]).map(label=><li key={label}>{label}</li>)}</ol>
    <SitesStatus data={data} language={language} now={now} />
    <article className="paper-panel"><h2>{es ? "Límites y evidencia" : "Limits and evidence"}</h2><p>{es ? "La puntuación es la heurística del recopilador oficial; no es el modelo CTI stateful de Python. La telemetría y el SLO históricos de GitHub no se mezclan con esta etapa. La telemetría diaria de Sites tiene su propio contrato y archivo. GHSA y el CTI original siguen fuera del alcance; una solicitud HTTP no se atribuye automáticamente al programador." : "Scores use the official collector heuristic, not the stateful Python CTI model. Historical GitHub telemetry and SLO are not mixed into this phase. Sites daily telemetry has its own contract and archive. GHSA and original CTI remain outside this scope; an HTTP request is not automatically attributed to the scheduler."}</p>
    <ChangeLog comparison={data.nativeSampleComparison} language={language} />
    <NativeLongitudinalPanel language={language} />
    <p>run_id: {data.nativeRuntime?.runId ?? "—"}</p><a href="/api/dashboard">JSON API</a></article></section>;
}

function NativeDailyPanel({data,language,now}:{data:DashboardData;language:Language;now?:number|null}) {
 const es=language==='es',daily=data.nativeDaily;
 if(!daily)return <p>{es?'Todavía no hay evidencia del nuevo contrato diario.':'No evidence of the new daily contract yet.'}</p>;
 const confirmed=verifiedNativeClose(data,now);
 const timed=confirmed&&daily.policy==='sites-daily-v3';
 const late=timed&&daily.publishedAt&&Date.parse(daily.publishedAt)>Date.parse(daily.deadlineAt);
 return <div className="reliability-panel"><h3>{es?'Cierre diario en Sites':'Sites daily close'}</h3>
 <p><strong>{confirmed?(es?'Archivo confirmado':'Archive confirmed'):(es?'Cierre pendiente':'Close pending')}</strong> · {daily.date} · {confirmed&&daily.publishedAt?sitesCollectedAt(daily.publishedAt,language):'—'} {confirmed?(!timed?(es?'· Política histórica':'· Historical policy'):late?(es?'· Fuera del plazo diario':'· After the daily deadline'):(es?'· Dentro del plazo diario':'· Within the daily deadline')):''}</p>
 <p>{es?'Objetivo de esta edición':'Edition target'}: {sitesCollectedAt(daily.scheduledFor,language)} · {es?'Límite':'Deadline'}: {sitesCollectedAt(daily.deadlineAt,language)} ({es?'hora de Madrid':'Madrid time'})</p>
 <p>{es?'Para confirmar el cierre se requieren CISA y NVD completos y un archivo verificado.':'A close requires complete CISA and NVD results and a verified archive.'}</p>
 {confirmed&&Date.parse(data.generatedAt)<Date.parse(daily.scheduledFor)?<p>{es?"El archivo de ese día está confirmado, pero la muestra visible conserva una recopilación anterior.":"That day’s archive is confirmed, but the visible sample retains an earlier collection."}</p>:null}
 {confirmed?<a href={`/api/daily?date=${daily.date}`} target="_blank" rel="noreferrer">{es?'Abrir archivo diario verificado':'Open verified daily archive'} ↗</a>:null}
 <details className="recovery-details"><summary>{es?'Intentos y recuperación observados':'Observed attempts and recovery'}</summary>
 <p>{es?'Solicitud HTTP; el disparador automático no se infiere de la fecha.':'HTTP request; an automatic trigger is not inferred from the timestamp.'} {daily.recoverySeconds==null?(es?'Sin recuperación acreditada.':'No evidenced recovery.'):`${daily.recoverySeconds.toFixed(1)} s`}</p>
 <div className="table-scroll" role="region" tabIndex={0} aria-label={es?'Intentos diarios en Sites':'Sites daily attempts'}><table><caption>{daily.publicationId??daily.date}</caption><thead><tr>{['run_id','trigger','started_at','finished_at','outcome','recovered_from','publication_id'].map(x=><th key={x} scope="col">{x}</th>)}</tr></thead><tbody>{daily.attempts.map(row=><tr key={row.run_id}><th scope="row">{row.run_id}</th><td>{row.trigger}</td><td>{row.started_at}</td><td>{row.finished_at}</td><td>{row.outcome}</td><td>{row.recovered_from??'—'}</td><td>{row.publication_id??'—'}</td></tr>)}</tbody></table></div></details></div>;
}
