import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
const context = {
  exports: {},
  require: (name) => name === "../../lib/cti" ? { CHANGE_LABELS: {} } : require(name),
};
const source = readFileSync(new URL("../app/components/operational-status.tsx", import.meta.url), "utf8");
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText, context);

for (const interval of [1, 15]) {
  for (const language of ["es", "en"]) {
    test(`operational caption reports the ${interval}-minute refresh interval in ${language}`, () => {
      const html = renderToStaticMarkup(context.exports.OperationalStatus({
        data: { sourceHealth: [], refreshIntervalMinutes: interval },
        language,
        now: null,
      }));
      const expected = language === "es"
        ? `el panel comprueba novedades cada ${interval} min.`
        : `the dashboard checks updates every ${interval} ${interval === 1 ? "minute" : "minutes"}.`;
      assert.ok(html.includes(expected), expected);
    });
  }
}

for (const language of ["es", "en"]) {
  test(`CTI history offers the compressed Python archive in ${language}`, () => {
    const current = { exploitation: "unknown", cvss: null };
    const item = {
      cti: {
        kind: "monitoring",
        firstSeen: "2026-11-04T00:00:00Z",
        lastSeen: "2026-11-04T00:00:00Z",
        current,
        historyCount: 9,
        history: [{
          at: "2026-11-04T00:00:00Z",
          changes: [],
          before: null,
          after: null,
          previous: current,
          current,
          sources: [],
        }],
      },
    };
    const html = renderToStaticMarkup(context.exports.CtiHistory({ item, language }));
    const expected = language === "es"
      ? "Descargar historial Python comprimido (.json.gz)"
      : "Download compressed Python history (.json.gz)";
    assert.ok(html.includes('href="https://raw.githubusercontent.com/JimBLogic/CyberDailyLog/main/reports/cti-state.json.gz"'));
    assert.ok(html.includes(expected));
    assert.ok(!html.includes('href="https://github.com/JimBLogic/CyberDailyLog/blob/main/reports/cti-state.json"'));
    const shortHistory = renderToStaticMarkup(context.exports.CtiHistory({
      item: { cti: { ...item.cti, historyCount: 8 } },
      language,
    }));
    assert.ok(!shortHistory.includes("cti-state.json.gz"));
  });
}
