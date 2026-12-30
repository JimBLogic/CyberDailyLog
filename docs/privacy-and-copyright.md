# Privacy, copyright and source attribution

[English](privacy-and-copyright.md) · [Español](privacy-and-copyright.es.md) · [Home](../README.md)

Reviewed 30 December 2026. CyberDailyLog is an independent defensive intelligence research project. This page documents source-level attribution and reuse boundaries; it is not legal clearance for all material in the historical archive or permission to expand redistribution.

## Privacy

The [website privacy and local storage notice](https://cyberdailylog.jimblogic.chatgpt.site/privacidad) distinguishes application preferences from hosting-provider processing. This document covers content rights, not visitor-data handling.

## Primary sources and terms

| Source | Scope and attribution | Terms / primary documentation |
| --- | --- | --- |
| CISA Known Exploited Vulnerabilities (KEV) | Live native and historical Python: catalog entries, known exploitation and applicable catalog fields. Credit CISA and preserve the original link. | [Official catalog](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) · [CISA's official mirror licence (CC0)](https://github.com/cisagov/kev-data/blob/develop/LICENSE). This does not grant rights to third-party material linked by the catalog. |
| NIST National Vulnerability Database (NVD) | Live native and historical Python: CVE records, severity and published/modified dates. Some records incorporate information from other publishers. | [NVD](https://nvd.nist.gov/) · [API terms](https://nvd.nist.gov/developers/terms-of-use) · [Legal disclaimer](https://nvd.nist.gov/general/legal-disclaimer). NIST publishes its own publications in the public domain; do not extend that statement to third-party material. |
| FIRST Common Vulnerability Scoring System (CVSS) | Severity supplied by NVD or advisory sources; identify the standard separately from the project ranking. | [FIRST CVSS standard](https://www.first.org/cvss/). CyberDailyLog's priority is an editorial score, not a CVSS score or risk assessment. |
| FIRST Exploit Prediction Scoring System (EPSS) | Both paths: available scores, percentiles and dates. Credit the EPSS Special Interest Group at FIRST and Empirical Security, which generates the scores. | [FIRST EPSS data guidance](https://www.first.org/epss/data) · [FIRST terms](https://www.first.org/about/policies/terms) · [Official historical score repository](https://github.com/empiricalsec/epss_scores). The scores are published freely; no blanket open-content licence was verified. Do not infer the right to redistribute bulk copies or underlying training data. |
| GitHub Advisory Database (GHSA) | Historical Python path only; not part of current Sites-native scoring. Credit the database and link to individual advisories where applicable. Normalised selections and scoring are CyberDailyLog's modifications. | [Official database](https://github.com/github/advisory-database) · [Database licence](https://github.com/github/advisory-database/blob/main/LICENSE.md) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Other linked material retains its applicable terms. |

NVD requests this prominent notice:

> This product uses the NVD API but is not endorsed or certified by the NVD.

A source name is not an affiliation, partnership or endorsement. See [source catalogue](SOURCE_CATALOG.md), [native source scope](../dashboard/docs/SITES_NATIVE.md) and [scoring methodology](scoring-methodology.md) for collection limits and interpretation.

## Editorial and community material

The live dashboard separates [SANS Internet Storm Center](https://isc.sans.edu/) analyst context and [Hacker News](https://news.ycombinator.com/) community signals from scored evidence. The historical pipeline also included [Krebs on Security](https://krebsonsecurity.com/) and other source-specific feeds. Retain publisher and original links, identify editorial excerpts, and do not assume public accessibility grants reuse rights or licence article bodies, illustrations or community posts. The [Hacker News API documentation](https://github.com/HackerNews/API) and [Y Combinator terms](https://www.ycombinator.com/legal/) are distinct from third-party linked content. See the [catalogue](SOURCE_CATALOG.md) for existing CERT-EU attribution and the separation between enabled sources and reading resources.

Do not expand excerpt, raw-feed, attachment or logo republication without a source-specific rights review. Attribution does not replace permission where it is required.

## Software, images and marks

- The repository's [MIT licence](../LICENSE) applies to original project software and documentation as specified there; it does not relicense upstream source data, third-party media or marks.
- [Third-party notices](third-party-notices.md) identify three retained Next.js template graphics and reproduce their applicable MIT notice.
- The [UI release record](../dashboard/docs/UI_RELEASE.md) describes the ten locally stored editorial illustrations under `dashboard/public/illustrations/` as original generated art. The separate design package was not independently inspected in this review; retain the generation/provenance record and avoid claiming exclusive rights not established by that record.
- [Architecture inspiration](../dashboard/INSPIRATION.md) credits World Monitor and documents the project's statement that its code, assets and hosted API were not incorporated. This review did not perform a full code-similarity audit.
- Use provider and technology names descriptively. Third-party logos and trademarks are not granted by data or software licences; the [GitHub logo policy](https://docs.github.com/en/site-policy/other-site-policies/github-logo-policy) and [FIRST policies](https://www.first.org/about/policies/) govern their respective marks.

No source or publisher endorses the project. Verify individual records with the original publisher before operational decisions.
