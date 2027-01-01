import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import { createElement, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

// The production UI components are exercised with fixed fictional data and the
// actual freshness / archive-verification helpers. No worker, browser, network,
// clock tick, R2 bucket, or ingestion is involved in this unit test.
const requireModule = createRequire(import.meta.url);
const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const dashboardSource = read("../app/components/dashboard.tsx");
const ast = ts.createSourceFile("dashboard.tsx", dashboardSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function functionSource(name) {
  const declaration = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(declaration, "missing production function " + name);
  return declaration.getText(ast);
}
function load(source, { dependencies = {}, globals = {} } = {}) {
  const context = {
    exports: {}, Date, Intl,
    require(name) {
      if (Object.hasOwn(dependencies, name)) return dependencies[name];
      if (name === "react/jsx-runtime" || name === "react") return requireModule(name);
      throw new Error("Unapproved dependency: " + name);
    },
    fetch() { throw new Error("Presentation test must never access the network"); },
    ...globals,
  };
  const output = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  vm.runInNewContext(output, context, { timeout: 1000 });
  return context.exports;
}
const daily = load(read("../lib/sites-daily.ts"));
const freshness = load(read("../lib/sites-freshness.ts"), { dependencies: { "./sites-daily": daily } });
const triage = load(read("../app/components/native-triage.tsx"));
const { NativeFirstBrief, nativeHealthLabel } = load(
  functionSource("NativeFirstBrief") + "\n" + functionSource("nativeHealthLabel") + "\nexport { NativeFirstBrief, nativeHealthLabel };",
  { globals: { TriageQueues: triage.TriageQueues, sitesCollectedAt: freshness.sitesCollectedAt, coreSourcesComplete: daily.coreSourcesComplete } },
);

const now = Date.parse("2026-03-29T04:30:00Z");
const scheduledFor = "2026-03-29T03:00:00.000Z";
const deadlineAt = "2026-03-29T04:00:00.000Z";
const generatedAt = "2026-03-29T03:10:00.000Z";
const publishedAt = "2026-03-29T03:16:00.000Z";
const publicationId = "synthetic-publication";
const policy = "sites-daily-v3";
const date = "2026-03-29";

const row = (n, fields) => ({
  id: "CVE-2099-9000" + n, title: "Synthetic presentation fixture",
  cisaKev: false, knownExploited: false, knownRansomwareUse: false,
  cvssScore: null, epssScore: null, priorityScore: 0,
  ...fields,
});
const source = (source, status = "healthy") => ({ source, status, finishedAt: generatedAt });
function fixture() {
  const closure = { policy, scheduledFor, deadlineAt, publishedAt, publicationId };
  return {
    project: "CyberDailyLog", schemaVersion: 1, dataMode: "sites-native",
    pipelineStatus: "operational", coverageState: "sufficient", generatedAt,
    nativeRuntime: { storage: "persistent", lastAttemptOutcome: "collected", historyReadComplete: true, runId: "synthetic-run" },
    nativeDaily: {
      ...closure, date, status: "complete", coreComplete: true,
      attempts: [{ run_id: "synthetic-run", trigger: "http", started_at: generatedAt, finished_at: publishedAt,
        outcome: "published", recovered_from: null, publication_id: publicationId }],
      recoverySeconds: null,
    },
    history: [{ date, assessed: 4, aboveThreshold: 2, immediateAttention: 2, critical: 2, high: 1, degraded: false, closure }],
    sourceHealth: [source("official_cisa_backup"), source("official_nvd_backup"), source("official_epss_backup")],
    vulnerabilities: [
      row(1, { cisaKev: true, knownExploited: true, priorityScore: 8, cvssScore: 8.8, epssScore: 0.1 }),
      row(2, { priorityScore: 5, cvssScore: 9, epssScore: null }),
      row(3, { knownRansomwareUse: true, priorityScore: 7, cvssScore: 9.5, epssScore: 0 }),
      row(4, { epssScore: 0 }),
    ],
    nativeSampleComparison: {
      basis: "verified-daily-samples", previousDate: "2026-03-27", currentDate: date,
      previousCount: 4, currentCount: 4, entered: 1, left: 1, retained: 3, changedPriority: 1, changedEvidence: 2,
    },
  };
}
function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
function props(data, language, callbacks = {}) {
  return {
    data: deepFreeze(data), language, freshness: freshness.sitesFreshness(data, now),
    closeConfirmed: freshness.verifiedNativeClose(data, now), health: nativeHealthLabel(data, language),
    onReview: callbacks.onReview ?? (() => {}), onView: callbacks.onView ?? (() => {}),
    hrefForView: view => `/?lang=${language}#${view}`,
    advancedOpen: callbacks.advancedOpen ?? false,
    onAdvanced: callbacks.onAdvanced ?? (() => {}),
  };
}
function render(data, language) {
  const before = JSON.stringify(data);
  const html = renderToStaticMarkup(createElement(NativeFirstBrief, props(data, language)));
  assert.equal(JSON.stringify(data), before, "presentation must not mutate evidence");
  return html;
}
function descendants(node, predicate) {
  if (Array.isArray(node)) return node.flatMap(item => descendants(item, predicate));
  if (!isValidElement(node)) return [];
  return [...(predicate(node) ? [node] : []), ...descendants(node.props.children, predicate)];
}
function queueButtons(data, language) {
  const element = NativeFirstBrief(props(data, language));
  const queues = descendants(element, node => node.type === triage.TriageQueues);
  assert.equal(queues.length, 1, "one simple-first queue projection");
  const rendered = triage.TriageQueues(queues[0].props);
  return descendants(rendered, node => node.type === "button");
}

test("fixed Madrid daylight-saving fixture distinguishes collection, archival close and source health in ES/EN", () => {
  const window = daily.madridDailyWindow(now);
  assert.equal(window.date, date);
  assert.equal(window.scheduledFor, scheduledFor);
  assert.equal(window.deadlineAt, deadlineAt);
  assert.equal(window.due, true);
  const copy = {
    es: ["Revisión diaria de vulnerabilidades", "Recopilación vigente", "Cierre archivado", "Operativo · alcance nativo"],
    en: ["Daily vulnerability review", "Current collection", "Archived close", "Operational · native scope"],
  };
  for (const language of ["es", "en"]) {
    const html = render(fixture(), language);
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
    assert.match(html, /<h1 id="daily-triage-title">/);
    assert.match(html, /data-brief-status="current"/);
    assert.match(html, /data-brief-close="verified"/);
    assert.match(html, /data-brief-timing="on-time"/);
    assert.ok(html.includes(language === "es" ? "Verificado · en plazo" : "Verified · within edition deadline"));
    assert.ok(html.includes(language === "es" ? "El informe selecciona hasta 160 registros CVE (identificadores públicos de vulnerabilidades conocidas), no escanea tus dispositivos." : "The report selects up to 160 CVE records (public identifiers for known vulnerabilities); it does not scan your devices."));
    assert.ok(html.includes(language === "es" ? "sin dato, no cero" : "unavailable, not zero"));
    assert.ok(html.includes(language === "es" ? "Estado del último intento de recopilación; no en tiempo real." : "Latest collection attempt status; not real-time."));
    assert.ok(html.includes(language === "es" ? "¿Qué significan KEV, CVSS y EPSS?" : "What do KEV, CVSS and EPSS mean?"));
    assert.equal((html.match(/\(Madrid\)/g) ?? []).length, 3);
    assert.match(html, /data-compact-status="current"/);
    assert.ok(html.indexOf("data-compact-status") < html.indexOf("triage-queues"));
    assert.ok(html.indexOf("triage-queues") < html.indexOf("native-first-status"));
    for (const label of copy[language]) assert.ok(html.includes(label), label);
  }
});

test("no mutable observation or malformed archive match fabricates a verified close", () => {
  const variants = [
    data => ({ ...data, history: [] }),
    data => ({ ...data, history: [data.history[0], data.history[0]] }),
    data => ({ ...data, history: [{ ...data.history[0], closure: { ...data.history[0].closure, publicationId: "other-id" } }] }),
    data => ({ ...data, nativeDaily: { ...data.nativeDaily, coreComplete: false } }),
  ];
  for (const alter of variants) for (const language of ["es", "en"]) {
    const data = alter(fixture());
    assert.equal(freshness.verifiedNativeClose(data), false);
    const html = render(data, language);
    assert.match(html, /data-brief-status="pending"/);
    assert.match(html, /data-brief-close="unverified"/);
    assert.match(html, /data-brief-timing="unknown"/);
    assert.doesNotMatch(html, /Verificado · en plazo|Verificado · fuera de plazo|Verified · within edition deadline|Verified · after edition deadline/);
    assert.ok(html.includes(language === "es" ? "La recopilación no acredita el cierre." : "Collection does not prove a close."));
  }
});

test("stale or failed collection is distinct from an independently archived close; optional health is not all-clear", () => {
  const variants = [
    [data => ({ ...data, generatedAt: "2026-03-27T03:10:00.000Z" }), "stale", ["Datos anteriores", "Older data"]],
    [data => ({ ...data, nativeRuntime: { ...data.nativeRuntime, lastAttemptOutcome: "failed" } }), "failed", ["Actualización sin confirmar", "Update unconfirmed"]],
  ];
  for (const [alter, status, labels] of variants) for (const [i, language] of ["es", "en"].entries()) {
    const html = render(alter(fixture()), language);
    assert.ok(html.includes('data-brief-status="' + status + '"'));
    assert.match(html, /data-brief-close="verified"/);
    assert.ok(html.includes(labels[i]), labels[i]);
  }
  for (const language of ["es", "en"]) {
    const html = render({ ...fixture(), pipelineStatus: "degraded", sourceHealth: [source("official_cisa_backup"), source("official_nvd_backup"), source("official_epss_backup", "failed")] }, language);
    assert.ok(html.includes(language === "es" ? "Núcleo completo · fuentes opcionales degradadas" : "Core complete · optional sources degraded"));
    assert.doesNotMatch(html, /Operativo · alcance nativo|Operational · native scope/);
  }
});

test("unavailable sample is not a measured zero, but a genuinely empty sample is represented explicitly", () => {
  for (const language of ["es", "en"]) {
    const data = fixture();
    const unavailable = render({
      ...data, generatedAt: "", vulnerabilities: [], sourceHealth: [], nativeDaily: undefined,
      history: [], nativeSampleComparison: undefined, nativeRuntime: { storage: "unavailable", lastAttemptOutcome: "not-attempted" },
    }, language);
    assert.match(unavailable, /data-brief-status="unavailable"/);
    assert.match(unavailable, /data-brief-close="unverified"/);
    assert.match(unavailable, /data-brief-comparison="unavailable"/);
    assert.ok(unavailable.includes(language === "es" ? "Muestra no disponible" : "Sample unavailable"));
    assert.doesNotMatch(unavailable, /La última muestra no contiene CVE|No CVEs in the latest sample|class="native-first-counts"/);
    const emptyData = fixture();
    const empty = render({ ...emptyData, vulnerabilities: [], nativeSampleComparison: undefined, history: [{ ...emptyData.history[0], assessed: 0, aboveThreshold: 0, immediateAttention: 0, critical: 0, high: 0 }] }, language);
    assert.ok(empty.includes(language === "es" ? "La última muestra no contiene CVE." : "No CVEs in the latest sample."));
  }
});

test("verified and missing comparisons preserve dates, genuine zeros, scope and incomplete-history caveats", () => {
  for (const language of ["es", "en"]) {
    const data = fixture();
    const html = render(data, language);
    assert.match(html, /data-brief-comparison="verified"/);
    assert.match(html, /<time dateTime="2026-03-27">2026-03-27<\/time>/i);
    assert.match(html, /<time dateTime="2026-03-29">2026-03-29<\/time>/i);
    assert.match(html, language === "es" ? /<dt>Entran<\/dt><dd>1<\/dd>/ : /<dt>Entered<\/dt><dd>1<\/dd>/);
    assert.match(html, language === "es" ? /<dt>Salen<\/dt><dd>1<\/dd>/ : /<dt>Left<\/dt><dd>1<\/dd>/);
    assert.match(html, language === "es" ? /<dt>Evidencia modificada<\/dt><dd>2<\/dd>/ : /<dt>Evidence changed<\/dt><dd>2<\/dd>/);
    assert.ok(html.includes(language === "es" ? "Salir de la selección no implica resolución." : "Leaving the selection does not mean a CVE is fixed."));
    const zero = render({ ...fixture(), nativeSampleComparison: { ...data.nativeSampleComparison, entered: 0, left: 0, changedPriority: 0, changedEvidence: 0 } }, language);
    assert.equal((zero.match(/<dd>0<\/dd>/g) ?? []).length, 3);
    const missing = render({ ...fixture(), nativeSampleComparison: undefined, nativeRuntime: { ...data.nativeRuntime, historyReadComplete: false } }, language);
    assert.match(missing, /data-brief-comparison="unavailable"/);
    assert.doesNotMatch(missing, /class="native-first-counts"/);
    assert.ok(missing.includes(language === "es" ? "No hay una comparación verificada disponible; los cambios son desconocidos." : "No verified comparison available; changes are unknown."));
    assert.doesNotMatch(missing, /Sin dos cierres verificables|No two verifiable closes/);
    assert.ok(missing.includes(language === "es" ? "Verificación del histórico incompleta" : "History verification incomplete"));
    const wrongBasis = render({ ...fixture(), nativeSampleComparison: { ...data.nativeSampleComparison, basis: "unverified" } }, language);
    assert.match(wrongBasis, /data-brief-comparison="unavailable"/);
  }
});

test("review queues keep exploitation separate from critical severity and preserve known zero EPSS", () => {
  for (const language of ["es", "en"]) {
    const data = fixture();
    const healthy = render(data, language);
    assert.ok(healthy.includes(language === "es" ? "3 con EPSS" : "3 with EPSS"));
    assert.deepEqual(queueButtons(fixture(), language).map(button => button.props.children[0].props.children), [2, 1, 4]);
    const noKev = { ...fixture(), sourceHealth: [source("official_nvd_backup")] };
    const unverified = render(noKev, language);
    assert.ok(unverified.includes(language === "es" ? "KEV sin verificar · ver muestra" : "KEV unverified · view sample"));
    assert.ok(unverified.includes(language === "es" ? "Señales de explotación en la muestra" : "Exploitation signals in sample"));
    assert.ok(unverified.includes(language === "es" ? "Núcleo incompleto" : "Incomplete core"));
    const buttons = queueButtons(noKev, language);
    assert.equal(buttons[0].props.disabled, false, "known exploitation still remains visible and actionable");
    assert.equal(buttons[0].props.children[0].props.children, 2);
    assert.equal(buttons[1].props.disabled, true, "unknown KEV coverage cannot certify critical outside KEV");
    assert.equal(buttons[1].props.children[0].props.children, "—");
    const noKnown = { ...fixture(), sourceHealth: [], vulnerabilities: [row(4, { cvssScore: 10 })] };
    const emptyButtons = queueButtons(noKnown, language);
    assert.equal(emptyButtons[0].props.disabled, true);
    assert.equal(emptyButtons[0].props.children[0].props.children, "—", "unknown is not zero exploitation");
    const undetermined = render(noKnown, language);
    assert.ok(undetermined.includes(language === "es" ? "No se puede determinar la cola" : "Queue cannot be determined"));
  }
});

test("simple-first review buttons and navigable links preserve the exact callbacks", () => {
  for (const language of ["es", "en"]) {
    const reviews = [], views = [];
    let advanced = 0;
    const el = NativeFirstBrief(props(fixture(), language, { onReview: q => reviews.push(q), onView: (event, v) => { assert.equal(event.type, "click"); views.push(v); }, onAdvanced: () => { advanced++; } }));
    const queues = descendants(el, node => node.type === triage.TriageQueues);
    assert.equal(queues.length, 1);
    for (const button of descendants(triage.TriageQueues(queues[0].props), node => node.type === "button")) {
      assert.notEqual(button.props.disabled, true);
      button.props.onClick();
    }
    assert.deepEqual(reviews, ["attention", "critical", "all"]);
    const buttons = descendants(el, node => node.type === "button");
    const advancedButtons = buttons.filter(button => button.props["aria-controls"] === "native-advanced");
    assert.equal(advancedButtons.length, 1, "advanced CTA must target the only advanced disclosure");
    assert.equal(advancedButtons[0].props.type, "button");
    advancedButtons[0].props.onClick();
    assert.equal(advanced, 1);
    assert.deepEqual(views, [], "opening advanced cannot navigate to another view");
    assert.equal(advancedButtons[0].props["aria-expanded"], false);
    const links = descendants(el, node => node.type === "a");
    assert.deepEqual(links.map(link => link.props.href), ["sources", "methodology", "engineering"].map(view => `/?lang=${language}#${view}`));
    for (const link of links) link.props.onClick({ type: "click" });
    assert.deepEqual(views, ["sources", "methodology", "engineering"]);
    assert.equal(advanced, 1, "other navigation must not accidentally open advanced");
    const html = render(fixture(), language);
    assert.match(html, /aria-controls="native-advanced"/);
    assert.ok(html.includes(language === "es" ? "Abrir panel avanzado" : "Open advanced panel"));
  }
});

test("dashboard wires the brief to existing evidence helpers and keeps advanced evidence closed, not removed", () => {
  const allNodes = [];
  function visit(node) { allNodes.push(node); ts.forEachChild(node, visit); }
  visit(ast);
  const getAttr = (node, name) => node.attributes.properties.find(prop => ts.isJsxAttribute(prop) && prop.name.getText(ast) === name);
  const brief = allNodes.filter(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === "NativeFirstBrief");
  assert.equal(brief.length, 1);
  const expression = (node, name) => getAttr(node, name)?.initializer?.getText(ast).replace(/\s+/g, "");
  assert.equal(expression(brief[0], "freshness"), "{freshness}");
  assert.equal(expression(brief[0], "closeConfirmed"), "{verifiedNativeClose(data,clock??renderedAt)}");
  assert.equal(expression(brief[0], "health"), "{nativeHealthLabel(data,language)}");
  assert.equal(expression(brief[0], "onReview"), "{review}");
  assert.equal(expression(brief[0], "onView"), "{followView}");
  assert.equal(expression(brief[0], "hrefForView"), "{hrefForView}");
  assert.equal(expression(brief[0], "advancedOpen"), "{advancedOpen}");
  const disclosure = allNodes.filter(node => ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === "details" &&
    getAttr(node.openingElement, "className")?.initializer?.text === "native-advanced-details");
  assert.equal(disclosure.length, 1);
  assert.equal(getAttr(disclosure[0].openingElement, "open"), undefined, "advanced should start closed");
  assert.equal(getAttr(disclosure[0].openingElement, "id")?.initializer?.text, "native-advanced", "advanced CTA matches #native-advanced");
  assert.equal(expression(disclosure[0].openingElement, "ref"), "{advancedRef}");
  assert.ok(disclosure[0].children.some(node => ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === "summary"));
  assert.ok(disclosure[0].children.some(node => ts.isJsxExpression(node) && node.expression?.getText(ast) === "overviewDetails"),
    "existing advanced evidence stays in the user-expandable disclosure");
  assert.ok(brief[0].getStart(ast) < disclosure[0].getStart(ast));
  const between = dashboardSource.slice(brief[0].getEnd(), disclosure[0].getStart(ast));
  assert.match(between, /<SourceAttribution\b/);
  assert.match(between, /<FreshnessBanner\b/);
  assert.match(between, /\{dailyPicks\}/);
});

function withPublication(data, time) {
  return {
    ...data,
    nativeDaily: {
      ...data.nativeDaily,
      publishedAt: time,
      attempts: data.nativeDaily.attempts.map(attempt => ({ ...attempt, finished_at: time })),
    },
    history: data.history.map(row => ({ ...row, closure: { ...row.closure, publishedAt: time } })),
  };
}

test("archive timing honors the exact deadline; late verified evidence is not current-punctuality evidence", () => {
  const cases = [
    [publishedAt, "on-time", ["Verificado · en plazo", "Verified · within edition deadline"]],
    [deadlineAt, "on-time", ["Verificado · en plazo", "Verified · within edition deadline"]],
    ["2026-03-29T04:00:00.001Z", "late", ["Verificado · fuera de plazo", "Verified · after edition deadline"]],
  ];
  for (const [time, timing, labels] of cases) for (const [i, language] of ["es", "en"].entries()) {
    const data = withPublication(fixture(), time);
    assert.equal(freshness.verifiedNativeClose(data), true);
    const html = render(data, language);
    assert.match(html, /data-brief-close="verified"/);
    assert.ok(html.includes('data-brief-timing="' + timing + '"'));
    assert.ok(html.includes(labels[i]), labels[i]);
    if (timing === "late") assert.doesNotMatch(html, /Verificado · en plazo|Verified · within edition deadline/);
  }
  for (const language of ["es", "en"]) {
    const mismatched = fixture();
    mismatched.nativeDaily = { ...mismatched.nativeDaily, publishedAt: "2026-03-29T04:05:00.000Z" };
    const malformed = withPublication(fixture(), "invalid-time");
    for (const data of [mismatched, malformed]) {
      assert.equal(freshness.verifiedNativeClose(data), false);
      const html = render(data, language);
      assert.match(html, /data-brief-close="unverified"/);
      assert.match(html, /data-brief-timing="unknown"/);
      assert.doesNotMatch(html, /Verificado · fuera de plazo|Verified · after edition deadline|Verificado · en plazo|Verified · within edition deadline/,
        "no punctuality claim from invalid/mismatched archival timing");
    }
  }
});

test("production advanced callback opens #native-advanced before focusing its summary, without navigation", () => {
  let brief;
  const visit = node => {
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === "NativeFirstBrief") brief = node;
    ts.forEachChild(node, visit);
  };
  visit(ast);
  assert.ok(brief);
  const advanced = brief.attributes.properties.find(prop => ts.isJsxAttribute(prop) && prop.name.getText(ast) === "onAdvanced");
  assert.ok(advanced && ts.isJsxExpression(advanced.initializer) && ts.isArrowFunction(advanced.initializer.expression));
  const callbackSource = advanced.initializer.expression.getText(ast);
  function invoke(panel) {
    // Execute the actual synchronous callback with an isolated ref and DOM
    // stand-in; no simulated browser route, network or collection is necessary.
    const handler = vm.runInNewContext("(" + callbackSource + ")", {
      advancedRef: { current: panel },
      setAdvancedOpen(value) { assert.equal(value, true); },
      window: { location: { assign() { throw new Error("unexpected navigation"); } } },
      navigate() { throw new Error("advanced disclosure is not a view change"); },
      fetch() { throw new Error("advanced disclosure must not access the network"); },
    }, { timeout: 1000 });
    handler();
  }
  let focuses = 0;
  const panel = {
    open: false,
    querySelector(selector) {
      assert.equal(selector, "summary");
      assert.equal(this.open, true, "open the disclosure before moving focus");
      return { focus() { focuses++; } };
    },
  };
  invoke(panel);
  assert.equal(panel.open, true);
  assert.equal(focuses, 1);
  assert.doesNotThrow(() => invoke(null), "a missing ref must not crash");
  const noSummary = { open: false, querySelector() { return null; } };
  assert.doesNotThrow(() => invoke(noSummary), "a missing summary must not crash");
  assert.equal(noSummary.open, true);
});

const { dashboardDocumentTitle, lastAttemptDisplayLabel, sourceDisplayLabel } = load(
  functionSource("dashboardDocumentTitle") + "\n" + functionSource("lastAttemptDisplayLabel") + "\n" + functionSource("sourceDisplayLabel") +
  "\nexport { dashboardDocumentTitle, lastAttemptDisplayLabel, sourceDisplayLabel };",
  { globals: { excludedNativeSource: source => source.source === "github_advisories" && source.error === "Not collected in the Sites-native phase" } },
);

test("dashboard document title matches EN/ES server metadata after language switch", () => {
  const en = dashboardDocumentTitle("en");
  const es = dashboardDocumentTitle("es");
  assert.equal(en, "CyberDailyLog — Daily Blue Team intelligence");
  assert.equal(es, "CyberDailyLog — Inteligencia Blue Team diaria");
  assert.ok(read("../app/layout.tsx").includes('default: "' + en + '"'));
  assert.ok(read("../app/page.tsx").includes('title = "' + es + '"'));
  assert.match(dashboardSource, /document\.title = dashboardDocumentTitle\(language\)/);
});

test("last collection attempt display is bilingual and distinguishes missing from not attempted", () => {
  const outcomes = ["collected", "partial", "failed", "busy", "not-attempted", undefined];
  assert.deepEqual(outcomes.map(outcome => lastAttemptDisplayLabel(outcome, "en")), ["Collected", "Partial", "Failed", "In progress", "Not attempted", "—"]);
  assert.deepEqual(outcomes.map(outcome => lastAttemptDisplayLabel(outcome, "es")), ["Recopilado", "Parcial", "Fallido", "En curso", "Sin intento", "—"]);
});

test("excluded GHSA label localizes display without modifying observed source fields", () => {
  const label = "GitHub Advisories · fuera del alcance independiente";
  const excluded = deepFreeze({ source: "github_advisories", label, error: "Not collected in the Sites-native phase" });
  assert.equal(sourceDisplayLabel(excluded, "en"), "GitHub Advisories · outside independent collection scope");
  assert.equal(sourceDisplayLabel(excluded, "es"), label);
  assert.equal(excluded.label, label);
  const included = deepFreeze({ ...excluded, label: "GitHub Advisories", error: "" });
  assert.equal(sourceDisplayLabel(included, "en"), "GitHub Advisories");
  assert.equal(sourceDisplayLabel(included, "es"), "GitHub Advisories");
});

for(const language of ["en","es"])test(`retained healthy observations never imply a successful failed, partial or unattempted latest check (${language})`,()=>{
 const base=fixture();
 for(const outcome of ["failed","partial","not-attempted","busy"]){
  const data={...base,nativeRuntime:{...base.nativeRuntime,lastAttemptOutcome:outcome}};
  const result=nativeHealthLabel(data,language);
  assert.doesNotMatch(result,/Operational · native scope|Operativo · alcance nativo/);
  assert.equal(freshness.verifiedNativeClose(data),freshness.verifiedNativeClose(base));
 }
});
test("simple EN/ES cannot claim punctuality from forged v3 timing or a legacy v2 close",()=>{
 for(const lang of ["en","es"]){
  const bad=fixture();bad.nativeDaily.deadlineAt="2026-03-29T20:00:00.000Z";
  bad.history[0].closure={...bad.history[0].closure,deadlineAt:bad.nativeDaily.deadlineAt};
  assert.match(render(bad,lang),/data-brief-close="unverified" data-brief-timing="unknown"/);
  const old=fixture();old.nativeDaily.policy="sites-daily-v2";
  old.history[0].closure={...old.history[0].closure,policy:"sites-daily-v2"};
  const html=render(old,lang);
  assert.match(html,/data-brief-close="verified" data-brief-timing="unknown"/);
  assert.match(html,lang==="en"?/Verified · historical policy/:/Verificado · política histórica/);
  assert.doesNotMatch(html,/Verified · within edition deadline|Verificado · en plazo/);
 }
});
