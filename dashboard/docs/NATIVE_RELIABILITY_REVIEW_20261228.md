# Native reliability review · 2026-12-28

## Production baseline: read-only audit

- Sites v59, commit `32e9f48118da9d9ca3a558eb224ccc0b6da5df89`.
- At 06:53 Madrid, /api/health and the current daily archive confirmed
  publication at 05:02:07.294 (127.294 seconds after target), core CISA/NVD
  complete, five measured sources healthy. No source collection was triggered.
- 30 dated archive reads, 29 November–28 December (inclusive):
  26/30 verified core closes (86.67%), 17/30 before or at the 06:00 deadline
  (56.67%), nine late, four with no verified archive (18, 19, 24 and 25 December).
  The public canonical history matches all 26 report counts. Operational status
  in older raw archival JSON is not used as current source-health classification.
- The latest 28-day period (1–28 December) contains 24 confirmed closes,
  of which 17 were on time. Current consecutive on-time streak: 3 (26–28 Dec).
  This verifies publications, not which trigger initiated each HTTP request.
- Today's NVD query returned 594 records; CISA KEV returned 1,867 catalog
  entries. The published sample has 160 unique CVEs; 24 above priority threshold,
  54 have an EPSS score and 106 do not. Input sets can overlap. A healthy
  transport response and a finite triage sample do not prove full coverage.

## Improvement

- The native archive index stores original close timing in optional fields.
  v1 count-only indexes are reused for read-only pages; the next normal
  collector upgrades the older timing evidence using bounded archive reads.
  No additional provider invocation, archive rewrite or schedule adjustment.
- 28-day calendar distinguishes on-time, late, confirmed-but-untimed and
  non-verified days. A day before its deadline cannot reset yesterday's
  streak. Index read failures do not imply failed collection. Duplicate or
  incompatible timing rows cannot improve the verified streak.
- Close status requires matching archive metadata, not just a mutable
  state claim. If a valid current archive survives a stale state pointer,
  the read projection reconciles close metadata without changing the report's
  observation timestamp or writing to storage.
- Sample scope and EPSS availability are displayed separately from source
  health. No new dependencies, storage bindings, keys, or upstream calls.
- Archived sample changes compare the current and previous verified close, with one additional prior-archive read cached per pair. Entering/leaving the sample is not newly published/fixed; malformed or duplicate CVEs withhold the comparison. The 27–28 December baseline has 40 retained, 120 entering, 120 leaving and two changed priorities.
- Bilingual visual/calendar design with textual status labels and keyboard
  links only for individually verified archives.

## Validation

Source, local compiled Worker and R2 fixture tests exercise read-only requests,
strict deadline, DST, legacy index upgrade, corrupt archive, stale state
pointer, unknown EPSS and rendered status. Physical-device testing and the
first scheduled production index upgrade remain separate verification steps.

- 160/160 tests passed; typecheck and Worker build passed; lint: zero errors, one pre-existing image optimization warning.

- Follow-up live-browser QA identified two presentation improvements: native
  optional-source counts exclude GHSA (outside scope), close timestamps show
  Madrid hours, and an explicit archive-only timing check can fill the older
  dates now without waiting for the next scheduled collection. The dashboard
  footer distinguishes collection time from verified publication time.

- v60 production: eight read routes HTTP 200, expected missing 25 December archive HTTP 404. Today’s 160 CVE rows and publication ID unchanged. All 160 priority scores independently reproduced. Desktop browser: Spanish/English and light/dark controls worked; single 28-cell calendar, no desktop horizontal page overflow.
- v61 source: 162/162 tests, types and build passed; lint zero errors and the same pre-existing image warning.
