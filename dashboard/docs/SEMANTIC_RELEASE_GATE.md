# Semantic and mobile-first release gate

[Español](SEMANTIC_RELEASE_GATE.es.md)

A correctly calculated value can still mislead if the interface associates it with another metric. Before publication, verify the data, presentation, behaviour and artifact independently. This is a gate for changes to CyberDailyLog, not a claim that every possible failure is excluded.

## Reader-facing contract

| Signal | Meaning and presentation |
| --- | --- |
| CVSS | Source-reported technical severity and score out of 10, with version. Severity colour belongs only to CVSS. CVSS 2.0 uses a different category scale. A valid zero is not a missing score. |
| CDL priority | Review ranking out of 10 under the documented Sites-native heuristic, with neutral styling. CVSS is one input to that heuristic; these metrics are separate, not statistically independent. Historical reports use a separately labelled report priority. |
| EPSS | Estimated 30-day exploitation probability, shown as a percentage; not the percentile. Unknown is not zero. Rounding must not suggest a different model tier or 100% certainty. Spanish uses Spanish number formatting. |
| CISA KEV | Evidence that CISA listed a CVE; absence from the sampled evidence does not establish no exploitation or local exposure. |
| Scope | The current bounded displayed sample is distinct from full source records, verified daily archive, latest collection attempt and past CTI history. |

A missing, invalid, unversioned or contradictory CVSS observation does not inherit the source's severity colour. Surface the issue explicitly and preserve source evidence; do not silently repair archived values. The reported-category filter retains source semantics; the CVSS ≥9 outside KEV queue is an explicit **numeric** review threshold rather than a qualitative category across versions. The source vector remains available in the detail view. No formula, ingestion, archive or source rights are changed by this presentation contract.

References: [FIRST CVSS 3.1](https://www.first.org/cvss/v3.1/specification-document), [FIRST CVSS 4.0](https://www.first.org/cvss/v4.0/specification-document), [NVD CVSS](https://nvd.nist.gov/vuln-metrics/cvss), [FIRST EPSS](https://www.first.org/epss/faq).

## Before publication

1. Pin the source commit, dependencies, selected Site edition, built artifact hash and previous client-asset manifest. Ensure the source mirror excludes infrastructure-only or private files. Source change is not live publication.
2. Run locked install, build, typecheck, lint, Node and Python checks with controlled local fixtures. The dashboard/tests/score-semantics.test.mjs tests verify 404 score/version combinations, missing/zero/invalid/conflicting inputs, thresholds and rendered labels. The actual live formula and stored policy are not silently changed. Independently validate a saved public native sample with `python qa/verify_score_semantics.py <snapshot.json>` from the repository root. This is file-only; if obtaining a snapshot, use the public read-only dashboard endpoint, **never** the collection endpoint.
3. Run real compiled-candidate browser journeys against the loopback fixture: `cd qa/mobile && CDL_LOCAL_QA_MATRIX=score-evidence bash run-local-locale-qa.sh` (dependencies and Chromium installed). The matrix exercises 320, 390, 768 and 1440 widths; light/dark; EN/ES; native and mocked historical response. Verify labels preceding scores, DOM and visual separation, neutral priority, categories and units, sorts, unknowns, keyboard focus, touch targets, detail vector and no horizontal document overflow. Ordinary PRs must not rely on testing the old/current public site. The input fixture deliberately includes inconsistent source categories to test the presentation; it is not a claim about actual CVEs.
4. Verify read-only requests, no attempted outbound requests, and byte-identical persisted fixture objects. Test old-client compatibility separately. Retain only verified, bounded previous client assets. Never claim old-tab hydration from HTTP status alone.
5. Record a manifest with exact source/build identifiers, tests actually executed, pass/fail/unverified, viewport/theme/locale/mode, fixture scope and storage/network checks. A failed gate blocks promotion. Physical mobile and unsimulated production conditions are separately pending.

After approved publication, read only safe public endpoints and compare the same edition and historic archive; confirm live labels and client assets. Do not retry collection, migrate storage or change the schedule to make a demonstration look green.

Optional independent source-vector checks: run python qa/verify_cvss31.py <snapshot.json> for base-only CVSS 3.1; run node qa/verify_cvss4_reference.mjs <pinned-FIRST-checkout> <snapshot.json> using the [FIRST reference calculator c5b0d40](https://github.com/FIRSTdotorg/cvss-v4-calculator/tree/c5b0d409ae9f57c44264c6ce5f27d89298e1d32a). It verifies the five reference-file SHA-256 digests before running, distinguishes complete-vector matches from base-only matches, and never modifies a score. The calculator is not bundled or fetched automatically. See [FIRST implementation guidance](https://www.first.org/cvss/v4.0/user-guide).

Reference calculator copyright FIRST.ORG, Inc., Red Hat and contributors; [BSD-2-Clause license](https://github.com/FIRSTdotorg/cvss-v4-calculator/blob/c5b0d409ae9f57c44264c6ce5f27d89298e1d32a/LICENSE). It is not redistributed.

## Deferred explicit research

The source parser currently accepts independent reported severity and score and lacks a stored NONE enum; metric selection, v2-versus-v3/v4 comparisons, EPSS reference-date provenance and strict upstream numeric grammar need a separately versioned ingestion/contract review. Do not infer score changes across metric versions; the existing comparison lacks version. A read-only release gate flags contradictions without rewriting evidence. An optional offline reference comparison verifies arithmetic, not score authenticity or the correctness of assigned vector metrics.
