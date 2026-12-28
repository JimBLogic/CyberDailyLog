# CyberDailyLog release checks

- Keep the Sites Worker autonomous. GitHub CI uses offline fixtures. Preserve Python archives, daily objects, schedules and the generated README block.
- For read-only validation use health, dashboard, reliability, dated daily reads and exports. The intelligence endpoint can collect and persist data. Never use it as a smoke test.
- Verify matching source blobs against the current Sites checkout, including any intervening edits. Run npm test, typecheck, lint, validate:artifact and verify:mirror in dashboard. Check ES/EN, both themes, 360/390/768/1440, direct hashes and keyboard access.
- Report v3 close timing in Europe/Madrid and retain UTC timestamps. Distinguish scheduler records from HTTP telemetry. Never backfill gaps or equate sample exits with remediation.
- Check the release guide in docs/DASHBOARD.md and the offline replay instructions in qa/verify_native.py. Keep raw captures, tokens and local tooling out of Git.
