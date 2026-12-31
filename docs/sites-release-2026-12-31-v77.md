# CyberDailyLog v77 · Content commitments for CTI evidence

[Español](sites-release-2026-12-31-v77.es.md) · [Live dashboard](https://cyberdailylog.jimblogic.chatgpt.site/?lang=en) · [Integrity contract](../dashboard/docs/CTI_CONTENT_PROOF.md) · [v76](sites-release-2026-12-31-v76.md)

Published in Sites on 31 December 2026 at 10:14:09 UTC (11:14:09 CET), source `f42344748afb5a759dc93165a075917fa88741d4`. [GitHub mirror PR #109](https://github.com/JimBLogic/CyberDailyLog/pull/109), main source commit `9da240db5fe103055b141f27ef68ed1d4e510a93`.

**The new commitment detects a content substitution, not whether a vulnerability is true or resolved.** Future core archives select a bounded immutable staging slot and a SHA-256 commitment to all accepted normalised observations, including records outside the displayed sample. A missing or damaged stage never certifies full received evidence. A valid core close is independent of that additional evidence. The expected-evidence marker remains backward-compatible: the compiled v76 reader reports missing evidence/incomplete continuity, including with a retained v77 checkpoint, rather than incorrectly declaring the new archive sample-only complete. No production rollback was performed.

| Verification | Result |
|---|---|
| Local candidate tests | 297/297, no failures or skips; 53/53 focused assertions (same tests on v76: 29 passed and 24 expected failures); six deterministic proof helper tests |
| Compiled Worker and predecessor | Current Worker/R2 exact, missing, altered and wrong-slot variants; original stage recovery without collection; separately built v76 reader safe with and without a promoted checkpoint |
| GitHub CI before merge | [4/4 jobs passed](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52946194390) |
| GitHub CI after source merge | [4/4 jobs passed](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52946444482) |
| Code parity | 162/162 matching Site/GitHub source blobs and modes; three GitHub-specific compatibility files; all 336 historic report blobs/modes unchanged |
| Published artifact | 87/87 exact files in readback of approved built archive; archived artifact SHA-256 `21a4efad07d688e61b299343968e067be0e9426ba32ebf481f843fe1d6175743` |
| Live read-only APIs | 8/8 HTTP 200 on health, dated daily, longitudinal and reliability routes across two aliases; daily and longitudinal response bytes exactly unchanged from v76 |
| Retained client delivery | 14/14 HTTP 200 exact resource hash comparisons, seven public resources (535,484 bytes) per alias |
| Live browser | Four EN/ES desktop Chromium journeys, aggregate engineering and CVE-2020-15175; warnings and counts preserved, correct EPSS 69.859% → 69.753%, CVSS unknown; no observed application-origin error or modal overflow |

The 31 December closure was **not collected again**: published at 04:05:41.955 UTC (05:05 Madrid), one recorded attempt and the same publication identity. Readback at 10:14 UTC remained CURRENT. Reliability remains 18 on-time, six late, four not verified. Longitudinal evidence remains incomplete: 28 observed closes (3 full received, 25 sample-only), 6,634 distinct observed CVEs, 8,313 changes, 2,768 sample exits, 10 returns, four continuity gaps and 80,525 separate legacy first-observation IDs. No historical data was reclassified or fabricated.

[Pre-deployment evidence and limits](evidence/cti-content-proof-v77-candidate.json) · [Retained resource manifest](client-retention-v77.json) · [Public post-release readback](evidence/cti-content-proof-v77-post-release.json) · [Optional v76 predecessor fixture](../qa/cti/README.md).

The new proof is content integrity under the trusted archive commitment, not an upstream signature, source authentication, public per-CVE inclusion proof, or protection against simultaneous archive and stage replacement. Existing v1 evidence is not retroactively cryptographic. Cache reuse spot-checks the current end/latest proof; it is not a continuous whole-history audit. Staged payload is bounded to 6 MiB per date; overall retention and orphan cleanup remain separate work. There is no claim of global atomicity or exactly-once behavior.

**Pending operational evidence:** the first natural close under proof version 2. A public descriptor alone does not establish stage availability; compare the dated archive, checkpoint progression, missing/invalid evidence and pending closes. Legacy gaps may remain. No forced ingest, new schedule, canonical archive rewrite or real full production mobile matrix was performed. The browser check was semantic; HTTP hashes and isolated predecessor readback are distinct evidence.
