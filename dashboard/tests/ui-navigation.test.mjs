import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../lib/ui-navigation.ts", import.meta.url), "utf8");
const context = { exports: {}, URL, URLSearchParams };
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, context);
const { UI_VIEWS, explicitUiLanguage, resolveUiLanguage, resolveUiView, uiLocation, isNormalUiClick } = context.exports;

test("URL language wins over stored language; English is the clean default", () => {
  assert.equal(resolveUiLanguage("", null), "en");
  assert.equal(resolveUiLanguage("", "es"), "es");
  assert.equal(resolveUiLanguage("?lang=en", "es"), "en");
  assert.equal(resolveUiLanguage("?lang=es", "en"), "es");
  assert.equal(resolveUiLanguage("lang=%65s", null), "es");
  assert.equal(resolveUiLanguage("?lang=ES", null), "en");
});

test("invalid or duplicate locale parameters use the stored/default choice", () => {
  for (const search of ["?lang=", "?lang=fr", "?lang=es&lang=en", "?lang=es&lang=es", "?lang=%zz"]) {
    assert.equal(explicitUiLanguage(search), null);
    assert.equal(resolveUiLanguage(search, "es"), "es");
    assert.equal(resolveUiLanguage(search, "en"), "en");
    assert.equal(resolveUiLanguage(search, "fr"), "en");
  }
});

test("canonicalization preserves unrelated values and the original fragment", () => {
  assert.equal(uiLocation("/?source=nvd&tag=a&tag=b#sources", "en"), "/?source=nvd&tag=a&tag=b&lang=en#sources");
  assert.equal(uiLocation("/?lang=fr&tag=a&lang=es#main-content", "en"), "/?lang=en&tag=a#main-content");
  assert.equal(uiLocation("/?tag=a#methodology", "es"), "/?tag=a&lang=es#methodology");
});

test("all five navigable views preserve locale and unrelated query parameters", () => {
  for (const view of UI_VIEWS) {
    const next = uiLocation("/?source=cisa&lang=es#engineering", "es", view);
    const parsed = new URL(next, "https://example.test");
    assert.equal(parsed.searchParams.get("lang"), "es");
    assert.equal(parsed.searchParams.get("source"), "cisa");
    assert.equal(resolveUiView(parsed.hash), view);
  }
  assert.equal(uiLocation("/?lang=es#sources", "es", "overview"), "/?lang=es");
});

test("skip link is not a view and invalid fragments default to overview", () => {
  assert.equal(resolveUiView("#main-content", "sources"), "sources");
  assert.equal(resolveUiView("#not-a-view"), "overview");
  assert.equal(resolveUiView(""), "overview");
});

test("canonical explicit history entries restore language and view despite changed preference", () => {
  const first = uiLocation("/#sources", resolveUiLanguage("", null));
  const second = uiLocation(first, "es");
  const third = uiLocation(second, "es", "engineering");
  const history = [first, second, third].map(path => new URL(path, "https://example.test"));
  assert.deepEqual(history.map(entry => resolveUiLanguage(entry.search, "es")), ["en", "es", "es"]);
  assert.deepEqual(history.map(entry => resolveUiView(entry.hash)), ["sources", "sources", "engineering"]);
});

test("clear is representable as English while preserving view and other parameters", () => {
  const current = "/?lang=es&tag=one#engineering";
  assert.equal(uiLocation(current, "en"), "/?lang=en&tag=one#engineering");
});

test("ordinary clicks are intercepted; modifier clicks, middle clicks and prevented events remain native", () => {
  const normal = { button: 0, defaultPrevented: false, altKey: false, metaKey: false, ctrlKey: false, shiftKey: false };
  assert.equal(isNormalUiClick(normal), true);
  assert.equal(isNormalUiClick({ ...normal, button: 1 }), false);
  for (const key of ["defaultPrevented", "altKey", "metaKey", "ctrlKey", "shiftKey"]) {
    assert.equal(isNormalUiClick({ ...normal, [key]: true }), false);
  }
});

test("rapid action takes language from current explicit URL, not an earlier React render",()=>{
  assert.equal(resolveUiLanguage("?lang=es","en"),"es");
  assert.equal(uiLocation("/?lang=es#methodology",resolveUiLanguage("?lang=es","en"),"overview"),"/?lang=es");
  const source=readFileSync(new URL("../app/components/dashboard.tsx",import.meta.url),"utf8");
  assert.match(source,/function navigate\(next: View\)[\s\S]*?actualLanguage = resolveUiLanguage\(window\.location\.search, language\)/);
  assert.match(source,/function changeLanguage\(next: Language\)[\s\S]*?actualLanguage = resolveUiLanguage\(window\.location\.search, language\)/);
});
