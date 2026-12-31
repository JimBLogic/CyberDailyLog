import json
from itertools import product
import math
import unittest
from decimal import Decimal as D
from verify_cvss31 import OptionalCvssMetrics, cvss31_base, review


class CvssTests(unittest.TestCase):
    def test_base_examples(self):
        vector = "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H"
        self.assertEqual(cvss31_base(vector), D("9.8"))
        scrambled = "CVSS:3.1/" + "/".join(reversed(vector.split("/")[1:]))
        self.assertEqual(cvss31_base(scrambled), D("9.8"))
        self.assertEqual(cvss31_base(vector.replace("S:U", "S:C")), D(10))
        self.assertEqual(cvss31_base(vector.replace("C:H/I:H/A:H", "C:N/I:N/A:N")), D(0))
        report = {
            "dataMode": "sites-native",
            "vulnerabilities": [{"id": "CVE-2099-90001", "cvssVersion": "3.1", "cvssScore": 9.8, "cvssVector": vector}],
        }
        self.assertEqual(review(json.dumps(report).encode())["status"], "PASS")
        report["vulnerabilities"][0]["cvssScore"] = 9.9
        self.assertEqual(review(json.dumps(report).encode())["status"], "FAIL")

    def test_optional_metrics_are_unverified_not_mismatched(self):
        vector = "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H"
        self.assertEqual(cvss31_base(vector + "/E:X"), D("9.8"))
        with self.assertRaises(OptionalCvssMetrics):
            cvss31_base(vector + "/E:P")
        with self.assertRaises(ValueError):
            cvss31_base(vector + "/E:bogus")
        report = {
            "dataMode": "sites-native",
            "vulnerabilities": [
                {"id": "CVE-2099-90001", "cvssVersion": "3.1", "cvssScore": 9.8, "cvssVector": vector + "/E:P"}
            ],
        }
        self.assertEqual(review(json.dumps(report).encode())["status"], "NOT_TESTED")

    def test_all_2592_base_profiles_against_independent_float_roundup(self):
        # Independent implementation of the FIRST integer round-up pseudocode.
        for av, ac, pr, ui, scope, c, i, a in product("NALP", "LH", "NLH", "NR", "UC", "NLH", "NLH", "NLH"):
            iss = 1 - math.prod(1 - {"N": 0.0, "L": 0.22, "H": 0.56}[v] for v in (c, i, a))
            impact = 6.42 * iss if scope == "U" else 7.52 * (iss - 0.029) - 3.25 * (iss - 0.02) ** 15
            exploit = (
                8.22
                * {"N": 0.85, "A": 0.62, "L": 0.55, "P": 0.2}[av]
                * {"L": 0.77, "H": 0.44}[ac]
                * ({"N": 0.85, "L": 0.62, "H": 0.27} if scope == "U" else {"N": 0.85, "L": 0.68, "H": 0.5})[pr]
                * {"N": 0.85, "R": 0.62}[ui]
            )
            if impact <= 0:
                expected = 0
            else:
                scaled = math.floor(min(10, (impact + exploit) * (1 if scope == "U" else 1.08)) * 100000 + 0.5)
                expected = ((scaled + 9999) // 10000) / 10
            vector = "CVSS:3.1/" + "/".join(
                f"{key}:{value}"
                for key, value in zip(
                    ("AV", "AC", "PR", "UI", "S", "C", "I", "A"), (av, ac, pr, ui, scope, c, i, a), strict=True
                )
            )
            self.assertEqual(cvss31_base(vector), D(str(expected)), vector)

    def test_fail_closed(self):
        for vector in [None, "CVSS:3.0/AV:N", "CVSS:3.1/AV:N", "CVSS:3.1/AV:N/AV:A"]:
            with self.assertRaises(ValueError):
                cvss31_base(vector)


if __name__ == "__main__":
    unittest.main()
