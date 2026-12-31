import type { CtiState, PublicationReliability } from "./cti";

export type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "UNKNOWN";

export type Vulnerability = {
  id: string;
  title: string;
  summary: string;
  priorityScore: number;
  cvssScore: number | null;
  cvssVersion: string | null;
  cvssVector: string | null;
  severity: Severity;
  epssScore: number | null;
  epssPercentile: number | null;
  cisaKev: boolean;
  knownExploited: boolean;
  knownRansomwareUse: boolean;
  sourceName: string;
  sourceUrl: string;
  publishedAt: string;
  products: string[];
  references: string[];
  reasons: string[];
  actions: string[];
  cti?: CtiState;
  cisaDueDate?: string | null;
  kevDateAdded?: string | null;
  triageRequired?: boolean;
};

export type SourceHealth = {
  source: string;
  label: string;
  status: "healthy" | "degraded" | "failed" | "fixture_only" | "unknown";
  required: boolean;
  durationMs: number;
  itemsReceived: number;
  itemsAccepted: number;
  itemsRejected: number;
  finishedAt: string;
  error: string | null;
  retryAt?: string;
};

export type DeliveryAttempt = {
  id: "github-raw" | "jsdelivr-cdn" | "official-apis" | "bundled-snapshot" | "sites-native";
  label: string;
  role: "primary" | "transport-backup" | "official-backup" | "offline-fallback";
  status: "used" | "available" | "failed" | "skipped" | "cooldown";
  url: string;
  reason?: string | null;
  retryAt?: string | null;
};

export type DistributionPoint = {
  key: Severity;
  label: string;
  count: number;
  color: string;
};

export type ScoreBand = {
  label: string;
  count: number;
  from: number;
  to: number;
};

export type HistoryPoint = {
  date: string;
  assessed: number;
  aboveThreshold: number;
  immediateAttention: number;
  critical: number;
  high: number;
  degraded: boolean;
  /** Optional, derived solely from this date’s verified immutable archive. */
  closure?: {policy: "sites-daily-v2" | "sites-daily-v3"; scheduledFor: string; deadlineAt: string; publishedAt: string; publicationId: string};
};

export type AnalystItem = {
  title: string;
  sourceName: string;
  author: string | null;
  excerpt: string;
  sourceUrl: string;
  publishedAt: string;
};

export type ContextItem = AnalystItem | null;

export type CommunitySignal = {
  title: string;
  sourceName: string;
  sourceUrl: string;
  discussionUrl: string;
  score: number;
  comments: number;
  publishedAt: string;
  caveat: string;
};

export type CommunityItem = CommunitySignal | null;

/** Only the observed native signals needed to explain a change between closes. */
export type NativeSampleSignals = Pick<Vulnerability,
  "priorityScore" | "cvssScore" | "epssScore" | "cisaKev" | "knownExploited" | "knownRansomwareUse"
>;

/** Comparison of two immutable, bounded daily samples, not all CVEs or a CTI state feed. */
export type NativeSampleComparison = {
  basis: "verified-daily-samples";
  previousDate: string;
  currentDate: string;
  previousCount: number;
  currentCount: number;
  entered: number;
  left: number;
  retained: number;
  changedPriority: number;
  changedEvidence: number;
  /** Omitted on older projections. An empty array means no retained CVE changed. */
  changes?: Array<{ id: string; before: NativeSampleSignals; after: NativeSampleSignals }>;
};

export type DashboardData = {
  nativeSampleComparison?: NativeSampleComparison;
  nativeDaily?: import("./sites-daily").NativeDaily;
  nativeRuntime?: {
    policyVersion?: "sites-daily-v2" | "sites-daily-v3";
    collectorVersion?: "sites-collector-3" | "sites-collector-4" | "sites-collector-5";
    /** Backward-compatible expected-evidence lane; not proof of availability. */
    longitudinalProjection?: "received-v1";
    /** New proof contract; older readers still require the v1 evidence lane. */
    longitudinalProofVersion?: 2;
    /** Exact full-batch commitment anchored in the immutable v2 daily archive. */
    longitudinalProof?: { slot: 0 | 1 | 2; batch: import("./native-batch-proof").BatchProof };
    storage: "persistent" | "unavailable";
    lastAttemptAt: string;
    lastAttemptOutcome: "collected" | "partial" | "failed" | "busy" | "not-attempted";
    lastError: string | null;
    runId: string | null;
    scope: string;
    /** Versioned index of immutable daily archives, not transient observations. */
    historySource?: "canonical-archives-v1" | "canonical-archives-v2";
    historyWindowEnd?: string;
    historyReadComplete?: boolean;
  };
  schemaVersion: 1;
  project: "CyberDailyLog";
  generatedAt: string;
  coverageStart: string;
  coverageEnd: string;
  pipelineStatus: "operational" | "degraded";
  dataMode: "live" | "official-backup" | "repository-snapshot" | "sites-native";
  deliveryOrigin: DeliveryAttempt["id"];
  deliveryChain: DeliveryAttempt[];
  coverageConfidence: "high" | "medium" | "low";
  coverageState: "sufficient" | "limited" | "insufficient";
  minimumPriority: number;
  assessed: number;
  aboveThreshold: number;
  immediateAttentionCount: number;
  immediateAttention: string;
  distribution: DistributionPoint[];
  scoreBands: ScoreBand[];
  vulnerabilities: Vulnerability[];
  sourceHealth: SourceHealth[];
  history: HistoryPoint[];
  humanContext: ContextItem;
  communityPulse: CommunityItem;
  analystBriefs: AnalystItem[];
  communitySignals: CommunitySignal[];
  repositoryUrl: string;
  reportUrl: string;
  lastFetchAt: string;
  nextRefreshAt: string;
  refreshIntervalMinutes: number;
  ctiSummary?: { newVulnerabilities: number; stateChanges: number; kev: number; ransomware: number } | null;
  publicationReliability?: PublicationReliability | null;
};

export type DashboardFeed = {
  schema_version?: number;
  history?: Array<{
    date?: string;
    generated_at?: string;
    assessed?: number;
    above_threshold?: number;
    immediate_attention?: number;
    critical?: number;
    high?: number;
    degraded?: boolean;
  }>;
};
