import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  pathWithReportRun,
  REPORT_RUN_PARAM,
  type FlagshipReportRecord,
} from '@/api/flagshipReportStore';
import { useAppLocation } from '@/contexts/LocationContext';
import { useAppNavigate } from '@/contexts/NavigationContext';
import {
  savedReportQueryKeys,
  setSharedReportRun,
  useFlagshipReportStore,
} from '@/hooks/useFlagshipStores';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';

/** The run a page's query string names (`?run=`); an empty one names none. */
const linkRunOf = (search: string) => new URLSearchParams(search).get(REPORT_RUN_PARAM) || null;

export interface UseV2SaveCurrentRunInput {
  countryId: string;
  /** The page's link: the saved report's ID, or, without an account, the v2 report's own. */
  link: string;
  /** The reader's own saved report the page shows; none for a reader who isn't its owner. */
  record: FlagshipReportRecord | null;
  /** The run the page shows as the saved report's current run; the record's when absent. */
  currentRunId?: string | null;
}

export interface V2SaveCurrentRun {
  /**
   * Saves a run as the one the saved report shows, and moves the link to
   * it, unless `leaveLink`: the reader opened another run meanwhile.
   */
  save: (reportRunId: string, options?: { leaveLink?: boolean }) => void;
  /** The run that could not be saved, until it is; none when nothing failed. */
  failedRunId: string | null;

  /**
   * Saves the run that could not be saved again, as it was first saved,
   * or leaving the link alone (`leaveLink`) when the page no longer shows it.
   */
  retry: (options?: { leaveLink?: boolean }) => void;
  /** The run being saved now, until its save ends; none otherwise. */
  savingRunId: string | null;
  /**
   * Moves the link to a run without saving it (`?run=`): the re-run of a
   * saved report whose owner chooses its current run, which stays as it
   * is. Left alone once the page has closed or the reader has moved on.
   */
  showRun: (reportRunId: string) => void;
}

/**
 * Saves the run a re-run (or a saved report's first run) ended on as the
 * saved report's current run, once it has succeeded. With an account the
 * owner's row stores it (`current_run_id`, through the store's update),
 * so the row's link opens on it: a `?run=` in the URL is dropped. Without
 * one, this browser's record names it, and so does the link's `?run=`,
 * as nothing outside this browser stores it. A run the saved report
 * already shows (the one last saved here, until its record is read again)
 * is not saved again; only the link moves. A save that
 * fails is kept until `retry` saves it. One that ends after the page has
 * closed, or after the reader opened another run, still saves the run,
 * but leaves the URL alone: the reader has moved on. Other parameters the
 * reader changed meanwhile, such as `?tab=`, are kept. A saved report whose
 * owner chooses its current run keeps it through a re-run: `showRun` moves
 * the link to the new run (`?run=`) and saves nothing, until the owner
 * saves it.
 */
export function useV2SaveCurrentRun({
  countryId,
  link,
  record,
}: UseV2SaveCurrentRunInput): V2SaveCurrentRun {
  const queryClient = useQueryClient();
  const { store, isAccount } = useFlagshipReportStore();
  const { pathname, search } = useAppLocation();
  const nav = useAppNavigate();
  const [failedSave, setFailedSave] = useState<{ runId: string; leaveLink: boolean } | null>(null);
  const [savingRunId, setSavingRunId] = useState<string | null>(null);
  // Only the newest save's outcome counts: an older one answering later
  // must not show a failure for a run the report no longer shows.
  const latestSave = useRef(0);
  // The run this page last saved, with the run its record named then. Until
  // the record is read again (and names another run), the saved report
  // shows the saved run, whatever the record still says.
  const lastSaved = useRef<{ recordRunId: string | null | undefined; runId: string } | null>(null);
  const pageOpen = useRef(true);
  // Where the page is now: a save that ends after the reader went elsewhere
  // (another run, another tab) leaves their choice alone.
  const location = useRef({ pathname, search });
  location.current = { pathname, search };
  useEffect(() => {
    pageOpen.current = true;
    return () => {
      pageOpen.current = false;
    };
  }, []);

  const save = useCallback(
    (reportRunId: string, { leaveLink = false }: { leaveLink?: boolean } = {}) => {
      if (!record) {
        return;
      }
      const saveNumber = ++latestSave.current;
      setFailedSave(null);
      const moveLink = () => {
        if (leaveLink) {
          return;
        }
        // The reader opened another run or page meanwhile: leave it. Another
        // tab of the same run is still this run's page.
        const now = location.current;
        const moved = now.pathname !== pathname || linkRunOf(now.search) !== linkRunOf(search);
        if (!pageOpen.current || moved || saveNumber !== latestSave.current) {
          return;
        }
        const wantedRunId = isAccount ? null : reportRunId;
        if (linkRunOf(now.search) !== wantedRunId) {
          nav.replace(pathWithReportRun(now.pathname, now.search, wantedRunId));
        }
      };
      const savedRunId =
        lastSaved.current && lastSaved.current.recordRunId === record.reportRunId
          ? lastSaved.current.runId
          : record.reportRunId;
      if (savedRunId === reportRunId) {
        setSavingRunId(null);
        moveLink();
        return;
      }
      setSavingRunId(reportRunId);
      void store
        .update(record.id, { reportRunId })
        .then(() => {
          lastSaved.current = { recordRunId: record.reportRunId, runId: reportRunId };
          if (isAccount) {
            setSharedReportRun(queryClient, countryId, link, reportRunId);
          }
          void queryClient.invalidateQueries({ queryKey: savedReportQueryKeys.record });
          void queryClient.invalidateQueries({ queryKey: flagshipReportQueryKeys.all });
          moveLink();
        })
        .catch(() => {
          if (saveNumber === latestSave.current) {
            setFailedSave({ runId: reportRunId, leaveLink });
          }
        })
        .finally(() => {
          if (saveNumber === latestSave.current && pageOpen.current) {
            setSavingRunId(null);
          }
        });
    },
    [record, store, isAccount, queryClient, countryId, link, search, pathname, nav]
  );

  // Saved again as it was first, unless the page says to leave the link.
  const retry = useCallback(
    (options: { leaveLink?: boolean } = {}) => {
      if (failedSave) {
        save(failedSave.runId, { leaveLink: options.leaveLink ?? failedSave.leaveLink });
      }
    },
    [failedSave, save]
  );

  const showRun = useCallback(
    (reportRunId: string) => {
      const now = location.current;
      const moved = now.pathname !== pathname || linkRunOf(now.search) !== linkRunOf(search);
      if (!pageOpen.current || moved || linkRunOf(now.search) === reportRunId) {
        return;
      }
      nav.replace(pathWithReportRun(now.pathname, now.search, reportRunId));
    },
    [pathname, search, nav]
  );

  return {
    save,
    failedRunId: failedSave?.runId ?? null,
    retry,
    savingRunId,
    showRun,
  };
}
