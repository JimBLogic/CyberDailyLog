# CTI evidence integrity · candidate for Sites v79

[Español](CTI_RELEASE_INTEGRITY.es.md) · [Native operations](SITES_NATIVE.md) · [CTI continuity](CTI_CONTINUITY.md) · [Batch content commitment](CTI_CONTENT_PROOF.md)

**Status: release candidate, not deployed.** This is a defensive integrity gate for the existing native dashboard. It does not change the CVSS category rules, CDL priority formula, source scope, daily schedule, historical Python corpus or underlying daily archives.

## Three different facts

| Question | Evidence and limit |
| --- | --- |
| Did the daily core close? | One canonical publication receipt, valid CISA/NVD core, exact Madrid civil-day target and deadline, usable sample. |
| Is the sample internally consistent? | At most 160 distinct CVEs; recorded counts, categories, bounded scores and immediate-attention flags must match the sample. This checks consistency, not the truth of a provider's claim. |
| Is a derived historical checkpoint intact? | Receipt metadata for all 16 shards, content hash for the selected shard/new-generation readback, declared byte lengths and counter totals. A checkpoint is not a signature, source authentication or proof of historical completeness. |

```mermaid
flowchart TD
    A["Existing immutable daily archive"] --> B{"Madrid receipt and core sources valid?"}
    B -->|No| C["Unverified; keep earlier observation with its date"]
    B -->|Yes| D{"Sample internally consistent?"}
    D -->|No| C
    D -->|Yes| E["Usable daily archive; on-time or late"]
    E --> F{"Expected received batch evidence?"}
    F -->|Absent or invalid| G["Continuity incomplete"]
    F -->|Valid| H["Derived checkpoint candidate"]
    H --> I{"All shard receipts / write readbacks agree?"}
    I -->|No| G
    I -->|Yes| J["Commit new generation; retain explicit legacy limits"]
```

A late same-day publication can be a valid close, but not an on-time close; a publication belonging to another Madrid day cannot certify this day. V2 historical policy is not the V3 punctuality target. A matching timestamp in mutable state is not an immutable archive. The V3 collection timestamp cannot be after its own publication. If the canonical archive of a recorded close disappears, the normal collector does not regenerate it with fresh observations under the old publication ID; a mismatched cached receipt also cannot grant success.

## Public read contracts

- `/api/health`: additive `daily.receiptValid` and `daily.archiveIntegrity` fields distinguish a valid V3 receipt from a usable, missing or invalid daily archive. `CURRENT` does not mean all optional sources succeeded. An inconsistent archive cannot earn `coreComplete` or deadline credit. The retained observation keeps its timestamp.
- `/api/dashboard` and Simple/Advanced views: the archive is authoritative for the day's confirmation; an unavailable or corrupt archive does not imply an empty sample or a repaired CVE. A legacy close receives historical-policy wording rather than V3 punctuality credit.
- `/api/daily?date=YYYY-MM-DD`: invalid receipt/sample combinations do not produce a verified dated report. No underlying file is erased or overwritten.
- `/api/reliability`: explicit historical review reads the bounded thirty-day archive index, with coalesced review of the past window (up to 15 minutes on success, shorter on incomplete read), and verifies today's archive separately. Regular reads retain bounded indexed behavior. No recollection or backfill is triggered. The bounded history index excludes ambiguous receipt IDs reused across distinct dates, including when today’s read fails. Health is deliberately today-only, not a thirty-day uniqueness audit.
- `/api/longitudinal`: `complete` describes continuity of the observed projection. The new `checkpointIntegrity`, `checkpointIntegrityScope`, `checkpointIntegrityBasis`, `checkpointIntegrityCheckedAt` and `checkpointDetailDigestVerified` fields distinguish metadata checking, full digest readback where available, older uncommitted state, and unavailable checkpoint evidence.

## New checkpoint generation boundary

Each new generation includes 16 ordered receipts with shard index, SHA-256 digest, byte length, ETag and counters. Counter sums must match the manifest. Under R2, explicit aggregate reads check shard metadata (a positive result may be cached for up to 30 seconds; the actual check time is reported) instead of downloading every shard on every request. Detail reads recompute the selected shard digest. Append inputs are verified and new shards read back before the conditional manifest replacement.

A retained generation with no receipt declaration is **legacy-uncommitted**. Before deriving a successor, all legacy shard schemas and aggregate counters must be checked; impossible values block promotion. New receipts derived from such a generation carry the **legacy-derived** basis, not a retroactive authenticity claim. A simultaneous replacement of the manifest and all its data, or removal of all receipt fields to resemble a legacy generation, is outside this commitment. Invalid or missing evidence can result in a bounded archive replay with explicit incomplete status. The bounded longitudinal replay and append reject a publication identity reused on a different date. For an existing checkpoint, comparison starts with its last publication identity; it is not a lifetime uniqueness audit. Do not repair a historical gap by recollecting today's source values.

## EPSS input validation

