// Client-side routes. nginx serves index.html for every unknown path, so these
// URLs also work when opened directly or reloaded.

export type Route =
  | { name: "list" }
  | { name: "entry"; id: string }
  | { name: "settings" }
  | { name: "insights" }
  | { name: "not-found" };

export const SETTINGS_PATH = "/settings";
export const INSIGHTS_PATH = "/insights";

/** Pages without parameters, by path. */
const STATIC_PAGES = new Map<string, Route>([
  [SETTINGS_PATH, { name: "settings" }],
  [INSIGHTS_PATH, { name: "insights" }],
]);

const ENTRY_PATTERN = new URLPattern({ pathname: "/dreams/:id{/}?" });

export function parseRoute(pathname: string): Route {
  if (pathname === "/" || pathname === "") return { name: "list" };
  const page = STATIC_PAGES.get(pathname.replace(/\/$/, ""));
  if (page) return page;

  const id = ENTRY_PATTERN.exec({ pathname })?.pathname.groups.id;
  if (!id) return { name: "not-found" };

  try {
    // URLPattern returns the groups still percent-encoded.
    return { name: "entry", id: decodeURIComponent(id) };
  } catch {
    // Malformed percent-encoding: no entry can have this id.
    return { name: "not-found" };
  }
}

export function entryPath(id: string): string {
  return `/dreams/${encodeURIComponent(id)}`;
}

/**
 * Whether a click on a link should be handled by the client-side router
 * instead of a full page load: a plain left click on a same-origin link that
 * opens in the same tab.
 */
export function isRoutableClick(
  click: {
    button: number;
    metaKey: boolean;
    ctrlKey: boolean;
    shiftKey: boolean;
    altKey: boolean;
    defaultPrevented: boolean;
  },
  link: { origin: string; target: string; hasDownload: boolean },
  currentOrigin: string,
): boolean {
  if (click.defaultPrevented || click.button !== 0) return false;
  if (click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) {
    return false;
  }
  if (link.target !== "" && link.target !== "_self") return false;
  if (link.hasDownload) return false;
  return link.origin === currentOrigin;
}
