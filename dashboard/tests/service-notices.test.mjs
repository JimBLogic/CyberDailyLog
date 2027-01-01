import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

function load(name, dependencies = {}) {
  const context = { exports: {}, Intl, Date, require: (name) => {
    if (dependencies[name]) return dependencies[name];
    throw new Error(`Unexpected dependency: ${name}`);
  } };
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(`../lib/${name}.ts`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, context);
  return context.exports;
}
const daily = load("sites-daily");
const freshness = load("sites-freshness", { "./sites-daily": daily });
const { serviceNoticesActive: active, serviceRestored: restored, SERVICE_NOTICES_END: end } = load("service-notices", {
  "./sites-daily": daily, "./sites-freshness": freshness,
});
const now = Date.parse("2026-11-20T12:00:00Z");
const healthy = {
  dataMode: "sites-native", generatedAt: "2026-11-20T11:55:00Z",
  pipelineStatus: "degraded", coverageState: "limited",
  sourceHealth: ["official_cisa_backup", "official_nvd_backup"].map(source => ({ source, status: "healthy" })),
  nativeRuntime: { storage: "persistent", lastAttemptOutcome: "collected", lastError: null },
  nativeDaily: { date: "2026-11-20", policy: "sites-daily-v3", scheduledFor: "2026-11-20T04:00:00Z", deadlineAt: "2026-11-20T05:00:00Z", status: "complete", coreComplete: true, publicationId: "pub-1", publishedAt: "2026-11-20T04:01:00Z" },
  history: [{date:"2026-11-20",closure:{policy:"sites-daily-v3",scheduledFor:"2026-11-20T04:00:00Z",deadlineAt:"2026-11-20T05:00:00Z",publicationId:"pub-1",publishedAt:"2026-11-20T04:01:00Z"}}],
};
const broken = { ...healthy, nativeRuntime: { ...healthy.nativeRuntime, lastAttemptOutcome: "failed" } };

test("notices stop at the start of November 22 in Madrid, even if service is down", () => {
  assert.equal(end, Date.parse("2026-11-21T23:00:00Z"));
  assert.equal(active(broken, now), true);
  assert.equal(active(broken, end - 1), true);
  for (const at of [end, end + 1, Date.parse("2026-11-23T12:00:00Z"), null, NaN, Date.parse("2026-11-15T22:59:59Z")]) {
    assert.equal(active(broken, at), false);
  }
});

test("healthy independent Sites suppresses both notices before the expiry date", () => {
  assert.equal(restored(healthy, now), true);
  assert.equal(active(healthy, now), false);
});

test("recent data alone cannot conceal a failed collection or missing daily publication", () => {
  const cases = [
    broken,
    { ...healthy, generatedAt: "2026-11-17T12:00:00Z" },
    { ...healthy, generatedAt: "2026-11-21T12:00:00Z" },
    { ...healthy, nativeDaily: undefined },
    { ...healthy, history: [] },
    { ...healthy, nativeDaily: { ...healthy.nativeDaily, coreComplete: false } },
    { ...healthy, nativeDaily: { ...healthy.nativeDaily, date: "2026-11-19" } },
    { ...healthy, sourceHealth: healthy.sourceHealth.slice(0, 1) },
    { ...healthy, sourceHealth: healthy.sourceHealth.map(row => ({ ...row, status: "degraded" })) },
    { ...healthy, nativeRuntime: { ...healthy.nativeRuntime, storage: "unavailable" } },
    { ...healthy, nativeRuntime: { ...healthy.nativeRuntime, lastAttemptOutcome: "partial" } },
    { ...healthy, nativeRuntime: { ...healthy.nativeRuntime, lastError: "Collection failed" } },
  ];
  for (const data of cases) assert.equal(active(data, now), true);
});

test("legacy recovery requires a recent live report and complete operational coverage", () => {
  const data = { ...healthy, dataMode: "live", pipelineStatus: "operational", coverageState: "sufficient" };
  assert.equal(active(data, now), false);
  for (const patch of [{ dataMode: "repository-snapshot" }, { dataMode: "official-backup" },
    { pipelineStatus: "degraded" }, { coverageState: "limited" },
    { publicationReliability: { coreComplete: false } }, { generatedAt: "invalid" }]) {
    assert.equal(active({ ...data, ...patch }, now), true);
  }
});
