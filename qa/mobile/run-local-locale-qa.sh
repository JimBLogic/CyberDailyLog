#!/usr/bin/env bash
# Run only against the disposable loopback Worker, with pre-installed locked dependencies.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
fixture_log="$(mktemp -t cdl-local-ui-fixture.XXXXXX)"
fixture_pid=""
cleanup() {
  if [[ -n "$fixture_pid" ]]; then
    kill -TERM "$fixture_pid" 2>/dev/null || true
    wait "$fixture_pid" 2>/dev/null || true
  fi
  printf '\nLocal fixture log (%s):\n' "$fixture_log"
  cat "$fixture_log"
}
trap cleanup EXIT
if [[ "${CDL_LOCAL_QA_MATRIX:-}" == score-evidence || "${CDL_LOCAL_QA_MATRIX:-}" == touch-journey || "${CDL_LOCAL_QA_MATRIX:-}" == score-contrast ]]; then export CDL_QA_SCORE_FIXTURE=1; else unset CDL_QA_SCORE_FIXTURE; fi
checkout="${CDL_QA_CHECKOUT:-../../dashboard}"
node local-ui-fixture.mjs "$checkout" >"$fixture_log" 2>&1 &
fixture_pid=$!
ready=0
for ((attempt=0; attempt<150; attempt++)); do
  if grep -q '^READY:' "$fixture_log"; then
    ready=1
    break
  fi
  if ! kill -0 "$fixture_pid" 2>/dev/null; then break; fi
  sleep 0.2
done
if [[ "$ready" != 1 ]]; then
  echo 'Local fixture did not become ready in 30 seconds; refusing browser QA.' >&2
  exit 1
fi
printf 'Before browser: '
curl --noproxy '*' --fail --silent --show-error --max-time 10 http://127.0.0.1:4173/__fixture-check
printf '\n'
browser_status=0
case "${CDL_LOCAL_QA_MATRIX:-locale-navigation}" in
  locale-navigation) matrix_config=playwright.locale-navigation.config.mjs ;;
  adversarial-close) matrix_config=playwright.adversarial-close.config.mjs ;;
  module-recovery) matrix_config=playwright.module-recovery.config.mjs ;;
  score-evidence) matrix_config=playwright.score-evidence.config.mjs ;;
  saved-snapshot) matrix_config=playwright.saved-snapshot.config.mjs ;;
  touch-journey) matrix_config=playwright.touch-journey.config.mjs ;;
  score-contrast) matrix_config=playwright.score-contrast.config.mjs ;;
  retained-assets)
    if [[ -z "${CDL_QA_PREVIOUS_SERVER:-}" ]]; then
      echo 'Missing verified previous dist/server; refusing two-version QA.' >&2; exit 2
    fi
    matrix_config=playwright.retained-assets.config.mjs ;;
  *) echo 'Unknown isolated QA matrix; refusing browser QA.' >&2; exit 2 ;;
esac
npx --no-install playwright test --config "$matrix_config" "$@" || browser_status=$?
printf 'After browser: '
readback_status=0
curl --noproxy '*' --fail --silent --show-error --max-time 10 http://127.0.0.1:4173/__fixture-check || readback_status=$?
printf '\n'
if [[ "$readback_status" != 0 ]]; then
  echo 'Synthetic storage/outbound readback failed.' >&2
  exit "$readback_status"
fi
exit "$browser_status"
