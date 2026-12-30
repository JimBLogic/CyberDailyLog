#!/usr/bin/env python3
"""Offline-only v72 native CyberDailyLog UI release evidence verifier.

Usage: python3 qa/verify_ui_release.py --evidence /path/to/captures --self-test

Supply local JSON files named <alias>-<phase>-<endpoint>.json, for aliases
cyberdailylog.jimblogic.chatgpt.site and cyberdaily.jimblogic.chatgpt.site;
phases before and after; endpoints dashboard, health, reliability, longitudinal.
Each capture must use the native v72 contract (dashboard schemaVersion 1,
health sites-daily-v3, 28-day reliability, longitudinal schema 1). The sole
value excluded from comparison is the top-level checkedAt field of health and
reliability, after timestamp validation. Preserve all nested fields, types and
array order. JSON formatting differences do not affect semantic hashes.

Standard-library only; no network, ingestion, mutation or raw snapshot export.
Exit 0: evidence identical, or baseline-only accepted (not deployment proof).
Exit 1: invalid schema or different same-generation evidence.
Exit 2: concurrent generation; investigate, do not force ingestion.
"""

import argparse
import copy
import hashlib
import json
import math
import re
import sys
from collections import Counter
from datetime import date, datetime, timedelta
from itertools import islice
from pathlib import Path

ALIASES = ("cyberdailylog.jimblogic.chatgpt.site", "cyberdaily.jimblogic.chatgpt.site")
ENDPOINTS = ("dashboard", "health", "reliability", "longitudinal")
MAX_BYTES = 2_000_000
STATES = ("on-time", "late", "untimed", "not-verified")


class Invalid(ValueError):
    pass


class Concurrent(ValueError):
    pass


def need(ok, message):
    if not ok:
        raise Invalid(message)


def pairs(items):
    result = {}
    for key, value in items:
        need(key not in result, "duplicate key: " + key)
        result[key] = value
    return result


def nonfinite(value):
    raise Invalid("nonfinite JSON value: " + value)


def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")


def timestamp(value):
    need(
        type(value) is str and datetime.fromisoformat(value.replace("Z", "+00:00")).utcoffset() is not None,
        "invalid timestamp",
    )


def normalize(endpoint, value):
    need(type(value) is dict, endpoint + ": expected JSON object")
    value = copy.deepcopy(value)
    if endpoint in ("health", "reliability"):
        timestamp(value["checkedAt"])
        del value["checkedAt"]
    return value


def day(value):
    parsed = date.fromisoformat(value)
    need(parsed.isoformat() == value, "noncanonical date")
    return parsed


def count(value):
    return type(value) is int and value >= 0


def bounded(value, top, nullable=False):
    return (nullable and value is None) or (type(value) in (int, float) and math.isfinite(value) and 0 <= value <= top)


def generation(bundle):
    d = bundle["dashboard"]
    return d["generatedAt"], d["nativeRuntime"]["runId"]


