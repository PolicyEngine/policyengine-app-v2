/**
 * Each API v2 report page's re-run, followed or failed, kept for this
 * session by the page's own report. The page opened again shows it,
 * rather than nothing of a re-run under way.
 *
 * Nothing here is written to storage: what a session opened is not left
 * for the next person on this browser. Only report and run IDs and
 * messages are held, never what a report contains.
 */

/** A report page's re-run as this session last saw it. */
export type SessionPageRerun =
  /** Runs still calculating that the page follows, by report ID. */
  | { kind: 'followed'; runs: Record<string, string>; force: boolean; startedAt?: number }
  /** The failure the page shows over its earlier results, and how it was run. */
  | { kind: 'failed'; message: string; force: boolean };

const pageRerunsByPage = new Map<string, SessionPageRerun>();
const listenersByPage = new Map<string, Set<(pageRerun: SessionPageRerun) => void>>();
// The newest re-run request each page sent, numbered across the session.
const newestRequestByPage = new Map<string, number>();
let requestsSent = 0;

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
  /**
   * Numbers a re-run request the page is about to send. An answer to an
   * older request, from a page closed since and opened again, is then
   * left out (setFromRequest): the open page's own request replaced it.
   */
  startRequest(pageReportId: string): number {
    requestsSent += 1;
    newestRequestByPage.set(pageReportId, requestsSent);
    return requestsSent;
  },
  /** Keeps a request's answer, unless the page has sent a newer request since. */
  setFromRequest(pageReportId: string, request: number, pageRerun: SessionPageRerun): void {
    if (newestRequestByPage.get(pageReportId) === request) {
      sessionPageReruns.set(pageReportId, pageRerun);
    }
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

/** Forgets every page's re-runs: when a signed-in session ends, and between tests. */
export function forgetReportPageSessions(): void {
  pageRerunsByPage.clear();
  newestRequestByPage.clear();
}

/** Not built yet: which saved reports this tab has re-run by itself. */
export const sessionAutomaticReruns = {
  sent(_pageReportId: string): boolean {
    return false;
  },
  markSent(_pageReportId: string): void {},
};
