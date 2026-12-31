#!/usr/bin/env python3
"""Independent CVSS 3.1 base-vector check (FIRST specification section 7.1).
Read a saved native public sample; do not contact providers or alter data.
"""

import argparse
from decimal import Decimal as D, ROUND_CEILING, ROUND_HALF_UP
import hashlib
import json
from pathlib import Path

# We implement the base equations only, not optional temporal/environmental scoring.
# https://www.first.org/cvss/v3.1/specification-document
BASE = ("AV", "AC", "PR", "UI", "S", "C", "I", "A")
OPTIONAL = {
    "E": "XUPFH",
    "RL": "XOTWU",
    "RC": "XURC",
    "CR": "XLMH",
    "IR": "XLMH",
    "AR": "XLMH",
    "MAV": "XNALP",
    "MAC": "XLH",
    "MPR": "XNLH",
    "MUI": "XNR",
    "MS": "XUC",
    "MC": "XNLH",
    "MI": "XNLH",
    "MA": "XNLH",
}


class OptionalCvssMetrics(NotImplementedError):
    """The base score is valid to calculate, but full optional scoring is not tested."""


def cvss31_base(vector):
    if not isinstance(vector, str) or not vector.startswith("CVSS:3.1/"):
        raise ValueError("version or vector missing")
    fields = {}
    for pair in vector.split("/")[1:]:
        key, value = pair.split(":")
        if key in fields:
            raise ValueError("duplicate vector metric")
        fields[key] = value
    if not set(BASE).issubset(fields):
        raise ValueError("missing required base metric")
    optional = set(fields) - set(BASE)
    if any(key not in OPTIONAL or fields[key] not in OPTIONAL[key] for key in optional):
        raise ValueError("invalid optional CVSS metric")
    if any(fields[key] != "X" for key in optional):
        raise OptionalCvssMetrics("optional temporal/environmental metrics not calculated by this base-only verifier")
    try:
        av = D({"N": ".85", "A": ".62", "L": ".55", "P": ".2"}[fields["AV"]])
        ac = D({"L": ".77", "H": ".44"}[fields["AC"]])
        if fields["S"] not in ("U", "C"):
            raise ValueError("invalid scope")
        changed = fields["S"] == "C"
        pr = D(({"N": ".85", "L": ".68", "H": ".5"} if changed else {"N": ".85", "L": ".62", "H": ".27"})[fields["PR"]])
        ui = D({"N": ".85", "R": ".62"}[fields["UI"]])
        c, i, a = [D({"N": "0", "L": ".22", "H": ".56"}[fields[key]]) for key in ("C", "I", "A")]
    except KeyError as exc:
        raise ValueError("invalid base metric") from exc
    iss = 1 - (1 - c) * (1 - i) * (1 - a)
    impact = D("7.52") * (iss - D(".029")) - D("3.25") * (iss - D(".02")) ** 15 if changed else D("6.42") * iss
    if impact <= 0:
        return D(0)
    exploitability = D("8.22") * av * ac * pr * ui
    combined = min(D(10), (impact + exploitability) * (D("1.08") if changed else D(1)))
    # Exact Decimal arithmetic; round upward at one decimal as specified.
    return combined.quantize(D(".00001"), rounding=ROUND_HALF_UP).quantize(D(".1"), rounding=ROUND_CEILING)


def review(raw):
    data = json.loads(raw)
    if data.get("dataMode") != "sites-native" or not isinstance(data.get("vulnerabilities"), list):
        raise ValueError("native sample required")
    checked, matches, failures, not_tested = 0, 0, [], []
    for row in data["vulnerabilities"]:
        if row.get("cvssVersion") != "3.1":
            continue
        checked += 1
        try:
            actual = cvss31_base(row.get("cvssVector"))
            if type(row.get("cvssScore")) not in (int, float) or actual != D(str(row["cvssScore"])):
                raise ValueError("source score differs from base vector")
            matches += 1
        except OptionalCvssMetrics as exc:
            not_tested.append({"id": row.get("id"), "reason": str(exc)})
        except (ValueError, KeyError) as exc:
            failures.append({"id": row.get("id"), "reason": str(exc)})
    return {
        "status": "FAIL" if failures else "NOT_TESTED" if checked == 0 or not_tested else "PASS",
        "input_sha256": hashlib.sha256(raw).hexdigest(),
        "checked": checked,
        "matches": matches,
        "failures": failures,
        "not_tested": not_tested,
        "scope": "Numerical base-only CVSS 3.1, not scoring-vector correctness, source authenticity, optional metrics, or local risk.",
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    report = review(parser.parse_args().snapshot.read_bytes())
    print(json.dumps(report, indent=2))
    raise SystemExit(0 if report["status"] == "PASS" else 2 if report["status"] == "NOT_TESTED" else 1)
