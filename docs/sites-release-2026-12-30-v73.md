# CyberDailyLog · v73 · Language and navigation

[Español](sites-release-2026-12-30-v73.es.md) · [Live dashboard](https://cyberdailylog.jimblogic.chatgpt.site/?lang=en) · [UX standard](UX_STANDARD.md)

## What changes for a visitor

- English is the default when no valid explicit language or saved preference is available. A valid `lang=en` or `lang=es` in the address takes priority over the local preference; invalid or repeated language parameters are not accepted as explicit choices.
- Share a link to the intended language and section, for example [English methodology](https://cyberdailylog.jimblogic.chatgpt.site/?lang=en#methodology) or [Spanish sources](https://cyberdailylog.jimblogic.chatgpt.site/?lang=es#sources). Standard navigation replaces or adds history entries deliberately; Back and Forward restore supported section and language states. A plain or missing section leads to Today.
- The privacy page presents the selected language first, retains both disclosures, clarifying that an explicit language travels in the URL and provides explicit language links and a localized preference-clearing control; the dashboard return link carries the selected language. A language parameter is part of the URL and can be visible to the hosting provider in a normal request. The watchlist and color preference remain local.

![Conceptual navigation: language URL, saved language, English default; shareable section links and browser history](media/locale-navigation.en.svg)

*Conceptual guide, not a screenshot or measurement.*

## Verified release evidence

Published 30 December 2026 at 21:33:48 UTC. Sites v73 source `0c564c2cedf12ed49a13dee43d66b5d3e9d3663f`; [GitHub PR #103](https://github.com/JimBLogic/CyberDailyLog/pull/103), merged `599d2a2d4d1e3294058910d4b661ce2cbd7a2543`.

| Gate | Result |
|---|---|
| Local Node/Worker tests | 220/220, lint, typecheck, build and artifact validation passed |
| Hosted repository CI | [4/4 jobs passed](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52844013429) |
| First Chromium candidate | [28/32 passed](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52843406861); privacy overflow at 320 and 360 CSS px, both themes |
| After correction | [32/32 passed](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52844013452), four widths × two themes × four independent journeys; 12/12 existing published-site journeys also passed against v72 |
| Synthetic browser fixture | 3 stored objects byte-identical; zero outbound attempts before/after |
| Sites/GitHub source | 147 shared files byte-identical; 442 existing protected paths and all 336 reports retained |
| Production readback | Four documented read-only APIs on both aliases before/after: same generation and equal semantic content; dashboard and longitudinal responses also byte-identical; health/reliability differences limited to allowed clock/serialization fields |

The narrow-width privacy failure was corrected by explicit grid minimums, wrapping long storage-key literals and responsive typography without hiding overflow. The repeat retained the original width assertions and added mobile navigation order and privacy Back/Forward tests.

No collector, scoring, archive, schema or scheduling changes. The source and response comparison is for the same edition (2026-12-30T05:00:24.917Z) only; natural future daily closures remain a separate check. Browser emulation is not a physical-device, WCAG, or performance certification. English is the default document language. Explicit Spanish URLs get Spanish server content and metadata, a localized content wrapper, and a hydrated root document language. The shared server root initially declares English; no-JavaScript Spanish root-language and assistive-technology conformance are not claimed.
