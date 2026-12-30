# CyberDailyLog v72 · Simple-first release evidence

[Español](sites-release-2026-12-30-v72.es.md) · [Live dashboard](https://cyberdailylog.jimblogic.chatgpt.site/) · [PR #100](https://github.com/JimBLogic/CyberDailyLog/pull/100)

**Published:** Sites v72 and GitHub `main` at [`e9850a3`](https://github.com/JimBLogic/CyberDailyLog/commit/e9850a3124313bd95de18b0390b9339ce8c3a457). The release reorganises the presentation; it does not change how vulnerability evidence is collected, scored or retained.

## What the visitor sees

- **Simple, by default:** collection date, archive confirmation and source health appear separately, alongside the priority queues and changes between verified archived selections. Missing evidence is unknown; leaving a sample does not mean remediation.
- **Advanced, on request:** open “Advanced · charts, history and measurements” for technical details, or follow Sources and coverage, Methodology, or History and project. The dossier links to its evidence and provides access to its separate observation history when available.
- The English and Spanish README files now offer a one-minute reading path, responsive conceptual diagrams, and links to the [UX standard](https://github.com/JimBLogic/CyberDailyLog/blob/e9850a3124313bd95de18b0390b9339ce8c3a457/docs/UX_STANDARD.md).

## Verified in this release

| Check | Result |
| --- | --- |
| Local dashboard verification | 211 tests passed |
| [Pre-merge CI #315](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52767193215) | 4 jobs green |
| Sites source mirror | 145/145 shared files matched |
| Protected paths and historical reports | 427 paths unchanged, including 336 reports |
| Public browser | EN/ES, themes, advanced disclosure, queue navigation and advisory details checked |
| Read-only public checks | Four endpoints on each of two hosts; equivalent compared structures before and after deployment |

The observed snapshot retained 160 selected items, 26 history entries, 24 verified closes of 28 days, a longitudinal count of 6,123 and zero invalid sidecars. These numbers describe the verification snapshot, not an always-current reading or a complete vulnerability catalogue.

## Release checks completed

[Post-merge CI #316](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52768293269): **4/4 jobs passed**. [Published-site Chromium QA](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52768293153): **20/20 journeys passed** (12 existing, 8 Simple-first; 360, 390, 768 and 1440 CSS pixels in both themes and languages for the new matrix). Screenshots and reports were preserved by the workflow. Desktop manual verification included Back/Forward, the three deep routes, and focus returned after closing the evidence dialog. Sampled opaque-background text/control pairs in the first brief had minimum contrast 4.89:1 in light and 7.52:1 in dark; this is a limited computed-color check, not an accessibility audit.

## Data preservation and size

Same lockfile builds of v71 and v72 yielded 11 client JS/CSS files: **630,633 → 646,406 bytes** (+2.50%), or **183,193 → 186,640 bytes** (+1.88%) using Python `gzip.compress(..., compresslevel=9, mtime=0)` separately for each file. This measures the aggregated emitted files, not how much an individual visitor downloads or page load time.

The before/after API comparison used two public aliases, four documented read-only endpoints and the same generation. Only the top-level `checkedAt` timestamp in health/reliability was excluded; all other normalized JSON values were identical. Raw dashboard and longitudinal responses also matched byte-for-byte. The canonical SHA-256 values were:

| Endpoint | SHA-256 of canonical JSON |
| --- | --- |
| dashboard | `00edf2281ab94072edbad8118a17962e74a60ffaaad2aa0bebd27bb4462646ac` |
| health | `bedebfb210843a038644376f269316f5924894b25ecd15b21d7953f9d7a0c7c9` |
| reliability | `06c64eacb1afcef1f46e026e4a9ad0c82b93c55a932b06084a9deb443cf47328` |
| longitudinal | `4c4dde39e4712d40da01782b04a77b7d923009fb370256a431a963acd99ec92c` |

Canonical JSON: UTF-8, sorted object keys, compact separators, non-finite numbers rejected. See the [v72 release verifier](../qa/verify_ui_release.py) for the read-only, offline comparison and mutation self-check.

### Reproduce a future presentation-only release check

Requires Python 3.12 or newer (check `python3 --version`, or `py -3.12 --version` on Windows). Run from the repository root. Replace `python3` by `py -3.12` on Windows; use a fresh evidence directory outside Git every time. The capture script performs eight logical GET captures per phase, with same-path redirects restricted to the two documented public aliases; it neither refreshes the report nor contacts its upstream providers.

```bash
# Before the authorised UI deployment
python3 qa/capture_ui_release.py --phase before --evidence ../cdl-ui-evidence
python3 qa/verify_ui_release.py --baseline-only --self-test --evidence ../cdl-ui-evidence
# After that deployment
python3 qa/capture_ui_release.py --phase after --evidence ../cdl-ui-evidence
python3 qa/verify_ui_release.py --self-test --evidence ../cdl-ui-evidence
```

Exit 0 confirms identical same-generation evidence (baseline-only does not verify deployment); exit 1 means invalid or different evidence; exit 2 requests investigation of a concurrent generation. If a capture stops, preserve the partial directory; do not overwrite or force collection. Don't commit raw responses. The comparison is versioned to the v72 native contract; revise its schema assertions deliberately for non-UI releases. The follow-up capture and verifier tools passed 13 synthetic offline regression checks and reproduced the same public generation in a subsequent readback.

## Remaining engineering gates

Physical iOS/Android, assistive-technology testing and real-world load timings remain outside this check. Observe the next natural closure, keep direct navigation and source-language disclosure, and progressively translate the remaining English-only technical material. The English-first documentation and live site share a language toggle (existing first-visit default is Spanish); shareable language URLs are a future improvement. The historic [legacy UI release note](../dashboard/docs/UI_RELEASE.md) describes the earlier 80-item shell, not the current native 160-item selection. No new collection was triggered for presentation QA.
