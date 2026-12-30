/**
 * Register before hydration. A missing deployed module must not strand the
 * visitor in a non-interactive document. This never retries automatically,
 * persists a marker, transmits error details or calls an application API.
 */
export function installClientLoadRecovery(win: Window, doc: Document) {
  const bannerId = "cdl-client-load-recovery";
  let scheduled = false;

  function isHashedModuleUrl(value: string) {
    try {
      const url = new URL(value, win.location.href);
      return url.origin === win.location.origin &&
        /^\/assets\/[a-zA-Z0-9._-]+-[a-zA-Z0-9_-]{6,}\.js$/.test(url.pathname);
    } catch {
      return false;
    }
  }

  function isModuleImportFailure(reason: unknown) {
    if (!reason || typeof reason !== "object" || !("message" in reason) || typeof reason.message !== "string") return false;
    const message = reason.message;
    if (!/failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|failed to load module script/i.test(message)) return false;
    // Match absolute URL tokens before relative paths; a foreign origin must not
    // be misinterpreted as a local path. Never display or transmit this message.
    const urls = message.match(/https?:\/\/[^\s"'<>]+|\/assets\/[a-zA-Z0-9._-]+\.js(?:\?[^\s"'<>]*)?/g) ?? [];
    return urls.some(value => isHashedModuleUrl(value));
  }

  function ensureBanner() {
    if (!doc.body || doc.getElementById(bannerId)) return;
    const explicit = new URLSearchParams(win.location.search).getAll("lang");
    const es = explicit.length === 1 && (explicit[0] === "en" || explicit[0] === "es")
      ? explicit[0] === "es" : doc.documentElement.lang === "es";
    const banner = doc.createElement("section");
    banner.id = bannerId;
    banner.lang = es ? "es" : "en";
    banner.setAttribute("role", "alert");
    banner.setAttribute("aria-label", es ? "Error de carga de la interfaz" : "Interface loading error");
    banner.style.cssText = "position:relative;margin:0;padding:16px max(16px,env(safe-area-inset-left));background:#fff4d6;color:#241800;border-bottom:2px solid #9a5c00;font:16px/1.5 system-ui,sans-serif;overflow-wrap:anywhere;z-index:10000";
    const copy = doc.createElement("p");
    copy.style.cssText = "margin:0 0 8px";
    copy.textContent = es
      ? "No se ha podido cargar una parte de la interfaz. Recarga esta página para volver a intentar mostrarla; el informe no se modifica."
      : "Part of the interface could not load. Reload this page to try again; the report is not changed.";
    const reload = doc.createElement("button");
    reload.type = "button";
    reload.style.cssText = "min-height:44px;padding:8px 16px;border:2px solid #241800;border-radius:4px;background:#fff;color:#241800;font:inherit;cursor:pointer";
    reload.textContent = es ? "Recargar página" : "Reload page";
    reload.addEventListener("click", () => win.location.reload());
    banner.appendChild(copy);
    banner.appendChild(reload);
    doc.body.insertBefore(banner, doc.body.firstChild);
  }

  function showRecovery() {
    if (scheduled) return;
    scheduled = true;
    ensureBanner();
    // Errors can occur before body parsing or while React replaces the tree.
    // Retry only mounting the local notice; never reload without a user click.
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", ensureBanner, { once: true });
    win.requestAnimationFrame(ensureBanner);
    for (const delay of [100, 500, 1500]) win.setTimeout(ensureBanner, delay);
  }

  win.addEventListener("error", event => {
    const target = event.target as HTMLScriptElement | HTMLLinkElement | null;
    if (target?.tagName === "SCRIPT" && isHashedModuleUrl((target as HTMLScriptElement).src)) showRecovery();
    else if (target?.tagName === "LINK" && (target as HTMLLinkElement).rel === "modulepreload" &&
      isHashedModuleUrl((target as HTMLLinkElement).href)) showRecovery();
  }, true);
  win.addEventListener("vite:preloadError", event => {
    if (isModuleImportFailure((event as Event & { payload?: unknown }).payload)) showRecovery();
  });
  win.addEventListener("unhandledrejection", event => {
    if (isModuleImportFailure(event.reason)) showRecovery();
  });
}

/** Inline in the SSR head, independent of the client module graph. */
export const CLIENT_LOAD_RECOVERY_SCRIPT =
  `(${installClientLoadRecovery.toString()})(window,document);`;