The [FIRST EPSS API](https://api.first.org/epss/) documents decimal probabilities and percentiles. Decimal strings are checked before numeric conversion: alternate radices, exponent notation, whitespace, precision overflow and extreme underflow do not manufacture a valid probability. A real zero remains zero; a CVE omitted from the response remains unavailable. The [FIRST FAQ](https://www.first.org/epss/faq) describes the daily release cadence. Per-score observation-date provenance and NVD metric-issuer provenance are separate future schema decisions, not backfilled in this candidate.

## Adversarial regression matrix
| Fault injected into local fixtures | Original failure | Candidate acceptance gate |
| --- | --- | --- |
| Wrong Madrid deadline or archived publication in the wrong/future day | A matching mutable receipt could earn closure/timing credit | Reject date/time, agree across health, dashboard, daily route and longitudinal view |
| Missing/corrupt completed archive | Mutable state could retain the close or writer could regenerate it under its previous ID | Retain observation, withhold closure, no reconstruction or new provider call for known missing evidence |
| Impossible sample counts or score beyond its range | Archive and history could disagree | Reject sample; valid receipt tracked separately, no usable core closure claim |
| Reused publication ID on another date, including read failure | Conflicting historical points or repeat observation could receive credit | Exclude ambiguous calendar points; bounded longitudinal projection retains earlier distinct observation and marks incomplete |
| Missing, altered or swapped checkpoint shard; forged manifest totals | Aggregate could still claim complete; altered content could be displayed | Verify ordered receipt counter sums and R2 metadata; read and hash selected shard; fall back incomplete |
| Invalid UTF-8 bytes that decode to an identical replacement character | Decoded-text comparison alone could conceal a byte change | Fatal byte decoding and exact digest readback |
| Impossible inherited legacy score/event | New receipt could preserve structurally impossible prior data | Validate legacy schemas and totals before any successor writes |
| Alternate numeric radices, exponent strings or underflow in EPSS | Coercion could yield a seemingly valid probability | Validate bounded decimal representation, preserve unknown vs real zero |

All faults are synthetic. These are engineering regression cases, not observed production breaches or a proof that no other failure mode exists.

## Actual candidate browser readback (synthetic fixtures)

The two 320px screenshots below show the real compiled dashboard from the isolated browser test. The negative fixture retains the same observed CVE but its daily archive has an impossible severity count. The clear state change is the point: a retained observation is not a verified close.

| Valid archive | Invalid archive counts |
| --- | --- |
| ![Actual local 320px synthetic dashboard: archived close verified](media/cti-integrity/valid-en.png) | ![Actual local 320px synthetic dashboard: close pending, retained observation](media/cti-integrity/invalid-counts-en.png) |

## Reproduce

From the repository root, install the locked dashboard dependencies and run the complete dashboard suite, type check, lint and artifact validation. See [Dashboard guide](../../docs/DASHBOARD.md). The optional `node ../../qa/verify_archive_replay.mjs /path/to/capture` (when run from this document’s directory) replays an explicitly saved 30-day public capture; the independent Python verifier checks the 28-day result, priority arithmetic and exports. The optional `node ../../qa/benchmark_checkpoint_receipts.mjs` measures synthetic operation counts, not real Cloudflare billing or CPU/memory. Run the isolated browser matrix after build as described in [mobile QA](../../qa/mobile/README.md). The explicit adversarial matrix includes a valid control, wrong daily deadline, missing archive and invalid counts, at 320px/light and 390px/dark, in EN and ES. All fixture requests are loopback-only, and stored fixture bytes and outbound-request counters are checked before and after.

The production readback on 1 January 2027 at 15:51:03.987 Madrid (14:51:03.987 UTC) confirmed publication at 05:00:37.975 Madrid (04:00:37.975 UTC): 160 items displayed; 107 with EPSS, 53 without; 99 Critical, 37 High, 24 Unknown. CISA and NVD completed; Hacker News timed out. The 28-day result was 19 on-time, 5 late, and 4 not verified. These are measurements of the **v78** public read-only output, not proof of a subsequent deployment, independent origin authentication, or an automatic task trigger. The separately derived historical index is not a count of active vulnerabilities.

## Evidence from the frozen baseline

[Machine-readable candidate readback](../../docs/evidence/cti-integrity-v79-candidate.json): 24 confirmed editions of the captured 28-day window were accepted, the 160 currently displayed rows were byte-identical as JSON, and the 19/5/4 calendar was unchanged. The two additional dated archives from the 30-day window were individually accepted (26/26 available in total). The existing longitudinal endpoint reports 7,212 distinct observed CVEs and four unresolved interior gaps; this candidate does not repair or backfill those gaps. The frozen replay uses publicly returned archive JSON in an in-memory bucket, not direct production storage.

The later complete 30-day capture (checked at 16:04:02 Madrid on 1 January) was replayed through the **final** validators: 26 valid archives, four observed HTTP 404 responses, 4,160 sample observations, unchanged 160 visible rows and the same 28-day reliability outcome. The independent Python verifier checked 3,840 recorded priorities and 1,920 CSV fields. No provider requests or storage writes occurred during either replay. The synthetic performance benchmark used 7,090, 31,000 and 19,500 distinct IDs across three independent 30-day profiles. New generations occupied 7.8–22.9 MB across 16 shards, with no shard above 1.45 MB. Cold metadata verification used 16 HEAD calls, cached summaries used zero HEAD calls within the bounded cache, and selected details read their own shard. These are operation counts on an in-memory adapter, not production capacity or cost claims.

## Release gate before publication

Final local checks: 381 dashboard tests, 365 Python tests (94.54% coverage), 10 independent Python reference tests, 27 independent Node/scheduler checks, and 78 Chromium journeys. Node production and pinned Python dependency audits reported no known vulnerabilities in these checks. All 34 public v78/v77 predecessor asset paths matched rebuilt bytes; retained compatibility uses [11 hashed files](../../docs/client-retention-v79.json) (759,451 bytes) and both old-document browser journeys passed. Clean rebuild: 77/80 files byte-identical; the remaining three contain only expected framework-generated random identifiers, which are excluded from the normalized comparison (no secret values recorded). The current client graph is byte-identical. CI, final deployment and the first natural v79 close must remain separately verified.
