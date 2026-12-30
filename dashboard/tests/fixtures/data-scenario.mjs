process.env.CDL_LEGACY_COMPAT = "1";
import assert from 'node:assert/strict';

const scenario = process.argv[2];
const now = Date.now();
let clock = now;
const cacheRecovery = ['partial-cache-recovery', 'degraded-cache-recovery', 'incomplete-cache-recovery'].includes(scenario);
if (cacheRecovery) Date.now = () => clock;
const iso = (offset = 0) => new Date(now + offset).toISOString();
const old = scenario === 'stale' ? -3 * 86_400_000 : 0;
const health = ['cisa_kev', 'nvd', 'github_advisories'].map(source => ({
  source, required: true, status: 'healthy', finished_at: iso(old), items_accepted: 2,
}));
const report = {
  generated_at: iso(old), coverage_start: iso(old - 86_400_000), coverage_end: iso(old),
  degraded: false, source_health: health,
  items: [{canonical_id: 'CVE-2026-12345', cve_ids: ['CVE-2026-12345'],
    title: '=HYPERLINK("danger")', summary: 'A test advisory', category: 'vulnerability',
    priority_score: 7.5, severity: 'HIGH', cvss_score: 8.1, cisa_kev: true,
    source_name: 'NVD', source_url: 'javascript:alert(1)', published_at: iso(old),
    references: ['data:text/html,bad', 'https://nvd.nist.gov/vuln/detail/CVE-2026-12345', 'https://user:pass@example.com/'],
  }, {canonical_id:'CVE-2026-23456', title:'Second', category:'vulnerability', priority_score:1.5, severity:'LOW'}],
};
if (scenario.startsWith('community-')) {
  health.push({source:'hacker_news', required:false, status:scenario === 'community-unavailable' ? 'failed' : 'healthy', finished_at:iso(), items_received:40, items_accepted:scenario === 'community-populated' ? 1 : 0});
  if (scenario === 'community-populated') report.items.push({canonical_id:'hn:123', category:'community_pulse', title:'Security discussion fixture', source_name:'Hacker News', source_url:'https://example.com/security', discussion_url:'https://news.ycombinator.com/item?id=123', published_at:iso(), community_score:100, community_comments:30});
}
if (scenario === 'future') report.generated_at = iso(86_400_000);
if (scenario === 'partial-core') { report.degraded = false; health[1].status = 'failed'; }
if (scenario === 'partial-cache-recovery') health[1].status = 'failed';
if (scenario === 'degraded-cache-recovery') report.degraded = true;
let coreComplete = scenario !== 'incomplete-cache-recovery';
if (scenario === 'missing-core') report.source_health = [health[0]];
if (scenario === 'duplicate-core') report.source_health = [health[0], health[0], health[2]];
if (scenario === 'missing-health') delete report.source_health;
if (scenario === 'cti') {
  report.cti_summary = {new_vulnerabilities:0, state_changes:1};
  report.source_health.push({source:'epss', required:false, status:'failed', finished_at:iso()});
  Object.assign(report.items[0], {
    discovery_type:'state_transition', transition_type:['ransomware_linked','untrusted_transition'],
    first_seen:iso(-86_400_000), last_seen:iso(), state_changed_at:iso(),
    priority_before:9.6, priority_after:10, priority_level_before:'HIGH', priority_level:'EMERGENCY',
    current_state:{known_ransomware_use:true,cisa_kev:true,exploitation_status:'confirmed_exploitation'},
    state_transitions:[{changed_at:iso(),transition_type:['ransomware_linked'],priority_before:9.6,priority_after:10,
      sources:[{name:'Unsafe',url:'javascript:alert(1)'},{name:'CISA',url:'https://www.cisa.gov/'}]}],
  });
}
let reportFetches = 0;
const reportUrls = [];
globalThis.fetch = async (input) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.pathname.endsWith('/latest.json')) {
    reportFetches++;
    reportUrls.push(url);
    if (scenario === 'offline') throw new Error('offline');
    if (url.hostname === 'raw.githubusercontent.com') {
      if (scenario === 'oversized-primary') return new Response('{}', {headers:{'Content-Length':'8388609'}});
      if (scenario === 'invalid-json') return new Response('<html>not JSON</html>');
      if (scenario === 'invalid-schema') return Response.json({items: 'invalid'});
    }
    return Response.json(report);
  }
  if (url.pathname.endsWith('/portfolio-feed.json')) return Response.json({
    generated_at: scenario === 'mixed' ? iso(-86_400_000) : report.generated_at,
    minimum_priority: 5, above_threshold: 999, immediate_attention_count: 888,
    human_context: {title: 'Wrong generation', source_url:'javascript:alert(1)'},
  });
  if (url.pathname.endsWith('/dashboard-feed.json')) return Response.json({history: scenario === 'full-complete-window' ? [{date:iso(-86400000).slice(0,10),assessed:10,above_threshold:3,degraded:false}] : []});
  if (url.pathname.endsWith('/publication-timing.json')) return Response.json(scenario === 'invalid-timing' ? {
    schema_version:2, status:'made_up', publication_lag_seconds:-3, actual_publication_time:'invalid',
    run_url:'javascript:alert(1)', slo:{attainment_percentage:999,measured_publications:999},
  } : {schema_version:2,status:'on_time',scheduled_for:iso(-120_000),actual_publication_time:iso(-60_000),
    publication_lag_seconds:60,report_generated:report.generated_at,root_cause_stage:'within_threshold',
    run_url:'https://github.com/JimBLogic/CyberDailyLog/actions/runs/123',
    // Deliberately contradictory legacy evidence must never replace complete closes.
    slo:{attainment_percentage:70,measured_publications:30,full_window_observed:true,evaluated_at:iso()},
    core_complete: scenario !== 'partial-core' && coreComplete,
    ...(scenario === 'missing-complete-slo' ? {} : {complete_close_slo:{
      attainment_percentage:50, measured_days:6, window_days:30,
      full_window_observed:false, evaluated_at:iso(),
      ...(scenario === 'zero-complete-days' ? {measured_days:0,attainment_percentage:100} : {}),
      ...(scenario === 'invalid-complete-days' ? {measured_days:6.5,full_window_observed:true} : {}),
      ...(scenario === 'full-complete-window' ? {measured_days:30,full_window_observed:true} : {}),
    }}),
    ...(scenario === 'recovery-contract' ? {recovery_telemetry:{schema_version:1, recovery_seconds:999999, attempts:[
      {run_id:'101',run_attempt:'1',trigger:'schedule',started_at:iso(-240000),finished_at:iso(-180000),outcome:'failed',publication_id:null,recovered_from:null},
      {run_id:'102',run_attempt:'1',trigger:'external_push',started_at:iso(-150000),finished_at:iso(-60000),outcome:'published',publication_id:'a'.repeat(40),recovered_from:{run_id:'101',run_attempt:'1'}},
    ]}} : {}),
    ...(scenario === 'skipped-recovery' ? {
      status:'delayed',publication_lag_seconds:3999,root_cause_stage:'dispatch',trigger_origin:'external_push',
      dispatch_requested_at:iso(-4_100_000),workflow_created:iso(-4_097_000),workflow_actual_start:iso(-4_097_000),
      dispatch_creation_lag_seconds:3,workflow_queue_seconds:0,fetch_duration_seconds:76.384,
      last_attempt:{status:'skipped',trigger_origin:'schedule',workflow_created:iso(),trigger_creation_lag_seconds:14790,
        run_url:'https://github.com/JimBLogic/CyberDailyLog/actions/runs/456'},
    } : {}),
  });
  return new Response('Unavailable', {status:503});
};
const {default:worker} = await import('../../dist/server/index.js');
const env = {ASSETS:{fetch:async()=>new Response('Not found',{status:404})}};
const ctx = {waitUntil(){},passThroughOnException(){}};
const api = () => worker.fetch(new Request('http://localhost/api/intelligence'), env, ctx);
const responses = await Promise.all([api(), api()]);
assert.ok(responses.every(r => r.status === 200));
assert.equal(responses[0].headers.get('cache-control'), 'no-store');
assert.equal(responses[0].headers.get('set-cookie'), null);
const data = await responses[0].json();
assert.equal(new Set(data.deliveryChain.map(x=>x.id)).size, data.deliveryChain.length);
if (['future','offline'].includes(scenario)) {
  assert.equal(data.dataMode,'repository-snapshot');
  assert.equal(data.pipelineStatus,'degraded');
  assert.equal(data.coverageConfidence,'low');
} else {
  assert.equal(data.vulnerabilities.length,2);
  assert.equal(data.aboveThreshold,1);
  assert.equal(data.immediateAttentionCount,1);
  assert.equal(data.vulnerabilities[0].sourceUrl,'https://github.com/JimBLogic/CyberDailyLog/blob/main/reports/latest.md');
  assert.deepEqual(data.vulnerabilities[0].references,['https://nvd.nist.gov/vuln/detail/CVE-2026-12345']);
  if (['invalid-json','invalid-schema','oversized-primary'].includes(scenario)) {
    assert.equal(data.deliveryOrigin,'jsdelivr-cdn');
    assert.equal(data.deliveryChain[0].status,'failed');
    assert.equal(reportFetches,2);
    if (scenario === 'oversized-primary') assert.equal(data.deliveryChain[0].reason, 'Source response exceeds byte limit');
  } else assert.equal(reportFetches,1, 'concurrent requests must share collection');
  if (['stale','missing-health'].includes(scenario)) {
    assert.equal(data.pipelineStatus,'degraded');
    assert.equal(data.coverageState,'insufficient');
  }
  if (['missing-core','duplicate-core'].includes(scenario)) {
    assert.equal(data.pipelineStatus,'degraded');
    assert.equal(data.coverageState,'limited');
  }
  if (scenario === 'recovery-contract') {
    const telemetry = data.publicationReliability.recovery;
    assert.equal(telemetry.attempts.length,2);
    assert.equal(telemetry.retry_count,1);
    assert.equal(telemetry.recovery_seconds,120, 'derive duration from observed milestones, not an unverified counter');
    assert.equal(telemetry.attempts[1].recovered_from.run_id,'101');
    for (const key of ['run_id','trigger','started_at','finished_at','outcome','recovered_from','publication_id']) assert.ok(key in telemetry.attempts[1]);
  }
  if (scenario === 'mixed') assert.equal(data.humanContext,null);
  if (scenario === 'cti') {
    assert.equal(data.ctiSummary.stateChanges,1);
    assert.equal(data.ctiSummary.ransomware,1);
    assert.equal(data.ctiSummary.newVulnerabilities,0);
    assert.equal(data.coverageConfidence,'medium');
    assert.deepEqual(data.vulnerabilities[0].cti.changes,['ransomware_linked']);
    assert.equal(data.vulnerabilities[0].cti.priorityBefore,9.6);
    assert.equal(data.vulnerabilities[0].cti.levelAfter,'EMERGENCY');
    assert.equal(data.vulnerabilities[0].cti.history[0].sources.length,1);
  }
  if (scenario === 'invalid-timing') {
    assert.equal(data.publicationReliability.status,'unknown');
    assert.equal(data.publicationReliability.lagSeconds,null);
    assert.equal(data.publicationReliability.actual,null);
    assert.equal(data.publicationReliability.sloPercentage,null);
    assert.equal(data.publicationReliability.runUrl,'');
  }
  if (scenario === 'skipped-recovery') {
    const p = data.publicationReliability;
    assert.equal(p.status,'delayed');
    assert.equal(p.lagSeconds,3999);
    assert.equal(p.origin,'external_push');
    assert.equal(p.rootCause,'dispatch');
    assert.equal(p.dispatchSeconds,3);
    assert.equal(p.queueSeconds,0);
    assert.equal(p.lastAttempt.status,'skipped');
    assert.equal(p.lastAttempt.creationLagSeconds,14790);
    assert.notEqual(p.runUrl,p.lastAttempt.runUrl);
  }
  if (['complete-slo','missing-complete-slo','zero-complete-days','invalid-complete-days','full-complete-window','partial-core'].includes(scenario)) {
    const p = data.publicationReliability;
    const unknown = ['missing-complete-slo','invalid-complete-days'].includes(scenario);
    assert.equal(p.sloPercentage, unknown || scenario === 'zero-complete-days' ? null : 50);
    assert.equal(p.measuredDays, unknown ? null : scenario === 'zero-complete-days' ? 0 : scenario === 'full-complete-window' ? 30 : 6);
    assert.equal(p.fullWindow, scenario === 'full-complete-window');
    assert.equal(p.coreComplete, scenario !== 'partial-core');
    if (scenario === 'partial-core') {
      assert.equal(data.pipelineStatus, 'degraded');
      assert.equal(data.history.at(-1).degraded, true, 'current history status must agree with core source coverage even if the raw flag is false');
    }
    const page = await worker.fetch(new Request('http://localhost/?lang=es',{headers:{accept:'text/html'}}),env,ctx);
    assert.equal(page.status,200);
    const html = await page.text();
    assert.match(html,/SLO de cierres completos/);
    assert.doesNotMatch(html,/70\.0%/);
    if (!unknown && scenario !== 'zero-complete-days') assert.match(html,/50\.0%/);
    if (scenario === 'full-complete-window') {
      assert.match(html, /Consultar los datos de la gráfica/);
      assert.match(html, /<caption>Valores del histórico diario<\/caption>/);
      assert.match(html, /<th scope="col">Fecha<\/th>/);
      assert.match(html, /<th scope="row">\d{4}-\d{2}-\d{2}<\/th>/);
    }
    if (scenario === 'partial-core') {
      assert.match(html,/cobertura core parcial/);
      // The November incident dialog expires, but the live coverage warning must remain.
      if (now >= Date.parse("2026-11-22T00:00:00+01:00")) {
        assert.doesNotMatch(html, /class="service-notice-dialog"/);
      }
      assert.equal(data.sourceHealth.find(source => source.source === 'nvd' || source.id === 'nvd' || source.name === 'NVD')?.status, 'failed');
    }
  }
  if (scenario.startsWith('community-')) {
    const page = await worker.fetch(new Request('http://localhost/?lang=es', {headers:{accept:'text/html'}}),env,ctx);
    assert.equal(page.status,200);
    const html = await page.text();
    assert.doesNotMatch(html, /source-artwork-fallback/);
    if (scenario === 'community-populated') {
      assert.equal(data.communitySignals.length,1);
      assert.match(html, /Security discussion fixture/);
      assert.match(html, /news.ycombinator.com\/item\?id=123/);
      assert.doesNotMatch(html, /class="community-empty"/);
    } else {
      assert.equal(data.communitySignals.length,0);
      assert.match(html, /class="community-empty"/);
      assert.match(html, /Explorar Hacker News/);
      if (scenario === 'community-empty') assert.match(html, /40 entradas revisadas/);
      else {
        assert.match(html, /Consulta Fuentes para comprobar su estado/);
        assert.doesNotMatch(html, /La fuente respondió correctamente/);
      }
    }
  }
  const csv = await worker.fetch(new Request('http://localhost/api/export?format=csv'),env,ctx);
  const text = await csv.text();
  assert.ok(text.includes('"\'=HYPERLINK(""danger"")"'), 'CSV formulas must be neutralized');
  assert.ok(text.includes('\r\n'));
}
if (cacheRecovery) {
  assert.equal(data.coverageState, scenario === 'partial-cache-recovery' ? 'limited' : 'sufficient');
  assert.ok(data.pipelineStatus !== 'operational' || data.publicationReliability.coreComplete === false, 'the initial report must have a visible coverage limitation');
  assert.equal(data.refreshIntervalMinutes, 1);
  assert.equal(Date.parse(data.nextRefreshAt) - Date.parse(data.lastFetchAt), 60000);
  clock = now + 59000;
  await api();
  assert.equal(reportFetches, 1, 'partial cache still prevents repeated upstream requests');
  clock = now + 61000;
  const retainedResponse = await worker.fetch(new Request('http://localhost/api/dashboard'),env,ctx);
  assert.equal(retainedResponse.status,200);
  assert.equal((await retainedResponse.json()).generatedAt,data.generatedAt,'expired cache preserves the last observed report');
  assert.equal(reportFetches,1,'expired presentation read must not start legacy collection');
  health[1].status = 'healthy';
  report.degraded = false;
  coreComplete = true;
  report.generated_at = iso(61000);
  report.coverage_end = iso(61000);
  const recovered = await Promise.all([api(), api()]);
  const complete = await recovered[0].json();
  assert.equal(reportFetches, 2, 'concurrent readers share the recovery refresh');
  assert.equal(complete.coverageState, 'sufficient');
  assert.equal(complete.pipelineStatus, 'operational');
  assert.equal(complete.refreshIntervalMinutes, 15);
  assert.notEqual(reportUrls[0].searchParams.get('_cdl'), reportUrls[1].searchParams.get('_cdl'));
  const html = await (await worker.fetch(new Request('http://localhost/?lang=es',{headers:{accept:'text/html'}}),env,ctx)).text();
  assert.doesNotMatch(html, /Informe disponible con cobertura limitada/);
  clock += 14 * 60000;
  await api();
  assert.equal(reportFetches, 2, 'complete reports retain the fifteen-minute cache');
}
console.log(`PASS ${scenario}`);
