import {epssBatches,validEpssBatch} from "./epss-batches";
import { fetchNvdWindow, type PageResult } from "./nvd-window";
import { readBoundedJson, ResponseLimitError } from "./bounded-json";
import { calendarDate } from "./deadlines";
import { publicationDate } from "./publication-date";
import { boundedScore } from "./bounded-score";
import { officialSourceHealth } from "./official-source-health";
import type { Severity, SourceHealth, Vulnerability, AnalystItem, CommunitySignal } from "./types";
import { essentialServerUrl } from "./network-policy";
import { safeWebUrl } from "./safe-url";
import type { Observation } from "./native-longitudinal";

const CISA_KEV_URL =
  "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json";
const NVD_API_URL = "https://services.nvd.nist.gov/rest/json/cves/2.0";
const EPSS_API_URL = "https://api.first.org/data/v1/epss";
const OFFICIAL_TIMEOUT_MS = 6_500;
const OFFICIAL_CACHE_TTL_MS = 2 * 60 * 60 * 1_000;
const NEGATIVE_CACHE_TTL_MS = 10 * 60 * 1_000;
const NVD_WINDOW_MS = 48 * 60 * 60 * 1_000;
const EPSS_BATCH_SIZE = 160;

type JsonRecord = Record<string, unknown>;

export type OfficialBackupResult = {
  analystBriefs?: AnalystItem[];
  communitySignals?: CommunitySignal[];
  generatedAt: string;
  coverageStart: string;
  coverageEnd: string;
  vulnerabilities: Vulnerability[];
  observations?: Observation[];
  sourceHealth: SourceHealth[];
};

let officialCache: {
  result: OfficialBackupResult | null;
  expiresAt: number;
} | null = null;
let officialInFlight: Promise<OfficialBackupResult | null> | null = null;

function record(value: unknown): JsonRecord | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
}

function records(value: unknown): JsonRecord[] {
  return Array.isArray(value)
    ? value.map(record).filter((item): item is JsonRecord => item !== null)
    : [];
}

