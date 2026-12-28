"""Replay a 28-day native publication window offline with Python 3.12 and Europe/Madrid tzdata.

From the repository root, run
    python qa/verify_native.py 2026-12-28 --evidence /path/to/capture [--daily /path/to/daily]

Capture public read responses from a single edition, using the following local names.
    /api/dashboard -> dashboard.json
    /api/reliability -> reliability.json
    /api/export?format=json -> export.json
    /api/export?format=csv -> export.csv
    /api/daily?date=YYYY-MM-DD -> daily/YYYY-MM-DD.json (28 days ending on the argument)

Save {"http":404} only for an observed HTTP 404. Missing files and other failures
are errors. Raw endpoint filenames under --evidence also work. The end date must
have a verified close, a previous verified sample and a matching visible edition.
A post-close change to the visible edition requires separate captures for review.
This checker validates publication evidence, not the identity of the scheduler.
It never requests data, writes archives or invokes the collector.
"""

import argparse
import csv
import json
import re
from datetime import date, datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

MADRID = ZoneInfo("Europe/Madrid")
FLAGS = ("cisaKev", "knownExploited", "knownRansomwareUse")
SIGNALS = (*FLAGS, "cvssScore", "epssScore")
CSV_FIELDS = {
    "id": "id",
    "priority_score": "priorityScore",
    "severity": "severity",
    "cvss_score": "cvssScore",
    "epss_score": "epssScore",
    "cisa_kev": "cisaKev",
    "known_exploited": "knownExploited",
    "known_ransomware_use": "knownRansomwareUse",
    "published_at": "publishedAt",
    "source": "sourceName",
    "title": "title",
    "source_url": "sourceUrl",
}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def priority(row):
    """Use integer hundredths, then round half up to one decimal."""
    cvss, epss = row["cvssScore"], row["epssScore"]
    require(all(type(row[k]) is bool for k in FLAGS), "Invalid evidence flag")
    require(cvss is None or (type(cvss) in (int, float) and 0 <= cvss <= 10), "Invalid CVSS")
    require(epss is None or (type(epss) in (int, float) and 0 <= epss <= 1), "Invalid EPSS")
    points = 50 + 500 * row["cisaKev"] + 200 * row["knownRansomwareUse"]
    if cvss is not None:
        points += 200 if cvss >= 9 else 125 if cvss >= 7 else 50 if cvss >= 4 else 0
    if epss is not None:
        points += 200 if epss >= 0.5 else 100 if epss >= 0.1 else 35 if epss >= 0.01 else 0
    return ((min(1000, points) + 5) // 10) / 10


def publication(day, report):
    meta = report["nativeDaily"]
    require(report["dataMode"] == "sites-native" and meta["policy"] == "sites-daily-v3", f"{day} wrong model")
    require(meta["date"] == day and meta["coreComplete"] is True, f"{day} incomplete close")
    for key in ("official_cisa_backup", "official_nvd_backup"):
        statuses = [s["status"] for s in report["sourceHealth"] if s["source"] == key]
        require(statuses == ["healthy"], f"{day} incomplete {key}")
    start = datetime.combine(date.fromisoformat(day), time(5), MADRID)
    deadline = start + timedelta(hours=1)
    parse = datetime.fromisoformat
    require(parse(meta["scheduledFor"]) == start and parse(meta["deadlineAt"]) == deadline, f"{day} wrong window")
    published = parse(meta["publishedAt"])
    require(
        start <= published and published.astimezone(MADRID).date().isoformat() == day, f"{day} wrong publication time"
    )
    pid = meta["publicationId"]
    require(isinstance(pid, str) and pid.strip(), f"{day} missing publication ID")
    attempts = [a for a in meta["attempts"] if a["outcome"] == "published"]
    require(len(attempts) == 1, f"{day} expected one publication")
    attempt = attempts[0]
    require(
        attempt["publication_id"] == pid
        and start <= parse(attempt["started_at"]) <= published
        and parse(attempt["finished_at"]) == published,
        f"{day} inconsistent attempt",
    )
    return "on-time" if published <= deadline else "late"


def inventory(day, report):
    rows = report["vulnerabilities"]
    by_id = {v["id"]: v for v in rows}
    require(report["assessed"] == len(by_id) == len(rows) <= 160, f"{day} invalid sample size or duplicate ID")
    for key, row in by_id.items():
        require(re.fullmatch(r"CVE-\d{4}-\d{4,}", key), f"{day} invalid CVE")
        require(
            type(row["priorityScore"]) in (int, float) and priority(row) == row["priorityScore"],
            f"{day} {key} priority",
        )
    flagged = {i for i, v in by_id.items() if any(v[k] for k in FLAGS)}
    above = flagged | {i for i, v in by_id.items() if v["priorityScore"] >= 5}
    require(
        report["minimumPriority"] == 5
        and len(above) == report["aboveThreshold"]
        and len(flagged) == report["immediateAttentionCount"],
        f"{day} inconsistent priority counts",
    )
    return by_id


def compare(samples, result):
    previous, current = list(samples)[-2:]
    a, b = samples[previous], samples[current]
    shared = a.keys() & b.keys()
    scores = {i for i in shared if a[i]["priorityScore"] != b[i]["priorityScore"]}
    signals = {i for i in shared if any(a[i][k] != b[i][k] for k in SIGNALS)}
    expected = dict(
        basis="verified-daily-samples",
        previousDate=previous,
        currentDate=current,
        previousCount=len(a),
        currentCount=len(b),
        entered=len(b) - len(shared),
        left=len(a) - len(shared),
        retained=len(shared),
        changedPriority=len(scores),
        changedEvidence=len(signals),
    )
    require(all(result[k] == v for k, v in expected.items()), "Sample comparison mismatch")
    if "changes" in result:

        def snapshot(row):
            return {k: row[k] for k in ("priorityScore", *SIGNALS)}

        changes = [{"id": i, "before": snapshot(a[i]), "after": snapshot(b[i])} for i in b if i in (scores | signals)]
        # JSON encoding distinguishes false from 0 and true from 1.
        require(
            json.dumps(result["changes"], sort_keys=True) == json.dumps(changes, sort_keys=True), "CVE changes mismatch"
        )
    print(expected, "distinct changes", len(scores | signals), "detail checked", "changes" in result)


def verify_csv(path, rows):
    with path.open(newline="", encoding="utf-8-sig") as file:
        reader = csv.reader(file, strict=True)
        require(next(reader) == list(CSV_FIELDS), "CSV header mismatch")
        for record, row in zip(reader, rows, strict=True):
            for text, key in zip(record, CSV_FIELDS.values(), strict=True):
                value = row[key]
                if type(value) in (float, int):
                    valid = float(text) == value
                elif type(value) is bool:
                    valid = text == str(value).lower()
                else:
                    value = value or ""
                    if re.match(r"^[\s\x00-\x1f]*[=+@-]|^[\t\r\n]", value):
                        value = "'" + value
                    valid = text == value
                require(valid, f"CSV mismatch {row['id']} {key}")
    print("CSV values checked", len(rows) * len(CSV_FIELDS))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("end", type=date.fromisoformat)
    parser.add_argument("--evidence", type=Path, required=True)
    parser.add_argument("--daily", type=Path)
    parser.add_argument("--require-changes", action="store_true", help="Require per-CVE detail from the new API")
    args = parser.parse_args()
    daily = args.daily or args.evidence / "daily"

    def path(local, raw):
        return local if local.is_file() else args.evidence / raw

    calendar, samples, ids = [], {}, set()
    for offset in reversed(range(28)):
        day = (args.end - timedelta(days=offset)).isoformat()
        report = json.loads(path(daily / f"{day}.json", f"daily?date={day}").read_bytes())
        status = "not-verified"
        if report != {"http": 404}:
            status = publication(day, report)
            pid = report["nativeDaily"]["publicationId"]
            require(pid not in ids, f"{day} repeated publication ID")
            ids.add(pid)
            samples[day] = inventory(day, report)
        calendar.append({"date": day, "status": status})

    result = json.loads(path(args.evidence / "reliability.json", "reliability").read_bytes())["result"]
    counts = {s: sum(r["status"] == s for r in calendar) for s in ("on-time", "late", "untimed", "not-verified")}
    streak = 0
    for point in reversed(calendar):
        if point["status"] != "on-time":
            break
        streak += 1
    require(
        result["days"] == calendar
        and result["end"] == args.end.isoformat()
        and result["complete"] is True
        and result["counts"] == counts
        and result["closed"] == len(ids)
        and result["streak"] == streak,
        "Calendar mismatch",
    )
    print(
        "Calendar",
        counts,
        "on-time streak",
        streak,
        "HTTP 404",
        [r["date"] for r in calendar if r["status"] == "not-verified"],
    )
    require(len(samples) >= 2 and args.end.isoformat() in samples, "Need end-date close and another verified sample")
    rows = report["vulnerabilities"]
    for local, raw in (("dashboard.json", "dashboard"), ("export.json", "export?format=json")):
        data = json.loads(path(args.evidence / local, raw).read_bytes())
        require(
            report["nativeDaily"]["publicationId"] == data["nativeDaily"]["publicationId"]
            and rows == data["vulnerabilities"],
            f"{local} differs from end-date archive",
        )
        inventory(local, data)
        if args.require_changes:
            require("changes" in data["nativeSampleComparison"], "Missing per-CVE projection")
        compare(samples, data["nativeSampleComparison"])
    verify_csv(path(args.evidence / "export.csv", "export?format=csv"), rows)
    observations = [v for sample in samples.values() for v in sample.values()]
    print(
        "Verified scores",
        len(observations),
        "distinct CVEs",
        len({v["id"] for v in observations}),
        "KEV observations",
        sum(v["cisaKev"] for v in observations),
        "distinct KEV",
        len({v["id"] for v in observations if v["cisaKev"]}),
        "priority/KEV disagreements",
        sum((v["priorityScore"] >= 5) != v["cisaKev"] for v in observations),
    )
    print(
        "Latest sample",
        len(rows),
        "EPSS available",
        sum(v["epssScore"] is not None for v in rows),
        "KEV",
        sum(v["cisaKev"] for v in rows),
        "critical outside KEV",
        sum(
            not (v["cisaKev"] or v["knownExploited"] or v["knownRansomwareUse"])
            and v["cvssScore"] is not None
            and v["cvssScore"] >= 9
            for v in rows
        ),
    )


if __name__ == "__main__":
    main()
