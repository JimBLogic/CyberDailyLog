import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = ts.transpileModule(
  readFileSync(new URL("../lib/nvd-window.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } },
).outputText;
const url = new URL("https://services.nvd.nist.gov/rest/json/cves/2.0?pubStartDate=2026-11-04T11:00:00Z&pubEndDate=2026-11-06T11:00:00Z&resultsPerPage=2000");
const page = (startIndex, totalResults, vulnerabilities) => ({
  data: { startIndex, totalResults, resultsPerPage: vulnerabilities.length, vulnerabilities },
  error: null,
  durationMs: 1,
});
const failure = (error, options = {}) => ({ data: null, error, durationMs: 1, ...options });

function collector() {
  let now = 0;
  const context = {
    exports: {}, URL,
    Date: { now: () => now },
    setTimeout(resolve, delay) { now += delay; resolve(); },
  };
  vm.runInNewContext(source, context);
  return { collect: context.exports.fetchNvdWindow, now: () => now, advance: ms => { now += ms; } };
}

test("NVD pages use one date window, pace requests and stop on complete coverage", async () => {
  const { collect, now } = collector();
  const calls = [];
  const result = await collect(url, async (input, timeout) => {
    const query = new URL(input);
    calls.push({ query, timeout, at: now() });
    return query.searchParams.has("startIndex") ? page(2, 3, [3]) : page(0, 3, [1, 2]);
  });
  assert.equal(result.data.vulnerabilities.length, 3);
  assert.equal(result.error, null);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].timeout, 25_000);
  assert.equal(calls[1].at, 6_100);
  for (const name of ["pubStartDate", "pubEndDate"]) {
    assert.equal(calls[1].query.searchParams.get(name), calls[0].query.searchParams.get(name));
  }
  assert.equal(calls[1].query.searchParams.get("startIndex"), "2");
});

test("a transient timeout or HTTP 503 retries once and honours Retry-After", async () => {
  for (const error of ["Source request timed out", "HTTP 503"]) {
    const { collect, now } = collector();
    const calls = [];
    const result = await collect(url, async input => {
      calls.push({ input, at: now() });
      if (calls.length === 1) return failure(error, { failure: "transient", retryAt: 15_000 });
      return page(0, 1, [1]);
    });
    assert.equal(result.error, null);
    assert.equal(result.data.vulnerabilities.length, 1);
    assert.deepEqual(calls, [{ input: url.href, at: 0 }, { input: url.href, at: 15_000 }]);
  }
});

test("permanent failures and long Retry-After values stop without issuing another request", async () => {
  for (const failed of [
    failure("HTTP 403"),
    failure("Invalid source JSON"),
    failure("HTTP 429", { retryAt: 120_000 }),
    failure("HTTP 503", { failure: "transient", retryAt: 90_000 }),
  ]) {
    const { collect } = collector();
    let calls = 0;
    const result = await collect(url, async () => ++calls === 1 ? page(0, 2, [1]) : failed);
    assert.equal(calls, 2);
    assert.equal(result.data.vulnerabilities.length, 1);
    assert.equal(result.error, failed.error);
    assert.equal(result.retryAt, failed.retryAt ?? 12_200);
  }
});

test("an oversized later page is retried at the same offset with a smaller size", async () => {
  const { collect } = collector();
  const calls = [];
  const result = await collect(url, async input => {
    const query = new URL(input);
    calls.push([query.searchParams.get("startIndex"), query.searchParams.get("resultsPerPage")]);
    if (calls.length === 1) return page(0, 4, [1]);
    if (calls.length === 2) return failure("Source response exceeds byte limit", { failure: "limit" });
    return calls.length === 3 ? page(1, 4, [2]) : page(2, 4, [3, 4]);
  });
  assert.equal(result.error, null);
  assert.equal(result.data.vulnerabilities.length, 4);
  assert.deepEqual(calls, [[null, "2000"], ["1", "2000"], ["1", "1000"], ["2", "1000"]]);
});

test("inconsistent totals, malformed first pages and page exhaustion remain incomplete", async () => {
  let result = await collector().collect(url, async input => !new URL(input).searchParams.has("startIndex")
    ? page(0, 3, [1])
    : page(1, 4, [2]));
  assert.match(result.error, /mismatch/);
  assert.equal(result.data.vulnerabilities.length, 1);

  const invalid = page(0, 1, [1]);
  invalid.data.resultsPerPage = 0;
  result = await collector().collect(url, async () => invalid);
  assert.match(result.error, /mismatch/);
  assert.equal(result.data, null);

  let calls = 0;
  result = await collector().collect(url, async () => page(calls++, 99, [1]));
  assert.equal(calls, 4);
  assert.equal(result.data.vulnerabilities.length, 4);
  assert.match(result.error, /page budget/);
});

test("the last request is limited by the remaining window budget", async () => {
  const { collect, advance } = collector();
  const timeouts = [];
  const result = await collect(url, async (input, timeout) => {
    const offset = Number(new URL(input).searchParams.get("startIndex"));
    timeouts.push(timeout);
    advance(timeout);
    return page(offset, 8, [offset]);
  });
  assert.deepEqual(timeouts, [25_000, 25_000, 25_000, 5_000]);
  assert.equal(result.durationMs, 80_000);
  assert.match(result.error, /page budget/);
});
