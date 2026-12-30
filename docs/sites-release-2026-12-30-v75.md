# CyberDailyLog v75 · Client delivery resilience

[Español](sites-release-2026-12-30-v75.es.md) · [v74 evidence](sites-release-2026-12-30-v74.md) · [Live dashboard](https://cyberdailylog.jimblogic.chatgpt.site/?lang=en)

Published 30 December 2026 at 21:52:19 UTC. Sites source `a465568921be2f7ec83fcb46ab789143cb04c921`; [PR #105](https://github.com/JimBLogic/CyberDailyLog/pull/105), GitHub main `b833c487315cce42c32fd1daf632570a594094ce` at publication.

![Observed v74 incident and bounded v75 mitigation](media/client-release-recovery.en.svg)

This presentation/release-only correction addresses an actual first-load failure. After v74 an older v73 entry attempted to load an old dashboard chunk that was no longer served. One manual reload recovered the interface; the exact cache layer was not identified. The new release retains a bounded set of verified public client assets from reviewed v73 and v74 builds, and offers a bilingual manual recovery notice for confirmed local hashed-module load failures. No application reload loop, new storage key, data collection or tracking is introduced.

| Check | Result |
|---|---|
| Local Node/Worker tests | 237/237; lint, typecheck, build and artifact validation passed |
| Candidate CI | [4/4 jobs](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52846831115) |
| Candidate browser | [32/32 locale/navigation + 8/8 deliberate missing-module journeys](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52846831134), plus 12/12 existing public-site checks against v74 |
| Isolated fixture | 3 stored objects byte-identical; zero outbound attempts before/after each browser matrix |
| Source mirror | 151/151 Site files match published GitHub main; only three GitHub-specific compatibility files; all 336 historic reports intact |
| Artifact compatibility | Six files, 426,831 bytes; exact SHA-256 against prior artifacts; no second-copy writes; all 32 archived current-server files byte-identical to current build |
| Live resource readback | All six resources HTTP 200 on both aliases, SHA-256 exact: 12/12 comparisons |
| Production data readback | All four read-only APIs, both aliases, before/after matched the same edition semantically; dashboard and longitudinal responses also byte-identical |
| Live browser | First open of explicit Spanish methodology succeeded without reload. EN switch updated title and section; Today rendered the plain-language review and no recovery notice appeared |
| Post-merge production browser | [12/12 standard mobile and 8/8 Simple-first journeys](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52847635452), no retry; [post-merge CI 4/4](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52847635443) |
| Two-version isolated replay | [1/1 desktop Chromium journey](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52848186665) using rebuilt pinned v73 GitHub source `599d2a2d` and current v75 build. One old SSR document, exact old index/dashboard response bytes served from retained current assets; Sources and ES switch worked without cross-version RSC, two three-object synthetic stores unchanged, zero outbound attempts. Original v73 archive was also locally hash-checked and served in a separate HTTP-only smoke. |

[Retention SHA-256 record](client-retention-v75.json) · [Incident, exclusions and reproduction](client-release-compatibility.md) · [Browser QA instructions](../qa/mobile/README.md).

The new browser tests deliberately abort the exact hashed dashboard module in a disposable local browser context, wait three seconds to rule out an automatic reload in that observation, then unblock the file and verify one manual keyboard-triggered reload restores navigation. This is not a test of every cache, every missing asset or every physical browser. Retaining correct bytes does not guarantee every old RSC/client-state combination. Future releases must exclude stale client files after security-sensitive or incompatible changes and repeat verification; do not enable blanket retention.

No collection, scoring, source rights, archive, scheduler or production state was intentionally modified. Same generation: 2026-12-30T05:00:24.917Z. The next natural daily close is a separate observation; no new scheduled task was added.