function text(value: unknown, fallback = "") {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function safeSeverity(value: unknown): Severity {
  const severity = text(value, "UNKNOWN").toUpperCase();
  return ["CRITICAL", "HIGH", "MEDIUM", "LOW"].includes(severity)
    ? (severity as Severity)
    : "UNKNOWN";
}

function parseRetryAt(value: string | null, now: number) {
  if (!value) return undefined;
  const timestamp = /^\d+$/.test(value) ? now + Number(value) * 1_000 : Date.parse(value);
  return Number.isFinite(timestamp) && timestamp <= 8.64e15 ? Math.max(now, timestamp) : undefined;
}

async function fetchJson(url: string, timeoutMs = OFFICIAL_TIMEOUT_MS): Promise<PageResult> {
  const startedAt = Date.now();
  const signal = AbortSignal.timeout(timeoutMs);
  const elapsed = () => Date.now() - startedAt;
  try {
    const response = await fetch(essentialServerUrl(url), {
      // Reject redirects before a second destination can bypass the host policy.
      redirect: "manual",
      headers: { Accept: "application/json" },
      signal,
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return {
        data: null, durationMs: elapsed(), error: `HTTP ${response.status}`,
        failure: [500, 502, 503, 504].includes(response.status) ? "transient" : undefined,
        retryAt: parseRetryAt(response.headers.get("retry-after"), Date.now()),
      };
    }
    return {
      data: await readBoundedJson(response),
      error: null,
      durationMs: elapsed(),
    };
  } catch (error) {
    const base = { data: null, durationMs: elapsed() };
    if (signal.aborted) return { ...base, error: "Source request timed out", failure: "transient" };
    if (error instanceof ResponseLimitError) return { ...base, error: "Source response exceeds byte limit", failure: "limit" };
    if (error instanceof SyntaxError) return { ...base, error: "Invalid source JSON" };
    return { ...base, error: "Source network request failed", failure: "transient" };
  }
}

function englishDescription(cve: JsonRecord) {
  const descriptions = records(cve.descriptions);
  const preferred =
    descriptions.find((item) => text(item.lang).toLowerCase() === "en") ??
    descriptions[0];
  return text(
    preferred?.value,
    "Open the official NVD record for the current technical description.",
  );
}

function metricFor(cve: JsonRecord) {
  const metrics = record(cve.metrics);
  const groups = [
    records(metrics?.cvssMetricV40),
    records(metrics?.cvssMetricV31),
    records(metrics?.cvssMetricV30),
    records(metrics?.cvssMetricV2),
  ];
  const entry = groups.find((group) => group.length)?.[0] ?? null;
  const data = record(entry?.cvssData);
  return {
    score: boundedScore(data?.baseScore, 10),
    version: text(data?.version) || null,
    vector: text(data?.vectorString) || null,
    severity: safeSeverity(data?.baseSeverity ?? entry?.baseSeverity),
  };
}

function referencesFor(cve: JsonRecord) {
  return records(cve.references)
    .map((item) => safeWebUrl(item.url))
    .filter(Boolean)
    .slice(0, 6);
}

function initialPriority(item: Vulnerability) {
  let score = 0.5;
  if (item.cisaKev) score += 5;
  if (item.knownRansomwareUse) score += 2;
  if (item.cvssScore !== null) {
    if (item.cvssScore >= 9) score += 2;
    else if (item.cvssScore >= 7) score += 1.25;
    else if (item.cvssScore >= 4) score += 0.5;
  }
  if (item.epssScore !== null) {
    if (item.epssScore >= 0.5) score += 2;
    else if (item.epssScore >= 0.1) score += 1;
    else if (item.epssScore >= 0.01) score += 0.35;
  }
  return Math.round(Math.min(10, score) * 10) / 10;
}

function cisaMapFrom(value: unknown) {
  const catalog = record(value);
  const entries = records(catalog?.vulnerabilities);
  return new Map(
    entries
      .map((item) => [text(item.cveID).toUpperCase(), item] as const)
      .filter(([id]) => /^CVE-\d{4}-\d{4,}$/.test(id)),
  );
}

function nvdVulnerabilities(value: unknown, cisaMap: Map<string, JsonRecord>) {
  const payload = record(value);
  return records(payload?.vulnerabilities)
    .map((wrapper) => record(wrapper.cve))
    .filter((cve): cve is JsonRecord => cve !== null)
    .map((cve): Vulnerability | null => {
      const id = text(cve.id).toUpperCase();
      if (!/^CVE-\d{4}-\d{4,}$/.test(id)) return null;
      const cisa = cisaMap.get(id);
      const metric = metricFor(cve);
      const ransomware = /^known$/i.test(
        text(cisa?.knownRansomwareCampaignUse),
      );
      const title = text(
        cisa?.vulnerabilityName,
        `${id} · official vulnerability record`,
      );
      const reasons = [
        cisa ? "CISA KEV" : "Official NVD record",
        metric.score === null ? "CVSS pending" : `CVSS ${metric.score.toFixed(1)}`,
        ransomware ? "Known ransomware use" : "",
      ].filter(Boolean);
      const item: Vulnerability = {
        id,
        title,
        summary: text(cisa?.shortDescription, englishDescription(cve)),
        priorityScore: 0,
        cvssScore: metric.score,
        cvssVersion: metric.version,
        cvssVector: metric.vector,
        severity: metric.severity,
        epssScore: null,
        epssPercentile: null,
        cisaKev: Boolean(cisa),
        knownExploited: Boolean(cisa),
        knownRansomwareUse: ransomware,
        cisaDueDate: calendarDate(cisa?.dueDate),
        kevDateAdded: calendarDate(cisa?.dateAdded),
        triageRequired: /forensics? triage/i.test(text(cisa?.requiredAction)),
        sourceName: "NVD API 2.0",
        sourceUrl: `https://nvd.nist.gov/vuln/detail/${id}`,
        publishedAt: publicationDate(cve.published),
        products: cisa
          ? [text(cisa.vendorProject), text(cisa.product)].filter(Boolean)
          : [],
        references: referencesFor(cve),
        reasons,
        actions: [
          text(
            cisa?.requiredAction,
            "Verify exposure, review the vendor advisory and prioritize remediation according to business impact.",
          ),
        ],
      };
      item.priorityScore = initialPriority(item);
      return item;
    })
    .filter((item): item is Vulnerability => item !== null);
}

function latestCisaOnly(
  cisaMap: Map<string, JsonRecord>,
  existing: Set<string>,
) {
  return [...cisaMap.entries()]
    .filter(([id]) => !existing.has(id))
    .sort(
      ([, a], [, b]) =>
        Date.parse(text(b.dateAdded)) - Date.parse(text(a.dateAdded)),
    )
    .slice(0, 24)
    .map(([id, cisa]): Vulnerability => {
      const ransomware = /^known$/i.test(
        text(cisa.knownRansomwareCampaignUse),
      );
      const item: Vulnerability = {
        id,
        title: text(cisa.vulnerabilityName, `${id} · CISA KEV`),
        summary: text(
          cisa.shortDescription,
          "CISA lists this vulnerability as known to be exploited.",
        ),
        priorityScore: 0,
        cvssScore: null,
        cvssVersion: null,
        cvssVector: null,
        severity: "UNKNOWN",
        epssScore: null,
        epssPercentile: null,
        cisaKev: true,
        knownExploited: true,
        knownRansomwareUse: ransomware,
        cisaDueDate: calendarDate(cisa?.dueDate),
        kevDateAdded: calendarDate(cisa?.dateAdded),
        triageRequired: /forensics? triage/i.test(text(cisa?.requiredAction)),
        sourceName: "CISA KEV JSON",
        sourceUrl: "https://www.cisa.gov/known-exploited-vulnerabilities-catalog",
        publishedAt: publicationDate(cisa.dateAdded),
        products: [text(cisa.vendorProject), text(cisa.product)].filter(Boolean),
        references: [],
        reasons: [
          "CISA KEV",
          "Known exploitation",
          ransomware ? "Known ransomware use" : "",
        ].filter(Boolean),
        actions: [
          text(
            cisa.requiredAction,
            "Follow CISA and vendor remediation guidance for this known exploited vulnerability.",
          ),
        ],
      };
      item.priorityScore = initialPriority(item);
      return item;
    });
}

async function enrichWithEpss(items: Vulnerability[]) {
  const candidates = items
    .filter((item) => /^CVE-\d{4}-\d{4,}$/.test(item.id))
    .slice(0, EPSS_BATCH_SIZE);
  if (!candidates.length) {
    return { durationMs: 0, count: 0, ok: false };
  }
  const batches=epssBatches(candidates.map(item=>item.id));
  const responses=await Promise.all(batches.map(async ids=>{
    const url=new URL(EPSS_API_URL);url.searchParams.set('cve',ids.join(','));url.searchParams.set('limit',String(ids.length));
    const response=await fetchJson(url.href);
    const valid=validEpssBatch(response.data,ids);
    return {...response,valid,rows:valid?records(record(response.data)?.data):[]};
  }));
  const scores = new Map(responses.flatMap(response=>response.rows).map(item=>[text(item.cve).toUpperCase(),item]));
  for (const item of candidates) {
    const score = scores.get(item.id);
    if (!score) continue;
    item.epssScore = boundedScore(score.epss, 1);
    item.epssPercentile = boundedScore(score.percentile, 1);
    item.priorityScore = initialPriority(item);
    if (item.epssScore !== null) item.reasons.push("FIRST EPSS");
  }
  return {durationMs:responses.reduce((sum,row)=>sum+row.durationMs,0),count:scores.size,ok:responses.length>0&&responses.every(row=>row.valid)};
}

export async function collectOfficialSources(): Promise<OfficialBackupResult | null> {
  const now = Date.now();
  const coverageStart = new Date(now - NVD_WINDOW_MS);
  const nvdUrl = new URL(NVD_API_URL);
  nvdUrl.searchParams.set("pubStartDate", coverageStart.toISOString());
  nvdUrl.searchParams.set("pubEndDate", new Date(now).toISOString());
  nvdUrl.searchParams.set("resultsPerPage", "2000");

  const [nvd, cisa] = await Promise.all([
    fetchNvdWindow(nvdUrl, fetchJson),
    fetchJson(CISA_KEV_URL),
  ]);


  const nvdHealth = officialSourceHealth(nvd.data, "nvd");
  const cisaHealth = officialSourceHealth(cisa.data, "cisa");
  const cisaMap = cisaMapFrom(cisa.data);
  const items = nvdVulnerabilities(nvd.data, cisaMap);
  const existing = new Set(items.map((item) => item.id));
  items.push(...latestCisaOnly(cisaMap, existing));
  items.sort(
    (a, b) =>
      b.priorityScore - a.priorityScore ||
      (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0),
  );
  const epss = await enrichWithEpss(items);
  items.sort(
    (a, b) =>
      b.priorityScore - a.priorityScore ||
      (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0),
  );

  const generatedAt = new Date().toISOString();
  // Preserve all valid observations already returned by the two core sources.
  // CISA-only rows do not supply a CVSS or NVD withdrawal assertion.
  const observed=new Map<string,Observation>();
  for(const [id,cisa] of cisaMap){
    observed.set(id,{id,nvd:false,kev:true,ransomware:/^known$/i.test(text(cisa.knownRansomwareCampaignUse)),
      cvss:null,cvssVersion:null,epss:null,withdrawn:null,modifiedAt:null});
  }
  const rawNvd=new Map(records(record(nvd.data)?.vulnerabilities).flatMap(wrapper=>{
    const cve=record(wrapper.cve);return cve?[[text(cve.id).toUpperCase(),cve] as const]:[];
  }));
  for(const item of items){
    const raw=rawNvd.get(item.id);
    const nvdOrigin=item.sourceName==="NVD API 2.0"&&!!raw;
    const modified=text(raw?.lastModified);
    const status=text(raw?.vulnStatus);
    observed.set(item.id,{id:item.id,nvd:nvdOrigin,kev:cisaHealth.status==="healthy"?item.cisaKev:null,
      ransomware:item.cisaKev?item.knownRansomwareUse:null,
      cvss:nvdOrigin?item.cvssScore:null,cvssVersion:nvdOrigin?item.cvssVersion:null,epss:item.epssScore,
      withdrawn:nvdOrigin&&/^(rejected|received|awaiting analysis|undergoing analysis|analyzed|modified|deferred)$/i.test(status)?/^rejected$/i.test(status):null,
      modifiedAt:nvdOrigin?publicationDate(modified)||null:null});
  }
  return {
    generatedAt,
    coverageStart: coverageStart.toISOString(),
    coverageEnd: new Date(now).toISOString(),
    vulnerabilities: items.slice(0, 160),
    observations:[...observed.values()].sort((a,b)=>a.id.localeCompare(b.id)),
    sourceHealth: [
      {
        source: "official_nvd_backup",
        label: "NVD API 2.0",
        status: nvdHealth.status,
        required: true,
        durationMs: nvd.durationMs,
        itemsReceived: nvdHealth.received,
        itemsAccepted: items.filter((item) => item.sourceName === "NVD API 2.0").length,
        itemsRejected: nvdHealth.rejected,
        finishedAt: generatedAt,
        error: nvd.error ?? nvdHealth.error,
        ...(nvd.retryAt === undefined ? {} : { retryAt: new Date(nvd.retryAt).toISOString() }),
      },
      {
        source: "official_cisa_backup",
        label: "CISA KEV JSON",
        status: cisaHealth.status,
        required: true,
        durationMs: cisa.durationMs,
        itemsReceived: cisaHealth.received,
        itemsAccepted: items.filter((item) => item.cisaKev).length,
        itemsRejected: cisaHealth.rejected,
        finishedAt: generatedAt,
        error: cisa.error ?? cisaHealth.error,
      },
      {
        source: "official_epss_backup",
        label: "FIRST EPSS API",
        status: epss.ok ? "healthy" : "degraded",
        required: false,
        durationMs: epss.durationMs,
        itemsReceived: epss.count,
        itemsAccepted: epss.count,
        itemsRejected: 0,
        finishedAt: generatedAt,
        error: epss.ok ? null : "Optional enrichment unavailable",
      },
    ],
  };
}

export async function getOfficialBackup() {
  const now = Date.now();
  if (officialCache && officialCache.expiresAt > now) return officialCache.result;
  if (!officialInFlight) {
    officialInFlight = collectOfficialSources()
      .then((result) => {
        officialCache = {
          result,
          expiresAt:
            Date.now() +
            (result ? OFFICIAL_CACHE_TTL_MS : NEGATIVE_CACHE_TTL_MS),
        };
        return result;
      })
      .finally(() => {
        officialInFlight = null;
      });
  }
  return officialInFlight;
}
