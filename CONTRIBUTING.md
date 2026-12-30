# Contributing

[Español](CONTRIBUTING.es.md)

CyberDailyLog now accepts contributions to the Blue Team intelligence pipeline, fixtures, tests, source documentation, report rendering, and operational documentation.

For the original Python pipeline and offline fixtures, run locally with:

```bash
python -m pip install -r requirements.txt
ruff check .
ruff format --check .
mypy src
pytest
python -m cyberdailylog run --offline-fixtures --output-dir tmp/reports
python -m cyberdailylog validate --output-dir tmp/reports
```

For the live dashboard source mirror:

```bash
cd dashboard
npm ci
npm test
npm run typecheck
npm run lint
```

Use a small PR with a concrete reproduction and validation evidence. Preserve the Sites-native read-only presentation path and archive semantics; do not trigger the live collector for UI testing. Compare source checkouts with `npm run verify:mirror -- /path/to/other/dashboard`. See [architecture](docs/DASHBOARD.md) and [native contract](dashboard/docs/SITES_NATIVE.md). The live and historical workflows are deliberately separate.

Do not add personal diary features, hard-coded current CVE lists, random selection, certification-offer sections, exploit-code fetching, or application-level Git publishing.