def validate(bundle):
    d, h, r, longitudinal = (bundle[e] for e in ENDPOINTS)
    need(
        d["project"] == "CyberDailyLog"
        and type(d["schemaVersion"]) is int
        and d["schemaVersion"] == 1
        and d["dataMode"] == "sites-native",
        "dashboard identity/schema/native mode",
    )
    for key in ("generatedAt", "lastFetchAt", "nextRefreshAt"):
        timestamp(d[key])
    need(type(d["nativeRuntime"]["runId"]) is str and bool(d["nativeRuntime"]["runId"]), "missing generation runId")
    timestamp(d["nativeRuntime"]["lastAttemptAt"])
    rows = d["vulnerabilities"]
    need(
        type(rows) is list and count(d["assessed"]) and len(rows) == d["assessed"] <= 160 and d["minimumPriority"] == 5,
        "invalid selection",
    )
    ids = set()
    severity = Counter()
    flagged = priority = 0
    for v in rows:
        ident = v["id"]
        need(
            type(ident) is str and re.fullmatch(r"CVE-\d{4}-\d{4,}", ident) and ident not in ids, "invalid/repeated CVE"
        )
        ids.add(ident)
        need(
            bounded(v["priorityScore"], 10) and bounded(v["cvssScore"], 10, True) and bounded(v["epssScore"], 1, True),
            "invalid score: " + ident,
        )
        flags = [v[k] for k in ("cisaKev", "knownExploited", "knownRansomwareUse")]
        need(all(type(f) is bool for f in flags), "invalid exploitation flag")
        need(v["severity"] in {"CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"}, "invalid severity")
        severity[v["severity"]] += 1
        flagged += any(flags)
        priority += any(flags) or v["priorityScore"] >= d["minimumPriority"]
    need((d["aboveThreshold"], d["immediateAttentionCount"]) == (priority, flagged), "CVE aggregate counts disagree")
    dist = d["distribution"]
    need(
        len(dist) == 5
        and {p["key"] for p in dist} == {"CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"}
        and all(count(p["count"]) and p["count"] == severity[p["key"]] for p in dist),
        "severity distribution disagrees",
    )
    bands = d["scoreBands"]
    need(
        [(p["from"], p["to"]) for p in bands] == [(0, 2.4), (2.5, 4.9), (5, 7.4), (7.5, 8.9), (9, 10)]
        and all(
            count(p["count"]) and p["count"] == sum(p["from"] <= v["priorityScore"] <= p["to"] for v in rows)
            for p in bands
        ),
        "score bands disagree",
    )
    dates = [day(p["date"]) for p in d["history"]]
    need(dates == sorted(set(dates)), "history duplicate/order invalid")
    c = d.get("nativeSampleComparison")
    if c is not None:
        keys = ("entered", "left", "retained", "changedPriority", "changedEvidence", "previousCount", "currentCount")
        need(
            c["basis"] == "verified-daily-samples"
            and day(c["previousDate"]) < day(c["currentDate"])
            and all(count(c[k]) for k in keys)
            and c["entered"] + c["retained"] == c["currentCount"] <= 160
            and c["left"] + c["retained"] == c["previousCount"] <= 160
            and max(c["changedPriority"], c["changedEvidence"]) <= c["retained"],
            "comparison scope/counts disagree",
        )
    need(
        h["service"] == "cyberdailylog"
        and h["policy"] == "sites-daily-v3"
        and h["status"] in ("CURRENT", "WAITING", "DEGRADED"),
        "health contract",
    )
    timestamp(h["generatedAt"])
    if (h["generatedAt"], h["lastAttempt"]["runId"]) != generation(bundle):
        raise Concurrent("dashboard/health different generation")
    need(canonical(h["lastAttempt"]) == canonical(d["nativeRuntime"]), "same-generation runtime differs in health")
    stored = d.get("nativeDaily")
    if stored is not None and h["daily"]["date"] == stored["date"]:
        need(
            all(h["daily"][k] == stored[k] for k in ("coreComplete", "publicationId", "publishedAt")),
            "archive projection differs",
        )
        need(canonical(h["attempts"]) == canonical(stored["attempts"]), "attempt details differ")
    result = r["result"]
    end = day(result["end"])
    days = result["days"]
    actual = Counter(x["status"] for x in days)
    need(
        type(result["complete"]) is bool
        and len(days) == 28
        and [day(x["date"]) for x in days] == [end - timedelta(days=27 - i) for i in range(28)],
        "reliability calendar invalid",
    )
    need(
        set(actual) <= set(STATES)
        and set(result["counts"]) == set(STATES)
        and all(count(result["counts"][s]) and result["counts"][s] == actual[s] for s in STATES),
        "reliability counts disagree",
    )
    streak = 0
    for x in reversed(days):
        if x["status"] != "on-time":
            break
        streak += 1
    need(
        result["streak"] == streak and result["closed"] == 28 - actual["not-verified"],
        "reliability streak/closed disagree",
    )
    need(
        type(longitudinal["schema"]) is int
        and longitudinal["schema"] == 1
        and type(longitudinal["complete"]) is bool
        and day(longitudinal["firstDate"]) <= day(longitudinal["lastDate"]),
        "longitudinal schema/date invalid",
    )
    counters = (
        "observedCount",
        "sampleCloses",
        "receivedCloses",
        "changes",
        "sampleExits",
        "sampleReturns",
        "missingInReplay",
        "invalidSidecars",
        "legacyCount",
    )
    need(
        all(count(longitudinal[k]) for k in counters)
        and longitudinal["receivedCloses"] <= longitudinal["sampleCloses"],
        "longitudinal counts disagree",
    )


def load_bundle(root, phase, alias):
    objects = {}
    raw_sha = {}
    for endpoint in ENDPOINTS:
        with (root / f"{alias}-{phase}-{endpoint}.json").open("rb") as source:
            raw = source.read(MAX_BYTES + 1)
        need(len(raw) <= MAX_BYTES, endpoint + ": capture exceeds size bound")
        objects[endpoint] = normalize(endpoint, json.loads(raw, object_pairs_hook=pairs, parse_constant=nonfinite))
        canonical(objects[endpoint])
        raw_sha[endpoint] = hashlib.sha256(raw).hexdigest()
    validate(objects)
    return objects, raw_sha


