type WorkspaceScreen = "build" | "reforms" | "households" | "bills" | "explore";

type WorkspaceRoute =
  | { country: string; screen: WorkspaceScreen }
  | { country: string; screen: "bill" | "report" | "household"; id: string };

/** Only these client-only screens are rendered locally by WorkspaceNavigation. */
export function workspaceRoute(path: string): WorkspaceRoute | null {
  const match =
    /^\/(us|uk)\/(build|reforms|households|bills|explore)\/?(?:[?#].*)?$/.exec(
      path,
    );
  if (match) {
    return {
      country: match[1],
      screen: match[2] as WorkspaceScreen,
    };
  }
  // A saved household's own page: the ID of its user-household association.
  const household =
    /^\/(us|uk)\/households\/([a-zA-Z0-9_-]+)\/?(?:[?#].*)?$/.exec(path);
  if (household) {
    return { country: household[1], screen: "household", id: household[2] };
  }
  const report =
    /^\/(us|uk)\/report\/(bill\/)?([a-zA-Z0-9_-]+)\/?(?:[?#].*)?$/.exec(path);
  if (!report || (!report[2] && report[3] === "bill")) return null;
  return {
    country: report[1],
    screen: report[2] ? "bill" : "report",
    id: report[3],
  };
}

export function isWorkspaceTransition(from: string, to: string) {
  const current = workspaceRoute(from);
  const next = workspaceRoute(to);
  return !!current && !!next && current.country === next.country;
}

/** A path without its query, hash or trailing slash. */
function pathOnly(path: string) {
  return path.replace(/[?#].*$/, "").replace(/(.)\/$/, "$1");
}

/**
 * Whether a move stays on the same screen and changes only its query or
 * hash, such as opening a report section. The page then keeps its scroll
 * position rather than starting at the top.
 */
export function isSameScreen(from: string, to: string) {
  return pathOnly(from) === pathOnly(to);
}
