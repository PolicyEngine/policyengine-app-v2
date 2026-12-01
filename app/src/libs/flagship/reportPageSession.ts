/**
 * What each API v2 report page shows, kept for this session by the page's
 * own report: the run it reads its report by, and its re-run, followed or
 * failed. The page opened again shows the same, rather than its first
 * visit's cached reads or nothing of a re-run under way.
 *
 * Nothing here is written to storage: what a session opened is not left
 * for the next person on this browser. Only report and run IDs and
 * messages are held, never what a report contains.
 */

const shownRunsByPage = new Map<string, Record<string, string>>();

/** The run a report page reads its report by, by report ID. */
export const sessionShownRuns = {
  get(pageReportId: string): Record<string, string> | undefined {
    return shownRunsByPage.get(pageReportId);
  },
  set(pageReportId: string, shownRuns: Record<string, string>): void {
    shownRunsByPage.set(pageReportId, shownRuns);
  },
};

/** A report page's re-run as this session last saw it. */
export type SessionPageRerun =
  /** Runs still calculating that the page follows, by report ID. */
  | { kind: 'followed'; runs: Record<string, string>; force: boolean; startedAt?: number }
  /** The failure the page shows over its earlier results, and how it was run. */
  | { kind: 'failed'; message: string; force: boolean };

const pageRerunsByPage = new Map<string, SessionPageRerun>();
const listenersByPage = new Map<string, Set<(pageRerun: SessionPageRerun) => void>>();

/**
 * A report page's re-run. A page open on the report hears each change: a
 * re-run the page started before it was opened again, answered since,
 * is followed by the page now open.
 */
export const sessionPageReruns = {
  get(pageReportId: string): SessionPageRerun | undefined {
    return pageRerunsByPage.get(pageReportId);
  },
  set(pageReportId: string, pageRerun: SessionPageRerun): void {
    pageRerunsByPage.set(pageReportId, pageRerun);
    listenersByPage.get(pageReportId)?.forEach((listener) => listener(pageRerun));
  },
  forget(pageReportId: string): void {
    pageRerunsByPage.delete(pageReportId);
  },
  /** Hears each change to the page's re-run; answers the call that stops it. */
  subscribe(pageReportId: string, listener: (pageRerun: SessionPageRerun) => void): () => void {
    const listeners = listenersByPage.get(pageReportId) ?? new Set();
    listeners.add(listener);
    listenersByPage.set(pageReportId, listeners);
    return () => {
      listeners.delete(listener);
    };
  },
};

/** Forgets every page's runs and re-runs: when a signed-in session ends, and between tests. */
export function forgetReportPageSessions(): void {
  shownRunsByPage.clear();
  pageRerunsByPage.clear();
}
