#!/usr/bin/env python3
"""Independent, file-only semantic review of one native CDL public dashboard.
No collection, network, provider query, archive write, or data repair.
Input may be a deliberately saved public read-only response; no real records are committed.
"""

import argparse
from collections import Counter
from datetime import datetime
import hashlib
import json
import math
from pathlib import Path
import re

FLAGS = ("cisaKev", "knownExploited", "knownRansomwareUse")
CATEGORIES = ("CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN")
BANDS = ((0, 2.4), (2.5, 4.9), (5, 7.4), (7.5, 8.9), (9, 10))


def valid_number(value, maximum):
    return type(value) in (int, float) and 0 <= value <= maximum and math.isfinite(value)


def cvss_category(score, version):
    if not valid_number(score, 10) or abs(score * 10 - round(score * 10)) > 1e-8:
        raise ValueError("invalid CVSS value or precision")
    if version not in ("2", "2.0", "3.0", "3.1", "4.0"):
        raise ValueError("unrecognized CVSS version")
    if version in ("2", "2.0"):
        return "HIGH" if score >= 7 else "MEDIUM" if score >= 4 else "LOW"
    if score == 0:
        return "NONE"
    return "CRITICAL" if score >= 9 else "HIGH" if score >= 7 else "MEDIUM" if score >= 4 else "LOW"


