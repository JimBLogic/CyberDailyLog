# Sites-native v63 release verification — 2026-12-28

The live [CyberDailyLog dashboard](https://cyberdailylog.jimblogic.chatgpt.site/) is the independent Sites-native implementation. This PR mirrors its published source into `dashboard/`, preserving the historical Python pipeline and dispatch-only archive workflow.

| Site release | Source commit | Scope |
| --- | --- | --- |
| v59 | `32e9f48118da9d9ca3a558eb224ccc0b6da5df89` | Read-only dashboard and reconciled archive history |
| v60 | `e69c2457fb7095e0c253e5ce8573a575f7f7f5e8` | Native sample changes, verified close metadata, 28-day calendar and collection scope |
| v61 | `30f5ef53f1e3a3f42f563248fcda8c1d852cb714` | On-demand archive timing verification, accurate in-scope source counts and Madrid timestamps |

## Published evidence

- The final source suite passed 162/162 tests; TypeScript, artifact validation, and Worker build passed. ESLint: zero errors, one pre-existing image optimization warning.
- Production: nine expected HTTP 200 routes (home, privacy, health, dashboard, reliability, two known daily archives, JSON/CSV exports), and the expected 404 for the unverified December 25 archive.
- Across the 30 days ending December 28: 26 valid archives, 17 timely, nine late, four without a verified archive (18, 19, 24 and 25 December). The independently computed 28-day result matched the compact reliability response for every date: 24/28 archived, 17 on time, seven late, four unverified; latest consecutive timely closes **3/28**.
- A real browser interaction verified the archive-only timing button, all 28 calendar cells, the 3/28 streak, Spanish/English and light/dark mode with preserved results. Desktop viewport had no horizontal page overflow. No physical mobile-device test is claimed.
- Source sample comparison, 27–28 December: 120 entered, 120 left, 40 retained, two reprioritized and 14 evidence changes (the last two may overlap). Entry/exit is not new/fixed CVE status. All 160 displayed priority scores independently recalculated; 160 CVE rows and original publication ID unchanged.
- 594 NVD records and 1,867 KEV catalog entries received; 160 candidates displayed, 54 have EPSS and 106 do not. Complete measured native source health: 2/2 core and 3/3 optional; GHSA remains out of scope.
- Current edition still closed at 05:02:07.294 Madrid (04:02:07.294 UTC). No source collector invocation, storage write by read routes, schedule change or historical archive rewriting initiated by these checks.

## Reproducibility

123 tracked Sites source files are mirrored by exact Git blob hash. Three existing GitHub-only compatibility files (`.env.example`, `next-env.d.ts`, `next.config.mjs`) are preserved per the repository's existing mirror policy. No changes were made to the Python pipeline, workflows, source archives or report outputs. Verify using `cd dashboard && npm run verify:mirror -- /path/to/other/dashboard`.

Rollback of Site code is via the prior saved version v62 or v61, not resetting R2. The former GitHub tree remains at `259c141915b4adf6cc5a9c24248b7dcb5ed092b5`. For methodology and operating limits, see [native review](../dashboard/docs/NATIVE_RELIABILITY_REVIEW_20261228.md) and [operating contract](../dashboard/docs/SITES_NATIVE.md).

## Follow-up releases

- v62 source `d353467bcd662b0333a32f2486c2ca4d98dc02a9`: eight transitive lockfile updates. An independently cloned v61 mirror reproduced 122 source hashes and 162 tests; the historical Python path passed 328 tests, 94.38% coverage, Ruff, mypy and offline fixture validation. Python package audit: 44 packages, zero known advisories. Patched npm production scan: zero known advisories; full dev-inclusive scan: 11 moderate, four high, zero critical affected package entries. No claim of exploitability or application security certification.
- v63 source `5180e8ec5a1156d7313419146fecb392991b166f`: source history traces duplicate tabs to November 6 migration commit `5eec95853226cbd7cac21cac9a21b5f5ba1a6102`. Native Methodology now explains its exact source scoring; Project shows operational evidence. The graph shows the priority count on a zero-based scale, with gaps and readable dates; sample sizes remain in table. Build, types and **163/163 tests** pass; lint zero errors and one pre-existing warning. No ingestion or schedule changes. The older Python CTI model and GHSA have not been ported, and incompatible historical scores must not be mixed.
