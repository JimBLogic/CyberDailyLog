# CyberDailyLog · daily triage release review · 28 December 2026

[Public dashboard](https://cyberdailylog.jimblogic.chatgpt.site/) · [Read-only health](https://cyberdailylog.jimblogic.chatgpt.site/api/health) · [Calendar](https://cyberdailylog.jimblogic.chatgpt.site/api/reliability) · [v63](sites-release-2026-12-28.md)

## Scope and reproducible baseline

The [v63 PR](https://github.com/JimBLogic/CyberDailyLog/pull/88) merged at 07abd224. Sites 5180e8e matched all 123 tracked files under dashboard. GitHub also carries .env.example, next-env.d.ts and next.config.mjs. Repeated 163 dashboard and 328 Python tests. v64 (5e5a4e80488d41bf7792486fcc879e6c7fe58dd7) then changed globals.css and dashboard.tsx. Both changes were retained. Candidate Sites source e19ec439eee81deda6b42a6e681e67d574923dc7 uses 130 shared files. The release PR records remote checks and promotion status.

## Parity and remaining work

All paths below are relative to dashboard unless prefixed with ../. P1 affects analyst interpretation or reliability. P2 concerns coverage or maintainability. The findings use source inspection and archive replay. Scheduler attribution remains unverified.

| Earlier capability | Current result | Cause | Evidence | Priority | Action |
|---|---|---|---|---|---|
| Python state across revisions, withdrawals and product changes | Partial recovery of evidence for retained CVEs | Native reports were snapshots without the Python state store | ../src/cyberdailylog/state.py, lib/sites-data.ts, ../reports/cti-state.json.gz | P1 | Added validated before/after signals. Keep lifecycle and resolution labels pending a versioned event model |
| Python technical score, EPSS percentile and KEV floor 9.6 | Independent native heuristic | Backup collector became primary | ../src/cyberdailylog/scoring.py, lib/official-backup.ts | P1 | Show native rules and separate CVSS review outside KEV. Never splice score series |
| Multi-source advisories including GHSA | GHSA absent | Independent Worker uses a bounded source set | lib/official-backup.ts, lib/data.ts | P2 | Disclose gap. Require provenance, deduplication by advisory and CVE, failure isolation and bounded quotas before reintroduction |
| Enriched CVE context | NVD, KEV, FIRST EPSS, separate ISC and Hacker News | Preselection bounds enrichment | lib/official-backup.ts and published exports | P1 | Show sample denominator, missing EPSS and catalog availability. Context does not alter priority |
| Python reliability and publication history | Native dated archives, missing days retained | Different policy and storage | /api/reliability and /api/daily | P1 | Dated history and offline calendar replay. Preserve original deadlines |
| Programmed operations | HTTP persistence verified, scheduler attribution incomplete | No shared execution key | Health plus independent task history | P1 | Correlate scheduled execution receipts and publication IDs without trusting arbitrary HTTP labels |
| Clear daily flow and documentation | v63 already separated Methodology and Engineering. v64 clipped Project on mobile | Navigation exceeded available width | app/components/dashboard.tsx, app/globals.css | P1 | Wrap navigation, expose filters from Today, retain search, distinguish evidence from system design |

The 6 November Sites diff from 75f0dc59232a40dddd2d3139e4b96bd5677a602c to 5eec95853226cbd7cac21cac9a21b5f5ba1a6102 affected 14 files (+373/−23). It switched the default in lib/data.ts to Sites storage, leaving the old transport opt-in. The existing capped fallback became the principal feed. Its initial EPSS subset was 20. The native adapter omitted the original CTI, context and reliability projections. Python schema 2 retained 80,525 state records on 4 November at 11:03:23 UTC. That figure is a historical inventory, incomparable to a daily selection.

## Interpretation of the 28 December edition

The NVD publication window spans 48 hours with a four-page bound. KEV supplies a full catalog lookup plus up to 24 recent candidates. IDs are deduplicated and ranked before EPSS enrichment and reranking. Candidates outside the first 160 cannot re-enter through EPSS. ISC and Hacker News each contribute up to four context items over seven days. The source counts are neither additive nor global coverage.

Native score starts at 0.5. Add 5 for KEV and 2 for known ransomware use. Apply one CVSS increment of 2, 1.25 or 0.5 at 9, 7 or 4 respectively and one EPSS increment of 2, 1 or 0.35 at 0.5, 0.1 or 0.01 probability. Clamp to 10 and round to tenths using JavaScript Math.round. Missing enrichment supplies no bonus and remains unknown. With ransomware derived from KEV, the non-KEV ceiling is 4.5 and KEV starts at 5.5. Threshold 5 therefore adds no independent signal.

- 594 NVD results, 1,867 catalog entries, 160 selected, 24 KEV, 30 critical outside KEV, 54 EPSS values, 106 missing, four ISC and four community items.
- 27 to 28 December saw 120 entries, 120 exits and 40 common IDs. 14 acquired EPSS, including two with priority moving from 2.5 to 2.9. Count those two once. These observations concern sample membership and evidence, without claims of first disclosure, patching or compromise.
- 1–28 December yielded 24 verified closes, 17 timely, seven late, four HTTP 404 responses (18, 19, 24 and 25). The current on-time streak is three. The run closed at 04:02:07 UTC (05:02:07 Madrid). The 05:00 task ran from 05:00:40 to 05:04:48 Madrid. The nominal 06:00 task ran from 05:57:14 to 05:58:21 and a later task ran from 06:17:39 to 06:18:45. Task times alone cannot certify a recovery check or identify the collector caller.
- The 28/28 milestone needs 28 consecutive dated archives and separate timing and scheduler evidence. First possible uninterrupted window from 26 December ends 22 January 2027. Do not rewrite missing days.

## Candidate gates and rollback

- npm test rebuilt and passed 178/178 before the runtime regression test was added. Lint, typecheck, ESM Worker validation and 130-file mirror check passed. Python package installation, Ruff, mypy (32 files), pytest (328 plus seven subtests, 94.38% coverage), offline generation and validation passed. Isolated legacy scheduler tests passed 20/20. These tests do not attest production scheduling.
- [Offline verifier](../qa/verify_native.py) reconciled 3,840 scores, 2,502 distinct CVEs, 604 KEV observations (85 unique), zero priority/KEV disagreements, the JSON export and 1,920 CSV values. Candidate replay used the built Worker with outbound access blocked and local copies of public responses. See [reproduction](DASHBOARD.md).
- Chrome replay used CSS viewports of 360, 390, 768 and 1440 including the 15 px scrollbar. Both themes and languages across all five pages yielded 80 measurements with no document or navigation overflow. v64 at 360 exceeded the menu by 30 px ES and 45 px EN. Also exercised simulated empty and degraded data. This is browser coverage, not physical-device or screen-reader certification.
- npm registry audit production 0 before and after. Development-inclusive results fell from 15 affected package entries (four high) to ten moderate entries. Cloudflare Vite plugin 1.64 to 1.72.4 and Wrangler 4.151 to 4.177.0 stayed within majors. The first PR build exposed a Node 22.13 incompatibility with the locked tools. The revised minimum is 22.19. CI uses the same Node 24.19 as the scheduler test job and checks zstd support. Remaining dependency chains include minimatch and Satori. No forced upgrades. pip-audit found no known advisories in the checked requirements. These results are point-in-time dependency checks.
- No new credentials, storage bindings, telemetry, writes on dashboard reads or changes to schedules. The existing public collection route can perform work and must stay out of smoke tests. Review caller attribution separately from source health. No account-wide permissions or infrastructure certification.
- On regression redeploy saved v64 from Sites. Restore its two source changes when reverting the combined GitHub PR against v63, then compare tracked blobs again. Keep R2 intact. Match publication IDs and compare daily archives and exports before and after.
