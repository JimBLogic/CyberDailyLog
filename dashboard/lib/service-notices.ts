import type { DashboardData } from "./types";
import { coreSourcesComplete } from "./sites-daily";
import { sitesFreshness } from "./sites-freshness";

export const SERVICE_NOTICES_START = Date.parse("2026-11-16T00:00:00+01:00");
export const SERVICE_NOTICES_END = Date.parse("2026-11-22T00:00:00+01:00");

export function serviceRestored(data: DashboardData, now: number) {
  if (data.dataMode === "sites-native") {
    // Native Sites intentionally excludes GHSA and the historical CTI model.
    // Recovery is measured against its own persisted daily core, not that scope.
    return sitesFreshness(data, now) === "current" &&
      coreSourcesComplete(data.sourceHealth) &&
      data.nativeRuntime?.lastAttemptOutcome === "collected" &&
      !data.nativeRuntime.lastError;
  }
  const generated = Date.parse(data.generatedAt);
  return data.dataMode === "live" && Number.isFinite(generated) &&
    generated <= now + 60_000 && now - generated <= 36 * 3_600_000 &&
    data.pipelineStatus === "operational" && data.coverageState === "sufficient" &&
    data.publicationReliability?.coreComplete !== false;
}

export function serviceNoticesActive(data: DashboardData, now: number | null) {
  return now !== null && Number.isFinite(now) &&
    now >= SERVICE_NOTICES_START && now < SERVICE_NOTICES_END &&
    !serviceRestored(data, now);
}
