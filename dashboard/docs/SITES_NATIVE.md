# Sites daily policy v3 · current contract (2026-12-28)

Production defaults to direct collection inside the Sites Worker. GitHub,
jsDelivr, Actions and GitHub credentials are not used on this path. The retained
legacy transport is exercised only when CDL_LEGACY_COMPAT=1 is explicitly set
for compatibility tests; production must not set it.

## Daily contract and evidence

Target: 05:00 Europe/Madrid; deadline/recovery checkpoint: 06:00. The existing
publication/recovery automation is reused with an HTTP-only prompt. Its live
enabled status and evidence of a scheduled invocation belong to the task
history, not to a report timestamp. Worker telemetry labels every provider run
as trigger=http; anonymous requests cannot certify an automatic trigger.

The current Site is public; the existing scheduled task uses the supported
collection endpoint. If access settings change, obtain the platform-supported
authorization for that origin and stop on 401/403. Keep credentials out of
source, logs and reports. The task history, not an HTTP timestamp, is the
authority for whether the automatic trigger ran.

The visible banner distinguishes old data, missing daily close, failed refresh
and unavailable storage from a current observation. It displays the collection
timestamp in Europe/Madrid; it does not turn a new fetch time into a new
publication or erase a late close.

The cache expires at 05:00 Madrid, including CET/CEST transitions. A collection
started before 05:00 cannot close the new day merely by finishing after 05:00.
A close requires both CISA KEV and paginated NVD to be complete, an archive
write, and exact readback. This native scope is different from the original
Python/GHSA complete-close policy; the old SLO is not imported or reset.

One immutable successful archive per date is retained at a server-generated R2
key. Later observations do not become duplicate publications. If a process
stops after writing the archive but before writing the latest state, the next
collector reconciles the archived publication ID. Publication timestamps are
never moved forward to hide a late close. The seven attempt fields are run_id,
trigger, started_at, finished_at, outcome, recovered_from, publication_id.
Recovery duration is derived only from observed failure/partial and close times.

GET /api/health reads persisted evidence without collecting, including expected
and confirmed publications for today, deadline attainment, lag, observed
attempts and recovery duration. These are today-only metrics, not a fabricated
30-day SLO. GET /api/daily?date=YYYY-MM-DD returns the verified archive. GET
/api/intelligence remains the existing controlled collection endpoint used by
the scheduled integration; /api/dashboard, /api/export, page rendering,
and /api/daily are read-only and never contact upstream providers.
There is no report-upload endpoint, arbitrary outbound URL, forced refresh or
user-selected storage key.

The 28-day reliability panel uses the canonical archive index, never mutable
state or the generation timestamp as publication evidence. Version 2 of that
index adds each archive's original policy, target, deadline, published time and
publication ID. Public reads reuse the existing v1 count-only index and check
the current date; older timing metadata is reconciled once during the next
normal scheduled collection (no extra provider requests, no historical archive
rewrites). Untimed records remain unknown, not late. An unfinished day within
the deadline does not reset yesterday's verified streak. A valid archive can
reconcile a stale latest-state pointer in the public view without rewriting it
or relabelling the older visible report as current. The archive comparison
requires one additional previous-archive read per immutable pair, coalesced
for 15 minutes; this is a bounded sample change summary, not full CTI.

## Sources and limits

- NVD: the same 48-hour publication window across up to four pages, with 25
  seconds per request and 80 seconds for the window. Requests start at least
  6.1 seconds apart. One extra request can retry a transient failure or reduce
  an oversized page while keeping its offset. A provider Retry-After can defer
  the next collection. Inconsistent, truncated or unavailable results remain
  incomplete.
- CISA KEV: full catalog fetched/validated; the selection includes matching NVD
  records and the 24 latest additional KEV records.
- Selection: up to 160 CVEs; EPSS enrichment covers up to 160 candidates. Missing
  scores remain unknown, not zero. The dashboard separates input-record totals,
  candidate selection and EPSS availability. Ranking uses the official collector heuristic.
- SANS ISC: bounded RSS, recent dated entries, source-only URLs, plain text.
- Hacker News through Algolia: up to 40 recent security stories, minimum points
  and comments, relevance/date filters, explicit community caveat. Interest is
  not exploitation evidence.

GHSA, other historical RSS/release collectors and the original Python CTI state
model remain outside this scope. SANS/community failures are reported. They do
not erase a complete CISA/NVD daily close or trigger a one-minute repeat of all
healthy core sources. A partial core uses a one-minute cooldown; complete core
observations use 15 minutes, clipped at 05:00 when appropriate.

## Durable reliability

The existing Sites BUCKET binding is preserved; no database schema migration
or new credentials are introduced. Fixed R2 keys retain the latest state,
30 observed daily summaries, bounded attempt lists and successful daily archives.
A 120-second conditional lease uses If-None-Match on first acquisition and
If-Match when replacing an expired lease. A late collector checks ownership
before committing. A busy reader retains prior data; unavailable storage fails
closed rather than generating uncontrolled provider traffic. Storage failures
use a short memory cooldown and do not certify persistence.

Failed collection retains old vulnerability timestamps and marks the new
attempt failed. No fixture snapshot is presented as a fresh native collection.
No visitor preferences, inventories, authentication material or private data
are sent to providers or stored in report archives.

## Validation

Build, TypeScript, legacy contracts, actual compiled workerd/R2 tests, pagination,
context parsers, midnight/05:00/DST, concurrent requests, stale lease recovery,
partial recovery, immutable publication, corrupt archive rejection and exact
write readback are tested. Production HTTP collection, health and archive
readback must be checked separately. Saving a daily schedule does not prove its
future punctuality.

An explicit read-only verification through `GET /api/reliability` returns the
compact 28-day timing summary. It uses the same bounded archive index if a v2
index is available; if not, the count-only v1 index is reconciled on demand and
coalesced for 15 minutes within the runtime. No provider collection, archive
rewrite or state write occurs. Ordinary page reads do not initiate that
backfill, but can reuse the warmed verification. The UI offers this check
only while timing is incomplete and does not promise persistence of the
manual view across cold runtimes.

## Archive comparison and review queues · 2026-12-28

The optional `comparison.changes` projection compares CVE IDs present in
both verified daily samples. Use the actual pair of Madrid dates returned.
A CVE leaving the sample does not establish a fix or withdrawal. A missing
EPSS probability is unknown. A score change and an evidence change can
describe the same record. Never sum those counters. The dashboard only
offers the latest details from this comparison for a matched edition.
The projection uses existing reads. No stored object or schedule changes.

Known exploitation is attributed to the CISA KEV match. The separate
critical review queue selects CVSS >= 9 outside KEV when the catalog is
available. Neither establishes local exposure. In the native model a
non-KEV record can score at most 4.5 and KEV starts at 5.5. A threshold
of 5 therefore duplicates KEV membership on complete inputs. Keep the
Python model and lifecycle archive separate. Cross-check raw dashboard,
exports and 28 dated reads with qa/verify_native.py in the GitHub mirror.

## Longitudinal CTI extension

The [native longitudinal evidence contract](NATIVE_LONGITUDINAL.md) adds an
explicit read-only lookup and future publication-bound observation sidecars.
It does not change the v3 close, scoring heuristic, provider schedule or
historical archive semantics. Full source observation persistence is only
established after a normal verified publication.
