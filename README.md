# CyberDailyLog

[English](README.md) · [Español](README.es.md) · [JimBLogic portfolio](https://jimblogic.github.io/)

**Defensive threat-intelligence research · CVE triage · reproducible evidence**

CyberDailyLog helps you prioritise publicly reported vulnerabilities, check the source of the evidence and verify daily archive reliability. It is not a SIEM, a device scanner or a platform for exploitation.

[Source attribution and reuse terms](docs/privacy-and-copyright.md) · [Third-party notices](docs/third-party-notices.md)

## Start here

### Simple · 1 minute

1. [Today / Daily vulnerability review](https://cyberdailylog.jimblogic.chatgpt.site/?lang=en) — the default view shows the collection date, archive confirmation and source health. English is the default; choose **ES** for Spanish. Deep links retain the language.
2. [Briefing](https://cyberdailylog.jimblogic.chatgpt.site/?lang=en#vulnerabilities) — review known exploitation and compare affected products and versions with your inventory.
3. Open an advisory, read its official source and decide whether it applies.

[Share a section · v73 evidence](docs/sites-release-2026-12-30-v73.md) · [Plain-language review · v74 evidence](docs/sites-release-2026-12-30-v74.md) · [Client release compatibility · v75 evidence](docs/sites-release-2026-12-30-v75.md).

**Read with care:** missing evidence means unknown, not zero or safety. Changes compare archived samples, not all vulnerabilities. Leaving a sample does not mean a fix.

<picture>
  <source media="(max-width: 979px)" srcset="docs/media/simple-advanced.compact.en.svg">
  <img src="docs/media/simple-advanced.en.svg" alt="1 · Date, close and sources. 2 · Priorities to review. 3 · Changes to the selection. Charts and history. Methods, sources, limits. Evidence lookup">
</picture>

*Original conceptual guide, not a screenshot or measurement.*

### Advanced · verify the evidence

Open **Advanced · charts, history and measurements** on the home page to explore the detailed evidence, or go straight to these views:

- [Sources and coverage](https://cyberdailylog.jimblogic.chatgpt.site/?lang=en#sources) · [Methodology](https://cyberdailylog.jimblogic.chatgpt.site/?lang=en#methodology) · [History and project](https://cyberdailylog.jimblogic.chatgpt.site/?lang=en#engineering).
- [Source health](https://cyberdailylog.jimblogic.chatgpt.site/api/health) · [28-day archive evidence](https://cyberdailylog.jimblogic.chatgpt.site/api/reliability) · [Longitudinal contract](dashboard/docs/NATIVE_LONGITUDINAL.md).
- [Current edition](#current-sites-native-edition) · [Native architecture](docs/DASHBOARD.md) · [Source catalogue](docs/SOURCE_CATALOG.md) · [Historical Python archive](#use-the-archived-python-data) · [Offline reproduction](#run-locally) · [Contribute](CONTRIBUTING.md).

[UX design and validation standard](docs/UX_STANDARD.md) · [v72 release evidence](docs/sites-release-2026-12-30-v72.md)

## Two separate evidence paths

```mermaid
flowchart TD
    subgraph Native["LIVE — Sites native"]
        N["CISA KEV and NVD"] --> C["Daily collection and validation"]
        E["Available EPSS"] --> C
        C --> A["Verified archive / native dashboard"]
        A --> T["Analyst triage and health"]
    end
    subgraph Python["HISTORICAL — Python"]
        S["Structured sources and curated context"] --> P["Python collection and scoring"]
        P --> R["Archived reports and JSON feeds"]
    end
    R -. "historical first-observation dates; no score import" .-> T
```

**Read the diagram:** Sites publishes the live edition autonomously, while the repository retains the original reproducible Python pipeline and its archived outputs. Historical first-observation dates support longitudinal context, but neither scores nor missing observations are interchangeable.

### Essential interpretation

| Evidence | Meaning |
| --- | --- |
| KEV entry | CISA has listed known exploitation; check your inventory. |
| CVSS / EPSS | Severity and estimated exploitation probability are different signals. |
| Selected sample | Up to 160 CVEs displayed; not the entire source population. |
| Missing score or archive | Unknown or unavailable, not zero. |
| Sample exit or re-entry | A change of observed membership, not remediation or rediscovery. |

**Live dashboard:** [CyberDailyLog Intelligence Dashboard](https://cyberdailylog.jimblogic.chatgpt.site/?lang=en) — bilingual defensive vulnerability triage, source health, sample comparisons, and daily archive reliability.

CyberDailyLog has two independently reproducible paths: the live Sites-native dashboard and the original Python intelligence pipeline. The live Site collects official CISA KEV and paginated NVD daily, enriches a bounded sample with FIRST EPSS, and separates SANS ISC and community context from evidence. It does not depend on GitHub Actions or a visitor opening the page.

### Current Sites-native edition

[Start triage](https://cyberdailylog.jimblogic.chatgpt.site/?lang=en) · [Architecture](docs/DASHBOARD.md) · [Migration, parity and test evidence](docs/sites-release-2026-12-28-v65.md) · [v66 longitudinal evidence](docs/sites-release-2026-12-28-v66.md)

Use the KEV queue to check known exploitation, then review critical CVSS outside KEV against your inventory. Inspect evidence changes between dated samples and request the longitudinal history in a CVE detail. Historical Python first-observation dates, native archived samples, and future full received-record observations are explicitly distinct. An absent score is unknown and a sample exit proves no remediation.

- [Public health and today's verified closure](https://cyberdailylog.jimblogic.chatgpt.site/api/health)
- [Read-only longitudinal CVE lookup](https://cyberdailylog.jimblogic.chatgpt.site/api/longitudinal) · [evidence contract](dashboard/docs/NATIVE_LONGITUDINAL.md) · [CTI continuity and verification gaps](dashboard/docs/CTI_CONTINUITY.md) · [Content commitment and integrity](dashboard/docs/CTI_CONTENT_PROOF.md)
- [Semantic and mobile-first release gate](dashboard/docs/SEMANTIC_RELEASE_GATE.md)
- [Read-only dashboard data](https://cyberdailylog.jimblogic.chatgpt.site/api/dashboard)
- [28-day archive timing verification](https://cyberdailylog.jimblogic.chatgpt.site/api/reliability)
- [Source mirror and native operating contract](dashboard/README.md)
- [Latest source review and verification](dashboard/docs/NATIVE_RELIABILITY_REVIEW_20261228.md)

The daily target is **05:00 Europe/Madrid**, with a deadline/recovery checkpoint at 06:00. A persisted, verified CISA/NVD archive proves a daily close; it does not by itself prove which scheduler triggered the HTTP request. The native sample is capped at 160 CVEs. GHSA and the original Python CTI/SLO are outside that live scope; missing EPSS is not zero risk.

### Historical Python report

The generated block below is the last repository-published Python report, **not the current Sites edition**. Use the live dashboard for current dates and health. The [repository workflow](https://github.com/JimBLogic/CyberDailyLog/actions/workflows/daily-intelligence.yml) is dispatch-only; its archived results remain reproducible.

<!-- CYBERDAILYLOG:DAILY:START -->
## Latest automated brief

**Updated:** 2026-11-04T11:06:01+00:00  
**Coverage:** 2026-11-03T11:03:23+00:00 → 2026-11-04T11:03:23+00:00  
**Pipeline:** **Operational**

1 item(s) include exploitation, KEV or ransomware signals.

- **Assessed:** 954 source-backed developments
- **Above threshold:** 637
- Core sources: **3/3 healthy**. Optional sources: **7 healthy**, **0 degraded**.

### Highest-priority items

- **[CVE-2026-119977](https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json) · 9.6/10** — CVE-2026-119977 exploited in CISA KEV: WordPress WordPress Core — CVSS 8.1; detection opportunity
- **[CVE-2024-49112](https://nvd.nist.gov/vuln/detail/CVE-2024-49112) · 9.4/10** — Windows Lightweight Directory Access Protocol (LDAP) Remote Code Execution Vulnerability — CVSS 9.8; EPSS &gt;= 70%
- **[CVE-2024-9264](https://nvd.nist.gov/vuln/detail/CVE-2024-9264) · 9.4/10** — The SQL Expressions experimental feature of Grafana allows for the evaluation of `duckdb` queries containing user input. — CVSS 9.4; EPSS &gt;= 70%
- **[CVE-2024-53677](https://nvd.nist.gov/vuln/detail/CVE-2024-53677) · 9.4/10** — File upload logic in Apache Struts is flawed. An attacker can manipulate file upload params to enable paths traversal an — CVSS 9.5; EPSS &gt;= 70%
- **[CVE-2024-41730](https://nvd.nist.gov/vuln/detail/CVE-2024-41730) · 9.4/10** — In SAP BusinessObjects Business Intelligence Platform, if Single Signed On is enabled on Enterprise authentication, an u — CVSS 9.8; EPSS &gt;= 70%

### Human context

**[ISC Stormcast For Wednesday, November 4th, 2026 https://isc.sans.edu/podcastdetail/10164, (Wed, Nov 4th)](https://isc.sans.edu/diary/rss/33486)**
SANS Internet Storm Center Handler&#x27;s Diary  
> (c) SANS Internet Storm Center. https://isc.sans.edu Creative Commons Attribution-Noncommercial 3.0 United States License.

### Community pulse

**[Postman silently auto-installs AI plugins and attempts to share all API data](https://github.com/postmanlabs/postman-app-support/issues/14370)** — Hacker News · 1307 points · 444 comments
[Open discussion](https://news.ycombinator.com/item?id=50354960)

[Open the concise report](reports/latest.md) · [Use the compact JSON feed](reports/portfolio-feed.json) · [Inspect source health](reports/source-health.json) · [Integration guide](docs/INTEGRATION.md)
<!-- CYBERDAILYLOG:DAILY:END -->

## Use the archived Python data

- **Human brief:** [`reports/latest.md`](reports/latest.md)
- **Compact integration feed:** [`reports/portfolio-feed.json`](reports/portfolio-feed.json)
- **Compact-feed contract:** [`schemas/portfolio-feed.schema.json`](schemas/portfolio-feed.schema.json)
- **Dashboard history feed:** [`reports/dashboard-feed.json`](reports/dashboard-feed.json)
- **Dashboard-feed contract:** [`schemas/dashboard-feed.schema.json`](schemas/dashboard-feed.schema.json)
- **Complete evidence JSON:** [`reports/latest.json`](reports/latest.json)
- **Collector health:** [`reports/source-health.json`](reports/source-health.json)
- **Source catalogue, learning links and reuse decisions:** [`docs/SOURCE_CATALOG.md`](docs/SOURCE_CATALOG.md)
- **Publication timing and SLO:** [`reports/publication-timing.json`](reports/publication-timing.json)
- **CTI state and reliability design:** [`docs/cti-reliability.md`](docs/cti-reliability.md)
- **Daily archive:** [`reports/archive/`](reports/archive/)
- **Integration examples:** [`docs/INTEGRATION.md`](docs/INTEGRATION.md)
- **Full-stack dashboard:** [`dashboard/`](dashboard/)
- **Dashboard architecture and local setup:** [`docs/DASHBOARD.md`](docs/DASHBOARD.md)

The compact feed is designed for portfolios, static websites, dashboards and other repositories. It exposes ranked vulnerabilities plus one optional expert-context item and one optional community-pulse item, while the complete JSON remains the source of truth.

The Python pipeline remains independently runnable and its generated artifacts retain the original schema. The live Site now collects directly and reads its own immutable R2 daily archives. The legacy dashboard transport remains available for compatibility tests; the two evidence histories and scoring models are not interchangeable.

## What the original Python pipeline collects

- Tier 1 structured sources: CISA KEV, NVD CVE API 2.0, FIRST EPSS and GitHub-reviewed public security advisories.
- Curated expert and analyst RSS context from Krebs on Security and the SANS Internet Storm Center Handler's Diary.
- A strictly filtered Hacker News community signal using the official API, engagement thresholds and security-topic matching.
- Allowlisted defensive GitHub releases such as SigmaHQ Sigma, Elastic detection rules and Wazuh.

## Trust boundaries

Threat intelligence, expert commentary and community interest are deliberately separated:

- CVE, KEV, EPSS and official advisories remain evidence-bearing security data;
- RSS excerpts are short, attributed, publisher-provided context and never scraped from article bodies;
- Hacker News entries are labelled as community signals and must be checked against primary sources.

## What it excludes

Both paths are intended for defensive intelligence. The original Python pipeline excludes arbitrary search results, proof-of-concept exploitation feeds, malware downloads, LLM-generated claims, commercial-only sources, article-body scraping and unreviewed social-media ingestion.

## Run locally

```bash
python -m venv .venv
. .venv/bin/activate
python -m pip install .
python -m cyberdailylog run --offline-fixtures --output-dir tmp/reports
python -m cyberdailylog validate --output-dir tmp/reports
python -m cyberdailylog.portfolio_feed \
  --report tmp/reports/latest.json \
  --output tmp/reports/portfolio-feed.json
```

A real collection run is:

```bash
python -m cyberdailylog run --lookback-hours 24
python -m cyberdailylog.portfolio_feed
```

Optional secrets are documented in `.env.example`. Offline fixture mode requires no repository secret.

## Scoring and curation

The pipeline keeps two transparent signals:

- `selection_score`: the original deterministic source and evidence ranking;
- `priority_score`: a normalized 0–10 editorial triage score for human and lightweight-feed curation.

The human brief applies configurable limits and a minimum priority threshold. Lower-priority source-backed records remain available in the complete JSON. Expert commentary and Hacker News engagement are displayed in dedicated sections and are not represented as verified risk scores.

## Provenance and source health

Canonical records retain field-level provenance where collectors provide important values. Every run records timing, accepted and rejected counts, sanitized failures and whether each source is required or optional.

## Automation and safety

The live daily edition runs in [CyberDailyLog Sites](https://cyberdailylog.jimblogic.chatgpt.site/?lang=en) at **05:00 Europe/Madrid**, with a verification and recovery checkpoint at **06:00**. Opening the dashboard or exporting an edition does not collect from upstream providers. Check [the Sites health endpoint](https://cyberdailylog.jimblogic.chatgpt.site/api/health) for publication evidence.

The repository pipeline in `.github/workflows/daily-intelligence.yml` runs only on dispatch. Manual runs publish to the GitHub archive by default. Set `dry_run=true` for a preview. Every archive publication requires the source quorum and writes generated README and report outputs with the built-in `GITHUB_TOKEN`. The repository's historical publication timing describes that pipeline.

The original Python pipeline's durable per-CVE ledger preserves observations and material transitions, including KEV entry, confirmed exploitation, ransomware, vendor evidence, public exploit references, severity and remediation changes. Unchanged CVEs are not presented as daily discoveries. Unknown evidence stays unknown, and an optional-source outage does not erase previously confirmed intelligence. See [CTI state and reliability](docs/cti-reliability.md) for migration, timing evidence and operating limits.

CyberDailyLog stores defensive metadata, short attributed feed excerpts and official links. It does not execute exploit code, download malware, bypass access controls or print credentials.

## Related learning projects

These projects serve different purposes; CyberDailyLog does not scan or monitor them directly.

- [Windows Personal Security](https://github.com/JimBLogic/windows-personal-security) — everyday device security checks.
- [Defensive Homelab Blue Team](https://github.com/JimBLogic/defensive-homelab-blue-team) — local monitoring and response practice, with operational tests still pending.
- [JimBLogic portfolio](https://jimblogic.github.io/) — projects and evidence in a professional context.
