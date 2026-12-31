import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import ts from "typescript";

function load(path, resolve, extra = "") {
  const context = { exports: {}, require: resolve };
  const code = readFileSync(new URL(path, import.meta.url), "utf8") + extra;
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 }
  });
  vm.runInNewContext(outputText, context);
  return context.exports;
}

const { NativeMethodology } = load("../app/components/native-methodology.tsx", createRequire(import.meta.url));
const render = (language, sampleSize, counts, generatedAt = "2026-12-28T04:02:00Z") =>
  renderToStaticMarkup(createElement(NativeMethodology, { language, data: {
    repositoryUrl: "https://github.com/JimBLogic/CyberDailyLog",
    generatedAt,
    vulnerabilities: Array.from({length: sampleSize}, (_,i) => ({priorityScore: i < 3 ? 1 : 3})),
    scoreBands: [[0,2.4],[2.5,4.9],[5,7.4],[7.5,8.9],[9,10]].map(([from,to],i) => ({from,to,label:`${from}–${to}`,count:counts[i]??0}))
  }}));

test("native priority bounds in both languages agree with the collector's actual formula", () => {
  const { initialPriority } = load("../lib/official-backup.ts", () => ({}), "\nexport { initialPriority };");
  const ceiling = initialPriority({ cisaKev: false, knownRansomwareUse: false, cvssScore: 10, epssScore: 1 });
  const floor = initialPriority({ cisaKev: true, knownRansomwareUse: false, cvssScore: null, epssScore: null });
  assert.equal(ceiling, 4.5);
  assert.equal(floor, 5.5);
  assert.equal(initialPriority({ cisaKev: true, knownRansomwareUse: false, cvssScore: 9, epssScore: 0.12 }), 8.5);
  for (const language of ["es", "en"]) {
    const html = render(language, 4, [3, 1, 0]);
    assert.match(html, language === "es" ? /Sin KEV.*4,5.*Con KEV.*5,5/ : /Without KEV.*4\.5.*With KEV.*5\.5/);
    assert.match(html, language === "es" ? /sin EPSS.*primeros 160.*volvemos a ordenar/ : /without EPSS.*top 160.*rank again/);
    assert.match(html, language === "es" ? /fecha de alta en el catálogo/ : /date added to the catalog/);
    assert.match(html, /href="#vulnerabilities"/);
  }
});

test("native score bands use the whole sample as denominator and preserve real zero counts", () => {
  const html = render("es", 4, [3, 1, 0]);
  assert.deepEqual([...html.matchAll(/width:([\d.]+)%/g)].map(match => Number(match[1])), [75, 25, 0, 0, 0]);
});

test("missing, empty and inconsistent samples never produce misleading bars", () => {
  for (const language of ["es", "en"]) {
    for (const html of [render(language, 0, [0], ""), render(language, 4, [3, 0]), render(language, 4, [5, -1]), render(language, 4, [1, 3])]) {
      assert.match(html, language === "es" ? /Distribución no disponible/ : /Distribution unavailable/);
      assert.doesNotMatch(html, /score-band-track/);
    }
    const empty = render(language, 0, [0]);
    assert.match(empty, language === "es" ? /muestra está vacía/ : /sample is empty/);
    assert.doesNotMatch(empty, /score-band-track/);
  }
});
