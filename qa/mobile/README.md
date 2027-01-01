# Mobile emulation against the published Site

[Español](README.es.md)

Run `npm ci --ignore-scripts`, `npx --no-install playwright install --with-deps chromium`, then `npm test` in this directory.

The published-site job runs only on explicit manual workflow dispatch. It runs 12 journeys: widths 360/390/412, portrait and landscape, light and dark. Touch and mobile viewport handling are enabled. Each journey checks live content, touch navigation, CVE search/detail, native Sites daily-attempt table and its publication ID against the saved read-only dashboard in Spanish and English, page overflow, broken images and uncaught application errors. Each fresh-context journey also records the initial navigation type and first-party JS/CSS response evidence, rejects failed script/style loads, and requires at least one successful script and stylesheet. No reload or recovery retry is used to turn a failed first load into a pass. Screenshots are saved for each section. No source data, production settings or deployments are modified. The test reads `/api/dashboard`, not the collection endpoint; a concurrent edition change is a mismatch to investigate, not a pass.

This tests the currently **published Site**, not the application source on the PR branch. Record the Actions run, tested URL, observation time and deployed version when reporting results. A green run proves only these automated assertions. Review its screenshots separately before claiming visual QA. It does not certify all accessibility criteria, Safari/iOS, physical devices or performance on slow hardware. No scheduled job is added.

## Simple-first smoke (explicit opt-in, after the new dashboard is published)

Use the same installed Chromium and package lock:

```sh
npx --no-install playwright test --config playwright.simple-first.config.mjs
```

This separate configuration adds eight **explicitly opt-in** Chromium journeys: widths 360, 390, 768 and 1440, light/dark, reduced motion, Spanish and English in every journey, touch emulation through 768 and keyboard navigation throughout. The ordinary 12-project matrix remains intact. The existing Mobile QA workflow can opt in via its simple_first manual input; no scheduled job or new dependency is added. It verifies the default Simple layout and collapsed Advanced disclosure; the keyboard Advanced opener and its close control; actual 44 CSS-pixel target rectangles; daily status, close, comparison, and legend; no page-level horizontal overflow; navigation, focus restoration and reversible watch preference. It compares all rendered rows and visible flags with a saved, GET-only dashboard response, allowing a genuine empty or unavailable sample. It uses no hard-coded CVE, mutating API, refresh click, collection call, or data write. API requests to the Site from the page are guarded; any unexpected endpoint or method is blocked and fails the journey.

Reports are saved separately under `test-results/simple-first/` and `playwright-report/simple-first/`. By default this runs against the **published** Simple-first Site (it is expected to fail on older deployments). For a separately configured isolated local preview at http://127.0.0.1:4173, use `CDL_QA_LOCAL=1 npx --no-install playwright test --config playwright.simple-first.config.mjs`; record the fixture scope and do not describe the result as production verification. Record URL, deployed revision, time and result; a concurrent edition mismatch is investigated without retry. Browser emulation checks do not certify every WCAG criterion, guarantee LCP/INP, or replace physical devices. Inspect screenshots/traces on failure. No runtime tests are claimed until the browser run actually completes.

## Local-only EN/ES navigation regression (synthetic fixture)

This matrix uses the **compiled candidate** Worker and its built assets, not the published Site. The existing Mobile QA workflow now also runs this separate isolated job on changes to dashboard, QA, the score gates or workflow, and on manual dispatch; the published-site job remains independent and manual. No scheduled job is added.

Eight Chromium profiles (320, 360, 768 and 1440 CSS pixels × light/dark) run four independent locale/navigation scenarios each. They verify first-visit English, explicit EN/ES URL precedence over local preferences, safe handling of unsupported or duplicated language values, preserved unrelated query values and sections, browser history and keyboard navigation, including the localized document title on direct navigation and following locale/history changes. The candidate must display the new localized Simple heading. The excluded GitHub advisories label is checked only if the saved fixture actually includes that source's excluded-state row; an attachment records whether this branch was exercised. At desktop width the true navigation link is opened in another tab with Control-click; an independent fresh browser context also verifies a copied Spanish URL. Tests exercise blocked local storage, preference reset, keyboard skip-to-main, bilingual privacy navigation and page-level reflow. Browser request guards fail unexpected requests, preventing external traffic and access to any collection endpoint. Only loopback GET/HEAD and the saved dashboard API are permitted. These are isolated candidate checks, not a production or physical-device certification. Results are saved under `test-results/locale-navigation/` and `playwright-report/locale-navigation/`.

From the repository root, with Node.js >= 22.19, npm, Bash, and curl available:

