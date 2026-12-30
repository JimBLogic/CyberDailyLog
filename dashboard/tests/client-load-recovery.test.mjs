import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../lib/client-load-recovery.ts", import.meta.url), "utf8");
const ctx = { exports: {}, URL, URLSearchParams };
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, ctx);
const script = ctx.exports.CLIENT_LOAD_RECOVERY_SCRIPT;

function browser({ path = "/?lang=en#sources", documentLang = "en", ready = "complete" } = {}) {
  const full = new URL(path, "https://example.test");
  let reloads = 0;
  let locations = [];
  let children = [];
  const handlers = new Map(), docHandlers = new Map(), callbacks = [];
  function element(tag = "") {
    return { tagName: tag.toUpperCase(), id: "", lang: "", style: {}, textContent: "", children: [], attrs: {}, events: {},
      setAttribute(key, value) { this.attrs[key] = value; }, addEventListener(type, cb) { this.events[type] = cb; },
      appendChild(node) { this.children.push(node); return node; },
    };
  }
  const doc = {
    body: ready === "loading" ? null : { get firstChild() { return children[0] ?? null; }, insertBefore(node, before) { assert.equal(before, children[0] ?? null); children.unshift(node); return node; } },
    readyState: ready, documentElement: { lang: documentLang }, createElement: element,
    addEventListener(type, cb) { docHandlers.set(type, cb); },
    getElementById(id) { return children.find(child => child.id === id) ?? null; },
  };
  const win = {
    location: { href: full.href, origin: full.origin, search: full.search, reload() { reloads++; locations.push(full.href); } },
    addEventListener(type, cb) { handlers.set(type, cb); },
    requestAnimationFrame(cb) { callbacks.push(cb); },
    setTimeout(cb) { callbacks.push(cb); },
  };
  vm.runInNewContext(script, { window: win, document: doc, URL, URLSearchParams });
  return {
    fire(type, event) { handlers.get(type)?.(event); },
    ready() { doc.body = { get firstChild() { return children[0] ?? null; }, insertBefore(node, before) { assert.equal(before, children[0] ?? null); children.unshift(node); return node; } }; docHandlers.get("DOMContentLoaded")?.(); },
    paint() { while (callbacks.length) callbacks.shift()(); },
    tearDown() { children = []; },
    get pending() { return callbacks.length; },
    get banner() { return children[0]; },
    get count() { return children.length; },
    get reloads() { return reloads; },
    get locations() { return locations; },
  };
}
const moduleUrl = "https://example.test/assets/dashboard-ABCD_123.js";
const importFailure = message => ({ message });

test("normal first load registers listeners without mounting, scheduling or fetching", () => {
  const b = browser();
  assert.equal(b.count, 0);
  assert.equal(b.pending, 0);
  assert.equal(b.reloads, 0);
});

test("same-origin module script error gives one accessible EN banner and only manual reload", () => {
  const b = browser();
  const event = { target: { tagName: "SCRIPT", src: moduleUrl } };
  b.fire("error", event);
  b.fire("error", event);
  b.paint();
  assert.equal(b.count, 1);
  assert.equal(b.banner.attrs.role, "alert");
  assert.equal(b.banner.lang, "en");
  assert.match(b.banner.children[0].textContent, /report is not changed/);
  assert.equal(b.banner.children[1].textContent, "Reload page");
  assert.equal(b.reloads, 0);
  b.banner.children[1].events.click();
  assert.equal(b.reloads, 1);
  assert.deepEqual(b.locations, ["https://example.test/?lang=en#sources"]);
});

test("Vite dynamic-import failure mounts in ES even if body was initially absent", () => {
  const b = browser({ path: "/?lang=es&source=nvd#methodology", ready: "loading" });
  b.fire("vite:preloadError", { payload: importFailure("Failed to fetch dynamically imported module: " + moduleUrl) });
  assert.equal(b.count, 0);
  b.ready();
  b.paint();
  assert.equal(b.count, 1);
  assert.equal(b.banner.lang, "es");
  assert.equal(b.banner.children[1].textContent, "Recargar página");
  assert.equal(b.reloads, 0);
  b.banner.children[1].events.click();
  assert.deepEqual(b.locations, ["https://example.test/?lang=es&source=nvd#methodology"]);
});

test("bounded post-error mount survives React tearing down the document body once", () => {
  const b = browser();
  b.fire("unhandledrejection", { reason: importFailure("error loading dynamically imported module: " + moduleUrl) });
  assert.ok(b.banner);
  b.tearDown();
  b.paint();
  assert.equal(b.count, 1);
  assert.equal(b.pending, 0);
  assert.equal(b.reloads, 0);
});

test("only known hashed local module errors are considered; unrelated and foreign errors are ignored", () => {
  const b = browser();
  for (const [type, event] of [
    ["error", { target: { tagName: "IMG", src: moduleUrl } }],
    ["error", { target: { tagName: "SCRIPT", src: "https://elsewhere.test/assets/dashboard-ABCD_123.js" } }],
    ["error", { target: { tagName: "SCRIPT", src: "/api/dashboard" } }],
    ["error", { target: { tagName: "SCRIPT", src: "/assets/unhashed.js" } }],
    ["error", { target: { tagName: "LINK", rel: "stylesheet", href: "/assets/failure-ABCD_123.css" } }],
    ["vite:preloadError", { payload: importFailure("Unexpected error " + moduleUrl) }],
    ["vite:preloadError", { payload: importFailure("Unable to preload CSS for /assets/failure-ABCD_123.css") }],
    ["unhandledrejection", { reason: importFailure("Failed to fetch dynamically imported module: https://elsewhere.test/assets/dashboard-ABCD_123.js") }],
    ["unhandledrejection", { reason: importFailure("Importing a module script failed.") }],
  ]) b.fire(type, event);
  assert.equal(b.count, 0);
  assert.equal(b.pending, 0);
  assert.equal(b.reloads, 0);
  b.fire("error", { target: { tagName: "LINK", rel: "modulepreload", href: moduleUrl } });
  assert.equal(b.count, 1);
  assert.equal(b.reloads, 0);
});

test("inline source is independent of client modules and does not add persistent storage or automatic retries", () => {
  const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
  assert.match(layout, /<head>.*CLIENT_LOAD_RECOVERY_SCRIPT.*<\/head>/s);
  assert.doesNotMatch(source, /localStorage|sessionStorage|document\.cookie|\bfetch\s*\(/);
});
