# Operations

## Current live operation (2026-12-28)

The live Site runs independently at **05:00 Europe/Madrid**, with a deadline/recovery checkpoint at **06:00**. Read the [native contract](../dashboard/docs/SITES_NATIVE.md), [public health](https://cyberdailylog.jimblogic.chatgpt.site/api/health) and [release evidence](sites-release-2026-12-28.md). The dashboard, export and daily archive routes are read-only. Source collection is not initiated by GitHub pushes or ordinary visits.

## Original Python / GitHub pipeline — manual archive operation

The repository's `.github/workflows/daily-intelligence.yml` is dispatch-only. Manual runs publish by default; use `dry_run=true` for preview artifacts. The old noon and recovery cron/push schedules are historical, as are the scheduler templates and GitHub SLO. Do not mix those timing measurements with the current Sites-native archive. The freshness guard and source quorum still protect manual publication. A dry run does not advance the CTI ledger or publication SLO.

## First live dry run

1. Open **Actions** in GitHub.
2. Select the `Daily Blue Team Intelligence` workflow.
3. Select the current `main` branch.
4. Set `lookback_hours=24`.
5. Set `dry_run=true`.
6. Run the workflow.

A workflow dry run performs live collection and writes real reports, but it does not commit or publish them. Do not treat the workflow as production-proven until a post-merge `dry_run=true` run on `main` has produced and uploaded real reports successfully.

## Artifact inspection

Download the workflow artifact named `reports-<RUN_ID>` from the completed Actions run. Inspect at least:

- `latest.md`;
- `latest.json`;
- `source-health.json`;
- the dated archive files under `archive/<YEAR>/<MONTH>/`.
- `reports/cti-state.json.gz`, including all persisted before/after transitions (`gzip -cd reports/cti-state.json.gz` for inspection).

The publication artifact contains only the current report, feeds, health, ledger and current dated archive; it expires after seven days. Timing artifacts expire after 30 days. The repository retains the durable ledger and timing history. Job timeouts bound runner use; already-published daily recovery checks skip the collection jobs.

The first successful collection after the storage fix reads the previous `cti-state.json`, saves a complete gzip replacement and removes the legacy working copy. Publication stages both the new file and the deletion. A dry run compresses only its artifact copy and cannot advance the baseline. Keep the prior Git commit for recovery. Do not rerun the old failed publication job expecting it to use new code: it retains the old run's workflow/artifact. The old push-trigger recovery is retired. Merging code into `main` does not request a new collection. A deliberate manual dispatch is needed to validate a new GitHub archive publication. Additional manual previews must use a new `main` dispatch with `dry_run=true`; if publication still needs recovery, start a new `dry_run=false` dispatch.

Every publication artifact and staged Git blob must fit the 50 MiB budget. The ledger itself stops before 48 MiB compressed or 512 MiB decoded. A budget error preserves the previous state and requires a complete storage migration; never delete CVEs, transitions or source evidence to make the check pass. See the [18 October incident and storage contract](cti-reliability.md#oversized-state-incident-18-october-2026). Restoring code to an older release also requires recovering that commit's JSON baseline, or explicitly decoding the current gzip state before collection; older releases cannot read gzip.

Before publication, check:

- source statuses in `source-health.json`;
- the coverage window in `latest.json` and `latest.md`;
- that selected items include source-backed links;
- selection reasons for the top items;
- absence of fixture identifiers from live output;
- absence of placeholder domains;
- no unexpected secrets, API keys or tokens in any report file.

## First publication

After a successful dry-run inspection:

1. Rerun the workflow from `main`.
2. Set `dry_run=false`.
3. Confirm the run reaches publication only if source quorum succeeds.
4. Review the generated commit.
5. Confirm the commit changed only `README.md` and files under `reports/`.

The workflow uses the built-in `GITHUB_TOKEN`; no personal access token is required.

## Quorum behavior

Publication is guarded by source quorum:

- CISA KEV is required.
- At least one of NVD or GitHub Advisories is required.
- Optional-source failures, such as EPSS, RSS or GitHub release collection failures, may degrade the report.
- Dry runs permit diagnostic artifacts even when core quorum is degraded.
- Publication runs use `--fail-on-degraded` and block before publication when core quorum fails.

## Local verification

Use Python 3.12 or newer. Install the application and development tooling separately:

```bash
python -m pip install --upgrade pip
python -m pip install .
python -m pip install -r requirements-dev.txt
```

Run the full local verification matrix without `PYTHONPATH=src`:

```bash
ruff check .
ruff format --check .
mypy src
pytest
python -m cyberdailylog run --offline-fixtures --output-dir tmp/reports
python -m cyberdailylog validate --output-dir tmp/reports
python -m cyberdailylog run --offline-fixtures --since 2026-07-15T00:00:00 --until 2026-07-16T00:00:00Z --output-dir tmp/datetime-reports
python -m cyberdailylog validate --output-dir tmp/datetime-reports
python -m pip_audit -r requirements.txt -r requirements-dev.txt
git diff --check
```

The manually dispatched archive workflow installs only the runtime package with `python -m pip install .`; CI installs both the runtime package and pinned development tools.
