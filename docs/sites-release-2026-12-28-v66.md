# Sites v66 release verification — 2026-12-28

The live [dashboard](https://cyberdailylog.jimblogic.chatgpt.site/) is published as v66. Source commit `bfa16320bb9a614866445c24ead886df8e627606`. Previous v65 remains available for rollback. The v65 layout, priority queues, heuristic, sources, schedule and immutable archive contract are preserved. No new provider collection was initiated.

## Verified changes

- [Longitudinal lookup and evidence contract](../dashboard/docs/NATIVE_LONGITUDINAL.md), including exact replay, input validation and persistence boundaries.
- 80,525/80,525 separate historical UTC dates and provenance verified against the retained Python state. December 24 closes: 2,502 distinct CVEs, 2,347 sample exits and five returns, 16 historic overlaps (zero in current selection). All 25 adjacent CVSS differences in December were unavailable-data transitions, not comparable revisions.
- Production `/api/longitudinal` HTTP 200: 26 archives, 2,724 distinct CVEs, 2,569 exits, five returns, four absent archives, zero full-received sidecars because all closes predate this deployment. The same count was reproduced independently offline. The browser displayed the aggregate and an individual current CVE's date, re-entry and last known CVSS while keeping the current missing value distinct. Invalid identifier HTTP 400. Desktop 1363px no page overflow; no new claim of all-device visual certification.
- Health and dashboard HTTP 200, today’s existing 160-CVE edition unchanged: published 05:02:07.294 Madrid, publication ID `sites-2026-12-28-ac5d5171-553a-4439-a5bd-9e9f03d4d3e0`.
- 193/193 dashboard tests, including 14 new longitudinal tests and a compiled Worker integration with R2 and synthetic providers. Typecheck, lint (zero errors) and artifact validation passed. The Python implementation, historical archive and workflows were not modified. No fresh Python or dependency audit claimed for this release.
- 140 tracked Sites source files mirrored by exact Git blob hash (three GitHub-only compatibility files preserved).
- 80,000-record synthetic sizing in 16 shards: largest shard 1,910,609 bytes, total 30,569,744 bytes, local elapsed ~4.1 s. Local peak RSS includes compilation and fixture generation. This does not certify production resource use.

## Next verification

The first verified **full received-observation** sidecar and atomic checkpoint have not yet been observed in production. Check the first normal scheduled closure, not an extra ingestion. Require current close, matching publication, full-received count >=1, checkpoint source and current date. Inspect timing independently; report failures without treating a successful HTTP request as proof of the scheduler.

Rollback code via prior v65 without resetting R2; longitudinal keys are separate. GHSA and historical Python scoring remain outside the native collector. Review longer-term checkpoint capacity and observed costs before expanding retention or scope.

## v67 maintenance follow-up

Sites v67 source `52338b2b3431b8cb4fbd805f9262d71da249d473` only reformats the offline Python date-index generator to satisfy the repository-wide pinned Ruff 0.12.10 check. The regenerated 506,317-byte index is byte-for-byte identical; no runtime source or data changes. Build and artifact validation passed. The source mirror includes this formatting correction.

## Final repository formatting gate (v68)

The repository Ruff config specifies line length 120, unlike the standalone formatter default. Corrected the offline generator against the exact repository `pyproject.toml`, verified lint and format with Ruff 0.12.10, and regenerated the identical historical index. Final Sites source commit `ac0c444304ad6aaf6e5a8b7a43c6b1186b35e019`. No change to runtime or data. The final package passes the build artifact validation.
