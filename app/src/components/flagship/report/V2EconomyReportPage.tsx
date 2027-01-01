import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector, useStore } from 'react-redux';
import { pathWithReportRun, REPORT_RUN_PARAM } from '@/api/flagshipReportStore';
import { ApiReportHouseholdStore, type OwnedReportHousehold } from '@/api/reportHouseholdStore';
import { isAccountId } from '@/api/v2Associations';
import { NOT_RUN_MESSAGE, V2_CURRENT_LAW_POLICY_ID, windowYearRun } from '@/api/v2Reports';
import SavedHouseholdPicker from '@/components/flagship/household/SavedHouseholdPicker';
import MissingParametersNotice from '@/components/flagship/MissingParametersNotice';
import PublishReportButton from '@/components/flagship/publishedReport/PublishReportButton';
import { populationLabel, reportPlaceLabel } from '@/components/flagship/reform/PopulationPicker';
import AllYearsView from '@/components/flagship/report/AllYearsView';
import ArchivedReportNotice, {
  ArchiveReportButton,
} from '@/components/flagship/report/ArchivedReportNotice';
import EconomyRunHistory from '@/components/flagship/report/EconomyRunHistory';
import type { ReportHouseholdsSource } from '@/components/flagship/report/household/HouseholdImpactSection';
import LinkHouseholdsSwitch from '@/components/flagship/report/household/LinkHouseholdsSwitch';
import LeadError from '@/components/flagship/report/LeadError';
import PythonCodeBlock from '@/components/flagship/report/PythonCodeBlock';
import RecalculateButton from '@/components/flagship/report/RecalculateButton';
import ReportCalculationError from '@/components/flagship/report/ReportCalculationError';
import ReportCopyButton from '@/components/flagship/report/ReportCopyButton';
import ReportCopySavedNotice from '@/components/flagship/report/ReportCopySavedNotice';
import ReportCover from '@/components/flagship/report/ReportCover';
import ReportLoadError from '@/components/flagship/report/ReportLoadError';
import ReportRunNotices from '@/components/flagship/report/ReportRunNotices';
import ReportView from '@/components/flagship/report/ReportView';
import ReportYearSwitcher, { ALL_YEARS } from '@/components/flagship/report/ReportYearSwitcher';
import RunProgress, {
  RunLoading,
  runStartedAt,
  RunWait,
} from '@/components/flagship/report/RunProgress';
import { leadsWithStateRevenue } from '@/components/flagship/ReportContents';
import { EmptyState, ErrorState } from '@/components/flagship/states';
import { Group, Stack, Switch, Text } from '@/components/ui';
import { getDurationForRegion } from '@/constants/calculationDurations';
import { useAppLocation } from '@/contexts/LocationContext';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { ReportRerunContext } from '@/contexts/ReportRerunContext';
import {
  REPORT_CHART_PARAM,
  SharedChartProvider,
  type SharedChartPage,
} from '@/contexts/SharedChartContext';
import { V2BudgetWindowContext, V2BudgetWindowRunContext } from '@/contexts/V2BudgetWindowContext';
import { V2ShownReportContext } from '@/contexts/V2ShownReportContext';
import { spacing } from '@/designTokens';
import { useArchiveReport } from '@/hooks/useArchiveReport';
import { useComparisonArchived } from '@/hooks/useComparisonArchived';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useReportRecordQuery, useV3SavedWork, type SharedReport } from '@/hooks/useFlagshipStores';
import { useReportCopy } from '@/hooks/useReportCopy';
import { reportChangedPaths, useReportLiveValidation } from '@/hooks/useReportLiveValidation';
import { REPORT_RUN_HISTORY_TAB, REPORT_TAB_PARAM } from '@/hooks/useReportTabHistory';
import { useReportValidationSnapshot } from '@/hooks/useReportValidationSnapshot';
import { useV2HeldHouseholdRuns } from '@/hooks/useV2HeldHouseholdRuns';
import { useV2OwnerChoosesRun } from '@/hooks/useV2OwnerChoosesRun';
import { useV2ReportDynamic } from '@/hooks/useV2ReportDynamic';
import { useV2ReportPageRerun } from '@/hooks/useV2ReportPageRerun';
import { useV2ReportProvisions } from '@/hooks/useV2ReportProvisions';
import { useV2Report, useV2WindowYearEconomies } from '@/hooks/useV2Reports';
import { useV2ReportSideValues } from '@/hooks/useV2ReportSideValues';
import { useV2SaveCurrentRun } from '@/hooks/useV2SaveCurrentRun';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { clearDraftAfterRun } from '@/libs/draftReform';
import { budgetWindowYears, v2WindowYearStatuses } from '@/libs/flagship/budgetWindowYears';
import { describeCalculationError } from '@/libs/flagship/calculationError';
import { catalogRegionCode } from '@/libs/flagship/catalogRegions';
import { reportYearLabel, reportYearSpanLabel } from '@/libs/flagship/draftLabels';
import { isDynamicParameter } from '@/libs/flagship/modelAssumptionCatalog';
import {
  baselineLoadErrorDescription,
  reportBaselineLabel,
  reportBaselineStatus,
  reportBaselineUnknown,
  UNKNOWN_BASELINE_LABEL,
} from '@/libs/flagship/reportBaseline';
import { reportCopyPolicies, type ReportCopySource } from '@/libs/flagship/reportCopy';
import {
  householdRunMovesShown,
  withHouseholdRunMoves,
  type HouseholdRunMoves,
} from '@/libs/flagship/reportHouseholdRunMoves';
import { savedReportSessionKey } from '@/libs/flagship/reportPageSession';
import { runDetailsParts } from '@/libs/flagship/reportRunVersions';
import { loadReportIntoDraft } from '@/libs/flagship/reportToChange';
import {
  readReportMeta,
  readReportMetaCopyGrowthSettings,
  reportMetaFromRecord,
  type RunReportBaseline,
} from '@/libs/flagship/runReport';
import { parseSharedChart } from '@/libs/flagship/sharedCharts';
import { linkedHouseholdReports, type LinkedHouseholdReport } from '@/libs/flagship/v2ReportRerun';
import type { RootState } from '@/store';
import { economyRelease, recordedBundle } from '@/utils/executionBundle';
import {
  getEconomyReproducibilityCode,
  getEconomyReproductionUnavailableReason,
  type EconomyReproduction,
} from '@/utils/reproducibilityCode';

