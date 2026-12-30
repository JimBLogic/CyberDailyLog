export const UI_VIEWS = ["overview", "vulnerabilities", "sources", "methodology", "engineering"] as const;
export type UiView = typeof UI_VIEWS[number];
export type UiLanguage = "en" | "es";

export function explicitUiLanguage(search: string): UiLanguage | null {
  const values = new URLSearchParams(search).getAll("lang");
  return values.length === 1 && (values[0] === "en" || values[0] === "es") ? values[0] : null;
}

export function resolveUiLanguage(search: string, stored: unknown = null): UiLanguage {
  return explicitUiLanguage(search) ?? (stored === "es" ? "es" : "en");
}

export function resolveUiView(hash: string, currentView: UiView = "overview"): UiView {
  if (hash === "#main-content") return currentView;
  const candidate = hash.slice(1);
  return (UI_VIEWS as readonly string[]).includes(candidate) ? candidate as UiView : "overview";
}

/** Build only same-document relative paths from a known current UI location. */
export function uiLocation(path: string, language: UiLanguage, view?: UiView): string {
  const hashIndex = path.indexOf("#");
  const fragment = hashIndex < 0 ? "" : path.slice(hashIndex);
  const withoutHash = hashIndex < 0 ? path : path.slice(0, hashIndex);
  const queryIndex = withoutHash.indexOf("?");
  const pathname = queryIndex < 0 ? withoutHash : withoutHash.slice(0, queryIndex);
  const query = new URLSearchParams(queryIndex < 0 ? "" : withoutHash.slice(queryIndex + 1));
  query.set("lang", language);
  const hash = view === undefined ? fragment : view === "overview" ? "" : `#${view}`;
  // Callers supply location.pathname + search + hash. Never produce a network-path URL.
  const safePath = pathname.startsWith("/") && !pathname.startsWith("//") && !pathname.includes("\\") ? pathname : "/";
  return safePath + "?" + query.toString() + hash;
}

export function isNormalUiClick(event: {
  button: number; defaultPrevented: boolean; ctrlKey: boolean; metaKey: boolean;
  shiftKey: boolean; altKey: boolean;
}): boolean {
  return event.button === 0 && !event.defaultPrevented &&
    !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
}