def diff(a, b, path=""):
    if type(a) is not type(b):
        yield path or "/"
    elif type(a) is dict:
        for key in sorted(a.keys() | b.keys()):
            p = path + "/" + key.replace("~", "~0").replace("/", "~1")
            if key not in a or key not in b:
                yield p
            else:
                yield from diff(a[key], b[key], p)
    elif type(a) is list:
        if len(a) != len(b):
            yield path + " [length]"
        for i, (x, y) in enumerate(zip(a, b)):
            yield from diff(x, y, path + "/" + str(i))
    elif canonical(a) != canonical(b):
        yield path or "/"


def compare(left, right, label, verbose=True):
    a, raw_a = left
    b, raw_b = right
    if generation(a) != generation(b):
        raise Concurrent(label + ": generation changed; investigate without forcing ingestion")
    for endpoint in ENDPOINTS:
        x, y = canonical(a[endpoint]), canonical(b[endpoint])
        if x != y:
            raise Invalid(
                f"{label}/{endpoint}: same-generation difference at {[path[:160] for path in islice(diff(a[endpoint], b[endpoint]), 8)]}"
            )
        if verbose:
            print(
                f"PASS {label}/{endpoint}: semantic SHA256 {hashlib.sha256(x).hexdigest()}; raw bytes {'identical' if raw_a[endpoint] == raw_b[endpoint] else 'differ (permitted clock/serialization only)'}"
            )


def self_test(bundle):
    original, raw = bundle
    checked = copy.deepcopy(original["health"])
    checked["checkedAt"] = "2026-12-30T14:00:00Z"
    need(canonical(normalize("health", checked)) == canonical(original["health"]), "clock whitelist regression")

    def change_dashboard(bundle):
        dashboard = bundle["dashboard"]
        if dashboard["vulnerabilities"]:
            dashboard["vulnerabilities"][0]["priorityScore"] = 999
        else:
            dashboard["assessed"] += 1

    def change_nested_clock(bundle):
        health = bundle["health"]
        daily = health.get("daily")
        if isinstance(daily, dict):
            target = daily
        else:
            target = health["lastAttempt"]
        target["checkedAt"] = "nested field must not be excluded"

    def change_calendar(bundle):
        day_record = bundle["reliability"]["result"]["days"][0]
        day_record["status"] = "on-time" if day_record["status"] == "untimed" else "untimed"

    for change in (
        change_dashboard,
        change_nested_clock,
        lambda x: x["longitudinal"].update(changes=x["longitudinal"]["changes"] + 1),
        change_calendar,
    ):
        altered = copy.deepcopy(original)
        change(altered)
        try:
            compare(bundle, (altered, raw), "self-test", False)
        except Invalid:
            pass
        else:
            raise Invalid("self-test accepted same-generation change")
    altered = copy.deepcopy(original)
    altered["dashboard"]["nativeRuntime"]["runId"] += "-new"
    try:
        compare(bundle, (altered, raw), "self-test", False)
    except Concurrent:
        pass
    else:
        raise Invalid("self-test accepted generation change")
    print(
        "PASS self-test: only approved clock ignored; four same-generation mutations rejected, changed generation requires investigation"
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--evidence", type=Path, required=True, help="directory of local before/after JSON captures")
    parser.add_argument("--baseline-only", action="store_true")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    before = [load_bundle(args.evidence, "before", a) for a in ALIASES]
    compare(*before, "before aliases")
    if args.self_test:
        self_test(before[0])
    if not args.baseline_only:
        after = [load_bundle(args.evidence, "after", a) for a in ALIASES]
        compare(*after, "after aliases")
        for i, alias in enumerate(ALIASES):
            compare(before[i], after[i], "before/after " + alias)
    d, h, r, longitudinal = (before[0][0][e] for e in ENDPOINTS)
    print(
        f"Generation: {d['generatedAt']} / {d['nativeRuntime']['runId']}; health {h['status']}; {d['assessed']} CVE; {len(d['history'])} history; {r['result']['closed']}/28 closed; {longitudinal['observedCount']} longitudinal; {longitudinal['invalidSidecars']} invalid sidecars."
    )
    print("BASELINE PASS (not deployment verification)" if args.baseline_only else "BEFORE/AFTER + ALIAS PASS")


if __name__ == "__main__":
    try:
        main()
    except Concurrent as exc:
        print("INVESTIGATE:", exc, file=sys.stderr)
        sys.exit(2)
    except (OSError, ValueError, TypeError, KeyError, RecursionError) as exc:
        print("FAIL:", str(exc)[:500], file=sys.stderr)
        sys.exit(1)
