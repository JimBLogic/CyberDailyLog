# Changelog

## Sites v68/v67 maintenance / v66 — 2026-12-28

- v67/v68: offline generator formatting only, byte-identical historical index.
- Restore longitudinal observation history, distinguish missing data from changes, and preserve the original scoring regime.
- Independently reproduce 80,525 historical first-observation dates and 26 verified native archived samples; store future full received observations in publication-bound sidecars and 16 checkpoint shards.
- Add read-only aggregate and individual CVE history, regression tests and synthetic capacity benchmark. First production checkpoint remains pending the normal daily publication. [Release evidence](docs/sites-release-2026-12-28-v66.md).

## Sites v65 candidate and v64 — 2026-12-28

- Preserve v64 spacing and wordmark changes. Fit the five sections on narrow screens. Open KEV, critical outside KEV and all candidates directly.
- Expose per-CVE evidence changes from verified daily samples and a dated, accessible archive view. Correct native freshness, zero and missing-value displays.
- Add offline replay and upgrade compatible Cloudflare development tools. See [release evidence](docs/sites-release-2026-12-28-v65.md).

## Sites v63 / v62 — 2026-12-28

- Restore distinct native Methodology and Engineering views; explain measured scoring and correct the native history chart scale and date labels.
- Refresh eight transitive lockfile entries; production npm audit zero known advisories, full dev-inclusive scan 15 affected package entries (four high, zero critical).
- 163 dashboard tests and 328 historical Python tests passed; the two implementations remain separate.

## Sites v61 — 2026-12-28

- Synced Sites v59–v61 and verified exact dashboard source parity.
- Added verified close and punctuality calendar, explicit read-only timing check, native sample comparison and actual EPSS coverage.
- Improved read projection after stale state pointers; kept archived reports immutable and source collection unchanged.
- Corrected current Sites operation and historical Python documentation. [Release evidence](docs/sites-release-2026-12-28.md).

## [Unreleased]

### Changed
- Breaking scope change: retired the personal diary and static random intelligence scripts in favour of a deterministic Blue Team intelligence pipeline.
- Reports now live under `reports/` with source-health JSON and dated archive files.

### Removed
- Active CSV daily-log validation, CSV Git hooks, certification sections, static CVE rotation, and application-level Git push behaviour.

## [1.1.1] - 2025-11-17

Legacy personal-log and static-intel history has been moved under `legacy/`.