interface V2EconomyReportPageProps {
  /** The page's link: an account row's ID, or the v2 report's own. */
  link: string;
  /** The v2 report the link opens: an economy report, or a budget window's. */
  reportId: string;
  /**
   * The run of the report to show: the one the link names (`?run=`); else,
   * for a saved report's link, its current run, and for a report's own
   * link (a report saved only in a browser), the report's newest run.
   * None: the saved report has no current run, or the report has no run
   * at all, and the page starts the report's first run.
   */
  runId: string | null;
  /** The saved report the link names, as anyone holding it reads it; none for a report's own link. */
  shared?: SharedReport | null;
  /**
   * The address names a run (`?run=`) of the report before its owner
   * changed it, so the page is opened at the current one.
   */
  linkRunReplaced?: boolean;
}

/**
 * An app v3 report on the v2 routes, read at one of its runs (and read
 * again while that run calculates) from `/v2/reports` and shown in the
 * same views as a v1 report: an API v2 economy report, or, for a report
 * with a budget window, the budget-window report, which calculates every
 * year of the window in full. A window's page shows its first year, and
 * each other year the reader picks, read for that year at the window's
 * run (useV2WindowYearEconomies); its budget-window views read the window
 * itself at the same run (V2BudgetWindowContext and
 * V2BudgetWindowRunContext). Its title is the saved report's name (the
 * owner's, for a shared link, or this session's record), which its owner
 * can change, else the one in the run's details in this session. Its
 * source note comes from the run's details in this session, else from the
 * saved report. Its changes come from the reform simulation's v2 policy,
 * which the results do not wait for. Its Python tab holds code that
 * calculates the report at the shown run with .py, from each side's policy
 * and dynamic (useV2ReportSideValues).
 */
