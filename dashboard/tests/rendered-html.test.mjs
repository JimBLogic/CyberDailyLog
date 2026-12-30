process.env.CDL_LEGACY_COMPAT = "1";
// Deterministic shell contract: never depend on moving production data.
globalThis.fetch = async () => new Response(null, {status:503});
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("renders the CyberDailyLog product shell", async () => {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  const response = await worker.fetch(
    new Request("http://localhost/?lang=es", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );

  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("content-type") ?? "",
    /^text\/html\b/i,
  );
  assert.equal(response.headers.get("set-cookie"), null);
  assert.match(
    response.headers.get("content-security-policy") ?? "",
    /connect-src 'self'/,
  );
  assert.match(
    response.headers.get("content-security-policy") ?? "",
    /frame-src 'none'/,
  );
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  const html = await response.text();
  assert.match(html, /CyberDailyLog/);
  assert.match(html, /Inteligencia Blue Team diaria/i);
  assert.match(html, /Lee las señales/i);
  assert.match(html, /Estado de los datos/i);
  assert.match(html, /id="daily-picks-title"/);
  assert.equal((html.match(/class="daily-pick"/g) ?? []).length, 3);
  assert.match(html, /<details class="operations-disclosure">/);
  assert.match(html, /src="\/illustrations\/01-briefing.webp" alt="" width="768" height="512"/);
  assert.match(html, /Puntualidad de publicación/i);
  assert.match(html, /CVE con cambios de estado/i);
  assert.match(html, /Europe\/Madrid/i);
  assert.match(html, /rel="canonical"/i);
  assert.match(html, /https:\/\/cyberdailylog\.jimblogic\.chatgpt\.site/i);
  assert.doesNotMatch(html, /cyberdailylog-dashboard\.jimblogic\.chatgpt\.site/i);
  assert.match(html, /application\/ld\+json/i);
  assert.match(html, /SecurityApplication/i);
  assert.match(
    html,
    /(Conectado al repositorio|Respaldo oficial activo|Informe de respaldo verificado)/i,
  );
  assert.match(html, /Proyecto/i);
  assert.match(html, /aria-label="Activar modo oscuro"/);
  assert.match(html, /role="group"[^>]*aria-label="Idioma"/i);
  assert.match(html, /aria-label="English"[^>]*aria-pressed="false"/i);
  assert.match(html, /aria-label="Español"[^>]*aria-pressed="true"/i);
  assert.doesNotMatch(html, /(1 ene 1970|Jan 1, 1970|Invalid Date)/i);
  assert.doesNotMatch(html, /Protección por delante/i);
  assert.doesNotMatch(html, /Starter Project/);
  assert.match(html, /href="\/privacidad\?lang=es"/i);
  assert.match(html, /<[^>]*class="site-shell"[^>]*lang="es"|<[^>]*lang="es"[^>]*class="site-shell"/i);
  assert.match(html, /Privacidad y almacenamiento local/i);
  assert.match(html, /Borrar preferencias locales/i);
  assert.doesNotMatch(html, /<iframe\b|<embed\b|<object\b/i);
  assert.doesNotMatch(
    html,
    /<(?:script|img)\b[^>]*\bsrc=["']https?:\/\//i,
    "rendered HTML must not auto-load third-party scripts or images",
  );
  assert.doesNotMatch(
    html,
    /<link\b[^>]*\brel=["'](?:stylesheet|preload|modulepreload)["'][^>]*\bhref=["']https?:\/\//i,
    "rendered HTML must not auto-load third-party styles, fonts or modules",
  );

  const apiResponse = await worker.fetch(
    new Request("http://localhost/api/intelligence"),
    {
      ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
    },
    { waitUntil() {}, passThroughOnException() {} },
  );
  assert.equal(apiResponse.status, 200);
  assert.equal(apiResponse.headers.get("set-cookie"), null);
  const data = await apiResponse.json();
  assert.ok(Array.isArray(data.deliveryChain));
  assert.deepEqual(
    data.deliveryChain.map((item) => item.id),
    ["github-raw", "jsdelivr-cdn", "official-apis", "bundled-snapshot"],
  );
  assert.ok(
    ["live", "official-backup", "repository-snapshot"].includes(data.dataMode),
  );
  assert.ok(["high", "medium", "low"].includes(data.coverageConfidence));
  assert.ok(
    ["sufficient", "limited", "insufficient"].includes(data.coverageState),
  );
  assert.ok(
    data.deliveryChain.every((item) =>
      ["used", "available", "failed", "skipped", "cooldown"].includes(item.status),
    ),
  );

  const privacyResponse = await worker.fetch(
    new Request("http://localhost/privacidad?lang=es"),
    {
      ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
    },
    { waitUntil() {}, passThroughOnException() {} },
  );
  assert.equal(privacyResponse.status, 200);
  assert.equal(privacyResponse.headers.get("set-cookie"), null);
  const privacyHtml = await privacyResponse.text();
  assert.match(privacyHtml, /Privacidad y almacenamiento local/i);
  assert.match(privacyHtml, /Information in English/i);
  assert.match(privacyHtml, /Jaime Ramsden de Frutos/i);
  assert.match(privacyHtml, /jrf91@pm\.me/i);
  assert.match(privacyHtml, /visitantes únicos/i);
  assert.match(privacyHtml, /unique-visitor and page-view/i);
  assert.match(privacyHtml, /no existe[^<]+ajuste para desactivar/i);
  assert.match(privacyHtml, /Borrar preferencias locales/i);
  assert.match(privacyHtml, /href="\/\?lang=es"/i);
  assert.match(privacyHtml, /href="\/privacidad\?lang=en"/i);
  assert.match(privacyHtml, /href="\/privacidad\?lang=es"/i);
  assert.match(privacyHtml, /<article class="privacy-language" lang="es"/i);
  assert.match(privacyHtml, /<article class="privacy-language" lang="en"/i);
  assert.ok(privacyHtml.indexOf('class="privacy-language" lang="es"') < privacyHtml.indexOf('class="privacy-language" lang="en"'));
  assert.match(privacyHtml, /proveedor puede recibirlo como parte de una solicitud normal/i);
  assert.doesNotMatch(
    privacyHtml,
    /<button[^>]*>\s*(?:Rechazar todo|Aceptar todo|Configurar)\s*<\/button>/i,
  );

  const removedMediaResponse = await worker.fetch(
    new Request("http://localhost/api/source-media?url=https://example.com"),
    {
      ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
    },
    { waitUntil() {}, passThroughOnException() {} },
  );
  assert.equal(removedMediaResponse.status, 404);
});

test("renders English by default and Spanish on explicit language links", async () => {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("language-test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  const env = { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } };
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  async function html(path) {
    const response = await worker.fetch(new Request(`http://localhost${path}`, { headers: { accept: "text/html" } }), env, ctx);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("set-cookie"), null);
    return await response.text();
  }
  function link(document, rel, href, hreflang) {
    const links = document.match(/<link\b[^>]*>/gi) ?? [];
    assert.ok(links.some(tag => tag.includes(`rel="${rel}"`) && tag.includes(`href="${href}"`) && (!hreflang || tag.includes(`hrefLang="${hreflang}"`) || tag.includes(`hreflang="${hreflang}"`))), `missing ${rel} ${href} ${hreflang ?? ""}`);
  }
  const origin = "https://cyberdailylog.jimblogic.chatgpt.site";
  for (const path of ["/", "/?lang=en", "/?lang=invalid", "/?lang=es&lang=en"]) {
    const page = await html(path);
    assert.match(page, /<html[^>]*lang="en"/i);
    assert.match(page, /<title>CyberDailyLog[^<]*Daily Blue Team intelligence<\/title>/i);
    assert.match(page, /Read the signals/i);
    assert.match(page, /Publication timeliness/i);
    assert.match(page, /CVEs with state changes/i);
    assert.match(page, /aria-label="English"[^>]*aria-pressed="true"/i);
    assert.match(page, /aria-label="Español"[^>]*aria-pressed="false"/i);
    assert.match(page, /href="\/privacidad\?lang=en"/i);
    assert.match(page, /Privacy and local storage/i);
    assert.match(page, /Daily Blue Team intelligence with prioritized vulnerabilities/i);
    link(page, "canonical", origin + "/");
    link(page, "alternate", origin + "/?lang=es", "es-ES");
    link(page, "alternate", origin + "/", "en-GB");
  }
  const spanish = await html("/?lang=es");
  assert.match(spanish, /<title>CyberDailyLog[^<]*Inteligencia Blue Team diaria<\/title>/i);
  assert.match(spanish, /aria-label="Español"[^>]*aria-pressed="true"/i);
  assert.match(spanish, /Panel diario de inteligencia Blue Team con vulnerabilidades priorizadas/i);
  link(spanish, "canonical", origin + "/?lang=es");
  link(spanish, "alternate", origin + "/", "en-GB");
  link(spanish, "alternate", origin + "/?lang=es", "es-ES");
  const privacy = await html("/privacidad");
  assert.match(privacy, /<main class="privacy-shell" lang="en"/i);
  assert.match(privacy, /<h1>Privacy and local storage<\/h1>/i);
  assert.match(privacy, /Clear local preferences/i);
  assert.match(privacy, /href="\/\?lang=en"/i);
  assert.match(privacy, /the provider may receive it as part of a normal request/i);
  assert.match(privacy, /Information in English/i);
  assert.match(privacy, /Información en español/i);
  assert.ok(privacy.indexOf('class="privacy-language" lang="en"') < privacy.indexOf('class="privacy-language" lang="es"'));
  link(privacy, "canonical", origin + "/privacidad");
  const privacyEs = await html("/privacidad?lang=es");
  assert.match(privacyEs, /<main class="privacy-shell" lang="es"/i);
  assert.match(privacyEs, /<h1>Privacidad y almacenamiento local<\/h1>/i);
  assert.match(privacyEs, /Borrar preferencias locales/i);
  link(privacyEs, "canonical", origin + "/privacidad?lang=es");
});

test("publishes crawl directives and a daily sitemap", async () => {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("seo-test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  const env = {
    ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
  };
  const ctx = { waitUntil() {}, passThroughOnException() {} };

  const robotsResponse = await worker.fetch(
    new Request("http://localhost/robots.txt"),
    env,
    ctx,
  );
  assert.equal(robotsResponse.status, 200);
  const robots = await robotsResponse.text();
  assert.match(
    robots,
    /Sitemap: https:\/\/cyberdailylog\.jimblogic\.chatgpt\.site\/sitemap\.xml/i,
  );
  assert.doesNotMatch(robots, /cyberdailylog-dashboard/i);

  const sitemapResponse = await worker.fetch(
    new Request("http://localhost/sitemap.xml"),
    env,
    ctx,
  );
  assert.equal(sitemapResponse.status, 200);
  const sitemap = await sitemapResponse.text();
  assert.match(sitemap, /<changefreq>daily<\/changefreq>/i);
  assert.match(sitemap, /https:\/\/cyberdailylog\.jimblogic\.chatgpt\.site/i);
  assert.match(
    sitemap,
    /https:\/\/cyberdailylog\.jimblogic\.chatgpt\.site\/privacidad/i,
  );
  assert.doesNotMatch(sitemap, /cyberdailylog-dashboard/i);
});

test("keeps language controls touch-ready on mobile", async () => {
  const css = await readFile(
    new URL("../app/globals.css", import.meta.url),
    "utf8",
  );

  assert.doesNotMatch(
    css,
    /\.language-toggle\s*\{\s*display:\s*none/i,
    "the language selector must never be hidden on small screens",
  );
  assert.match(
    css,
    /\.language-toggle button\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px/is,
  );
  assert.match(css, /touch-action:\s*manipulation/i);
  assert.match(css, /overscroll-behavior-x:\s*contain/i);
});
