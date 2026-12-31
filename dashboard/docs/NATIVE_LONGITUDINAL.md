# Longitudinal CTI evidence · v66 candidate (2026-12-28)

> Historical v66 design record. For the revised continuity semantics and limitations, see [CTI continuity](CTI_CONTINUITY.md) · [Español](CTI_CONTINUITY.es.md).

## What is and is not recovered

There are three separate evidence strata, not a merged scoring model:

| Stratum | Meaning | Scope |
|---|---|---|
| Historical Python index | Earliest recorded UTC date in the retained CTI state | 80,525 distinct IDs; 55,884 collector observations, 24,641 retained-report dates; no historical scores imported |
| Verified native archives | Daily archived sample, at most 160 selected CVEs | Replay only; old source records outside the sample cannot be reconstructed |
| Full native observation sidecars | Normalized NVD and CISA rows already received by the existing collector, plus available EPSS | Future verified daily publications only; no extra provider requests |

The historical index is generated offline from the committed gzip state
(`reports/cti-state.json.gz`, GitHub commit `e3fe269d03a6036a14fd04b15264c34f851c44bb`).
The generator records the source SHA-256 and independently decodes every
date and origin. 80,525/80,525 match; the grouped date-only projection is
506,317 bytes. No timestamps of new discovery are inferred.

## Independently reproduced December evidence

- December 1–28: 24 verified closes, 2,502 distinct CVEs in the retained
  samples, 2,347 sample exits and five returns. Of the 80,525 historical IDs,
  16 overlap these archives; zero overlap the current selection.
- 25 adjacent CVSS differences are missing/available transitions, not
  comparable revisions. Unknown never replaces a previously known value.
- November 29–December 28: 26 verified closes, 2,724 distinct CVEs, 2,569
  exits and five returns; four missing archive dates remain missing.
- Sample exits are not remediation, and re-entry is not rediscovery.
  An observed KEV addition is not proof of the actual addition date; a
  change of CVSS version is not a comparable severity revision.

## Persistence and bounds

```mermaid
flowchart TD
  A[Normal Sites collection] --> B[Existing 160-item daily archive]
  A --> C[Normalized received observations]
  B --> D{Immutable publication readback}
  C --> D
  D -->|Verified| E[Daily observation sidecar bound to date and publication ID]
  E --> F[16 fixed-hash checkpoint shards]
  F --> G[Atomic conditional manifest replacement]
  B --> H[Read-only archive replay]
  G --> I[Explicit longitudinal lookup]
  H --> I
```

The existing close remains the only source of publication status.
Older archives lack the eligibility marker, so replay avoids probing nonexistent
sidecars. The marker alone does not establish a successful sidecar write. A sidecar is
written only after the canonical new archive is read back, with no synthetic
rows and no new provider calls. The sidecar validates sample values and exact
received NVD/CISA counts against the canonical archive. If a sidecar is absent
or invalid, the archived sample is the fallback; degraded evidence must not
be silently called full coverage. EPSS remains limited by the existing batch.

A checkpoint stages 16 immutable, publication-bound shards, at most 4 MiB each,
and reads each back before replacing its single conditional manifest. Partial
writes cannot promote it. The prior generation is retained; only a derived
generation superseded by two verified generations is eligible for cleanup.
Daily archives/sidecars are never deleted or rewritten. Replay can repair a
missed update within 30 days. A longer interruption or capacity overflow
leaves the old checkpoint intact and requires a separately reviewed repair.
The UI exposes the actual last date and incomplete evidence instead of
fabricating continuity. Recent events are capped at eight per CVE; totals and
last known facts persist, and original daily sidecars remain available.
No general NVD status scan is added: withdrawal/modification is recorded only
when explicitly received within the existing publication window.

The new endpoint `GET /api/longitudinal[?id=CVE-…]` is explicit and read-only.
It returns aggregate evidence and at most one CVE. No public page read writes
R2, contacts an intelligence provider, or changes the scheduler. Before the
first checkpoint, a bounded 30-day replay is coalesced per runtime for 15
minutes. Historical dates are looked up separately. A verified checkpoint
only needs its manifest and one shard for an individual CVE.

## Reproduce locally

```sh
python3 scripts/build-historical-first-seen.py ../reports/cti-state.json.gz lib/historical-first-seen.json
node scripts/replay-longitudinal.mjs /path/to/dated-verified-archive-exports
node scripts/benchmark-longitudinal.mjs
bash scripts/sites-env.sh -- npm test
npm run typecheck
npm run lint
npm run validate:artifact
```

Synthetic 80,000-record sizing: 16 shards, 5,000 maximum records per shard;
1,910,609 bytes maximum shard (below the 4,194,304 byte ceiling), 30,569,744
bytes total for one generation. Local Node run ~4.1 s; peak RSS 226,440 KiB
includes TypeScript compilation, fixture generation and the local benchmark
runner. This is sizing evidence, not a Cloudflare memory or latency claim.
Two retained generations are about 61 MB at that synthetic size, excluding
daily sidecars. Continuous changes can grow event payloads; actual storage,
latency, memory and capacity must be measured after scheduled writes.

Tested locally using deterministic fixtures and a compiled Worker with R2
and synthetic providers. Production read-only replay can be verified without
a new collection; the first real full sidecar/checkpoint, resource behavior
and autonomous closure correlation remain unverified until the next normal
scheduled run. No change to GHSA, scoring weights, schedule, historical
Python pipeline, or archived publication timestamps.
