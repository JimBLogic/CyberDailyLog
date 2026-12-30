# Mobile emulation against the published Site

Run `npm ci --ignore-scripts`, `npx --no-install playwright install --with-deps chromium`, then `npm test` in this directory.

The dedicated GitHub Actions workflow runs 12 journeys: widths 360/390/412, portrait and landscape, light and dark. Touch and mobile viewport handling are enabled. Each journey checks live content, touch navigation, CVE search/detail, native Sites daily-attempt table and its publication ID against the saved read-only dashboard in Spanish and English, page overflow, broken images and uncaught application errors. Each fresh-context journey also records the initial navigation type and first-party JS/CSS response evidence, rejects failed script/style loads, and requires at least one successful script and stylesheet. No reload or recovery retry is used to turn a failed first load into a pass. Screenshots are saved for each section. No source data, production settings or deployments are modified. The test reads `/api/dashboard`, not the collection endpoint; a concurrent edition change is a mismatch to investigate, not a pass.

This tests the currently **published Site**, not the application source on the PR branch. Record the Actions run, tested URL, observation time and deployed version when reporting results. A green run proves only these automated assertions. Review its screenshots separately before claiming visual QA. It does not certify all accessibility criteria, Safari/iOS, physical devices or performance on slow hardware. No scheduled job is added.

## Simple-first smoke (explicit opt-in, after the new dashboard is published)

Use the same installed Chromium and package lock:

```sh
npx --no-install playwright test --config playwright.simple-first.config.mjs
```

This separate configuration adds eight **explicitly opt-in** Chromium journeys: widths 360, 390, 768 and 1440, light/dark, reduced motion, Spanish and English in every journey, touch emulation through 768 and keyboard navigation throughout. The ordinary 12-project matrix remains intact. The existing Mobile QA workflow can opt in via its simple_first manual input or an explicit [simple-first-qa] release marker; no scheduled job or new dependency is added. It verifies the default Simple layout and collapsed Advanced disclosure; the keyboard Advanced opener and its close control; actual 44 CSS-pixel target rectangles; daily status, close, comparison, and legend; no page-level horizontal overflow; navigation, focus restoration and reversible watch preference. It compares all rendered rows and visible flags with a saved, GET-only dashboard response, allowing a genuine empty or unavailable sample. It uses no hard-coded CVE, mutating API, refresh click, collection call, or data write. API requests to the Site from the page are guarded; any unexpected endpoint or method is blocked and fails the journey.

Reports are saved separately under `test-results/simple-first/` and `playwright-report/simple-first/`. By default this runs against the **published** Simple-first Site (it is expected to fail on older deployments). For a separately configured isolated local preview at http://127.0.0.1:4173, use `CDL_QA_LOCAL=1 npx --no-install playwright test --config playwright.simple-first.config.mjs`; record the fixture scope and do not describe the result as production verification. Record URL, deployed revision, time and result; a concurrent edition mismatch is investigated without retry. Browser emulation checks do not certify every WCAG criterion, guarantee LCP/INP, or replace physical devices. Inspect screenshots/traces on failure. No runtime tests are claimed until the browser run actually completes.
