import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { V2PackageVersions } from '@/api/v2ReportRuns';
import { fetchV2WindowYear } from '@/api/v2Reports';
import type { ReportRerun } from '@/contexts/ReportRerunContext';
import { useV2PageRerun, type ReportRerunState } from '@/hooks/useV2PageRerun';
import { useIsAdminUser, useV2ReportRuns } from '@/hooks/useV2ReportRuns';
import { v2ReportQueryKeys, type V2PageReport } from '@/hooks/useV2Reports';
import {
  sessionAutomaticReruns,
  sessionPageReruns,
  type SessionPageRerun,
} from '@/libs/flagship/reportPageSession';
import { rerunOffer, type RerunOffer } from '@/libs/flagship/reportRunVersions';

export interface UseV2ReportPageRerunInput {
  countryId: string;
  /** The page's report: an economy report, or a budget window's. */
  reportId: string;
  /** That report as the page read it at the run it shows, once read. */
  report: V2PageReport | undefined;
  /**
   * The years a budget window's page reads, which are read at a re-run's
   * new run before the page switches to it, so they show at once.
   */
  readYears: readonly string[];
  /** Switches the page's reads to the runs given, by report ID. */
  setShownRuns: Dispatch<SetStateAction<Record<string, string>>>;
  /**
   * Whether the reader may run the report again: the owner of its saved
   * report may, a reader of someone else's shared link may not.
   */
  canRerun: boolean;
  /**
   * The owner's saved report (its record's ID), which this session keeps
   * the page's re-run under: two saved reports of one report each have
   * their own. None for a reader who isn't the owner, whose page keeps
   * and takes up no re-run.
   */
  sessionKey: string | undefined;
  /**
   * The saved report has no current run (one migrated from API v1, not
   * run since), its owner has opened it, and the page shows no run yet:
   * its first run starts, or joins one already under way, and the page
   * shows that run as soon as API v2 names it. Once the page shows a run,
   * a later re-run keeps it until the new run succeeds.
   */
  startFirstRun: boolean;
  /**
   * The owner's saved report, in their account, opened at its current run
   * (its link names no other), with policies API v2 has checked and found
   * runnable on the current model: if the run the page shows is out of
   * date, the page runs the report again by itself, once in this tab
   * (sessionAutomaticReruns), and keeps the results shown until the new
   * run succeeds.
   */
  automaticRerun: boolean;
  /**
   * Told the run the page switched to once a re-run (or a first run) has
   * succeeded, so it is saved as the saved report's current run.
   */
  onSwitched: (runId: string) => void;
}

export interface V2ReportPageRerun {
  /** The page's report's runs, for its run history. */
  runList: ReturnType<typeof useV2ReportRuns>;
  /** What the page offers about the run it shows. */
  offer: RerunOffer;
  /** The page's re-run, for its notice and ReportRerunContext. */
  reportRerun: ReportRerun;
}

/** Under a budget window's re-run, between its success and the switch. */
const READING_NEW_RESULTS = 'Loading the new results';
const NOT_THE_OWNER_MESSAGE = 'Only the owner of this saved report can run it again.';

/**
 * Everything an API v2 report page needs to run its report again: the
 * report's run list, what it offers about the run it shows (a re-run when
 * that run is out of date, or, for an admin, a forced recalculation), and
 * the re-run, of the page's one report (an economy report, or a budget
 * window, whose years are its own). Only a reader who may run the report
 * again gets a re-run (`canRerun`). Once the re-run's new run has
 * succeeded, the page's reads switch to it, a budget window's years read
 * at the new run first, and the page is told the run (`onSwitched`) to
 * save it as the saved report's current run. The page shows the run its
 * link or saved report names until then, and a failed re-run leaves it
 * there, with the failure. A saved report with no current run starts its
 * first run when its owner opens it (`startFirstRun`), shown at once. A
 * saved report whose current run is out of date is run again when its
 * owner opens it (`automaticRerun`), as its re-run would be.
 */
