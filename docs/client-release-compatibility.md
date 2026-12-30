# Client asset compatibility across deployments

[Español](client-release-compatibility.es.md) · [Project](../README.md) · [v73 evidence](sites-release-2026-12-30-v73.md)

**Status: incident observed after v74; mitigation published and verified in v75.** This note describes client delivery, not a vulnerability in the data sources or a failed daily collection.


![Observed incident and verified mitigation](media/client-release-recovery.en.svg)

[v75 release evidence](sites-release-2026-12-30-v75.md) · [Retained-file SHA-256 manifest](client-retention-v75.json). Compatibility of every old navigation is not established.

## What was observed

A first visit immediately after the v74 deployment appeared blank. The browser reported a dynamic import failure: v73's `index-CPgB-pQI.js` tried to load `dashboard-gSYx0ua1.js`. Both filenames were confirmed in the v73 build artifact and absent from the v74 build artifact. Read-only HTTP HEAD checks for those old public paths returned **404**. The current v74 HTML returned `Cache-Control: no-store`; a current JavaScript asset returned **200** with a revalidation directive (`must-revalidate`). One manual reload recovered the v74 interface.

These facts are consistent with a release-skew problem: a browser or delivery layer can still hold an older module which references a now-unavailable dependency. They do **not** identify which cache or layer supplied the stale index, do not establish how many visitors were affected, and do not prove that the reload prevents recurrence. Daily evidence, archive state and scoring have separate verification gates.

## Proposed prevention and recovery

| Layer | Requirement |
| --- | --- |
| HTML and RSC responses | Serve current documents with a verified revalidation/no-store policy; do not assume the Worker controls static-asset headers. |
| Hashed client assets | Retain only the previous one or two reviewed, UI-compatible client manifests with their exact content-hashed JS/CSS and referenced public asset closure. Verify SHA-256, collisions, paths, types and size before packaging; do not retain arbitrary previous builds. |
| Compatibility | Old client code must remain compatible with current read-only response contracts. Skip retention when a security fix, removed feature, privacy change or incompatible contract requires immediate retirement. Never reintroduce retired/private functionality. |
| Server and state | Keep only the current Worker and server build. No copying old backend bundles, manifests containing credentials, bindings, R2 objects, raw reports or historical state. |
| Recovery | Offer a visible bilingual manual retry when startup fails. Any later automatic reload must be bounded and loop-safe, not triggered by ordinary API failures; if a transient storage guard is unavailable, use manual retry only. No analytics, identifiers, tracking or new scheduling. |

A compatibility set is not a reason to run an obsolete backend or to bypass a source/closure check. Long-term alternatives include provider-supported release affinity or a reviewed overlapping-asset rollout. Availability of these controls through Sites must be verified before depending on them.

## Validation and release gate

Use disposable local artifacts from two pinned revisions, not live upstream collection. Preserve both original artifact manifests and build lockfiles. Verify the candidate build and its packaged client set, then reproduce an older client entry loading its old dependency after a simulated deployment. Check current entry/route loading, intentional missing assets, collision and incompatible-release rejection, and the bounded retry/fallback behavior. A success with an old client means compatibility was demonstrated for that pair only; not all releases, browsers or delivery caches.

### Reproduce the proposed retention step

Requires the project's supported Node.js version (`node --version`; >=22.19.0), locked dependencies, and the final candidate build. Work from a disposable checkout, with pristine predecessor `dist/client` trees extracted from independently verified public release artifacts (not trees that already contain retained assets). Check the SHA-256 digest of each predecessor artifact tar against its independently verified release digest **before extraction**. Inspect the archive and extract only the public `dist/client` tree into a fresh disposable directory; never import its server or R2 state. Substitute your local absolute paths:

```bash
cd dashboard
npm ci
npm run build
node --test tests/client-asset-compat.test.mjs
node scripts/retain-client-assets.mjs dist/client /path/v74/dist/client /path/v73/dist/client > /tmp/asset-retention.json
```

The command modifies only the candidate client tree and reports SHA-256 for manifests/assets plus copied-file/byte counts. Supply one predecessor if appropriate; two is the maximum. The helper is deliberately fail-closed: regular, non-symlink paths only, manifest dependency checks, identical bytes for any filename collision, and at most 64 added files / 2 MiB. The Vite manifest in these releases lists JavaScript. A candidate v75 build produced a different CSS hash even though CSS source had not been edited in that phase; a source diff alone is not an asset compatibility proof. Under the same predecessor, path, hash, collision and total-size checks the helper may also retain unlisted, content-hashed public CSS and fonts. Other unlisted hashed JavaScript, images or unknown assets must already exist in the current client tree with identical bytes, or retention stops. Never manually override a failed check.

Review the JSON and independently validate the final artifact before packaging. **Do not rebuild after retention**, which would remove the retained files. The helper does not publish or prove current/previous client compatibility; review the data contract and security exclusions before choosing predecessors. Compatibility with every RSC navigation or older tab is not established by the helper's synthetic tests.

For a future public release, read back the known current and retained public paths and their cache headers, confirm English/Spanish routes and reload behavior, and use the existing read-only [same-generation evidence gate](sites-release-2026-12-30-v72.md#reproduce-a-future-presentation-only-release-check). Do not invoke collection, modify historical records, or schedule a new task. Leave the existing automatic daily process unchanged. Record the deployed version, code/artifact hashes, exact checks and remaining limitations.

## References

- [Vite — load error handling](https://vite.dev/guide/build#load-error-handling): stale module references and deployment reload strategy.
- [Cloudflare — version skew and static assets](https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/): overlapping asset releases and version affinity.
- [Cloudflare — static asset headers](https://developers.cloudflare.com/workers/static-assets/headers/): headers on static assets and Worker-generated responses are separate mechanisms.
