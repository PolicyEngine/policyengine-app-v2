/**
 * Each API v2 report page's re-run, followed or failed, kept for this
 * session by the page's own report. The page opened again shows it,
 * rather than nothing of a re-run under way.
 *
 * Nothing here is written to storage: what a session opened is not left
 * for the next person on this browser. Only report and run IDs and
 * messages are held, never what a report contains.
 */

import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import type { HouseholdAtRun } from '@/libs/flagship/reportHouseholdRunMoves';

/** A report page's re-run as this session last saw it. */
export type SessionPageRerun =
  /**
   * Runs still calculating that the page follows, by report ID; `automatic`
   * when the page started the re-run by itself, as its owner opened it, and
   * `fromLink` the run the page's link named (`?run=`) when the re-run
   * was sent, null when it named none. For a saved report whose owner
   * chooses its current run it is the run the link showed (its `?run=`,
   * else its current run).
   */
  | {
      kind: 'followed';
      runs: Record<string, string>;
      force: boolean;
      startedAt?: number;
      automatic?: boolean;
      fromLink?: string | null;
    }
  /** The failure the page shows over its earlier results, and how it was run. */
  | { kind: 'failed'; message: string; force: boolean };

/**
 * What a page's re-run is kept under for this session: the reader's saved
 * report with the report it names. Its owner's change makes it name
 * another report, whose page starts with nothing kept, whatever becomes of
 * a re-run of the earlier one.
 */
export function savedReportSessionKey({
  id,
  reportId,
}: Pick<FlagshipReportRecord, 'id' | 'reportId'>): string {
  return `${id}/${reportId ?? ''}`;
}

const pageRerunsByPage = new Map<string, SessionPageRerun>();
// The saved reports whose page has re-run them by itself in this tab: the
// request, numbered across the session, and whether API v2 has answered it.
const automaticRerunsSent = new Map<string, { request: number; answered: boolean }>();
let automaticRequestsSent = 0;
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

/**
 * The saved reports whose page has re-run them by itself because their
 * current run was out of date: at most once per saved report until the
 * tab is reloaded or closed, or the owner signs out (Anthony's decision of
 * 2026-12-03), whatever the re-run answered. A failed one shows its
 * failure, kept above, when the page is opened again in the tab; one API
 * v2 hasn't answered yet shows as starting there, with nothing to click.
 */
export const sessionAutomaticReruns = {
  sent(pageReportId: string): boolean {
    return automaticRerunsSent.has(pageReportId);
  },
  /** Sent, and API v2 hasn't answered it yet. */
  awaitingAnswer(pageReportId: string): boolean {
    const sent = automaticRerunsSent.get(pageReportId);
    return !!sent && !sent.answered;
  },
  /** Records the request about to be sent, and answers its number. */
  markSent(pageReportId: string): number {
    automaticRequestsSent += 1;
    automaticRerunsSent.set(pageReportId, { request: automaticRequestsSent, answered: false });
    return automaticRequestsSent;
  },
  /**
   * API v2 answered the request numbered `request` (its runs, or a refusal,
   * are kept above). An answer to a request from before the session was
   * forgotten, as on sign-out, leaves a newer one unanswered.
   */
  markAnswered(pageReportId: string, request: number): void {
    const sent = automaticRerunsSent.get(pageReportId);
    if (sent?.request === request) {
      automaticRerunsSent.set(pageReportId, { request, answered: true });
    }
  },
};

// The households each page's latest re-run read as it started, at their
// saved runs then, by the page's saved report: a page opened again while
// the re-run calculates holds its household runs with them.
const rerunHouseholdsByPage = new Map<string, readonly HouseholdAtRun[]>();

/** The households a page's latest re-run read as it started (useV2HeldHouseholdRuns). */
export const sessionRerunHouseholds = {
  get(pageReportId: string): readonly HouseholdAtRun[] {
    return rerunHouseholdsByPage.get(pageReportId) ?? [];
  },
  set(pageReportId: string, households: readonly HouseholdAtRun[]): void {
    rerunHouseholdsByPage.set(pageReportId, households);
  },
};

/** Forgets every page's re-runs: when a signed-in session ends, and between tests. */
export function forgetReportPageSessions(): void {
  pageRerunsByPage.clear();
  rerunHouseholdsByPage.clear();
  newestRequestByPage.clear();
  automaticRerunsSent.clear();
}