export function useV2ReportPageRerun({
  countryId,
  reportId,
  report,
  readYears,
  setShownRuns,
  canRerun,
  sessionKey,
  startFirstRun,
  automaticRerun,
  onSwitched,
}: UseV2ReportPageRerunInput): V2ReportPageRerun {
  const queryClient = useQueryClient();
  const reportIds = useMemo(() => [reportId], [reportId]);
  // A budget window's re-run between its success and the switch: its years
  // are being read at the new run, and the re-run still shows as running.
  const [switching, setSwitching] = useState<{
    runs: Record<string, string>;
    versions: V2PackageVersions | undefined;
    force: boolean;
    startedAt?: number;
    automatic: boolean;
  } | null>(null);
  // Set while the page writes its own re-run to the session, which its
  // own listener (below) then ignores.
  const writingOwnRerun = useRef(false);
  const keepRerun = useCallback(
    (pageRerun: SessionPageRerun) => {
      if (!sessionKey) {
        return;
      }
      writingOwnRerun.current = true;
      try {
        sessionPageReruns.set(sessionKey, pageRerun);
      } finally {
        writingOwnRerun.current = false;
      }
    },
    [sessionKey]
  );
  const switched = useRef(onSwitched);
  switched.current = onSwitched;
  // What this session kept of the page's re-run when it was last open, or
  // heard since from a re-run started before the page opened again: looked
  // up once the owner's saved report is known (`keptFor`).
  const kept = useRef<SessionPageRerun | undefined>(undefined);
  const [keptFor, setKeptFor] = useState<string | undefined>(undefined);
  // A failure kept from when the page was last open, shown over its
  // results until the reader runs the report again.
  const [keptFailure, setKeptFailure] = useState<{ message: string; force: boolean } | null>(null);

  // The page's newest re-run request, as the session numbered it: a page
  // closed and opened again sends its own, and the closed page's answer to
  // the older request is then left out rather than kept over it.
  const request = useRef<number | undefined>(undefined);
  const keepRequestAnswer = useCallback(
    (pageRerun: SessionPageRerun) => {
      if (!sessionKey || request.current === undefined) {
        keepRerun(pageRerun);
        return;
      }
      writingOwnRerun.current = true;
      try {
        sessionPageReruns.setFromRequest(sessionKey, request.current, pageRerun);
      } finally {
        writingOwnRerun.current = false;
      }
    },
    [sessionKey, keepRerun]
  );
  const isWindow = report?.kind === 'budget_window';
  const runList = useV2ReportRuns(countryId, report ? reportId : undefined);
  const isAdmin = useIsAdminUser();
  const pageRerun = useV2PageRerun({
    countryId,
    reportIds,
    currentVersions: report?.current_versions,
    // Kept for the session as soon as API v2 answers, even if the page
    // closed meanwhile: opened again, it follows these runs or shows this.
    onRerunStarted: ({ runs, force, startedAt, automatic }) =>
      keepRequestAnswer({ kind: 'followed', runs, force, startedAt, automatic }),
    onRerunRefused: ({ message, force }) => keepRequestAnswer({ kind: 'failed', message, force }),
    onRerunSucceeded: (runs, reports, { force, startedAt, automatic }) => {
      const newRunId = runs[reportId];
      // The run succeeded: nothing kept from before it still describes the page.
      kept.current = undefined;
      setKeptFailure(null);
      const switchRuns = () => {
        setShownRuns((current) => ({ ...current, ...runs }));
        setSwitching(null);
        if (newRunId) {
          switched.current(newRunId);
        }
      };
      if (!isWindow || !newRunId) {
        switchRuns();
        return;
      }
      setSwitching({
        runs,
        versions: reports[reportId]?.current_versions,
        force,
        startedAt,
        automatic,
      });
      // A window's years are read at the new run first, as its views read
      // them (useV2WindowYearEconomies), so none shows as calculating.
      void Promise.allSettled(
        readYears.map((year) =>
          queryClient.prefetchQuery({
            queryKey: v2ReportQueryKeys.windowYear(countryId, reportId, newRunId, Number(year)),
            queryFn: () => fetchV2WindowYear(countryId, reportId, Number(year), newRunId),
            staleTime: Infinity,
          })
        )
      ).then(switchRuns);
    },
  });
  // A re-run still calculating when the page was last open is followed
  // again: one kept then, or one answered since, by the page that started
  // it. A first run is followed before anything is read, and shown at once.
  const resumed = useRef(false);
  const [heardRerun, setHeardRerun] = useState(0);
  useEffect(() => {
    if (!sessionKey) {
      return;
    }
    const keptRerun = sessionPageReruns.get(sessionKey);
    kept.current = keptRerun;
    resumed.current = false;
    setKeptFailure(
      keptRerun?.kind === 'failed' ? { message: keptRerun.message, force: keptRerun.force } : null
    );
    setKeptFor(sessionKey);
    return sessionPageReruns.subscribe(sessionKey, (pageRerun) => {
      if (writingOwnRerun.current) {
        return;
      }
      kept.current = pageRerun;
      // A refusal of a request the page sent before it was opened again.
      if (pageRerun.kind === 'failed') {
        setKeptFailure({ message: pageRerun.message, force: pageRerun.force });
        return;
      }
      resumed.current = false;
      setKeptFailure(null);
      setHeardRerun((count) => count + 1);
    });
  }, [sessionKey]);
  const { follow, state: pageRerunState, rerun: pageRerunCall } = pageRerun;
  const keptKnown = !!sessionKey && keptFor === sessionKey;
  useEffect(() => {
    const followed = kept.current?.kind === 'followed' ? kept.current : undefined;
    if (!keptKnown || resumed.current || !followed || (!report && !startFirstRun)) {
      return;
    }
    resumed.current = true;
    follow(followed.runs, {
      versions: report?.current_versions,
      force: followed.force,
      startedAt: followed.startedAt,
      automatic: followed.automatic,
    });
  }, [keptKnown, report, startFirstRun, follow, heardRerun]);

  // Each request is numbered for the session first (see `request`).
  const sendRequest = useCallback(
    (options: { force: boolean; automatic?: boolean }) => {
      request.current = sessionKey ? sessionPageReruns.startRequest(sessionKey) : undefined;
      return pageRerunCall(options);
    },
    [sessionKey, pageRerunCall]
  );

  const switchingNow = !!switching;
  const rerun = useCallback(
    async (options: { force: boolean }) => {
      if (!canRerun) {
        throw new Error(NOT_THE_OWNER_MESSAGE);
      }
      // One at a time: a request sent now would be left out.
      if (switchingNow || pageRerunState.status === 'running') {
        return;
      }
      setKeptFailure(null);
      return sendRequest(options);
    },
    [sendRequest, switchingNow, canRerun, pageRerunState.status]
  );
  const state = useMemo<ReportRerunState>(
    () =>
      switching
        ? {
            status: 'running',
            force: switching.force,
            versions: switching.versions,
            detail: READING_NEW_RESULTS,
            startedAt: switching.startedAt,
            runs: switching.runs,
            automatic: switching.automatic,
          }
        : pageRerunState.status === 'idle' && keptFailure
          ? { status: 'failed', ...keptFailure }
          : pageRerunState,
    [switching, pageRerunState, keptFailure]
  );

  // The owner's saved report with no current run starts its first run when
  // the page shows no run, unless one is under way, failed, or was kept:
  // a run it follows is taken up above, and a failure it kept shows with a
  // way to try again. Back on the saved report after another run, with its
  // first run's save failed, it starts (and joins) the run again.
  const firstRunStarted = useRef(false);
  useEffect(() => {
    if (!startFirstRun) {
      firstRunStarted.current = false;
      return;
    }
    if (!keptKnown || firstRunStarted.current || kept.current || state.status !== 'idle') {
      return;
    }
    firstRunStarted.current = true;
    void sendRequest({ force: false }).catch(() => undefined);
  }, [startFirstRun, keptKnown, state.status, sendRequest]);

  // A first run shows as soon as API v2 names it, whether this page
  // started it or took it up again: there are no earlier results to keep.
  const runningRuns = state.status === 'running' ? state.runs : undefined;
  useEffect(() => {
    if (startFirstRun && runningRuns) {
      setShownRuns((current) => ({ ...current, ...runningRuns }));
    }
  }, [startFirstRun, runningRuns, setShownRuns]);

  // The re-run as this session keeps it: runs still calculating, or the
  // failure shown; nothing once the page shows the re-run's results.
  useEffect(() => {
    if (state.status === 'running') {
      if (state.runs) {
        keepRerun({
          kind: 'followed',
          runs: state.runs,
          force: state.force,
          startedAt: state.startedAt,
          automatic: state.automatic,
        });
      }
    } else if (state.status === 'failed') {
      keepRerun({ kind: 'failed', message: state.message, force: state.force });
    } else if (keptKnown && (kept.current?.kind !== 'followed' || resumed.current)) {
      // Kept until a re-run the page was following has been taken up again.
      sessionPageReruns.forget(sessionKey);
    }
  }, [state, sessionKey, keptKnown, keepRerun]);
  const offer: RerunOffer = report
    ? rerunOffer({ shownRun: report.run, currentVersions: report.current_versions, isAdmin })
    : { kind: 'none' };

  // The owner's saved report opened at a current run that is out of date
  // runs again by itself, once in this tab (Anthony's decision of
  // 2026-12-03), unless the page follows a re-run already or shows a
  // failure: kept from when it was last open, or its own.
  const outOfDate = offer.kind === 'out_of_date';
  useEffect(() => {
    if (
      !automaticRerun ||
      !outOfDate ||
      !keptKnown ||
      !sessionKey ||
      kept.current ||
      state.status !== 'idle' ||
      sessionAutomaticReruns.sent(sessionKey)
    ) {
      return;
    }
    sessionAutomaticReruns.markSent(sessionKey);
    void sendRequest({ force: false, automatic: true }).catch(() => undefined);
  }, [automaticRerun, outOfDate, keptKnown, sessionKey, state.status, sendRequest]);

  const reportRerun = useMemo<ReportRerun>(
    () => ({ state, rerun, canRerun }),
    [state, rerun, canRerun]
  );
  return { runList, offer, reportRerun };
}
