"""Synthetic, offline regression tests for the UI-only release gates."""

import copy
import json
from email.message import Message
from urllib.request import Request

import pytest
from capture_ui_release import ALIASES, MAX_BYTES, PublicAliasRedirect, capture
from verify_ui_release import Concurrent, Invalid, canonical, compare, load_bundle, normalize, pairs


@pytest.mark.parametrize(
    "url",
    (
        "http://cyberdaily.jimblogic.chatgpt.site/api/dashboard",
        "https://example.invalid/api/dashboard",
        "https://user@cyberdaily.jimblogic.chatgpt.site/api/dashboard",
        "https://cyberdaily.jimblogic.chatgpt.site:443/api/dashboard",
        "https://cyberdaily.jimblogic.chatgpt.site/api/health",
        "https://cyberdaily.jimblogic.chatgpt.site/api/dashboard?refresh=1",
        "https://cyberdaily.jimblogic.chatgpt.site/api/dashboard#other",
    ),
)
def test_capture_rejects_redirect_outside_exact_read_scope(url):
    handler = PublicAliasRedirect()
    req = Request(f"https://{ALIASES[0]}/api/dashboard")
    with pytest.raises(ValueError, match="unexpected public dashboard redirect"):
        handler.redirect_request(req, None, 301, "Moved", Message(), url)


def test_capture_accepts_known_alias_only():
    req = Request(f"https://{ALIASES[0]}/api/dashboard")
    url = f"https://{ALIASES[1]}/api/dashboard"
    redirected = PublicAliasRedirect().redirect_request(req, None, 301, "Moved", Message(), url)
    assert redirected.full_url == url
    assert redirected.get_method() == "GET"


def test_capture_refuses_existing_file_before_network(tmp_path, monkeypatch):
    sentinel = tmp_path / f"{ALIASES[0]}-before-dashboard.json"
    sentinel.write_bytes(b"preserve")

    def no_network(*_args, **_kwargs):
        pytest.fail("must not create a network client after a capture collision")

    monkeypatch.setattr("capture_ui_release.urllib.request.build_opener", no_network)
    with pytest.raises(FileExistsError):
        capture(tmp_path, "before")
    assert sentinel.read_bytes() == b"preserve"


def test_verifier_rejects_oversized_local_capture(tmp_path):
    path = tmp_path / f"{ALIASES[0]}-before-dashboard.json"
    path.write_bytes(b" " * (MAX_BYTES + 1))
    with pytest.raises(Invalid, match="size bound"):
        load_bundle(tmp_path, "before", ALIASES[0])


def test_clock_exclusion_is_exact_and_preserves_input():
    base = {"checkedAt": "2026-12-30T14:00:00Z", "nested": {"checkedAt": "preserve"}}
    assert normalize("health", base) == {"nested": {"checkedAt": "preserve"}}
    assert normalize("reliability", base) == {"nested": {"checkedAt": "preserve"}}
    assert normalize("dashboard", base) == base
    assert "checkedAt" in base
    with pytest.raises(Invalid, match="invalid timestamp"):
        normalize("health", {"checkedAt": "2026-12-30T14:00:00"})


def test_duplicate_keys_and_number_types_remain_distinct():
    with pytest.raises(Invalid, match="duplicate key"):
        json.loads('{"a":1,"a":2}', object_pairs_hook=pairs)
    assert canonical({"a": 1}) != canonical({"a": 1.0})
    assert canonical({"b": 2, "a": 1}) == canonical({"a": 1, "b": 2})


def tiny_bundle():
    # This synthetic object exercises only comparison, not native schema validation.
    return {
        "dashboard": {"generatedAt": "2026-12-30T05:00:00Z", "nativeRuntime": {"runId": "synthetic"}},
        "health": {"nested": {"checkedAt": "retain"}},
        "reliability": {"days": [1, 2]},
        "longitudinal": {"observedCount": 3},
    }


def test_comparison_rejects_nested_difference_and_changed_generation():
    baseline = tiny_bundle()
    compare((baseline, {}), (copy.deepcopy(baseline), {}), "test", verbose=False)
    other = copy.deepcopy(baseline)
    other["health"]["nested"]["checkedAt"] = "different"
    with pytest.raises(Invalid, match="same-generation difference"):
        compare((baseline, {}), (other, {}), "test", verbose=False)
    other["dashboard"]["nativeRuntime"]["runId"] = "new"
    with pytest.raises(Concurrent, match="generation changed"):
        compare((baseline, {}), (other, {}), "test", verbose=False)
