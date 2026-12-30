# Simple first, advanced when needed

[Español](UX_STANDARD.es.md) · [Project](../README.md)

This is the JimBLogic presentation standard applied to CyberDailyLog, not a certification of accessibility or device security. It can be reused by the other original projects.

| Layer | Acceptance |
| --- | --- |
| Simple (default) | A new visitor can identify the purpose, current evidence and limits, and next useful action in about a minute. Key caveats never depend on expanding the advanced panel. |
| Advanced | One explicit action reveals the method, source provenance, historical evidence and detailed measurements. Deep links, keyboard access and browser Back/Forward are retained. |
| Evidence | Date and scope are explicit; unavailable is not zero, stale is not current, and leaving a sample is not remediation. For CDL, collection, archive closure, and latest attempt health are separate facts. |
| Mobile and accessibility | Test 360, 390, 768 and 1440 CSS px, EN/ES and both themes; no page-level horizontal overflow, visible keyboard focus, 44px key controls as the project target, text contrast of at least 4.5:1 for ordinary text. Scrollable tables are allowed when necessary. |
| Performance and privacy | No added data collection, unnecessary requests, or ornamental blocking assets. Use same-context measurements for any speed claim; a collapsed panel alone does not establish a performance improvement. |
| Navigation | Two or three related, original projects with distinct purposes; portfolio is the canonical professional entry point. |

The accessibility targets are informed by [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [contrast minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum), [reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow) and [enhanced target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html). The 44×44 CSS-pixel project goal is enhanced, not a claim that the entire site meets WCAG.

## CDL release gate

1. Preserve every scoring, source, historical, ingestion and automation contract. Use documented read-only GET snapshots (`/api/dashboard`, `/api/health`, `/api/reliability`, `/api/longitudinal`, `/api/daily`); never force refreshes or collection to make a test pass. The collection endpoint is not a read-only test target.
2. Run locked dashboard build, tests, lint, types and artifact validation. [Dashboard operating contract](../dashboard/README.md).
3. Reproduce the empty, retained, incomplete and populated states using fixtures, then run [the opt-in browser matrix](../qa/mobile/README.md). Check actual viewport/target dimensions, focus and screenshots; report environment blockers separately.
4. Verify the exact Sites/GitHub source mirror and unchanged historical records. A successful CI run is not physical-device testing or a guarantee of all accessibility criteria.

[Verified v72 release](sites-release-2026-12-30-v72.md) · [Open the live dashboard](https://cyberdailylog.jimblogic.chatgpt.site/) · [Portfolio](https://jimblogic.github.io/)
