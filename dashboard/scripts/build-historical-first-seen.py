#!/usr/bin/env python3
"""Offline, reproducible date-only projection of the retained Python CTI state."""

import collections
import datetime
import gzip
import hashlib
import json
import pathlib
import re
import sys

source = pathlib.Path(sys.argv[1])
target = pathlib.Path(sys.argv[2])
with gzip.open(source, "rt", encoding="utf-8") as handle:
    data = json.load(handle)
groups = collections.defaultdict(list)
records = data["vulnerabilities"]
for key, value in records.items():
    match = re.fullmatch(r"CVE-(\d{4})-(\d{4,})", key)
    if not match:
        raise ValueError(f"Invalid CVE {key}")
    date = (
        datetime.datetime.fromisoformat(value["first_seen"])
        .astimezone(datetime.timezone.utc)
        .date()
        .isoformat()
    )
    basis = {"collector observation": "direct", "retained report": "report"}[
        value["first_seen_basis"]
    ]
    groups[(date, basis, match[1])].append(match[2])
projection = {
    "schema": 1,
    "source": "historical Python CTI state; UTC calendar date only",
    "source_sha256": hashlib.sha256(source.read_bytes()).hexdigest(),
    "source_updated_at": data["updated_at"],
    "count": len(records),
    "groups": [
        [date, basis, year, ",".join(sorted(ids))]
        for (date, basis, year), ids in sorted(groups.items())
    ],
}
target.write_text(
    json.dumps(projection, separators=(",", ":"), ensure_ascii=True) + "\n",
    encoding="utf-8",
)
# Decode independently and require every date and provenance to match.
decoded = {}
for date, basis, year, ids in projection["groups"]:
    for suffix in ids.split(","):
        key = f"CVE-{year}-{suffix}"
        if key in decoded:
            raise ValueError("Duplicate ID")
        decoded[key] = (date, basis)
assert len(decoded) == len(records)
for key, value in records.items():
    date = (
        datetime.datetime.fromisoformat(value["first_seen"])
        .astimezone(datetime.timezone.utc)
        .date()
        .isoformat()
    )
    assert decoded[key] == (
        date,
        "direct" if value["first_seen_basis"] == "collector observation" else "report",
    )
print(
    len(decoded), "historical dates and bases verified,", target.stat().st_size, "bytes"
)
