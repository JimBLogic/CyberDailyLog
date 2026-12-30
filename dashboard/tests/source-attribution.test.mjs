import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import ts from "typescript";

const context = { exports: {}, require: createRequire(import.meta.url) };
const source = readFileSync(new URL("../app/components/source-attribution.tsx", import.meta.url), "utf8");
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText, context);

for (const language of ["es", "en"]) {
  test(`visible source attribution preserves distinct source scopes (${language})`, () => {
    const render = native => renderToStaticMarkup(createElement(context.exports.SourceAttribution, { language, native }));
    const live = render(true);
    const historical = render(false);
    for (const html of [live, historical]) {
      assert.match(html, /data-source-attribution="true"/);
      assert.match(html, /This product uses the NVD API but is not endorsed or certified by the NVD\./);
      assert.match(html, /href="https:\/\/nvd\.nist\.gov\/developers\/terms-of-use"/);
      assert.match(html, /href="https:\/\/www\.cisa\.gov\/known-exploited-vulnerabilities-catalog"/);
      assert.match(html, /href="https:\/\/www\.first\.org\/cvss\//);
      assert.match(html, /href="https:\/\/www\.first\.org\/epss\/data"/);
      assert.match(html, /Empirical Security/);
      assert.match(html, /href="\/third-party-notices\.txt"/);
      assert.ok(html.includes(language === "es" ? "privacy-and-copyright.es.md" : "privacy-and-copyright.md"));
    }
    assert.ok(live.includes(language === "es" ? "GHSA no forma parte del cálculo nativo" : "GHSA is outside native scoring"));
    assert.doesNotMatch(live, /github\.com\/github\/advisory-database/);
    assert.match(historical, /href="https:\/\/github\.com\/github\/advisory-database"/);
    assert.match(historical, /CC BY 4\.0/);
  });
}

test("dashboard always includes attribution and no unverified GitHub glyph", () => {
  const dashboard = readFileSync(new URL("../app/components/dashboard.tsx", import.meta.url), "utf8");
  assert.match(dashboard, /<SourceAttribution language=\{language\} native=\{native\} \/>/);
  assert.doesNotMatch(dashboard, /name="github"/);
  const notices = readFileSync(new URL("../public/third-party-notices.txt", import.meta.url), "utf8");
  assert.match(notices, /Copyright \(c\) 2025 Vercel, Inc\./);
  assert.match(notices, /THE SOFTWARE IS PROVIDED "AS IS"/);
});
