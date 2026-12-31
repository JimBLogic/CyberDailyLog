# CTI continuity: two independent proofs

**R6 content-integrity proposal:** [what the cryptographic commitment proves](CTI_CONTENT_PROOF.md), including the older evidence boundary and exact-batch verification. This document otherwise describes the R5 continuity contract.

[Español](CTI_CONTINUITY.es.md)

This note documents the proposed R5 continuity correction. It does not certify a deployed release, a test count, a new collection, or a historical repair.

```mermaid
flowchart TD
    A["Daily source observations"] --> B["Immutable core archive"]
    B --> C{"Exact publication readback?"}
    C -->|No| D["Core close not verified"]
    C -->|Yes| E["Core close verified"]
    E --> F{"Evidence for expected longitudinal scope"}
    F -->|Missing or invalid| G["Continuity incomplete / reconciliation required"]
    F -->|Valid| H{"Prior checkpoint verified and no new interior gap?"}
    H -->|No| G
    H -->|Yes| I["Eligible for bounded contiguous advance"]
    I --> M["Carry unresolved legacy gaps as incomplete"]
    G --> J["Retain last verified projection and disclose limits"]
    M --> K["Read back new checkpoint before crediting"]
    L["Legacy historical corpus"] -. "Separate provenance" .-> J
```

## Interpretation contract

- **Core close:** a verified immutable daily publication with validated core sources and matching publication identity. A failure to retain detailed continuity evidence must not relabel an already verified daily close as failed.
- **Longitudinal continuity:** a *separate* evidence projection over received observations, or explicitly marked historical samples. A record expected to have full-received evidence cannot silently fall back to a sample and still claim complete continuity.
- **Checkpoint:** a bounded derived index, not the underlying source. If new expected evidence is missing/corrupt, a new interior gap cannot be safely reconciled, or prior proof cannot be established, retain the last verified projection and report reconciliation required. An already documented unresolved legacy gap does not permanently freeze new work: append only new contiguous, closes whose expected observation files pass the existing publication-binding checks to the verified old state, while explicitly retaining the incomplete-continuity status. Do not invent missing observations, rewrite a prior daily archive, or re-query providers to manufacture evidence for a past close.
- **Historical provenance:** the separately inventoried 80,525 unique historical CVE IDs each carry one first-observation date: 55,884 from direct collector observations and 24,641 derived from retained reports. These are neither the current native observed ledger nor 80,525 active CVEs. Original dates and evidence bases remain distinct; no blanket merge or restored coverage is implied.

## Example: late evidence

Day 1: the archive is confirmed with CVE-A in the selected sample. Day 2: evidence is unavailable or not yet reconciled. Day 3: CVE-A appears again. A later sighting does not prove that the CVE was resolved on Day 2, or even that it left the sample. Until Day 2 evidence is verified, continuity is incomplete; the last verified projection is retained. If genuine previously preserved evidence becomes available before promoting the prospective checkpoint, chronological replay can proceed within the bounded window. No historical archive is rewritten and no missing evidence is backfilled. A previously documented legacy gap remains explicitly incomplete while later contiguous verified closes can advance. Only a verified intervening sample excluding CVE-A supports the labels “sample left” and “sample returned”.

A missing CVSS or EPSS value never means zero or a severity reduction. Version/method transitions are not measured severity revisions. The NVD publication window does not guarantee observation of all later modifications to old CVEs; the full CISA catalog, the selected display sample, NVD received records, and EPSS-enriched records have different scopes.

## Checkpoint retention

For an unresolved legacy checkpoint, at most two derived generations (the original active and its previous, if available) are protected as reconciliation anchors; ordinary later generations retain current and predecessor. This adds at most two derived generations to the normal bounded retention policy, not additional daily archives. Actual production storage growth has not been measured. A new interior gap blocks prospective checkpoint promotion until genuine evidence is available; daily publication and archival remain independent. A long unresolved new gap may require a separate reviewed repair. New marked checkpoints also spot-check the latest expected observation file on explicit reads and before advancement; temporary loss or invalidity blocks advancement without permanently adding a legacy gap. This is not a periodic re-audit of every historical file.

## Acceptance and limits

Candidate verification should cover: missing and corrupt expected evidence, identity mismatch, new interior date missing before a later close, a genuine late close becoming available before prospective promotion, unresolved legacy gaps preserved while new contiguous verified closes advance, unchanged legacy sample-only data, failed checkpoint readback, and repeated execution without extra writes or double-counting. Closure proof remains distinct from continuity proof. A bounded replay is not a guarantee of lifetime coverage; absence is never resolution. Evaluate old source provenance separately and do not claim a repaired gap without exact evidence. No claim is made here about production deployment or real provider completeness.

## Readback example: 31 December 2026, before the correction

The [dated daily archive](https://cyberdailylog.jimblogic.chatgpt.site/api/daily?date=2026-12-31) was confirmed at 05:05:41 Madrid (04:05:41 UTC). The separate longitudinal endpoint reported 28 observed closes over 32 calendar days, including 3 full-received and 25 sample-only closes. The [28-day reliability](https://cyberdailylog.jimblogic.chatgpt.site/api/reliability) identified four not-verified dates (18, 19, 24 and 25 December). These are gaps in verification, not proof of missing CVEs or a provider failure. The reported ledger has 6,634 distinct observed IDs; it is not the historical index of 80,525.

`complete` now describes the verifiable continuity of the retained projection, not the daily close or full CVE universe. The additive API fields `continuityGaps`, `pendingCloses`, `missingExpectedSidecars`, and `reconciliationRequired` distinguish an interior gap, observed closes not yet incorporated, missing expected observation files, and unresolved legacy coverage. Older missing expected files beyond the audit window may be unknown; a zero count does not absolve the old checkpoint when reconciliation is required. Invalid or unreadable expected files remain a distinct count.

The existing sidecar binding checks date, publication identity, generation time, sample values and received source counts. It does **not** cryptographically commit every off-sample observation. A crash between canonical archive readback and sidecar persistence remains possible; the correction detects and contains the resulting incompleteness rather than recreating the historical data. Durable pre-commit staging by publication identity and content-digest binding, with explicit reconciliation of older derived state, are a separate future improvement.
