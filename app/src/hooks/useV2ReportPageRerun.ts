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
import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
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
import type { LinkedHouseholdReport } from '@/libs/flagship/v2ReportRerun';

export interface UseV2ReportPageRerunInput {
  countryId: string;
  /** The page's report: an economy report, a budget window's, or a household report. */
  reportId: string;
  /** That report as the page read it at the run it shows, once read. */
  report: V2PageReport | V2HouseholdReportItem | undefined;
  /**
   * A household report's page: the variables it reads, which a re-run's
   * new run calculates (none listed: every variable). None for an economy
   * report's or a budget window's page.
   */
  householdVariables?: readonly string[];
  /**
   * An economy report's page, for its owner: reads the household reports
   * linked to the report (its Household tab's), as each re-run starts, so
   * they run again with it (useV2PageRerun's `linkedHouseholds`).
   */
  linkedHouseholds?: () => Promise<readonly LinkedHouseholdReport[]>;
  /**
   * Given the linked household reports' new runs, by report ID, and the
   * report's own new run, once a re-run that ran them has succeeded, to
   * save each as its household's current run (or, for a saved report
   * whose owner chooses its current run, to hold them until that new run
   * is shown on the link). The page switches to the re-run's results once
   * it settles, so they switch together.
   */
  saveLinkedRuns?: (runs: Record<string, string>, reportRunId: string | undefined) => Promise<void>;
  /**
   * The years a budget window's page reads, which are read at a re-run's
   * new run before the page switches to it, so they show at once.
   */
  readYears: readonly string[];
  /** Switches the page's reads to the runs given, by report ID. */
  setShownRuns: Dispatch<SetStateAction<Record<string, string>>>;
  /**
   * Whether the reader may run the report again: the owner of its saved
   * report may, a reader of someone else's shared link may not, and nobody
   * may while the report's policies are being checked against the current
   * model or once they are found to set parameters it no longer has.
   */
  canRerun: boolean;
  /**
   * What this session keeps the page's re-run under; none, and the page
   * keeps and takes up no re-run. The household report page passes the
   * owner's saved report with the report it names (savedReportSessionKey),
   * so two saved reports of one report each have their own, and one its
   * owner has changed starts with none. The economy report page passes the
   * same, or, where there is none (a reader who isn't the owner, or the
   * owner's page before their saved report is read) and the report has no
   * run, the page's link with the report it names, so the first run the
   * page starts is kept under it.
   */
  sessionKey: string | undefined;
  /**
   * The report has no current run (a saved report migrated from API v1,
   * not run since, or a report with no run at all) and the page shows no
   * run yet: its first run starts, or joins one already under way, and the
   * page shows that run as soon as API v2 names it. The economy report
   * page sets it for any reader, the household report page only for the
   * owner. Only the owner's page then saves that run as the saved report's
   * current one (`onSwitched`). Once the page shows a run, a later re-run
   * keeps it until the new run succeeds.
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
   * The run the page's link names (`?run=`), if any, compared when a
   * re-run succeeds: a reader who opens another run by its link while a
   * re-run calculates stays on it when the re-run succeeds. A saved report
   * whose owner chooses its current run passes the run its link shows
   * (its `?run=`, else its current run), so making another run current
   * also counts as moving on.
   */
  linkRunId: string | null;
  /**
   * Told the run a re-run (or a first run) ended on once it has succeeded,
   * so it is saved as the saved report's current run: the run the page
   * switched to, or, when the reader opened another run meanwhile, a run
   * the page doesn't show (`leaveLink`), so the link stays on theirs.
   */
  onSwitched: (runId: string, options?: { leaveLink?: boolean }) => void;
}

export interface V2ReportPageRerun {
  /** The page's report's runs, for its run history. */
  runList: ReturnType<typeof useV2ReportRuns>;
  /** What the page offers about the run it shows. */
  offer: RerunOffer;
  /** The page's re-run, for its notice and ReportRerunContext. */
  reportRerun: ReportRerun;
  /**
   * A re-run calculates, and the reader has since opened another run by
   * its link: the page stays on that run when the re-run succeeds.
   */
  openedOtherRun: boolean;
}

/**
 * Under a re-run between its success and the switch, while a budget
 * window's years are read at its new run, or the linked households are
 * saved at theirs.
 */
const READING_NEW_RESULTS = 'Loading the new results';
const NOT_THE_OWNER_MESSAGE = 'Only the owner of this saved report can run it again.';

