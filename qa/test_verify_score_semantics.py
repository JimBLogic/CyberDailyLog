import copy
import math
import unittest
from verify_score_semantics import BANDS, CATEGORIES, compute_native_priority, cvss_category, review


def row(identity, cvss, version, severity, epss, kev=False):
    item = dict(
        id=f"CVE-2099-{identity:05d}",
        cvssScore=cvss,
        cvssVersion=version,
        severity=severity,
        epssScore=epss,
        cisaKev=kev,
        knownExploited=kev,
        knownRansomwareUse=False,
        cvssVector="synthetic" if cvss is not None else None,
    )
    item["sourceName"] = "CISA KEV JSON" if kev else "NVD API 2.0"
    item["sourceUrl"] = (
        "https://www.cisa.gov/known-exploited-vulnerabilities-catalog"
        if kev
        else "https://nvd.nist.gov/vuln/detail/" + item["id"]
    )
    item["publishedAt"] = "2099-01-01T00:00:00Z"
    item["priorityScore"] = compute_native_priority(item)
    return item


def fixture():
    rows = [
        row(1, 9.8, "3.1", "CRITICAL", 0.01626),
        row(2, 9.8, "2.0", "HIGH", 0),
        row(3, None, None, "UNKNOWN", None, True),
        row(4, 0, "4.0", "UNKNOWN", 0),
    ]
    rows.sort(key=lambda item: item["priorityScore"], reverse=True)
    return dict(
        dataMode="sites-native",
        assessed=len(rows),
        minimumPriority=5,
        aboveThreshold=1,
        immediateAttentionCount=1,
        vulnerabilities=rows,
        distribution=[dict(key=key, count=sum(x["severity"] == key for x in rows)) for key in CATEGORIES],
        scoreBands=[
            {
                "from": lo,
                "to": hi,
                "label": f"{lo:g}–{hi:g}",
                "count": sum(lo <= x["priorityScore"] <= hi for x in rows),
            }
            for lo, hi in BANDS
        ],
    )


class SemanticGate(unittest.TestCase):
    def test_synthetic_good(self):
        result = review(fixture())
        self.assertEqual(result["status"], "PASS")
        self.assertEqual(result["sample"], 4)
        self.assertEqual(result["cvss_known"], 3)
        self.assertEqual(result["epss_known"], 3)
        self.assertEqual(len(result["warnings"]), 1)
        self.assertEqual(result["priority_differs_from_cvss"], 3)

    def test_mismatch_and_invalid_not_silent(self):
        for field, value in [
            ("cvssScore", "9.8"),
            ("cvssScore", math.inf),
            ("cvssScore", 8.9999),
            ("cvssVersion", None),
            ("severity", "HIGH"),
            ("epssScore", 2),
            ("epssScore", True),
            ("priorityScore", 9.8),
            ("cisaKev", 1),
        ]:
            data = fixture()
            data["vulnerabilities"][1][field] = value
            with self.subTest(field=field, value=value):
                self.assertEqual(review(data)["status"], "FAIL")

    def test_aggregate_and_duplicate_mismatch(self):
        for field in ["assessed", "aboveThreshold", "immediateAttentionCount", "minimumPriority"]:
            data = fixture()
            data[field] += 1
            self.assertEqual(review(data)["status"], "FAIL")
        for field in ["distribution", "scoreBands"]:
            data = fixture()
            data[field][0]["count"] += 1
            self.assertEqual(review(data)["status"], "FAIL")
        data = fixture()
        data["vulnerabilities"][1]["id"] = data["vulnerabilities"][0]["id"]
        self.assertEqual(review(data)["status"], "FAIL")
        data = fixture()
        del data["vulnerabilities"][0]["epssScore"]
        self.assertEqual(review(data)["status"], "FAIL")

    def test_complete_scales(self):
        for version in ["2.0", "3.0", "3.1", "4.0"]:
            for n in range(101):
                score = n / 10
                category = cvss_category(score, version)
                if version == "2.0":
                    self.assertIn(category, ["LOW", "MEDIUM", "HIGH"])
                else:
                    self.assertEqual(category == "CRITICAL", score >= 9)
                    self.assertEqual(category == "NONE", score == 0)
        with self.assertRaises(ValueError):
            cvss_category(9.8, None)

    def test_false_positive_types_labels_sources_and_flags(self):
        for mutate in [
            lambda d: d["distribution"][0].update(count=True),
            lambda d: d["distribution"][0].update(count=1.0),
            lambda d: d["scoreBands"][2].update(count=True),
            lambda d: d["scoreBands"][0].update(label="bogus"),
            lambda d: d["scoreBands"].reverse(),
            lambda d: d.update(immediateAttentionCount=True),
            lambda d: d["vulnerabilities"][0].update(sourceName="bad", sourceUrl="https://invalid.invalid/"),
            lambda d: d["vulnerabilities"][1].update(knownExploited=True),
            lambda d: d["vulnerabilities"].reverse(),
            lambda d: d["vulnerabilities"][1].update(publishedAt="bad"),
        ]:
            data = fixture()
            mutate(data)
            self.assertEqual(review(data)["status"], "FAIL")

    def test_no_mutation(self):
        data = fixture()
        before = copy.deepcopy(data)
        review(data)
        self.assertEqual(before, data)


if __name__ == "__main__":
    unittest.main()
