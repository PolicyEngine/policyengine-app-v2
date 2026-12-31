import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useStore } from 'react-redux';
import { reportPath, type FlagshipReportRecord } from '@/api/flagshipReportStore';
import { useAppNavigate } from '@/contexts/NavigationContext';
import {
  cacheSharedReport,
  savedReportQueryKeys,
  useFlagshipReportStore,
  useReformStore,
  useReportRecordQuery,
} from '@/hooks/useFlagshipStores';
import {
  findReportCopy,
  saveReportCopy,
  type ReportCopySource,
  type SavedReportCopy,
} from '@/libs/flagship/reportCopy';
import { announceReportCopy } from '@/libs/flagship/reportCopyNotice';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';
import type { RootState } from '@/store';

export interface ReportCopyState {
  /**
   * Whether the page offers "Save to my reports": the reader's saved work
   * is in the PolicyEngine API (signed in, or signed out in the US or UK)
   * and the link's user-report association isn't theirs.
   */
  offered: boolean;
  /**
   * Whether the cover shows ReportCopyButton: offered, and the reader's
   * user-report associations read, or failed to be read ("Try again").
   * Pages pass the button to ReportView only then; the cover keeps the
   * button's row at its height either way.
   */
  shown: boolean;
  /**
   * The reader's copy of the report: their user-report association naming
   * the same report (on the API v2 routes at any run; see findReportCopy),
   * other than an archived one; null when they have none, or until their
   * list is read.
   */
  existingCopy: FlagshipReportRecord | null;
  /** True while the reader's user-report associations are read. */
  checking: boolean;
  /**
   * The reader's user-report associations could not be read, so a copy
   * they may already have can't be looked for: nothing is saved then.
   */
  checkFailed: boolean;
  /** Reads the reader's user-report associations again, after checkFailed. */
  checkAgain: () => void;
  /**
   * A save of this same copy is being made ("Saving…"). The page stays
   * mounted when only `?run=` changes, so a save of another run, or of
   * another link, doesn't count here; see savePending.
   */
  saving: boolean;
  /**
   * Any save is being made, perhaps of another run or another link:
   * nothing else can be saved until it ends.
   */
  savePending: boolean;
  /**
   * The last save, of this same copy, failed; another click tries again.
   * A failed save of another run, or of another link, doesn't count.
   */
  failed: boolean;
  /** Saves the reader's copy, then opens it. */
  save: () => void;
  /** Opens the reader's copy they already have. */
  openExisting: () => void;
}

/**
 * Whether a save made from `saved` was for the copy `source` would make: the
 * same shared user-report association, report, run and budget window.
 */
function isSameCopy(saved: ReportCopySource, source: ReportCopySource): boolean {
  return (
    saved.shared.id === source.shared.id &&
    saved.target.apiReportId === source.target.apiReportId &&
    saved.target.reportId === source.target.reportId &&
    saved.target.reportRunId === source.target.reportRunId &&
    saved.target.budgetWindowYears === source.target.budgetWindowYears
  );
}

/**
 * "Save to my reports" for a report someone shared (`link`, a user-report
 * association's ID). Offered once the reader's own row by that ID is read
 * and isn't there; the reader's list of user-report associations is then
 * read to find a copy they already have. `source` is what a copy is made
 * from; null until the page knows it, and then nothing is offered.
 */
export function useReportCopy(
  link: string | undefined,
  source: ReportCopySource | null
): ReportCopyState {
  const { store: reportStore, isAccount, scope } = useFlagshipReportStore();
  const reformStore = useReformStore();
  const queryClient = useQueryClient();
  const appStore = useStore<RootState>();
  const nav = useAppNavigate();
  const ownRecord = useReportRecordQuery(isAccount ? link : undefined);
  const offered = isAccount && !!source && ownRecord.isSuccess && ownRecord.data === null;
  const countryId = source?.countryId ?? '';

  // The same list as Your reforms reads, so saving refreshes both.
  const readerReports = useQuery({
    queryKey: flagshipReportQueryKeys.mine(scope, countryId),
    queryFn: () => reportStore.findMine(countryId),
    enabled: offered,
  });
  const existingCopy =
    offered && source && readerReports.data
      ? findReportCopy(readerReports.data, source.target)
      : null;

  const saveMutation = useMutation({
    mutationFn: (copySource: ReportCopySource) =>
      saveReportCopy(copySource, {
        reportStore,
        reformStore,
        currentLaw: appStore.getState().metadata.parameters,
      }),
    onSuccess: ({ copy, reform }: SavedReportCopy) => {
      queryClient.invalidateQueries({ queryKey: flagshipReportQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: ['reforms'] });
      // The copy's page then knows the reader owns it without reading it back.
      queryClient.setQueryData([...savedReportQueryKeys.record, scope, copy.id], copy);
      cacheSharedReport(queryClient, copy.countryId, copy);
      announceReportCopy({ copyId: copy.id, reformLabel: reform?.label ?? null });
      nav.push(reportPath(copy.countryId, copy));
    },
  });

  const checking = offered && readerReports.isPending;
  /** Whether a save's source (its mutation variables) names the copy the page offers now. */
  const isThisCopy = (saved: ReportCopySource | undefined) =>
    !!source && !!saved && isSameCopy(saved, source);

  return {
    offered,
    shown: offered && !checking,
    existingCopy,
    checking,
    checkFailed: offered && readerReports.isError && !readerReports.data,
    checkAgain: () => {
      void readerReports.refetch();
    },
    saving: saveMutation.isPending && isThisCopy(saveMutation.variables),
    savePending: saveMutation.isPending,
    failed: saveMutation.isError && isThisCopy(saveMutation.variables),
    save: () => {
      if (source && !saveMutation.isPending) {
        saveMutation.mutate(source);
      }
    },
    openExisting: () => {
      if (existingCopy) {
        nav.push(reportPath(existingCopy.countryId, existingCopy));
      }
    },
  };
}