/**
 * Everything an API v2 report page needs to run its report again: the
 * report's run list, what it offers about the run it shows (a re-run when
 * that run is out of date, or, for an admin, a forced recalculation), and
 * the re-run, of the page's one report (an economy report, with the
 * household reports linked to it, a budget window, whose years are its
 * own, or a household report, whose new run calculates the variables its
 * page reads). Only a reader who may run the report again gets a re-run
 * (`canRerun`). Once the re-run's new runs have succeeded, the page's
 * reads switch to them, a budget window's years read at the new run
 * first and the linked households saved at theirs (`saveLinkedRuns`, which
 * holds them unsaved instead for a saved report whose owner chooses its
 * current run), and the page is told its report's run (`onSwitched`) to
 * save it as the saved report's current run, or, for such a report, to
 * show it at its own link and ask. The page shows the run its
 * link or saved report names until then, and a failed re-run leaves it
 * there, with the failure. A report with no current run starts its first
 * run when any reader opens an economy report's page, or the owner a
 * household report's (`startFirstRun`), shown at once. A
 * saved report whose current run is out of date is run again when its
 * owner opens it (`automaticRerun`), as its re-run would be.
 */
export function useV2ReportPageRerun({
  countryId,
  reportId,
  report,
  householdVariables,
  linkedHouseholds,
  saveLinkedRuns,
  readYears,
  setShownRuns,
  canRerun,
  sessionKey,
  startFirstRun,
  automaticRerun,
  linkRunId,
  onSwitched,
}: UseV2ReportPageRerunInput): V2ReportPageRerun {
  const queryClient = useQueryClient();
  const reportIds = useMemo(() => [reportId], [reportId]);
  const householdVariablesById = useMemo(
    () => (householdVariables ? { [reportId]: householdVariables } : undefined),
    [reportId, householdVariables]
  );
  // A re-run between its success and the switch: a budget window's years
  // are being read at the new run, or the linked households saved at
  // theirs, and the re-run still shows as running.
  const [switching, setSwitching] = useState<{
    runs: Record<string, string>;
    versions: V2PackageVersions | undefined;
    force: boolean;
    startedAt?: number;
    automatic: boolean;
  } | null>(null);
  // The run the page's link names, as of this render, and as of when the
  // page sent its re-run (or as kept with a re-run the page took up): a
  // reader whose link changed between the two opened another run meanwhile.
  const linkRunNow = useRef(linkRunId);
  linkRunNow.current = linkRunId;
  const rerunFromLink = useRef<string | null>(null);
  const linkMovedSinceRerun = useCallback(() => linkRunNow.current !== rerunFromLink.current, []);
  // The page has sent or taken up a re-run since it was opened: it then
  // runs nothing by itself, whatever run it shows afterwards.
  const rerunThisVisit = useRef(false);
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
  const saveLinked = useRef(saveLinkedRuns);
  saveLinked.current = saveLinkedRuns;
  // What this session kept of the page's re-run when it was last open, or
  // heard since from a re-run started before the page opened again: looked
  // up once the page has a session key (`keptFor`).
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
    householdVariables: householdVariablesById,
    linkedHouseholds,
    currentVersions: report?.current_versions,
    // Kept for the session as soon as API v2 answers, even if the page
    // closed meanwhile: opened again, it follows these runs or shows this.
    onRerunStarted: ({ runs, force, startedAt, automatic }) =>
      keepRequestAnswer({
        kind: 'followed',
        runs,
        force,
        startedAt,
        automatic,
        fromLink: rerunFromLink.current,
      }),
    onRerunRefused: ({ message, force }) => keepRequestAnswer({ kind: 'failed', message, force }),
    onRerunSucceeded: (runs, reports, { force, startedAt, automatic }) => {
      const newRunId = runs[reportId];
      // The run succeeded: nothing kept from before it still describes the page.
      kept.current = undefined;
      setKeptFailure(null);
      // The linked households' new runs are saved as theirs whatever run
      // the page then shows, as the report's own is (or held with it, for
      // a saved report whose owner chooses its current run).
      const linkedRuns = Object.fromEntries(
        Object.entries(runs).filter(([runReportId]) => runReportId !== reportId)
      );
      const linkedSaved =
        Object.keys(linkedRuns).length > 0 ? saveLinked.current?.(linkedRuns, newRunId) : undefined;
      // The reader opened another run by its link meanwhile (also while a
      // window's years are read): the page stays on it, and the new run is
      // saved as current, leaving the link alone.
      const keepOpenedRun = () => {
        setSwitching(null);
        if (newRunId) {
          switched.current(newRunId, { leaveLink: true });
        }
      };
      if (linkMovedSinceRerun()) {
        keepOpenedRun();
        return;
      }
      const switchRuns = () => {
        if (linkMovedSinceRerun()) {
          keepOpenedRun();
          return;
        }
        setShownRuns((current) => ({ ...current, ...runs }));
        setSwitching(null);
        if (newRunId) {
          switched.current(newRunId);
        }
      };
      // A window's years are read at the new run first, as its views read
      // them (useV2WindowYearEconomies), so none shows as calculating; and
      // the linked households are saved (or held) at their new runs first,
      // so they show with the report's.
      const windowYearReads =
        isWindow && newRunId
          ? readYears.map((year) =>
              queryClient.prefetchQuery({
                queryKey: v2ReportQueryKeys.windowYear(countryId, reportId, newRunId, Number(year)),
                queryFn: () => fetchV2WindowYear(countryId, reportId, Number(year), newRunId),
                staleTime: Infinity,
              })
            )
          : [];
      const beforeSwitch = [...windowYearReads, ...(linkedSaved ? [linkedSaved] : [])];
      if (beforeSwitch.length === 0) {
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
      void Promise.allSettled(beforeSwitch).then(switchRuns);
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
    rerunThisVisit.current = false;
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
    rerunThisVisit.current = true;
    rerunFromLink.current = followed.fromLink ?? null;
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
      rerunFromLink.current = linkRunNow.current;
      rerunThisVisit.current = true;
      return pageRerunCall(options);
    },
    [sessionKey, pageRerunCall]
  );

  const switchingNow = !!switching;
  // A re-run this page sent by itself before it was closed and opened
  // again, which API v2 hasn't answered yet: it shows as starting, and its
  // answer is taken up above once kept.
  const awaitingAutomatic =
    !!sessionKey &&
    keptKnown &&
    !kept.current &&
    pageRerunState.status === 'idle' &&
    !keptFailure &&
    sessionAutomaticReruns.awaitingAnswer(sessionKey);
  const rerun = useCallback(
    async (options: { force: boolean }) => {
      if (!canRerun) {
        throw new Error(NOT_THE_OWNER_MESSAGE);
      }
      // One at a time: a request sent now would be left out.
      if (switchingNow || awaitingAutomatic || pageRerunState.status === 'running') {
        return;
      }
      setKeptFailure(null);
      return sendRequest(options);
    },
    [sendRequest, switchingNow, awaitingAutomatic, canRerun, pageRerunState.status]
  );
  const shownVersions = report?.current_versions;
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
          : awaitingAutomatic
            ? { status: 'running', force: false, versions: shownVersions, automatic: true }
            : pageRerunState,
    [switching, pageRerunState, keptFailure, awaitingAutomatic, shownVersions]
  );

  // A report with no current run starts its first run on any reader's page
  // when the page shows no run, unless one is under way, failed, or was kept:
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
          fromLink: rerunFromLink.current,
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
  // failure: kept from when it was last open, or its own. A page that has
  // sent or taken up a re-run since it opened runs nothing by itself, even
  // when the run it then shows is out of date too.
  const outOfDate = offer.kind === 'out_of_date';
  useEffect(() => {
    if (
      !automaticRerun ||
      !outOfDate ||
      !keptKnown ||
      !sessionKey ||
      kept.current ||
      rerunThisVisit.current ||
      state.status !== 'idle' ||
      sessionAutomaticReruns.sent(sessionKey)
    ) {
      return;
    }
    const automaticRequest = sessionAutomaticReruns.markSent(sessionKey);
    void sendRequest({ force: false, automatic: true })
      .catch(() => undefined)
      .finally(() => sessionAutomaticReruns.markAnswered(sessionKey, automaticRequest));
  }, [automaticRerun, outOfDate, keptKnown, sessionKey, state.status, sendRequest]);

  const reportRerun = useMemo<ReportRerun>(
    () => ({ state, rerun, canRerun }),
    [state, rerun, canRerun]
  );
  return {
    runList,
    offer,
    reportRerun,
    openedOtherRun: state.status === 'running' && linkRunId !== rerunFromLink.current,
  };
}
