import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const context = { exports: {}, require: createRequire(import.meta.url) };
const source = readFileSync(new URL("../app/components/native-history.tsx", import.meta.url), "utf8");
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 }
}).outputText, context);
const render = (history, language = "es") =>
  renderToStaticMarkup(createElement(context.exports.NativeHistory, { history, language }));
const point = (day, aboveThreshold = 0) => ({ date: "2026-12-" + String(day).padStart(2, "0"), assessed: 160, aboveThreshold });

test("empty or single native history never invents a series or substitutes a mutable export", () => {
  for (const language of ["es", "en"]) {
    assert.doesNotMatch(render([], language), /href=|<svg|<table/);
    const one = render([point(1)], language);
    assert.doesNotMatch(one, /<svg|api\/export/);
    assert.match(one, /href="\/api\/daily\?date=2026-12-01"/);
    assert.match(one, /0 \/ 160 CVE/);
  }
});
test("native graph preserves calendar gaps, actual zero, localized dates and degraded status", () => {
  const history = [point(4), { ...point(2, 3), degraded: true }, point(1, 4)];
  const html = render(history);
  assert.equal((html.match(/<line /g) ?? []).length, 1);
  assert.match(html, /cx="100%" cy="100%"/);
  assert.match(html, /cx="0%" cy="0%"/);
  assert.match(html, /Fuentes degradadas/);
  assert.match(html, />01\/12</);
  assert.match(render(history, "en"), />12\/01</);
  assert.doesNotMatch(html, /daily\?date=2026-12-03/);
});
test("invalid or duplicate dates and impossible counts supply no archive links", () => {
  const html = render([point(1), point(1), point(2, -1), point(3, 161), point(32), point(4, NaN)]);
  assert.doesNotMatch(html, /href=|<svg/);
});
test("all-zero 30 day series has finite coordinates with a zero baseline", () => {
  const html = render(Array.from({ length: 30 }, (_, i) => point(i + 1)));
  assert.equal((html.match(/cy="100%"/g) ?? []).length, 30);
  assert.equal((html.match(/<line /g) ?? []).length, 29);
  assert.doesNotMatch(html, /NaN|Infinity/);
});
