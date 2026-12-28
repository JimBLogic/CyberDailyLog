export type PageResult = {
  data: unknown;
  durationMs: number;
  error: string | null;
  failure?: "transient" | "limit";
  retryAt?: number;
};
type FetchPage = (url: string, timeoutMs: number) => Promise<PageResult>;

const REQUEST_TIMEOUT_MS = 25_000;
const WINDOW_TIMEOUT_MS = 80_000;
const MIN_REQUEST_SPACING_MS = 6_100;
const MAX_PAGES = 4;
const SMALLER_PAGE_SIZE = 1_000;
const INVALID_PAGE = "NVD pagination contract mismatch";

function validPage(value: unknown, offset: number, expectedTotal?: number) {
  if (!value || typeof value !== "object") return null;
  const payload = value as Record<string, unknown>;
  const { vulnerabilities, startIndex, totalResults, resultsPerPage } = payload;
  if (!Array.isArray(vulnerabilities) || startIndex !== offset ||
      typeof totalResults !== "number" || !Number.isSafeInteger(totalResults) ||
      typeof resultsPerPage !== "number" || !Number.isSafeInteger(resultsPerPage) ||
      resultsPerPage < vulnerabilities.length || offset + vulnerabilities.length > totalResults ||
      (expectedTotal !== undefined && totalResults !== expectedTotal) ||
      (vulnerabilities.length === 0 && offset < totalResults)) return null;
  return { payload, vulnerabilities, totalResults };
}

export async function fetchNvdWindow(url: URL, fetchPage: FetchPage): Promise<PageResult> {
  const startedAt = Date.now();
  const deadline = startedAt + WINDOW_TIMEOUT_MS;
  let nextRequestAt = startedAt;
  let requests = 0;
  let recovered = false;
  let pageSize = Number(url.searchParams.get("resultsPerPage") ?? 2_000);

  function finish(data: unknown, error: string | null, retryAt?: number): PageResult {
    if (error && requests > 1) retryAt = Math.max(retryAt ?? 0, nextRequestAt);
    return { data, error, retryAt, durationMs: Date.now() - startedAt };
  }

  async function request(page: URL, retryAt = 0) {
    const earliest = Math.max(nextRequestAt, retryAt);
    const delay = earliest - Date.now();
    if (delay > 0) await new Promise<void>(resolve => setTimeout(resolve, delay));
    const now = Date.now();
    const remaining = deadline - now;
    if (remaining <= 0) return finish(null, "NVD collection time budget exceeded");
    nextRequestAt = now + MIN_REQUEST_SPACING_MS;
    requests++;
    return fetchPage(page.href, Math.min(remaining, REQUEST_TIMEOUT_MS));
  }

  async function get(page: URL) {
    if (nextRequestAt >= deadline) return finish(null, "NVD collection time budget exceeded");
    const result = await request(page);
    const shrink = result.failure === "limit" && pageSize > SMALLER_PAGE_SIZE;
    if (recovered || (!shrink && result.failure !== "transient") ||
        Math.max(nextRequestAt, result.retryAt ?? 0, Date.now()) >= deadline) return result;
    recovered = true;
    if (shrink) {
      pageSize = SMALLER_PAGE_SIZE;
      page.searchParams.set("resultsPerPage", String(pageSize));
    }
    return request(page, result.retryAt);
  }

  const first = await get(new URL(url));
  if (first.error) return finish(null, first.error, first.retryAt);
  const initial = validPage(first.data, 0);
  if (!initial) return finish(null, INVALID_PAGE);

  const rows = [...initial.vulnerabilities];
  let error: string | null = null;
  let retryAt: number | undefined;
  for (let page = 1; rows.length < initial.totalResults && page < MAX_PAGES; page++) {
    const next = new URL(url);
    next.searchParams.set("startIndex", String(rows.length));
    next.searchParams.set("resultsPerPage", String(pageSize));
    const response = await get(next);
    const result = validPage(response.data, rows.length, initial.totalResults);
    if (response.error || !result) {
      error = response.error ?? INVALID_PAGE;
      retryAt = response.retryAt;
      break;
    }
    rows.push(...result.vulnerabilities);
  }
  if (rows.length !== initial.totalResults) error ??= "NVD window incomplete or page budget exceeded";
  return finish({ ...initial.payload, vulnerabilities: rows, resultsPerPage: rows.length }, error, retryAt);
}
