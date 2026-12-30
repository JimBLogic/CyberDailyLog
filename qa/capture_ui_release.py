#!/usr/bin/env python3
"""Capture the four documented public v72 GET routes for release comparison.

Run once before and once after a presentation-only deployment. Captures contain
public report content; keep them local and out of Git. No collection, refresh,
credentials, cookies, or provider APIs are involved. A partial failure is not
retried implicitly and may leave previously captured files in the directory.
"""

import argparse
import hashlib
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ALIASES = ("cyberdailylog.jimblogic.chatgpt.site", "cyberdaily.jimblogic.chatgpt.site")
ENDPOINTS = ("dashboard", "health", "reliability", "longitudinal")
MAX_BYTES = 2_000_000


class PublicAliasRedirect(urllib.request.HTTPRedirectHandler):
    """Follow only HTTPS redirects between the two known dashboard aliases."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urllib.parse.urlsplit(newurl)
        origin = urllib.parse.urlsplit(req.full_url)
        if (
            target.scheme != "https"
            or target.netloc not in ALIASES
            or target.path != origin.path
            or target.query
            or target.fragment
        ):
            raise ValueError("unexpected public dashboard redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def capture(evidence, phase):
    evidence.mkdir(parents=True, exist_ok=True)
    plan = [
        (alias, endpoint, evidence / f"{alias}-{phase}-{endpoint}.json") for alias in ALIASES for endpoint in ENDPOINTS
    ]
    if any(path.exists() for _, _, path in plan):
        raise FileExistsError("capture phase already contains output; choose a fresh evidence directory")
    opener = urllib.request.build_opener(PublicAliasRedirect())
    for alias, endpoint, path in plan:
        req = urllib.request.Request(
            f"https://{alias}/api/{endpoint}", headers={"Accept": "application/json"}, method="GET"
        )
        with opener.open(req, timeout=40) as response:
            if response.status != 200:
                raise ValueError(f"{alias}/{endpoint}: expected HTTP 200")
            payload = response.read(MAX_BYTES + 1)
        if len(payload) > MAX_BYTES or not isinstance(json.loads(payload), dict):
            raise ValueError(f"{alias}/{endpoint}: unexpected response size or JSON shape")
        with path.open("xb") as output:
            output.write(payload)
        print(alias, endpoint, len(payload), hashlib.sha256(payload).hexdigest())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--phase", required=True, choices=("before", "after"))
    parser.add_argument("--evidence", required=True, type=Path, help="a local directory outside the repository")
    args = parser.parse_args()
    capture(args.evidence, args.phase)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, urllib.error.URLError) as exc:
        print("STOP:", exc, file=sys.stderr)
        sys.exit(1)