export default function V2EconomyReportPage({
  link,
  reportId,
  runId,
  shared,
  linkRunReplaced = false,
}: V2EconomyReportPageProps) {
  const countryId = useCurrentCountry();
  // The runs a re-run in this page has switched it to (useV2ReportPageRerun),
  // by report ID. Until one has, the page shows the run it was opened at
  // (`runId`). They hold only for that run: opened at another, it shows
  // that one.
  const [shownRuns, setShownRuns] = useState<Record<string, string>>({});
  const [shownRunsFor, setShownRunsFor] = useState(runId);
  if (shownRunsFor !== runId) {
    setShownRunsFor(runId);
    setShownRuns({});
  }
  const shownRunId = shownRuns[reportId] ?? runId ?? undefined;
  // Without a run nothing is read: a saved report with no current run,
  // or a report's own link naming a report with no run, shows no run's
  // results until the page shows its first run.
  const reportRead = useV2Report(countryId, shownRunId ? reportId : undefined, {
    runId: shownRunId,
  });
  const report = reportRead.report;
  const windowReport = report?.kind === 'budget_window' ? report : undefined;
  const recordQuery = useReportRecordQuery(link, runId);
  const reportRecord = recordQuery.data ?? null;
  // The reader's own saved report of this report: an account's row reads
  // only for its owner, and this browser's record is this browser's. Only
  // its owner runs the report again; a reader of someone else's shared
  // link doesn't (Anthony's decision of 2026-12-02), though any reader's
  // page starts the first run of a report with none.
  const ownRecord = reportRecord?.reportId === reportId ? reportRecord : null;
  const canRerun = !!ownRecord;
  const sessionKey = ownRecord ? savedReportSessionKey(ownRecord) : undefined;
  // The reader's saved report could not be read, and never has been: the
  // page can't tell whether they own it. (A failed re-read keeps the record.)
  const ownerUnknown = recordQuery.isError && recordQuery.data === undefined;
  // Whether its owner archived it: their own record says, and for anyone
  // else the shared read, once the record is known not to be theirs: read,
  // not waiting or failed (so the owner isn't shown another reader's
  // notice). Only its owner archives it, and nothing brings it back.
  const archive = useArchiveReport();
  const [archiveQuestionOpen, setArchiveQuestionOpen] = useState(false);
  const archived = ownRecord
    ? !!ownRecord.archived
    : !recordQuery.isPending && !ownerUnknown && !!shared?.record.archived;
  // The run the saved report shows as current: the shared read's, which
  // any reader gets, else this browser's record's.
  const currentRunId = shared
    ? (shared.record.reportRunId ?? null)
    : (ownRecord?.reportRunId ?? null);
  // The notice's link to the current run keeps the page's other
  // parameters, the open section (`?tab=`) included.
  const { search } = useAppLocation();
  const linkPath = `/${countryId}/report/${link}`;
  const currentHref = pathWithReportRun(linkPath, search, shared ? null : currentRunId);
  // The Run history tab's links open each run on its Overview: they keep
  // the page's other parameters, but not the open section.
  const overviewSearch = useMemo(() => {
    const parameters = new URLSearchParams(search);
    parameters.delete(REPORT_TAB_PARAM);
    return parameters.toString();
  }, [search]);
  const currentOverviewHref = pathWithReportRun(
    linkPath,
    overviewSearch,
    shared ? null : currentRunId
  );
  // Opened at a run other than the current one (its link's `?run=`), and
  // not moved since by a re-run: the page links back to the current results.
  // It also links back while it asks about a re-run's new run
  // (useV2OwnerChoosesRun), even before the address has moved to that run.
  const atOtherRun = !!currentRunId && !!runId && runId !== currentRunId && !shownRuns[reportId];
  const nav = useAppNavigate();
  // Saves the household runs held with a run once it is saved as current
  // (useV2HeldHouseholdRuns, below), even after the page has closed.
  const saveHeldHouseholdRuns = useRef<(reportRunId: string) => void>(() => undefined);
  const saveCurrentRun = useV2SaveCurrentRun({
    countryId,
    link,
    record: ownRecord,
    currentRunId,
    onSaved: (reportRunId) => saveHeldHouseholdRuns.current(reportRunId),
  });
  const economyRegions = useSelector((root: RootState) => root.metadata.economyOptions.region);

  // An indexed change gets back the growth settings the saved report keeps,
  // so Edit in Build reopens it as indexed.
  // A browser record rewritten without them still has them in the copy
  // of the changes its details kept before 2026-12.
  const detailsCopyGrowthSettings = useMemo(() => readReportMetaCopyGrowthSettings(link), [link]);
  const growthSettings = (shared?.record ?? ownRecord)?.growthSettings ?? detailsCopyGrowthSettings;
  // What the reform changes is never stored with the run or the saved
  // report. The results do not wait for it: only the list of changes, the
  // Adjust panel's rows and the edit actions do. A failure shows the report
  // without it.
  const {
    reformPolicyId,
    baselinePolicyId,
    reportPolicies,
    reportParameters,
    reformPolicy,
    baselinePolicy,
    provisions,
    baselineProvisions: baselinePolicyProvisions,
    provisionsLoading,
    reformPolicyFailed,
  } = useV2ReportProvisions(countryId, report, growthSettings);
  const comparedWithCurrentLaw = baselinePolicyId === V2_CURRENT_LAW_POLICY_ID;
  const currentLawOnly =
    !!report?.baseline_simulation &&
    !!report.reform_simulation &&
    comparedWithCurrentLaw &&
    reformPolicyId === V2_CURRENT_LAW_POLICY_ID &&
    report.baseline_simulation.dynamic_id === report.reform_simulation.dynamic_id;
  // A report whose policies set parameters the current model no longer has
  // cannot be run again: the page names them and runs nothing, as on API v1.
  // Until the policies are read, it offers no re-run either.
  const { missingParameters } = reportPolicies;
  const runsBlocked = missingParameters.length > 0;
  const mayRerun = canRerun && !runsBlocked && !reportPolicies.firstAnswerPending;
  const year = report?.year ? String(report.year) : '';
  const region = report?.region_code ?? undefined;
  const nationalRegion = catalogRegionCode(undefined, countryId, economyRegions);

  const storedMeta = readReportMeta(link);
  const sharedBaseline =
    shared?.baselineReform && baselinePolicyId && !comparedWithCurrentLaw
      ? {
          reformId: reportRecord?.baselineReformId ?? null,
          policyId: baselinePolicyId,
          label: shared.baselineReform.name || 'Untitled reform',
        }
      : undefined;
  // Provenance (its title, source, window and comparison): the run's
  // details, else the saved report's.
  const meta =
    storedMeta ??
    reportMetaFromRecord(shared?.record ?? reportRecord, year || undefined, sharedBaseline);
  // A report run before dynamics had their own control can set dynamic
  // parameters in its reform: taken to Build, they go into its dynamics.
  const { catalog: modelAssumptionCatalog } = useV3ModelAssumptions();
  // The dynamic both sides ran with, read from its record: the report
  // stores no values of its own. The reform side names the run's dynamic.
  const reportDynamic = useV2ReportDynamic(countryId, report?.reform_simulation?.dynamic_id, year);
  // Each side's policy and dynamic, as the Python tab's code sets them. They
  // are read under the same query keys as the policies and the dynamic above.
  const sideValues = useV2ReportSideValues(
    countryId,
    report?.baseline_simulation,
    report?.reform_simulation
  );
  // The Household tab's households: saved to the owner's saved report in
  // their account, and listed from the shared read for anyone else holding
  // its link. Each household report runs with the report's dynamic. The
  // owner adds saved households with the picker given here, as only pages
  // shown on API v2 import it.
  const { account } = useV3SavedWork();
  const reportDynamicId = report?.reform_simulation?.dynamic_id ?? null;
  const householdOwnerReportId =
    ownRecord && isAccountId(ownRecord.id) && account?.countryId === countryId
      ? ownRecord.id
      : null;
  const sharedHouseholds = shared?.households;
  // The owner's households run again with the report, in its re-run (the
  // manual one, an admin's recalculation and the one on opening), as one
  // set: each re-run reads them as it starts, so it runs those on the
  // report then, and saves each at its new run once every run has
  // succeeded (Anthony's decision of 2026-12-10). For a saved report whose
  // owner chooses its current run, their new runs are held instead, and
  // saved once the report's new run is (Anthony's decision of 2026-12-11).
  const householdStore = useMemo(
    () =>
      account && householdOwnerReportId
        ? new ApiReportHouseholdStore(account, householdOwnerReportId)
        : null,
    [account, householdOwnerReportId]
  );
  const appStore = useStore<RootState>();
  // The runs re-runs moved the households to, and the runs they replaced,
  // by household report ID: the Household tab reads each one's new run in
  // place.
  const [movedHouseholdRuns, setMovedHouseholdRuns] = useState<HouseholdRunMoves>();
  // A re-run's new household runs that could not all be saved, which Try
  // again saves.
  const [unsavedHouseholdRuns, setUnsavedHouseholdRuns] = useState<Record<string, string> | null>(
    null
  );
  // Saves household runs as the households' current runs; true once every
  // one is saved. The caller says when they could not all be saved.
  const writeHouseholdRuns = useCallback(
    async (runs: Record<string, string>): Promise<boolean> => {
      // Read again, so a household added since the re-run started is
      // saved too when its household report ran.
      let entries: OwnedReportHousehold[];
      try {
        if (!householdStore) {
          throw new Error('Only the owner of the saved report saves its households.');
        }
        entries = await householdStore.list();
      } catch {
        return false;
      }
      const toMove = entries.filter(
        (entry) => runs[entry.reportId] && runs[entry.reportId] !== entry.runId
      );
      const moves = await Promise.allSettled(
        toMove.map((entry) => householdStore.setCurrentRun(entry, runs[entry.reportId]))
      );
      const allSaved = !moves.some((move) => move.status === 'rejected');
      const moved = toMove.filter((_, index) => moves[index].status === 'fulfilled');
      if (moved.length) {
        // Each move replaces the runs its links held, and any run an earlier
        // move replaced or moved to, so a tab still showing one reads the newest.
        setMovedHouseholdRuns((earlier) => withHouseholdRunMoves(earlier, moved, runs));
      }
      return allSaved;
    },
    [householdStore]
  );
  // Saves a re-run's household runs at once (any report but one whose owner
  // chooses its current run), with the households' failure notice when they
  // could not all be saved.
  const saveHouseholdRuns = useCallback(
    async (runs: Record<string, string>) => {
      const allSaved = await writeHouseholdRuns(runs);
      setUnsavedHouseholdRuns(allSaved ? null : runs);
    },
    [writeHouseholdRuns]
  );
  // A saved report whose owner chooses its current run: each re-run's new
  // household runs are held, unsaved, with the report's new run from the
  // same re-run, and saved once the owner has saved that run as current
  // (from the question's Yes or the "Show this run on the link" button),
  // so the link shows them together; a failed save of the report's run
  // saves none of theirs. Meanwhile the Household tab shows them while the
  // page shows that run, and the households' saved runs at any other run
  // (Anthony's decision of 2026-12-11). Runs whose save failed show the
  // households' failure notice, whose Try again saves them again. Held runs
  // last only while the page is open: for a re-run that succeeded before it
  // closed (a reload, or another page and back), choosing its new run later
  // moves only the report's run, a gap Anthony accepted.
  const heldHouseholds = useV2HeldHouseholdRuns({
    sessionKey,
    saveHouseholdRuns: writeHouseholdRuns,
  });
  const failedHeldReportRun = heldHouseholds.failedReportRunId;
  saveHeldHouseholdRuns.current = heldHouseholds.saveHeld;
  const rememberRerunHouseholds = heldHouseholds.rememberRerunHouseholds;
  const readLinkedHouseholds = useMemo(
    () =>
      householdStore
        ? async (): Promise<LinkedHouseholdReport[]> => {
            let entries: OwnedReportHousehold[];
            try {
              entries = await householdStore.list();
            } catch (error) {
              throw new Error(
                `Could not load the report's households, which run again with it: ${error instanceof Error ? error.message : String(error)}`,
                { cause: error }
              );
            }
            // At their saved runs as the re-run starts: the runs a held
            // re-run's household runs replace on the Household tab.
            rememberRerunHouseholds(
              entries.map((entry) => ({ reportId: entry.reportId, runId: entry.runId }))
            );
            return linkedHouseholdReports(countryId, entries, appStore.getState().metadata);
          }
        : undefined,
    [householdStore, appStore, countryId, rememberRerunHouseholds]
  );
  const householdRunMoves = useMemo(
    () => householdRunMovesShown(movedHouseholdRuns, heldHouseholds.held, shownRunId),
    [movedHouseholdRuns, heldHouseholds.held, shownRunId]
  );
  // With an account in this country, the Household tab waits until the
  // page knows whether the reader owns the saved report (its saved report
  // read, or `ownerUnknown` when that failed), so an owner's households are
  // never taken for a reader's.
  const checkingOwner = account?.countryId === countryId && recordQuery.isLoading;
  const ownerCheckFailed = account?.countryId === countryId && ownerUnknown;
  const refetchRecord = recordQuery.refetch;
  const savedHouseholds = useMemo<ReportHouseholdsSource>(
    () => ({
      dynamicId: reportDynamicId,
      SavedHouseholdPicker,
      ...(householdRunMoves ? { movedRuns: householdRunMoves } : {}),
      ...(account && householdOwnerReportId
        ? { owner: { account, userReportId: householdOwnerReportId } }
        : {}),
      ...(sharedHouseholds ? { shared: sharedHouseholds } : {}),
      ...(ownerCheckFailed
        ? { ownerCheck: { state: 'unknown' as const, retry: () => void refetchRecord() } }
        : checkingOwner
          ? { ownerCheck: { state: 'checking' as const } }
          : {}),
    }),
    [
      reportDynamicId,
      householdRunMoves,
      account,
      householdOwnerReportId,
      sharedHouseholds,
      ownerCheckFailed,
      checkingOwner,
      refetchRecord,
    ]
  );
  // What Build calls the reform: the owner's own name for the report.
  const draftLabel = ownRecord?.title || meta?.title;
  const dynamicsLoadError = (description: string) =>
    reportDynamic.status === 'error' ? (
      <ErrorState
        compact
        title="Could not load the report's dynamics"
        description={description}
        onRetry={reportDynamic.retry}
      />
    ) : null;

  const baselineStatus = reportBaselineStatus(baselinePolicyId, {
    currentLawId: V2_CURRENT_LAW_POLICY_ID,
    baselinePolicy,
    failedPolicyIds: reportPolicies.failedPolicyIds,
  });
  // A baseline policy that failed to load is unknown, not current law.
  const baselineUnknown = reportBaselineUnknown(meta, baselineStatus);
  const customBaselineLabel = comparedWithCurrentLaw
    ? null
    : baselineUnknown
      ? UNKNOWN_BASELINE_LABEL
      : reportBaselineLabel(meta, baselinePolicy);
  // What a saved reform it is compared with changes, for the changes card.
  const baselineProvisions =
    customBaselineLabel && !baselineUnknown ? baselinePolicyProvisions : [];
  // Adjusted, the report keeps what it was compared with: its v2 policy.
  const runBaseline: RunReportBaseline | undefined =
    !comparedWithCurrentLaw && !baselineUnknown && baselinePolicyId && customBaselineLabel
      ? {
          reformId: meta?.baseline?.reformId ?? reportRecord?.baselineReformId ?? null,
          label: customBaselineLabel,
          v2PolicyId: baselinePolicyId,
        }
      : undefined;
  const customBaselineArchived = useComparisonArchived(runBaseline?.reformId);
  const regionLabel =
    region && region !== nationalRegion ? populationLabel(region, economyRegions) : undefined;

  // The run handed its draft over to this report; Build starts fresh.
  useEffect(() => {
    clearDraftAfterRun(link);
  }, [link]);

  // A budget window's report is its years, from its own first year.
  const budgetWindow =
    windowReport && windowReport.year !== null
      ? { startYear: windowReport.year, windowSize: windowReport.budget_window_size }
      : undefined;
  const windowYears = budgetWindowYears(budgetWindow, year);
  const [view, setView] = useState<string | null>(null);
  const [includeDataFrame, setIncludeDataFrame] = useState(false);
  // The link of a chart opens the year that the chart shows.
  const linkedYear = String(
    parseSharedChart(new URLSearchParams(search).get(REPORT_CHART_PARAM))?.year
  );
  const firstView = windowYears.length > 1 && !currentLawOnly ? ALL_YEARS : year;
  const shownView = view ?? (windowYears.includes(linkedYear) ? linkedYear : firstView);
  const allYears = shownView === ALL_YEARS;
  const shownYear = allYears || !windowYears.includes(shownView) ? year : shownView;
  // The window's first year always; the year shown, or every year in the All years view.
  const readYears = windowReport
    ? [...new Set([year, ...(allYears ? windowYears : [shownYear])])].filter(Boolean)
    : [];
  // The owner's saved report in their account, opened at its current run:
  // its link names no other run (`?run=`). A report saved only in this
  // browser has no current run to bring up to date.
  const linkRunId = linkRunReplaced
    ? null
    : new URLSearchParams(search).get(REPORT_RUN_PARAM) || null;
  const atCurrentRunOfAccount = !!ownRecord && isAccountId(ownRecord.id) && !linkRunId;
  // The owner's saved report in their account whose current run changes
  // only when they choose (API v2 task D8 · 6): it never runs again by
  // itself, and a re-run opens at its own run (`?run=`), leaving the
  // current run alone until the owner makes the new run current.
  const ownerRunChoice = useV2OwnerChoosesRun({
    ownRecord,
    currentRunId,
    openedRunId: runId ?? null,
    linkRunId,
    shownRunId,
    shownRun: report?.run,
    atOtherRun,
    saveCurrentRun,
  });
  const { ownerChoosesRun } = ownerRunChoice;
  // One re-run runs the page's report again: the economy report, or the
  // whole budget window (a year is not run again on its own). The page
  // keeps showing its earlier run until the new one has succeeded.
  const { runList, offer, reportRerun, openedOtherRun } = useV2ReportPageRerun({
    countryId,
    reportId,
    report,
    linkedHouseholds: readLinkedHouseholds,
    // Held for a saved report whose owner chooses its current run, as its
    // own new run is not saved when the re-run succeeds (onRerunSwitched).
    saveLinkedRuns: async (runs, reportRunId) => {
      if (ownerChoosesRun && currentRunId && reportRunId && reportRunId !== currentRunId) {
        heldHouseholds.hold(runs, reportRunId);
        return;
      }
      await saveHouseholdRuns(runs);
    },
    readYears,
    setShownRuns,
    canRerun: mayRerun,
    // The owner's saved report; otherwise (anyone else's page, or the
    // owner's before their record is read), the link of a report with no
    // run, with the report it names, whose first run the page keeps under it.
    sessionKey: sessionKey ?? (runId ? undefined : savedReportSessionKey({ id: link, reportId })),
    // A report with no current run starts its first run on any reader's
    // page, or joins one under way, shown as soon as API v2 names it while
    // the page shows no other. It waits until the look-up of the reader's
    // own saved report has answered (`isPending`, which a look-up whose
    // retry waits for the tab's focus or the network still is), as only
    // the owner's page saves that run as the saved report's current one
    // (onSwitched).
    startFirstRun: !runId && !shownRuns[reportId] && !recordQuery.isPending && !ownerUnknown,
    // Out of date, it runs again by itself once API v2 has checked that
    // its policies run on the current model (Anthony's decisions of
    // 2026-12-03); while that can't be known, its owner can still re-run it.
    // One whose owner chooses its current run never does.
    automaticRerun:
      mayRerun &&
      atCurrentRunOfAccount &&
      reportPolicies.missingParametersChecked &&
      !ownerChoosesRun,
    linkRunId: ownerRunChoice.rerunLinkRunId,
    onSwitched: ownerRunChoice.onRerunSwitched,
  });
  const rerunState = reportRerun.state;
  // A report with more than one run has a "Run history" tab. Until its
  // runs are read, or when they could not be, only an address opening the
  // tab keeps it, so the tab says so rather than the Overview opening.
  const listedRuns = runList.data?.items;
  const hasRunHistory = listedRuns
    ? listedRuns.length > 1
    : new URLSearchParams(search).get(REPORT_TAB_PARAM) === REPORT_RUN_HISTORY_TAB;
  // A saved report with no current run whose first run the page shows:
  // calculating, failed, or succeeded with its years still being read.
  // Its results so far are that run's own, not an earlier run's.
  const firstRunShown =
    !runId &&
    !!shownRuns[reportId] &&
    !!report?.run &&
    (report.run.status !== 'succeeded' ||
      (rerunState.status === 'running' && rerunState.runs?.[reportId] === shownRuns[reportId]));
  // A refusal shows in the page's notice or error page, from the re-run's state.
  const runAgain = () => reportRerun.rerun({ force: false }).catch(() => undefined);
  // Trying a failed window (or one of its years) again runs it again by its
  // ID; a reader who may not run it again reads it again.
  const retryWindow = mayRerun ? runAgain : () => reportRead.refetch();
  const yearEconomies = useV2WindowYearEconomies({
    countryId,
    window: windowReport,
    years: readYears,
    retryWindow,
  });
  // The page's own year: an economy report's, or a budget window's first.
  const firstYear = windowReport ? yearEconomies[year] : undefined;
  const state = windowReport ? firstYear?.state : reportRead.state;
  // A window's first year that succeeded in the run shown, not read yet:
  // the page is loading it, not calculating it.
  const firstYearUnread =
    !!windowReport &&
    windowYearRun(windowReport, Number(year))?.status === 'succeeded' &&
    !firstYear?.output &&
    !firstYear?.readError;

  // The checks run on the changes once they are known; the pin keeps
  // nothing while they load, or when they cannot be read.
  const { trackRecord, calibration, live } = useReportLiveValidation(
    reportChangedPaths({
      reformPolicyId,
      runsCurrentLaw: reformPolicyId === V2_CURRENT_LAW_POLICY_ID,
      failed: reformPolicyFailed || reportParameters.status === 'error',
      provisions: reformPolicy && reportParameters.status === 'ready' ? provisions : undefined,
    }),
    region,
    countryId
  );
  // The pin looks up only the record the page found: an account row by its
  // own ID, this browser's by the link and run. Without a record there is
  // nothing to pin, and without a run nothing is shown to validate, so the
  // record is left as it is.
  const pinLink =
    runId && !recordQuery.isLoading && reportRecord
      ? isAccountId(reportRecord.id)
        ? reportRecord.id
        : link
      : undefined;
  const pin = useReportValidationSnapshot(
    pinLink,
    live,
    shared?.record.validation ?? null,
    // Without an account, the browser record of the run shown.
    runId ?? undefined
  );

  // The saved report's name, which its owner can change (PublishReportPage),
  // before the one its run was given.
  const title = (shared?.record ?? reportRecord)?.title || meta?.title || 'Impact report';

  // What a reader's copy of a shared report (Save to my reports) is made
  // from: the same report at the run shown, with user-policy associations
  // of their own for its reform and for a baseline that isn't current law.
  // Known once the report's policies are read.
  const copyRunId = shownRunId ?? null;
  const copySource = useMemo((): ReportCopySource | null => {
    if (
      !shared ||
      !copyRunId ||
      !reformPolicyId ||
      !baselinePolicyId ||
      reportPolicies.firstAnswerPending
    ) {
      return null;
    }
    return {
      countryId,
      target: {
        apiReportId: null,
        reportId,
        reportRunId: copyRunId,
        budgetWindowYears: shared.record.budgetWindowYears ?? null,
      },
      shared: shared.record,
      ...reportCopyPolicies(shared, {
        reformPolicyId,
        baselinePolicyId,
        currentLawId: V2_CURRENT_LAW_POLICY_ID,
        reformPolicy,
        baselinePolicy,
        title,
      }),
    };
  }, [
    shared,
    copyRunId,
    reformPolicyId,
    baselinePolicyId,
    reportPolicies.firstAnswerPending,
    countryId,
    reportId,
    reformPolicy,
    baselinePolicy,
    title,
  ]);
  const reportCopy = useReportCopy(shared ? link : undefined, copySource);

  const scopeLabel = regionLabel
    ? `for ${regionLabel}`
    : countryId === 'uk'
      ? 'UK-wide'
      : 'nationwide';
  const layout = (main: React.ReactNode) => (
    <div style={{ width: '100%', minWidth: 0 }}>{main}</div>
  );
  // The owner's controls for the report's public page, in every state of the
  // page, so that its owner can edit or take down a published page while its
  // current run calculates, after it fails, or when it can't be read.
  const publishButton = (
    <PublishReportButton
      hidePublish={currentLawOnly}
      countryId={countryId}
      userReportId={link}
      ownRecord={recordQuery.data ?? null}
    />
  );
  // "Archive" beside it, and the notice that the report is archived, in
  // every state of the page too. Each state draws the button in another
  // place, so the page keeps whether its question is open: a question
  // opened while the report calculates stays open when the results arrive.
  const archiveButton = (
    <ArchiveReportButton
      ownRecord={ownRecord}
      archive={archive}
      questionOpen={archiveQuestionOpen}
      onQuestionOpenChange={setArchiveQuestionOpen}
    />
  );
  const archivedNotice = (
    <ArchivedReportNotice archived={archived} ownRecord={ownRecord} archive={archive} />
  );
  // The place and the years the report shows, as its cover says them, with results or without.
  const placeLabel = reportPlaceLabel(region, countryId, economyRegions);
  const coverYear = !year
    ? null
    : allYears
      ? reportYearSpanLabel(windowYears[0], windowYears[windowYears.length - 1], countryId)
      : reportYearLabel(shownYear, countryId);
  // The report's cover, before its results and in place of them.
  const withCover = (content: React.ReactNode) =>
    layout(
      <Stack style={{ width: '100%', minWidth: 0, gap: spacing.xl }}>
        <ReportCover
          title={title}
          customBaselineLabel={customBaselineLabel}
          customBaselineArchived={customBaselineArchived}
          details={[
            // Neither is known until the report is read.
            report ? placeLabel : null,
            coverYear,
          ]}
          runDetails={report?.run ? runDetailsParts(report.run, countryId) : undefined}
          actions={
            <Group gap="sm" wrap="wrap">
              {publishButton}
              {archiveButton}
            </Group>
          }
        />
        {archivedNotice}
        {content}
      </Stack>
    );

  const output = state?.status === 'complete' ? state.output : null;
  if (!output) {
    // A saved report with no current run (one migrated from v1, not run
    // since), or a report's own link naming a report with no run at all:
    // any reader's page starts the report's first run, or joins one under
    // way, shown as soon as API v2 answers which. A failure to start it
    // can be tried again: the owner's page asks again, and anyone else's
    // reloads, which asks again.
    if (!shownRunId) {
      // Whether the reader owns the saved report is unknown: its first run
      // waits until its record can be read.
      if (ownerUnknown) {
        return withCover(
          <ReportLoadError notFound={false} onRetry={() => void recordQuery.refetch()} />
        );
      }
      // Until the look-up has answered, as the first run waits for it.
      if (recordQuery.isPending) {
        return withCover(<RunLoading label="Loading report" />);
      }
      return rerunState.status === 'failed'
        ? withCover(
            <ReportCalculationError
              message={rerunState.message}
              scope={scopeLabel}
              // Only the owner may run the report again; without a retry
              // of its own, Try again reloads the page.
              onRetry={mayRerun ? runAgain : undefined}
            />
          )
        : withCover(<RunLoading label="Starting the calculation" />);
    }
    if (reportRead.error || reportRead.notFound) {
      return withCover(
        <ReportLoadError notFound={reportRead.notFound} onRetry={() => reportRead.refetch()} />
      );
    }
    // A window's first year calculated, but its result could not be read.
    if (firstYear?.readError) {
      return withCover(<ReportLoadError notFound={false} onRetry={firstYear.retry} />);
    }
    // A report with no run (one the one-time migration created) has not
    // been calculated: nothing failed, and trying again would change nothing.
    if (report?.status === 'not_run') {
      return withCover(<EmptyState title="Not calculated yet" description={NOT_RUN_MESSAGE} />);
    }
    // A run that failed with nothing earlier to show: "Try again" re-runs
    // the report, and its progress shows here until it switches. A report
    // that can't be run again names the parameters that stop it instead,
    // so the page waits for its policies before offering either.
    if (
      state?.status === 'error' &&
      rerunState.status !== 'running' &&
      !reportPolicies.firstAnswerPending
    ) {
      if (runsBlocked) {
        return withCover(
          <MissingParametersNotice subject="This report" parameterPaths={missingParameters} />
        );
      }
      return withCover(
        <>
          {dynamicsLoadError(
            'The reform can be edited in Build with the dynamic parameter values it ran with once they load.'
          )}
          <ReportCalculationError
            message={rerunState.status === 'failed' ? rerunState.message : state.message}
            scope={scopeLabel}
            // A reader who may not run the report again can only reload it.
            onRetry={mayRerun ? runAgain : undefined}
            // The reform comes back as a draft to edit, with the run's dynamic;
            // without the reform, or while the dynamic is unread, there is no edit.
            onEdit={
              provisions.length &&
              (reportDynamic.status === 'ready' || reportDynamic.status === 'none')
                ? () =>
                    loadReportIntoDraft(
                      {
                        countryId,
                        title,
                        year: Number(year) || undefined,
                        region: region && region !== nationalRegion ? region : undefined,
                        windowYears: budgetWindow?.windowSize,
                        provisions,
                        baseline: runBaseline,
                        baselineProvisions,
                        baselineStatus,
                        ownRecord,
                        isDynamic: (path) => isDynamicParameter(modelAssumptionCatalog, path),
                      },
                      { name: draftLabel, dynamics: reportDynamic.dynamics }
                    )
                : undefined
            }
          />
        </>
      );
    }
    return withCover(
      <RunWait>
        {!firstYearUnread &&
        (state?.status === 'pending' || (rerunState.status === 'running' && !!report)) ? (
          <RunProgress
            title={
              regionLabel
                ? `Calculating the results for ${regionLabel}`
                : countryId === 'uk'
                  ? 'Calculating the UK-wide results'
                  : 'Calculating the nationwide results'
            }
            runStage={state?.runStage}
            detail={rerunState.status === 'running' ? rerunState.detail : undefined}
            expectedMs={getDurationForRegion(countryId, region)}
            startedAt={
              rerunState.status === 'running'
                ? rerunState.startedAt
                : runStartedAt(meta?.createdAt, state?.startedAt)
            }
          />
        ) : (
          <RunLoading label="Loading report" />
        )}
      </RunWait>
    );
  }

  const otherYear = shownYear !== year;
  const yearEconomy = yearEconomies[shownYear];
  // A failed year shows as calculating while the page's re-run runs the window again.
  const rerunning = rerunState.status === 'running';
  const statusByYear = Object.fromEntries(
    Object.entries(
      windowReport ? v2WindowYearStatuses(windowReport, windowYears, yearEconomies) : {}
    ).map(([windowYear, status]) => [
      windowYear,
      rerunning && status === 'error' ? 'computing' : status,
    ])
  );
  const selectView = (next: string) => setView(next);
  const yearFailed = !!yearEconomy?.readError || (yearEconomy?.status === 'error' && !rerunning);
  const yearPending =
    otherYear && yearEconomy?.status !== 'complete' ? (
      yearEconomy?.readError ? (
        <ErrorState
          compact
          title={`Could not load ${reportYearLabel(shownYear, countryId)}`}
          description={yearEconomy.readError.message}
          onRetry={yearEconomy.retry}
        />
      ) : yearFailed ? (
        <ErrorState
          compact
          title={`Could not calculate ${reportYearLabel(shownYear, countryId)}`}
          description={yearEconomy.message}
          // As for the first year: only a failure trying again may fix.
          onRetry={
            describeCalculationError(yearEconomy.message).retryable ? yearEconomy.retry : undefined
          }
        />
      ) : // A year waiting for one of the window's calculation slots has no
      // clock: its bar appears once its run starts, counting from then.
      yearEconomy?.queued ? (
        <RunLoading label={`Waiting to calculate ${reportYearLabel(shownYear, countryId)}`} />
      ) : (
        <RunProgress
          // Each year's own bar, so one year's progress never shows on another's.
          key={shownYear}
          title={`Calculating ${reportYearLabel(shownYear, countryId)}`}
          runStage={yearEconomy?.runStage}
          expectedMs={getDurationForRegion(countryId, region)}
          startedAt={yearEconomy?.startedAt}
        />
      )
    ) : undefined;
  const shownOutput = otherYear ? (yearEconomy?.output ?? null) : output;
  // The report the shown results come from, whose local-area report the
  // Local areas tab finds or creates: the economy report, or the shown
  // year of a budget window, read as an economy report.
  const shownReport = windowReport
    ? yearEconomy?.report
    : report?.kind === 'economy'
      ? report
      : undefined;
  // The Python tab's code calculates the report at the run shown (a budget
  // window's run, over every year of the window) and prints the overview's
  // first figure: the state revenue change when the overview leads with it,
  // decided from the same region and changes. While the changes load, which
  // figure leads isn't known, so the code waits for them too.
  const sidesLoaded = sideValues.status === 'ready' && !provisionsLoading;
  const bundle = recordedBundle(report?.result, report?.run, report);
  const release = economyRelease(bundle, report?.result);
  const reproduction: EconomyReproduction = {
    policyengineBundle: release,
    currentLawOnly,
    includeDataFrame,
    countryId,
    regionCode: report?.region_code ?? null,
    datasetName: report?.dataset_name ?? null,
    years: (windowYears.length ? windowYears : [year]).filter(Boolean).map(Number),
    policyengineVersion: bundle?.policyengine_version ?? report?.run?.policyengine_version ?? null,
    countryPackageVersion: bundle?.model_version ?? report?.run?.country_package_version ?? null,
    options: report?.options ?? {},
    baseline: sidesLoaded ? sideValues.baseline : null,
    reform: sidesLoaded ? sideValues.reform : null,
    stateRevenue: leadsWithStateRevenue(region, provisions),
  };
  const unavailableReason = getEconomyReproductionUnavailableReason(reproduction);
  const pythonCode = (
    <Stack style={{ gap: spacing.md }}>
      {sideValues.status === 'error' && (
        <ErrorState
          compact
          title="Could not load the report's policies and dynamics"
          description="The code sets them, so it shows once they load."
          onRetry={sideValues.retry}
        />
      )}
      {!currentLawOnly && !unavailableReason && (
        <Group className="tw:gap-sm tw:items-center">
          <Text className="tw:text-sm">Include a pandas DataFrame</Text>
          <Switch
            aria-label="Include a pandas DataFrame"
            checked={includeDataFrame}
            onCheckedChange={setIncludeDataFrame}
          />
        </Group>
      )}
      <PythonCodeBlock
        countryId={countryId}
        title={currentLawOnly ? 'Current law simulation' : 'Baseline and reform simulations'}
        lines={getEconomyReproducibilityCode(reproduction)}
        unavailableReason={unavailableReason}
        policyengineVersion={reproduction.policyengineVersion}
        policyengineBundle={release}
        modelVersion={reproduction.countryPackageVersion}
        datasetName={reproduction.datasetName}
      />
    </Stack>
  );

  // What "Share" on a chart posts, once the run shown has finished.
  const sharedChartPage: SharedChartPage | null =
    shownRunId && report?.status === 'succeeded'
      ? {
          countryId,
          link,
          // The saved report's own link opens its current run; any other run is named.
          linkRunId: shared && shownRunId === currentRunId ? null : shownRunId,
          runId: shownRunId,
          reports: [report, ...(windowReport && shownReport ? [shownReport] : [])],
          shownYear: windowReport ? Number(shownYear) : null,
          isYearLoading: !!yearPending && !yearFailed,
          reportName: title,
          details: `${placeLabel} · ${coverYear}`,
        }
      : null;

  return (
    <ReportCalculationRoutesContext.Provider value="v2">
      <V2BudgetWindowContext.Provider value={windowReport?.id ?? null}>
        <V2BudgetWindowRunContext.Provider value={windowReport ? (shownRunId ?? null) : null}>
          <ReportRerunContext.Provider value={reportRerun}>
            <V2ShownReportContext.Provider value={shownReport ? { report: shownReport } : null}>
              <SharedChartProvider page={sharedChartPage}>
                <ReportView
                  currentLawOnly={currentLawOnly}
                  title={title}
                  // A new name alone renames the reader's own record of the report.
                  ownRecord={ownRecord}
                  // Until that read answers (or while it waits for a
                  // connection), whose report this is isn't known.
                  ownRecordUnknown={recordQuery.isPending || ownerUnknown}
                  coverActions={
                    <Group gap="sm" wrap="wrap">
                      {reportCopy.shown && <ReportCopyButton reportCopy={reportCopy} />}
                      {publishButton}
                      {archiveButton}
                      <RecalculateButton
                        canRerun={mayRerun}
                        offer={offer}
                        rerun={reportRerun.state}
                        // A refusal shows in the notice, from the re-run's state.
                        onRerun={(options) =>
                          void reportRerun.rerun(options).catch(() => undefined)
                        }
                      />
                    </Group>
                  }
                  sourceNote={meta?.sourceNote || ''}
                  populationLabel={placeLabel}
                  budgetWindow={budgetWindow}
                  provisions={provisions}
                  provisionsLoading={provisionsLoading}
                  dynamics={reportDynamic.dynamics}
                  dynamicsLoading={reportDynamic.status === 'loading'}
                  dynamicsUnknown={reportDynamic.status === 'error'}
                  overviewLead={
                    <>
                      {reportDynamic.status === 'error' && (
                        <LeadError>
                          {dynamicsLoadError(
                            'The results show, but the dynamic parameter values both sides ran with are missing.'
                          )}
                        </LeadError>
                      )}
                      {reportParameters.status === 'error' && (
                        <LeadError>
                          <ErrorState
                            compact
                            title="Could not load the parameters"
                            onRetry={reportParameters.retry}
                          />
                        </LeadError>
                      )}
                      {reformPolicyFailed && (
                        <LeadError>
                          <ErrorState
                            compact
                            title="Could not load the reform policy"
                            description="The results show, but the changes it makes are missing."
                            onRetry={reportPolicies.retry}
                          />
                        </LeadError>
                      )}
                      {baselineStatus === 'error' && (
                        <LeadError>
                          <ErrorState
                            compact
                            title="Could not load the baseline policy"
                            description={baselineLoadErrorDescription(baselineUnknown)}
                            onRetry={reportPolicies.retry}
                          />
                        </LeadError>
                      )}
                    </>
                  }
                  customBaselineLabel={customBaselineLabel}
                  customBaselineArchived={customBaselineArchived}
                  baselineProvisions={baselineProvisions}
                  baselineStatus={baselineStatus}
                  baseline={runBaseline}
                  year={shownYear}
                  region={region}
                  reformPolicyId={reformPolicyId}
                  baselinePolicyId={baselinePolicyId}
                  savedHouseholds={savedHouseholds}
                  output={shownOutput}
                  pending={yearPending}
                  coverYear={coverYear ?? undefined}
                  yearSwitcher={
                    windowYears.length > 1 ? (
                      <ReportYearSwitcher
                        annualOnly={currentLawOnly}
                        years={windowYears}
                        value={shownView}
                        onChange={selectView}
                        statusByYear={statusByYear}
                        countryId={countryId}
                      />
                    ) : undefined
                  }
                  sectionsOverride={
                    allYears ? (
                      <AllYearsView
                        countryId={countryId}
                        reformPolicyId={reformPolicyId}
                        baselinePolicyId={baselinePolicyId}
                        region={region}
                        years={windowYears}
                        outputs={Object.fromEntries(
                          windowYears.map((windowYear) => [
                            windowYear,
                            windowYear === year
                              ? output
                              : (yearEconomies[windowYear]?.output ?? null),
                          ])
                        )}
                        statusByYear={statusByYear}
                      />
                    ) : undefined
                  }
                  calibration={calibration}
                  calibrationPin={pin}
                  trackRecord={trackRecord}
                  coverRunDetails={report?.run ? runDetailsParts(report.run, countryId) : undefined}
                  pythonCode={pythonCode}
                  runHistory={
                    report?.run && hasRunHistory ? (
                      <EconomyRunHistory
                        countryId={countryId}
                        report={report}
                        // The Overview's first figure: the state's revenue where it leads.
                        stateRevenue={leadsWithStateRevenue(region, provisions)}
                        currentLawOnly={currentLawOnly}
                        shownRunId={report.run.id}
                        runs={listedRuns}
                        runsFailed={runList.isError}
                        onRetryRuns={() => void runList.refetch()}
                        currentRunId={currentRunId}
                        // Each other run that succeeded opens on its Overview by its
                        // link: the current one at the saved report's own, any other by `?run=`.
                        runHref={(run) =>
                          run.status !== 'succeeded' || run.id === report.run?.id
                            ? undefined
                            : run.id === currentRunId
                              ? currentOverviewHref
                              : pathWithReportRun(linkPath, overviewSearch, run.id)
                        }
                        onOpenRun={nav.push}
                      />
                    ) : undefined
                  }
                  settings={
                    householdOwnerReportId ? (
                      <LinkHouseholdsSwitch userReportId={householdOwnerReportId} />
                    ) : undefined
                  }
                  notice={
                    <ReportRunNotices
                      leadingNotice={
                        <>
                          <ReportCopySavedNotice link={link} />
                          {archivedNotice}
                        </>
                      }
                      countryId={countryId}
                      // While the page asks about a re-run's new run, it also
                      // links back to the current results, and the question's
                      // Yes takes the place of the button that shows a run on
                      // the link (Anthony's decision of 2026-12-10, 1A).
                      currentRunHref={ownerRunChoice.notices.linksBack ? currentHref : null}
                      onOpenRun={nav.push}
                      ownerUnknown={ownerUnknown}
                      onRetryOwner={() => void recordQuery.refetch()}
                      saveCurrentRun={saveCurrentRun}
                      unsavedHouseholdRuns={
                        unsavedHouseholdRuns
                          ? { retry: () => void saveHouseholdRuns(unsavedHouseholdRuns) }
                          : failedHeldReportRun
                            ? { retry: () => heldHouseholds.saveHeld(failedHeldReportRun) }
                            : null
                      }
                      shownRunId={shownRunId}
                      missingParameters={missingParameters}
                      mayRerun={mayRerun}
                      firstRun={firstRunShown}
                      openedOtherRun={openedOtherRun}
                      offer={offer}
                      reportRerun={reportRerun}
                      expectedMs={getDurationForRegion(countryId, region)}
                      ownerChoosesCurrentRun={ownerRunChoice.notices.ownerChoosesCurrentRun}
                      newRunQuestion={ownerRunChoice.notices.newRunQuestion}
                      showOnLink={ownerRunChoice.notices.showOnLink}
                    />
                  }
                />
              </SharedChartProvider>
            </V2ShownReportContext.Provider>
          </ReportRerunContext.Provider>
        </V2BudgetWindowRunContext.Provider>
      </V2BudgetWindowContext.Provider>
    </ReportCalculationRoutesContext.Provider>
  );
}