```bash
node --version
npm --version
curl --version
(cd dashboard && npm ci && npm run build)
(cd qa/mobile && npm ci --ignore-scripts && npx --no-install playwright install --with-deps chromium)
bash qa/mobile/run-local-locale-qa.sh
```

If Chromium is already installed for the locked Playwright version, omit the browser installation command. Run the Bash commands on Linux or a configured WSL2 distribution; native Windows launch/shutdown has not been verified. A single shell keeps the loopback server and browser in the same execution context. For a bounded development check, append Playwright options (for example `--project=locale-navigation-360-light`); the default runs all eight width/theme projects. The helper has no new package dependencies.

The server listens only on 127.0.0.1:4173, uses a disposable in-memory Miniflare R2 bucket containing two fictional editions and one state record, and serves the built local assets. The fixture marks its single imaginary CVE and product as synthetic. The collector route and unexpected outgoing Worker fetches are blocked; the browser test independently refuses external requests or unexpected API routes. Before and after the matrix, the wrapper checks that all three seeded object keys and bytes remain unchanged and no outbound fetch was attempted. The fixture is terminated on exit, even if a test fails. Never run this helper against live URLs, real credentials or a populated production store.

Report the build revision, Chromium matrix results and before/after readback separately from production verification. This proves only the tested synthetic locale/keyboard/history/reflow behaviour, not physical devices, WCAG conformance, live data health or production source parity. A failed fixture or browser run must remain a failure, not be replaced with a successful live request.

## Local-only module recovery regression (synthetic fixture)

```bash
CDL_LOCAL_QA_MATRIX=module-recovery bash qa/mobile/run-local-locale-qa.sh
```

This separate opt-in matrix runs eight journeys (320 and 1440 CSS pixels × light/dark × EN/ES). A normal hydrated fixture page first loads exactly one real hashed `/assets/dashboard-<hash>.js` module from the compiled candidate. In a separate fresh browser context only that exact URL is deliberately aborted; the test does not modify the asset, the fixture's R2 objects, or any production response. It checks the localized manual reload alert, visible 44 CSS-pixel control, theme and full URL preservation, no document reload during a bounded three-second observation, and no new recovery storage keys. The exact module is then unblocked; pressing Enter on the manual recovery button must reload once and restore interactive navigation. The same loopback-only browser and synthetic-store readbacks apply. Normal and recovered pages must not show a failure notice. Reports are saved in `test-results/module-recovery/` and `playwright-report/module-recovery/`. No automatic retry is tested or promised; this narrowly verifies one simulated unavailable client asset, not all caching failures, slow connections, or physical browsers.

## Two-version retained asset check (isolated fixture; explicit previous build)

With the current candidate compiled and its verified predecessor's assets retained, point to a separately built and verified predecessor artifact, never a production location:

```bash
CDL_QA_PREVIOUS_SERVER=/absolute/verified/previous/dist/server CDL_LOCAL_QA_MATRIX=retained-assets bash qa/mobile/run-local-locale-qa.sh
```

One desktop Chromium journey requests exactly one old SSR document using the fixture-only QA marker, checks the old Worker response header, and loads the exact index and dashboard modules identified from that predecessor's manifest. It verifies the actual response bytes and SHA-256 against the old local artifact while the server delivers static assets from the current retained build. It checks old-client hydration and in-document navigation/language switching, with no cross-version RSC or replacement document requests. The read-only dashboard remains the current synthetic Worker with the same fictional CVE and edition identity; both isolated stores and outbound counters are checked. The test stops if the explicit old build, manifest, or retained assets are missing. Results are saved in `test-results/retained-assets/` and `playwright-report/retained-assets/`. It does not certify every stale browser cache pattern, compatibility with cross-version RSC navigation, physical devices, or production behaviour.

## Semantic score and mobile-first candidate matrix

After the locked build and Playwright installation above, from the repository root run:

```bash
CDL_LOCAL_QA_MATRIX=score-evidence bash qa/mobile/run-local-locale-qa.sh
```

The full matrix uses 320/390/768/1440 CSS pixels, light/dark, EN/ES and both native and mocked historical response. It tests the actual compiled dashboard, not a recreated screen: separate CVSS and review-priority cards, source-version and category conflicts, real zero and missing scores, correct EPSS units, source vector detail, filter/sort, touch, keyboard, first actionable control within the first screen and browser history. The fixture blocks collection, only permits local read-only UI/API requests (including exact RSC routes) and proves byte-identical synthetic R2 objects. A failed UI gate blocks promotion. See the [semantic gate](../../dashboard/docs/SEMANTIC_RELEASE_GATE.md). Physical mobile is NOT TESTED. An explicitly supplied local Chromium executable can be selected with CDL_QA_CHROMIUM_PATH; record its actual version separately. Hosted CI uses the locked Playwright distribution.