def compute_native_priority(row):
    # Independent integer hundredths; avoid shared TS constants and float rounding.
    points = 50 + 500 * int(row["cisaKev"]) + 200 * int(row["knownRansomwareUse"])
    cvss, epss = row["cvssScore"], row["epssScore"]
    if cvss is not None:
        points += 200 if cvss >= 9 else 125 if cvss >= 7 else 50 if cvss >= 4 else 0
    if epss is not None:
        points += 200 if epss >= 0.5 else 100 if epss >= 0.1 else 35 if epss >= 0.01 else 0
    return ((min(1000, points) + 5) // 10) / 10


def review(data):
    errors, warnings = [], []

    def check(condition, message):
        if not condition:
            errors.append(message)

    check(data.get("dataMode") == "sites-native", "native model only; historical model must not be reclassified")
    rows = data.get("vulnerabilities")
    if not isinstance(rows, list) or not all(isinstance(row, dict) for row in rows):
        return {"status": "FAIL", "errors": errors + ["vulnerabilities must be an array of objects"]}
    check(type(data.get("assessed")) is int and data["assessed"] == len(rows) <= 160, "invalid sample count")
    ids = set()
    counts = Counter()
    band_counts = Counter()
    cvss_known = epss_known = priority_distinct = flagged = above = numeric_review = 0
    previous_order = None
    for row in rows:
        key = row.get("id")
        check(
            isinstance(key, str) and bool(re.fullmatch(r"CVE-\d{4}-\d{4,}", key)) and key not in ids,
            "invalid or duplicate ID",
        )
        if isinstance(key, str):
            ids.add(key)
        fields_present = all(
            field in row
            for field in ("cvssScore", "epssScore", "priorityScore", "severity", "cvssVersion", "cvssVector", *FLAGS)
        )
        check(fields_present, f"{key}: required field absent")
        cvss, epss, priority = row.get("cvssScore"), row.get("epssScore"), row.get("priorityScore")
        severity, version = row.get("severity"), row.get("cvssVersion")
        valid_flags = all(type(row.get(field)) is bool for field in FLAGS)
        check(valid_flags, f"{key}: invalid exploitation flags")
        if valid_flags:
            check(row["knownExploited"] == row["cisaKev"], f"{key}: native exploitation provenance disagrees with KEV")
            check(
                not row["knownRansomwareUse"] or row["cisaKev"],
                f"{key}: ransomware evidence without KEV in native model",
            )
        source, url = row.get("sourceName"), row.get("sourceUrl")
        check(
            (source == "NVD API 2.0" and isinstance(key, str) and url == "https://nvd.nist.gov/vuln/detail/" + key)
            or (
                source == "CISA KEV JSON"
                and url == "https://www.cisa.gov/known-exploited-vulnerabilities-catalog"
                and row.get("cisaKev") is True
            ),
            f"{key}: unverified source attribution",
        )
        if "epssPercentile" in row:
            percentile = row["epssPercentile"]
            check(percentile is None or valid_number(percentile, 1), f"{key}: invalid EPSS percentile")

        check(severity in CATEGORIES, f"{key}: invalid reported severity")
        if severity in CATEGORIES:
            counts[severity] += 1
        check(cvss is None or valid_number(cvss, 10), f"{key}: invalid CVSS")
        check(epss is None or valid_number(epss, 1), f"{key}: invalid EPSS")
        check(valid_number(priority, 10), f"{key}: invalid CDL priority")
        try:
            published = datetime.fromisoformat(row["publishedAt"])
            if published.tzinfo is None:
                raise ValueError("timezone missing")
            if valid_number(priority, 10):
                order = (priority, published.timestamp())
                check(previous_order is None or order <= previous_order, f"{key}: native priority/date order mismatch")
                previous_order = order
        except (KeyError, TypeError, ValueError, OverflowError):
            errors.append(f"{key}: invalid source observation date")

        if cvss is None:
            check(severity == "UNKNOWN", f"{key}: category without CVSS score")
        elif valid_number(cvss, 10):
            cvss_known += 1
            if valid_number(priority, 10) and priority != cvss:
                priority_distinct += 1
            try:
                expected = cvss_category(cvss, version)
            except ValueError as exc:
                errors.append(f"{key}: {exc}")
            else:
                if expected == "NONE" and severity == "UNKNOWN":
                    warnings.append(
                        f"{key}: CVSS zero; stored enum lacks NONE; display must distinguish zero from absent"
                    )
                else:
                    check(severity == expected, f"{key}: score/category inconsistency")
            if not isinstance(row.get("cvssVector"), str) or not row["cvssVector"].strip():
                warnings.append(f"{key}: source CVSS vector missing; cannot verify vector")
        if valid_number(epss, 1):
            epss_known += 1
        if (
            fields_present
            and valid_flags
            and (cvss is None or valid_number(cvss, 10))
            and (epss is None or valid_number(epss, 1))
            and valid_number(priority, 10)
        ):
            check(priority == compute_native_priority(row), f"{key}: native priority mismatch")
            attention = any(row[field] for field in FLAGS)
            flagged += int(attention)
            above += int(attention or priority >= 5)
            numeric_review += int(not attention and cvss is not None and 9 <= cvss <= 10)
            matches = [(low, high) for low, high in BANDS if low <= priority <= high]
            check(len(matches) == 1, f"{key}: priority outside exact band")
            if matches:
                band_counts[matches[0]] += 1
    try:
        distribution = data["distribution"]
        check(
            len(distribution) == len(CATEGORIES)
            and all(type(x["count"]) is int and x["count"] >= 0 for x in distribution)
            and {x["key"]: x["count"] for x in distribution} == {key: counts[key] for key in CATEGORIES},
            "severity distribution mismatch",
        )
        bands = data["scoreBands"]
        check(
            len(bands) == len(BANDS)
            and all(
                type(x["count"]) is int
                and x["count"] >= 0
                and type(x["from"]) in (int, float)
                and type(x["to"]) in (int, float)
                and x["label"] == f"{x['from']:g}–{x['to']:g}"
                for x in bands
            )
            and [(x["from"], x["to"], x["count"]) for x in bands]
            == [(low, high, band_counts[(low, high)]) for low, high in BANDS],
            "priority bands mismatch",
        )
    except (KeyError, TypeError, ValueError):
        errors.append("invalid distribution or bands")
    check(
        type(data.get("minimumPriority")) in (int, float)
        and data.get("minimumPriority") == 5
        and type(data.get("aboveThreshold")) is int
        and data.get("aboveThreshold") == above
        and type(data.get("immediateAttentionCount")) is int
        and data.get("immediateAttentionCount") == flagged,
        "review counts mismatch",
    )
    return {
        "status": "PASS" if not errors else "FAIL",
        "sample": len(rows),
        "cvss_known": cvss_known,
        "cvss_unknown": len(rows) - cvss_known,
        "epss_known": epss_known,
        "epss_unknown": len(rows) - epss_known,
        "reported_severity": dict(counts),
        "priority_differs_from_cvss": priority_distinct,
        "known_exploitation_signals": flagged,
        "above_priority_threshold_or_flagged": above,
        "numeric_cvss_9_plus_outside_known_signals": numeric_review,
        "errors": errors,
        "warnings": warnings,
        "scope": "Native displayed sample only; neither provider coverage nor vector authenticity, CVSS4 recalculation, EPSS date, or local asset exposure established.",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    args = parser.parse_args()
    raw = args.snapshot.read_bytes()
    try:
        data = json.loads(raw)
        if not isinstance(data, dict):
            raise ValueError("expected object")
        report = review(data)
    except (ValueError, TypeError, KeyError, OverflowError) as exc:
        report = {"status": "FAIL", "errors": [str(exc)]}
    report["input_sha256"] = hashlib.sha256(raw).hexdigest()
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0 if report["status"] == "PASS" else 1


if __name__ == "__main__":
    raise SystemExit(main())
