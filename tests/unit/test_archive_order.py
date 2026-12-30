import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from cyberdailylog.models import IntelligenceItem, Report, SourceHealth
from cyberdailylog.renderers.json import write_json
from cyberdailylog.renderers.markdown import write_markdown


def make_report(day: int, canonical_id: str) -> Report:
    end = datetime(2026, 7, day, 8, tzinfo=timezone.utc)
    item = IntelligenceItem(
        canonical_id=canonical_id,
        title=f"{canonical_id}: archive test",
        source_name="test",
        source_type="fixture",
        source_url=f"https://example.test/{canonical_id}",
        published_at=end,
        modified_at=end,
        cve_ids=[canonical_id],
        cvss_score=9.0,
        priority_score=9.0,
        priority_reasons=["CVSS 9.0"],
        selection_score=20,
        selection_reasons=["critical CVSS"],
    )
    health = SourceHealth(
        source="nvd",
        status="healthy",
        started_at=end,
        finished_at=end,
        duration_ms=1,
        items_accepted=1,
        required=True,
    )
    return Report(
        generated_at=end,
        coverage_start=end - timedelta(hours=24),
        coverage_end=end,
        items=[item],
        source_health=[health],
    )


def test_previous_bundle_is_archived_before_new_latest(tmp_path: Path):
    report_18 = make_report(18, "CVE-2026-00018")
    write_markdown(report_18, tmp_path)
    write_json(report_18, tmp_path)
    previous_markdown = (tmp_path / "latest.md").read_text(encoding="utf-8")
    previous_json = (tmp_path / "latest.json").read_text(encoding="utf-8")

    report_19 = make_report(19, "CVE-2026-00019")
    write_markdown(report_19, tmp_path)
    write_json(report_19, tmp_path)

    archive = tmp_path / "archive" / "2026" / "07"
    assert (archive / "2026-07-18.md").read_text(encoding="utf-8") == previous_markdown
    assert (archive / "2026-07-18.json").read_text(encoding="utf-8") == previous_json
    assert (archive / "2026-07-18-source-health.json").exists()
    assert "CVE-2026-00019" in (tmp_path / "latest.json").read_text(encoding="utf-8")


def test_conflicting_previous_json_archive_fails_safely(tmp_path: Path):
    report_18 = make_report(18, "CVE-2026-00018")
    write_markdown(report_18, tmp_path)
    write_json(report_18, tmp_path)

    archive_json = tmp_path / "archive" / "2026" / "07" / "2026-07-18.json"
    archive_json.write_text(json.dumps({"conflict": True}), encoding="utf-8")
    original_latest = (tmp_path / "latest.json").read_text(encoding="utf-8")

    with pytest.raises(ValueError, match="historical JSON archive conflict"):
        write_json(make_report(19, "CVE-2026-00019"), tmp_path)

    assert (tmp_path / "latest.json").read_text(encoding="utf-8") == original_latest


def test_published_links_match_the_dated_artifacts_and_keep_markdown_byte_parity(tmp_path: Path):
    first = make_report(18, "CVE-2026-00018")
    second = make_report(19, "CVE-2026-00019")
    write_markdown(first, tmp_path)
    write_json(first, tmp_path)
    folder = tmp_path / "archive" / "2026" / "07"
    first_md = (folder / "2026-07-18.md").read_bytes()
    assert first_md == (tmp_path / "latest.md").read_bytes()

    base = "https://github.com/JimBLogic/CyberDailyLog/blob/main/reports"
    rendered = first_md.decode("utf-8")
    assert f"[Dated JSON]({base}/archive/2026/07/2026-07-18.json)" in rendered
    assert f"[Dated source health]({base}/archive/2026/07/2026-07-18-source-health.json)" in rendered
    assert f"[Current compact feed (not dated)]({base}/portfolio-feed.json)" in rendered
    assert "[Archive](https://github.com/JimBLogic/CyberDailyLog/tree/main/reports/archive)" in rendered
    assert (folder / "2026-07-18.json").is_file()
    assert (folder / "2026-07-18-source-health.json").is_file()
    assert "](latest.json)" not in rendered
    assert "](source-health.json)" not in rendered

    write_markdown(second, tmp_path)
    write_json(second, tmp_path)
    assert (folder / "2026-07-18.md").read_bytes() == first_md
    assert (folder / "2026-07-19.md").read_bytes() == (tmp_path / "latest.md").read_bytes()
    assert f"{base}/archive/2026/07/2026-07-19.json" in (tmp_path / "latest.md").read_text()


def test_legacy_archive_remains_unchanged_when_next_edition_is_written(tmp_path: Path):
    legacy = (
        "# CyberDailyLog — Daily Blue Team Brief · 2026-07-18\n\n"
        "[Full JSON](latest.json) · [Compact feed](portfolio-feed.json) · "
        "[Source health](source-health.json) · [Archive](archive/)\n"
    )
    folder = tmp_path / "archive" / "2026" / "07"
    folder.mkdir(parents=True)
    (folder / "2026-07-18.md").write_text(legacy, encoding="utf-8")
    (tmp_path / "latest.md").write_text(legacy, encoding="utf-8")
    write_markdown(make_report(19, "CVE-2026-00019"), tmp_path)
    assert (folder / "2026-07-18.md").read_text(encoding="utf-8") == legacy


def test_conflicting_markdown_archive_still_fails_without_modifying_latest(tmp_path: Path):
    first = make_report(18, "CVE-2026-00018")
    write_markdown(first, tmp_path)
    archive = tmp_path / "archive" / "2026" / "07" / "2026-07-18.md"
    original_latest = (tmp_path / "latest.md").read_bytes()
    archive.write_text("Conflicting historical content", encoding="utf-8")
    with pytest.raises(ValueError, match="historical Markdown archive conflict"):
        write_markdown(make_report(19, "CVE-2026-00019"), tmp_path)
    assert (tmp_path / "latest.md").read_bytes() == original_latest
    assert archive.read_text(encoding="utf-8") == "Conflicting historical content"