## Coordinate-based mobile swipe / tap (isolated candidate)

```bash
CDL_LOCAL_QA_MATRIX=touch-journey bash qa/mobile/run-local-locale-qa.sh
```

Eight additional journeys use 320/390 × light/dark × EN/ES on Chromium with touch emulation. The test taps the actual first-fold queue by viewport coordinates, verifies its filtered list, uses `Input.dispatchTouchEvent` for manual swipes, waits for observed inertial scroll to settle, checks the hit target with `elementFromPoint`, opens the case, swipes its independent detail scroll, verifies the background does not move, and closes by tapping a visible 44 CSS-pixel control. No Playwright auto-scroll is used for these key taps. Screenshots and observed scroll deltas are recorded. It does not claim physical touch-device, iOS Safari or assistive-technology certification. The semantic and locale matrices remain separate; this one uses the same fictional native fixture only.

## Optional replay of a saved public sample (local, read-only)

```bash
python qa/verify_score_semantics.py /absolute/path/saved-public-dashboard.json
CDL_QA_SAVED_SNAPSHOT=/absolute/path/saved-public-dashboard.json \
CDL_QA_SAVED_SNAPSHOT_SHA256="REPLACE_WITH_EXACT_SHA256" \
CDL_LOCAL_QA_MATRIX=saved-snapshot bash qa/mobile/run-local-locale-qa.sh
```

Supply a previously captured native public dashboard response with its checked SHA-256. This opt-in matrix does not fetch public data itself. Four widths (320/390/768/1440) and both languages exercise every saved displayed row, exact localized CVSS and review-priority values, EPSS, numeric CVSS queue count, a detail vector and filtering. The saved response is returned only to the client of the loopback fixture; both actual collection and any production writes remain impossible. This is not a real production integration run or a certificate of source provenance. Do not copy raw public samples, personal data or third-party evidence into the repository. The fixed synthetic CI matrix is independent of today's public availability.

After retaining assets, run `node qa/verify_retained_client.mjs dashboard/dist/client /absolute/path/retention-report.json` from the root. This read-only guard checks the current manifest, declared old file hashes and sizes, bounded retention totals and static privacy markers across current and retained modules. The ordinary pristine-build privacy tests must pass separately; neither check establishes hosting-provider behavior. For the v78 candidate's CI fixture the predecessor commits and manifest hashes are pinned to v77 and v75, with distinct reports for both browser cases.

## Scoped computed score-text contrast

```bash
CDL_LOCAL_QA_MATRIX=score-contrast bash qa/mobile/run-local-locale-qa.sh
```

Eight additional native-fixture journeys (320/1440, light/dark, EN/ES) measure rendered label, value, unit, category and note colours in the list and actual detail dialogs. All sampled score text uses an opaque backing, with a conservative **4.5:1 or greater** ratio even for large numbers, without rounding. The [W3C WCAG 2.2 contrast explanation](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) establishes the reference threshold. The test samples the declared computed foreground/nearest opaque background and fails unidentified transparent/textured layers or ratios below the threshold. This is scoped to score text; it does not establish full-page WCAG AA conformance, non-text contrast, physical display behaviour or all interactive states. For an explicitly prepared separate local Site source/build checkout, set `CDL_QA_CHECKOUT=/absolute/local/checkout` to use that candidate with the same loopback guard.

With the locked dashboard dependencies installed, `node --test qa/test_native_priority_reference.mjs` independently compares the collector's pure native priority calculation against an integer-hundredth boundary table: 324 synthetic score/EPSS/flag combinations. Ransomware-without-KEV combinations deliberately cover the isolated arithmetic; they remain invalid as accepted native source evidence under the separate saved-sample gate. No collector is invoked.

## Adversarial close integrity (isolated)

After building the dashboard, compare a valid receipt with wrong deadline,
missing archive and impossible counts. Two Chromium mobile profiles (320px
light, 390px dark) each inspect English and Spanish Simple/Advanced views and
the local health route. The retained observation is still present in negative
fixtures; neither the canonical archive nor an on-time close is fabricated.
Before/after byte checks require unchanged local R2 fixtures and zero outbound
provider attempts. This matrix is part of candidate CI; it never hits the
published Site or triggers collection.

```bash
for scenario in valid wrong-deadline missing-archive invalid-counts; do
  CDL_QA_CLOSE_FIXTURE="$scenario" CDL_LOCAL_QA_MATRIX=adversarial-close bash run-local-locale-qa.sh
done
```

See [the evidence contract](../../dashboard/docs/CTI_RELEASE_INTEGRITY.md).
