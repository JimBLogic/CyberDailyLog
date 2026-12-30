# Report Methodology

CyberDailyLog was refactored on 2026-07-15 for the Blue Team intelligence mission.

## Key points

- The old active project mixed a personal CSV diary with a static intelligence report.
- Static scripts contained hard-coded CVE identifiers and certification offers, selected entries randomly, appended one Markdown archive, and performed Git publishing from scripts.
- The new architecture uses `src/cyberdailylog`, typed models, official-source collectors, correlation, deterministic scoring, report renderers, source health, and fixture-backed tests.
- Ranking assists prioritisation and does not replace analyst judgement or environment-specific risk assessment.

## Operational notes

Use `python -m cyberdailylog run --offline-fixtures --output-dir tmp/reports` for deterministic local output. Use `python -m cyberdailylog run --lookback-hours 24` for live collection when network access and optional tokens are available.

## Report links and archive semantics

A new edition writes the same Markdown bytes to `latest.md` and to its dated archive. Publication integrity compares these bytes exactly. The report footer therefore uses canonical GitHub web links rather than links relative to either file's directory: the full JSON and source-health record refer to the same coverage date; the compact feed is a rolling export and explicitly labelled as current, not dated.

Local offline runs still write the corresponding files at `archive/YYYY/MM/YYYY-MM-DD.json` and `archive/YYYY/MM/YYYY-MM-DD-source-health.json` under the selected output directory. Canonical web links describe published editions, so synthetic or unpublished local editions need not resolve online. The renderer does not fetch these links.

Older Markdown archives retain their original bytes; their earlier relative footer links may not resolve from the dated directories. This correction applies to newly generated editions only, and does not retrospectively repair the archive.
