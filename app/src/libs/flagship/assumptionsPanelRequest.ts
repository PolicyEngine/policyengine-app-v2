/**
 * A request, from the report page's Adjust panel, that Build open its
 * model assumptions panel with the search ready. "Add model assumptions"
 * there takes the reform to Build, as Edit in Build does, and asks for
 * the panel; Build takes the request once, when it opens. Page-session UI
 * state: never persisted with the draft.
 */
let requested = false;

export function requestAssumptionsPanel(): void {
  requested = true;
}

/** Whether the panel was asked for since Build last opened; answers true once per request. */
export function takeAssumptionsPanelRequest(): boolean {
  const answer = requested;
  requested = false;
  return answer;
}
