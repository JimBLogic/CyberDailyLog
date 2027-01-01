# Full-stack dashboard

[Español](DASHBOARD.es.md) · [CTI evidence integrity candidate](../dashboard/docs/CTI_RELEASE_INTEGRITY.md)

**[Open the live CyberDailyLog dashboard](https://cyberdailylog.jimblogic.chatgpt.site/)** · [Native operating contract](../dashboard/docs/SITES_NATIVE.md) · [v72 UX release evidence](sites-release-2026-12-30-v72.md) · [v65 migration verification](sites-release-2026-12-28-v65.md)

CyberDailyLog has two independent, reproducible paths. The current public dashboard runs in Sites and collects official sources directly. The original Python generator and its GitHub archives remain available as a separate, dispatch-only implementation. Their source coverage, scoring and timing contracts are different.

## Native architecture

```mermaid
flowchart LR
  task["Daily Sites task · 05:00 Madrid"] --> collect["Controlled native collector"]
  feeds["NVD + CISA KEV<br/>EPSS / SANS / HN"] --> collect
  collect --> stored["R2 latest state +<br/>immutable daily archives"]
  stored --> read["Read-only Worker routes"]
  read --> ui["Bilingual dashboard<br/>triage / history / reliability"]
  read --> export["JSON / CSV exports"]
  py["Original Python pipeline<br/>manual dispatch / offline fixtures"] --> gh["GitHub historical reports"]
  gh -. "legacy compatibility only" .-> ui
```

The scheduler's recovery checkpoint is 06:00 Madrid. Only a verified archive with the NVD/CISA core complete proves a daily close. An observed HTTP request alone does not prove that the automatic trigger ran. The dashboard reads persisted data without initiating a provider collection.

- **Source coverage:** NVD publication window of 48 hours and CISA KEV catalog; capped sample of 160 candidates. EPSS probability is an enrichment, not exploitation evidence. SANS and Hacker News are context.
- **Reliability:** date-specific archives, a 28-day calendar, strict 05:00–06:00 deadline and distinct missing evidence. The manual timing-check button reads stored archives only.
- **Comparison:** two verified daily samples show entries, exits, retained items and changes; this is not a full CVE state ledger.
- **Limits:** GHSA, the original Python scoring/CTI model and GitHub SLO are not part of the current native core.

## Read-only public routes

| Route | Purpose |
| --- | --- |
| [`/api/health`](https://cyberdailylog.jimblogic.chatgpt.site/api/health) | Today's verified daily close and source health |
| [`/api/dashboard`](https://cyberdailylog.jimblogic.chatgpt.site/api/dashboard) | Latest saved report and history projection |
| `/api/daily?date=YYYY-MM-DD` | Individually verified archive; 404 if unavailable or invalid |
| [`/api/reliability`](https://cyberdailylog.jimblogic.chatgpt.site/api/reliability) | Explicit bounded read of the 28-day timing evidence |
| `/api/export?format=json` / `csv` | Saved public data export |

The existing `/api/intelligence` contract is used by the scheduled collection integration; it is not the recommended consumer endpoint. Ordinary visits and exports do not call upstream providers.

## Reproduce the dashboard

```bash
cd dashboard
npm ci
npm test
npm run typecheck
npm run lint
```

See [dashboard README](../dashboard/README.md) for Node requirements and local setup; [deployment portability](../dashboard/docs/SELF_HOSTING.md) explains why native persistence needs a compatible R2 binding. Local Miniflare tests use isolated fixtures, not a live third-party collection. The published Site and its GitHub source mirror are reconciled by file hashes; no GitHub Pages deployment is implied.

## Original Python pipeline

The existing [operations guide](operations.md), [integration contracts](INTEGRATION.md) and [CTI ledger](cti-reliability.md) describe the separate pipeline and archived GitHub feeds. They remain useful for reproducibility and historical research, not a claim that the live native Site has full stateful Python CTI.

Privacy remains explicit: [public privacy page](https://cyberdailylog.jimblogic.chatgpt.site/privacidad). No application-level tracking, visitor inventory or private-data collection was introduced by the reliability work.

## Migration regression addressed

On 2026-11-06 the independent collector migration routed both Methodology and Engineering to the same component. v63 restores a dedicated bilingual native scoring guide and changes the native chart to prioritize the above-threshold count; the 160-candidate cap remains visible as sample context, not a global count. Historical CTI scoring, GHSA, and native publication history remain distinct.


## Native comparison and verification

The Worker projects the two dated, verified archives onto the intersection
of normalized CVE IDs. The optional comparison.changes array preserves
before and after values. The client presents changes separately from sample
turnover and restricts links to matching editions. No second collection,
persistent schema change or cross-model score conversion is needed.

1. Install the Python package and development requirements. Run pytest, Ruff and mypy.
2. In dashboard run npm ci, npm test, npm run typecheck, npm run lint and npm run validate:artifact. Run npm run verify:mirror -- /absolute/path/to/Sites/checkout against the exact release.
3. Capture read-only responses using the paths at the top of [the offline verifier](../qa/verify_native.py). Run python qa/verify_native.py YYYY-MM-DD --evidence /path/to/capture --require-changes.
4. Match run and publication IDs across deployment. Verify the 28 dated reads using each archive's original policy. Inspect task history separately to attribute scheduled runs.
