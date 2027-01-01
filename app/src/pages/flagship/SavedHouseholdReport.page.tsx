import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { IconChartLine, IconHome, IconPencil, IconPercentage } from '@tabler/icons-react';
import { skipToken, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { pathWithReportRun, REPORT_RUN_PARAM } from '@/api/flagshipReportStore';
import { ApiSavedHouseholdStore, type SavedHouseholdRow } from '@/api/savedHouseholdStore';
import { isAccountId } from '@/api/v2Associations';
import {
  completeV2HouseholdReport,
  uncalculatedVariables,
  V2HouseholdReportFailedError,
  V2HouseholdReportNotRunError,
  V2HouseholdReportOutOfDateError,
  V2NotHouseholdReportError,
  waitForV2HouseholdReport,
  type V2HouseholdReportItem,
} from '@/api/v2HouseholdReports';
import { fetchV2Household } from '@/api/v2Households';
import {
  fetchNewestV2ReportRun,
  NO_CURRENT_RUN_MESSAGE,
  NOT_RUN_MESSAGE,
  V2_CURRENT_LAW_POLICY_ID,
  type V2ReportItem,
} from '@/api/v2Reports';
import { isV2ApiError } from '@/api/v2UserClient';
import HouseholdInputsTable from '@/components/flagship/household/HouseholdInputsTable';
import MissingParametersNotice from '@/components/flagship/MissingParametersNotice';
import { PolicyValuesGrid } from '@/components/flagship/PolicyValuesTable';
import PublishReportButton from '@/components/flagship/publishedReport/PublishReportButton';
import ArchivedReportNotice, {
  ArchiveReportButton,
} from '@/components/flagship/report/ArchivedReportNotice';
import HouseholdBreakdowns, {
  HOUSEHOLD_BREAKDOWN_ANALYTICS_NAMES,
  HOUSEHOLD_BREAKDOWN_VIEWS,
} from '@/components/flagship/report/household/HouseholdBreakdowns';
import {
  householdReportDetails,
  householdReportSummary,
} from '@/components/flagship/report/household/householdReportDetails';
import HouseholdReportPolicies from '@/components/flagship/report/household/HouseholdReportPolicies';
import HouseholdReportResult from '@/components/flagship/report/household/HouseholdReportResult';
import HouseholdReproducibility from '@/components/flagship/report/household/HouseholdReproducibility';
import HouseholdRunHistory from '@/components/flagship/report/household/HouseholdRunHistory';
import { HOUSEHOLD_RUN_EXPECTED_MS } from '@/components/flagship/report/household/householdRunParts';
import SocietyWideReportSection from '@/components/flagship/report/household/SocietyWideReportSection';
import RecalculateButton from '@/components/flagship/report/RecalculateButton';
import ReportCalculationError from '@/components/flagship/report/ReportCalculationError';
import ReportCard from '@/components/flagship/report/ReportCard';
import ReportCover from '@/components/flagship/report/ReportCover';
import ReportDynamics from '@/components/flagship/report/ReportDynamics';
import ReportLoadError from '@/components/flagship/report/ReportLoadError';
import ReportRunNotices from '@/components/flagship/report/ReportRunNotices';
import ReportSectionCard, {
  reportCardColumns,
} from '@/components/flagship/report/ReportSectionCard';
import {
  OVERVIEW_SECTION,
  PYTHON_CODE_SECTION,
  ReportRunHistorySection,
  ReportSectionHeading,
  ReportTabList,
  ReportTabPanel,
  RUN_HISTORY_SECTION,
  useReportTabs,
  type ReportTabSection,
} from '@/components/flagship/report/ReportTabs';
import RunProgress, { RunLoading, RunWait } from '@/components/flagship/report/RunProgress';
import { EmptyState, ErrorState } from '@/components/flagship/states';
import { Button, Group, Stack, Tabs, Text } from '@/components/ui';
import { useAppLocation } from '@/contexts/LocationContext';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { SharedChartProvider, type SharedChartPage } from '@/contexts/SharedChartContext';
import { colors, spacing, typography } from '@/designTokens';
import { useArchiveReport } from '@/hooks/useArchiveReport';
import { useComparisonArchived } from '@/hooks/useComparisonArchived';
import {
  useFlagshipReportStore,
  useReportRecordQuery,
  useSharedReport,
  useV3SavedWork,
} from '@/hooks/useFlagshipStores';
import { REPORT_RUN_HISTORY_TAB, REPORT_TAB_PARAM } from '@/hooks/useReportTabHistory';
import { useV2OwnerChoosesRun } from '@/hooks/useV2OwnerChoosesRun';
import { useV2ReportDynamic } from '@/hooks/useV2ReportDynamic';
import { useV2ReportPageRerun } from '@/hooks/useV2ReportPageRerun';
import { useV2ReportPolicies } from '@/hooks/useV2ReportPolicies';
import { useV2ReportProvisions } from '@/hooks/useV2ReportProvisions';
import { v2ReportQueryKeys } from '@/hooks/useV2Reports';
import { useV2ReportSideValues } from '@/hooks/useV2ReportSideValues';
import { useV2SaveCurrentRun } from '@/hooks/useV2SaveCurrentRun';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { useV3Variables } from '@/hooks/useV3Variables';
import type { CountryId } from '@/libs/countries';
import { clearDraftAfterRun } from '@/libs/draftReform';
import { reportYearLabel, UNTITLED_REFORM } from '@/libs/flagship/draftLabels';
import { householdReproductions } from '@/libs/flagship/householdReproductions';
import { householdTabVariables } from '@/libs/flagship/householdTabVariables';
import { isDynamicParameter } from '@/libs/flagship/modelAssumptionCatalog';
import { explainHouseholdChanges } from '@/libs/flagship/netIncomeTree';
import {
  reportBaselineLabel,
  reportBaselineStatus,
  UNKNOWN_BASELINE_LABEL,
} from '@/libs/flagship/reportBaseline';
import { savedReportSessionKey } from '@/libs/flagship/reportPageSession';
import { runDetailsParts } from '@/libs/flagship/reportRunVersions';
import { loadReportIntoDraft } from '@/libs/flagship/reportToChange';
import { householdRunFromV2Report, plainV2HouseholdError } from '@/libs/flagship/v2HouseholdRun';
import { v2StoredHouseholdKeys } from '@/libs/queryKeys';
import { householdFromV2Item, storedPersonNames } from '@/models/household/v2DocumentCodec';
import type { RootState } from '@/store';
import { trackHouseholdOutputViewed } from '@/utils/analytics';

export interface SavedHouseholdReportPageProps {
  countryId: string;
  /**
   * The link's ID: with accounts, a saved report's (a `/v2/user-reports`
   * row); without them, the household report's own (`/v2/reports`), as a
   * report saved only in this browser links it.
   */
  link: string;
  /** The run the link's `?run=` names; null when it names none. */
  runId: string | null;
  /**
   * The address names a run (`?run=`) of the report before its owner
   * changed it: `runId` is null, so the page opens the current one.
   */
  linkRunReplaced?: boolean;
}

const NOT_CALCULATED = <EmptyState title="Not calculated yet" description={NOT_RUN_MESSAGE} />;
const NO_CURRENT_RUN = (
  <EmptyState title="Not calculated yet" description={NO_CURRENT_RUN_MESSAGE} />
);

const NOT_HOUSEHOLD = (
  <ErrorState
    title="This is not a household report"
    description="The link names a report of another kind."
  />
);

/** A household report has no years of its own to read before a re-run switches. */
const NO_YEARS: readonly string[] = [];

/**
 * The page's tabs once its results are read: the Overview, then a tab for
 * each of the household's outputs, as an economy report has one for each
 * kind of its results.
 */
const RESULT_SECTIONS: readonly ReportTabSection[] = [
  OVERVIEW_SECTION,
  ...HOUSEHOLD_BREAKDOWN_VIEWS.map(({ value, label }) => ({ id: value, label })),
  PYTHON_CODE_SECTION,
];

/** The outputs the Overview's cards open, beside the net income's own card. */
const VARIATION_CARDS = [
  {
    id: 'earnings-variation',
    title: 'Varying earnings',
    icon: IconChartLine,
    action: 'Explore varying earnings',
    tone: 'teal',
  },
  {
    id: 'marginal-tax-rates',
    title: 'Marginal tax rates',
    icon: IconPercentage,
    action: 'Explore marginal tax rates',
    tone: 'blue',
  },
] as const;

/**
 * The household report at a run that has succeeded, as already read under
 * the report's key: by a re-run following its new run (useV2PageRerun), or
 * by the link page finding the report's kind. The page shows it without
 * reading it again, and switches to a re-run's new run at once.
 */
function succeededHouseholdRead(
  queryClient: QueryClient,
  countryId: string,
  reportId: string | null,
  runId: string | null
): V2HouseholdReportItem | undefined {
  if (!reportId || !runId) {
    return undefined;
  }
  const read = queryClient.getQueryData<V2ReportItem>(
    v2ReportQueryKeys.report(countryId, reportId, runId)
  );
  return read?.kind === 'household' && read.status === 'succeeded' ? read : undefined;
}

/**
 * A saved household report opened by its link, by anyone holding it.
 *
 * With accounts, the link is a saved report's ID: the saved report
 * (`/v2/shared-reports`, read with no credential) names a household report
 * on `/v2/reports` and its current run, and the page shows the run `?run=`
 * names, else that current run. Without accounts, the link is the household
 * report's own ID, as a report saved only in this browser links it, and the
 * page shows the run `?run=` names, else the report's newest run, whatever
 * its status. The run is read until it finishes; the household it names
 * (`/v2/households`) gives the people's names and the inputs.
 *
 * It has an economy report page's cover, tabs and cards, from the same
 * components: the saved report's name, who the household is, and the version
 * and date of the run shown on the cover; the report's policies, read from
 * those it links (`/v2/policies`), its headline numbers, what the reform
 * changes and the household's inputs in the Overview; and a tab for each of
 * the household's outputs, with no SPM methodology footnote. After the
 * policies come the dynamics each side ran with (`/v2/dynamics`), when either
 * has one, and after the outputs a "Python" tab holds each side's code, which
 * sets that side's policy and dynamic and pins the versions its run recorded.
 *
 * It runs again as an economy report's page does (useV2ReportPageRerun),
 * with the same notices (ReportRunNotices): only the saved report's owner
 * runs it, when its run is out of date, or, for an admin, on the same
 * versions, and a reader of someone else's link sees no out-of-date
 * notice. The owner's saved report in their account, opened at its
 * current run (no `?run=`), runs again by itself when that
 * run is out of date, at most once in a browser tab, once API v2 has found
 * its policies runnable on the current model and the model's variables
 * have loaded. The new run calculates the variables the page reads.
 * While it calculates, the stored results stay, with its progress above
 * them, and the page suggests no other re-run; once it succeeds, the page
 * switches to it, and it is saved as the saved report's current run
 * (useV2SaveCurrentRun). A saved report whose owner chooses its current
 * run never runs again by itself, and its re-run's new run opens at its
 * own link until the owner makes it current (useV2OwnerChoosesRun). A
 * re-run that fails keeps the stored results, with its error and Try
 * again. The owner's saved report with no current run starts its first
 * run when opened, and a run that failed is run again by the owner's Try
 * again.
 * The report's owner can also go on from it: "Edit in Build" on the cover
 * loads its reform, dynamic, year and household into Build's draft, and,
 * for a report saved in their account, the "Society-wide report" card of
 * the Overview (SocietyWideReportSection) runs a society-wide report with
 * the same policies, dynamic and year, with this household on its
 * Household tab. Neither is offered when the two sides use different
 * dynamics.
 * API v2's report link page (`V2ReportLinkPage`) renders it for a link
 * whose report is a household report.
 *
 * Its report is an API v2 report, whatever V3_API_ROUTES is, so its
 * sections calculate on API v2 (ReportCalculationRoutesContext), with its
 * policies as API v2 has them.
 */
export default function SavedHouseholdReportPage(props: SavedHouseholdReportPageProps) {
  return (
    <ReportCalculationRoutesContext.Provider value="v2">
      <SavedHouseholdReportContent {...props} />
    </ReportCalculationRoutesContext.Provider>
  );
}

/** The saved household report, inside SavedHouseholdReportPage's context. */
function SavedHouseholdReportContent({
  countryId,
  link,
  runId,
  linkRunReplaced = false,
}: SavedHouseholdReportPageProps) {
  const metadata = useSelector((state: RootState) => state.metadata);
  const queryClient = useQueryClient();
  const nav = useAppNavigate();
  const { search } = useAppLocation();
  const { isAccount } = useFlagshipReportStore();
  const shared = useSharedReport(isAccount ? link : undefined);
  // Without accounts, a link that names no run shows the report's newest.
  // Read once each time the link opens, as the economy report page does.
  const newestRun = useQuery({
    queryKey: ['v2-household-report-newest-run', countryId, link] as const,
    queryFn: () => fetchNewestV2ReportRun(countryId, link),
    enabled: !isAccount && !runId,
    staleTime: 'static',
    gcTime: 0,
    retry: false,
  });
  // The reader's own saved report the link names: an account's row reads
  // only for its owner, and this browser's record is this browser's.
  const recordQuery = useReportRecordQuery(link, runId);
  const reportRecord = recordQuery.data ?? null;

  // A run from Build handed its draft over to this report; Build starts fresh.
  useEffect(() => {
    clearDraftAfterRun(link);
  }, [link]);

  const sharedRecord = shared.data?.record ?? null;
  const reportId = isAccount ? (sharedRecord?.reportId ?? null) : link;
  // The run the page was opened at: the link's (`?run=`), else the saved
  // report's current run, else, without accounts, the report's newest.
  const openedRunId =
    runId ?? (isAccount ? (sharedRecord?.reportRunId ?? null) : (newestRun.data?.runId ?? null));
  // The runs a re-run in this page has switched it to (useV2ReportPageRerun),
  // by report ID, as on an economy report's page: they hold only for the
  // run the page was opened at.
  const [shownRuns, setShownRuns] = useState<Record<string, string>>({});
  const [shownRunsFor, setShownRunsFor] = useState(openedRunId);
  if (shownRunsFor !== openedRunId) {
    setShownRunsFor(openedRunId);
    setShownRuns({});
  }
  const switchedRunId = reportId ? shownRuns[reportId] : undefined;
  const reportRunId = switchedRunId ?? openedRunId;
  const linkResolved = isAccount
    ? shared.data !== undefined
    : !!runId || newestRun.data !== undefined;
  const otherKind =
    (isAccount && !!sharedRecord && !sharedRecord.reportId) ||
    (!isAccount && !!newestRun.data && newestRun.data.kind !== 'household');

  // Only the owner runs the report again; a reader of someone else's
  // shared link doesn't (Anthony's decision of 2026-12-02).
  const ownRecord = reportId && reportRecord?.reportId === reportId ? reportRecord : null;
  const canRerun = !!ownRecord;
  // The reader's saved report could not be read, and never has been: the
  // page can't tell whether they own it.
  const ownerUnknown = recordQuery.isError && recordQuery.data === undefined;
  // Whether its owner archived it: their own record says, and for anyone
  // else the shared read, once the record is known not to be theirs: read,
  // not waiting or failed (so the owner isn't shown another reader's
  // notice). Only its owner archives it, and nothing brings it back.
  const archive = useArchiveReport();
  const archived = ownRecord
    ? !!ownRecord.archived
    : !recordQuery.isPending && !ownerUnknown && !!sharedRecord?.archived;
  // The run the saved report shows as current: the shared read's, which
  // any reader gets, else this browser's record's.
  const currentRunId = isAccount
    ? (sharedRecord?.reportRunId ?? null)
    : (ownRecord?.reportRunId ?? null);
  const linkPath = `/${countryId}/report/${link}`;
  // Opened at a run other than the current one, and not moved since by a
  // re-run: the page links back to the current results.
  const atOtherRun =
    !!currentRunId && !!openedRunId && openedRunId !== currentRunId && !switchedRunId;
  const saveCurrentRun = useV2SaveCurrentRun({ countryId, link, record: ownRecord, currentRunId });

  const report = useQuery({
    queryKey: ['v2-household-report', countryId, reportId, reportRunId] as const,
    queryFn: ({ signal }) =>
      waitForV2HouseholdReport(countryId, reportId!, reportRunId, { signal }),
    initialData: () => succeededHouseholdRead(queryClient, countryId, reportId, reportRunId),
    enabled: linkResolved && !otherKind && !!reportId && !!reportRunId,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  });
  // The report at the run shown: read once that run finished, a failed
  // one included, whose versions show and from which it runs again.
  const failedRun = report.error instanceof V2HouseholdReportFailedError ? report.error : null;
  const shownReport = report.data ?? failedRun?.report;
  // What the link page has read of the report while its run calculates
  // (V2ReportLinkPage's own read, not sent again): the household, the year
  // and the run's version, which the cover names before there are results.
  const linkRead = useQuery<V2ReportItem>({
    queryKey: v2ReportQueryKeys.report(countryId, reportId ?? '', reportRunId),
    queryFn: skipToken,
  });
  const knownReport =
    shownReport ?? (linkRead.data?.kind === 'household' ? linkRead.data : undefined);
  // The variables the page reads, for the year the report calculates
  // (else the saved report's, before its first run): a re-run's new run
  // calculates them, and those a run read did not calculate (an older run)
  // are calculated for it, once the model's variables have loaded, so the
  // list of what the page reads is whole. Without a year, none is listed,
  // and a re-run calculates every variable.
  const variablesStatus = useV3Variables();
  const variablesReady = variablesStatus.status === 'ready';
  const pageYear =
    knownReport?.year !== undefined && knownReport.year !== null
      ? String(knownReport.year)
      : (ownRecord?.year ?? null);
  const baselinePolicyId = knownReport?.baseline_simulation?.policy_id ?? V2_CURRENT_LAW_POLICY_ID;
  const reformPolicyId = knownReport?.reform_simulation?.policy_id ?? undefined;
  const reportPolicies = useV2ReportPolicies(
    countryId,
    reformPolicyId ? [baselinePolicyId, reformPolicyId] : [baselinePolicyId]
  );
  const policiesPending = reportPolicies.isLoading && reportPolicies.failedPolicyIds.length === 0;
  const policies =
    policiesPending || reportPolicies.failedPolicyIds.length ? undefined : reportPolicies.policies;
  const partPolicies = useMemo(() => {
    const baseline = policies?.find(({ id }) => id === baselinePolicyId);
    const reform = knownReport?.reform_simulation
      ? policies?.find(({ id }) => id === reformPolicyId)
      : baseline;
    return { baseline, reform };
  }, [policies, baselinePolicyId, reformPolicyId, knownReport?.reform_simulation]);
  const pageVariables = useMemo(
    () => (pageYear ? householdTabVariables(countryId, pageYear, metadata, partPolicies) : []),
    [pageYear, countryId, metadata, partPolicies]
  );
  // Completion is local if the run already holds every requested value.
  // Otherwise show the saved run until we know all the variables to add.
  const waitingForVariables =
    policiesPending &&
    !!report.data &&
    uncalculatedVariables(report.data, pageVariables).length > 0;
  const completion = useQuery({
    queryKey: [
      'v2-household-report-completed',
      countryId,
      reportId,
      reportRunId,
      pageVariables,
    ] as const,
    queryFn: async ({ signal }) => {
      try {
        const completed = await completeV2HouseholdReport(report.data!, pageVariables, {
          signal,
        });
        return { report: completed, lacking: [] as string[] };
      } catch (error) {
        // A run on older versions keeps what it holds until it is re-run.
        if (error instanceof V2HouseholdReportOutOfDateError) {
          return { report: error.report, lacking: error.lacking };
        }
        throw error;
      }
    },
    // A run read that calculated every variable the page reads needs
    // nothing more: a re-run's new run has, so the page switches to it at
    // once, as an economy report's page does.
    initialData: () => {
      const read = variablesReady
        ? succeededHouseholdRead(queryClient, countryId, reportId, reportRunId)
        : undefined;
      return read && uncalculatedVariables(read, pageVariables).length === 0
        ? { report: read, lacking: [] as string[] }
        : undefined;
    },
    enabled: !!report.data && variablesReady && !waitingForVariables,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const completedReport =
    completion.data?.report ?? (waitingForVariables ? report.data : undefined);
  const householdId = knownReport?.household_id ?? null;
  const stored = useQuery({
    queryKey: v2StoredHouseholdKeys.byId(countryId, householdId ?? ''),
    queryFn: () => fetchV2Household(countryId, householdId!),
    enabled: !!householdId,
    staleTime: Infinity,
    retry: false,
  });
  const opened = useMemo(() => {
    if (!completedReport || !stored.data) {
      return null;
    }
    try {
      return {
        run: householdRunFromV2Report(completedReport, stored.data),
        household: householdFromV2Item(stored.data),
        error: null,
      };
    } catch (error) {
      return { run: null, household: null, error: plainV2HouseholdError(error) };
    }
  }, [completedReport, stored.data]);
  const details = useMemo(
    () =>
      opened?.run && opened.household && report.data && stored.data
        ? householdReportDetails({
            countryId,
            report: report.data,
            stored: stored.data,
            run: opened.run,
            household: opened.household,
            metadata,
          })
        : null,
    [countryId, opened, report.data, stored.data, metadata]
  );
  const coverSummary = useMemo(() => {
    if (details) {
      return details.summary;
    }
    const year = pageYear ?? (stored.data ? String(stored.data.default_year) : null);
    if (!year) {
      return null;
    }
    try {
      return stored.data
        ? householdReportSummary(
            householdFromV2Item(stored.data),
            year,
            countryId,
            metadata.variables
          )
        : reportYearLabel(year, countryId);
    } catch {
      // A household that can't be read says so in place of the results.
      return reportYearLabel(year, countryId);
    }
  }, [details, pageYear, stored.data, countryId, metadata.variables]);
  // The baseline's name, when it isn't current law, as an economy report's
  // page names it: by the saved report's baseline reform, else as a policy
  // without a name.
  const sharedBaseline = shared.data?.baselineReform;
  // A baseline known only by a policy that could not be loaded.
  const baselineUnreadable =
    baselinePolicyId !== V2_CURRENT_LAW_POLICY_ID &&
    !sharedBaseline &&
    reportPolicies.failedPolicyIds.includes(baselinePolicyId);
  const customBaselineLabel =
    baselinePolicyId === V2_CURRENT_LAW_POLICY_ID
      ? null
      : sharedBaseline
        ? sharedBaseline.name || UNTITLED_REFORM
        : baselineUnreadable
          ? UNKNOWN_BASELINE_LABEL
          : reportBaselineLabel(
              null,
              reportPolicies.policies.find((policy) => policy.id === baselinePolicyId)
            );
  const customBaselineArchived = useComparisonArchived(
    // One that couldn't be loaded is unknown, so nothing more is said of it.
    customBaselineLabel && customBaselineLabel !== UNKNOWN_BASELINE_LABEL
      ? ownRecord?.baselineReformId
      : null
  );

  // The baseline's column name in both tables: the cover's phrase for a
  // policy that could not be loaded is no column's name, so that column is
  // "Baseline".
  const baselineColumnName = baselineUnreadable ? null : customBaselineLabel;

  // Each side's policy and dynamic values, which its Python code sets.
  const sideValues = useV2ReportSideValues(
    countryId,
    shownReport?.baseline_simulation,
    shownReport?.reform_simulation
  );

  // A report whose policies set parameters the current model no longer has
  // cannot be run again, and until its policies are read, none is offered;
  // nor until the model's variables, which a re-run lists, have loaded.
  const { missingParameters } = reportPolicies;
  const mayRerun = canRerun && variablesReady && missingParameters.length === 0 && !policiesPending;
  // Going on from the report. Its owner takes it back to Build ("Edit in
  // Build"), and, with the report saved in their account in this country,
  // on to a society-wide report with the same policies, dynamic and year
  // (SocietyWideReportSection), as the economy report's page finds the
  // owner of its Household tab.
  const { account, scope } = useV3SavedWork();
  const ownAccountRecord =
    ownRecord && isAccountId(ownRecord.id) && account?.countryId === countryId ? ownRecord : null;
  const recordTitle = (isAccount ? sharedRecord?.title : reportRecord?.title) || '';
  const name = recordTitle || 'Household report';
  // The sides as the page shows them: a report without a reform shows its
  // one policy as the reform, so what Build gets is that side's policy and
  // dynamic. Read only for the owner.
  const ownerSides = useMemo(() => {
    if (!ownRecord || !report.data) {
      return undefined;
    }
    const { baseline_simulation: baseline, reform_simulation: reform } = report.data;
    return reform
      ? report.data
      : { ...report.data, reform_simulation: baseline, baseline_simulation: null };
  }, [ownRecord, report.data]);
  // What the reform and the policy it is compared with change, with the
  // growth settings the saved report keeps, as the economy report's page
  // reads them. Both ways on wait for both policies: Build and the new
  // report compare with the same policy, under its name.
  const sidePolicies = useV2ReportProvisions(
    countryId,
    ownerSides,
    (sharedRecord ?? ownRecord)?.growthSettings
  );
  const comparisonStatus = reportBaselineStatus(sidePolicies.baselinePolicyId, {
    currentLawId: V2_CURRENT_LAW_POLICY_ID,
    baselinePolicy: sidePolicies.baselinePolicy,
    failedPolicyIds: sidePolicies.reportPolicies.failedPolicyIds,
  });
  const policiesFailed =
    sidePolicies.reformPolicyFailed ||
    comparisonStatus === 'error' ||
    sidePolicies.reportParameters.status === 'error';
  const policiesRead =
    !policiesFailed &&
    !sidePolicies.provisionsLoading &&
    comparisonStatus === 'ready' &&
    (!sidePolicies.baselinePolicy || sidePolicies.reportParameters.status === 'ready');
  const { catalog: modelAssumptionCatalog } = useV3ModelAssumptions();
  // The dynamic the shown reform ran with, as the economy report's Adjust
  // panel reads it.
  const reformDynamic = useV2ReportDynamic(
    countryId,
    ownerSides?.reform_simulation?.dynamic_id,
    pageYear ?? ''
  );
  // Build and a society-wide report from app v3 run one dynamic for both
  // sides, so a report whose two sides differ goes on to neither.
  const oneDynamic =
    !report.data?.reform_simulation ||
    (report.data.baseline_simulation?.dynamic_id ?? null) ===
      (report.data.reform_simulation.dynamic_id ?? null);
  // The owner's saved household that names the report's household: Build
  // runs on it, under its name. A report kept only in this browser has none.
  const ownSavedHousehold = useQuery({
    queryKey: ['household-report-saved-household', scope, countryId, householdId] as const,
    queryFn: () => new ApiSavedHouseholdStore(account!).findByHousehold(householdId!),
    enabled: !!ownAccountRecord && !!account && !!householdId && oneDynamic,
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const reportUnread =
    !opened?.household &&
    (!!opened?.error || completion.isError || stored.isError || variablesStatus.status === 'error');
  const editInBuildWaitsFor = !opened?.household
    ? reportUnread
      ? null
      : 'the report'
    : !policiesRead
      ? policiesFailed
        ? null
        : 'the policies'
      : reformDynamic.status === 'loading'
        ? 'the dynamic'
        : ownAccountRecord && (ownSavedHousehold.isPending || ownSavedHousehold.isFetching)
          ? 'your saved household'
          : null;
  const editInBuildFailure = reportUnread
    ? 'The report could not be read.'
    : policiesFailed
      ? 'The policies could not be read.'
      : null;
  // A failed read of the dynamic, or of the saved household, is read again
  // on the next press: the dynamic's alone, the saved household's on the
  // way to Build.
  const dynamicUnread = reformDynamic.status === 'error';
  const savedHouseholdUnread = !!ownAccountRecord && ownSavedHousehold.isError;
  const editInBuild = async () => {
    if (!ownRecord || !opened?.household || editInBuildWaitsFor || editInBuildFailure) {
      return;
    }
    if (reformDynamic.status === 'error') {
      void reformDynamic.retry();
      return;
    }
    // Build opens only while the person is still on this page.
    const pagePath = window.location.pathname;
    let savedHousehold: SavedHouseholdRow | null = null;
    if (ownAccountRecord) {
      const read = savedHouseholdUnread ? await ownSavedHousehold.refetch() : ownSavedHousehold;
      if (read.isError || window.location.pathname !== pagePath) {
        return;
      }
      savedHousehold = read.data ?? null;
    }
    loadReportIntoDraft(
      {
        countryId: countryId as CountryId,
        title: name,
        year: Number(pageYear) || undefined,
        household: {
          household: opened.household.toJSON(),
          name: savedHousehold ? (savedHousehold.label ?? '') : recordTitle,
          ...(savedHousehold ? { savedHouseholdId: savedHousehold.id } : {}),
        },
        provisions: sidePolicies.provisions,
        onePolicy: !report.data?.reform_simulation,
        baseline: sidePolicies.baselinePolicy && {
          reformId: ownRecord.baselineReformId ?? null,
          label: customBaselineLabel ?? '',
          v2PolicyId: sidePolicies.baselinePolicy.id,
        },
        baselineProvisions: sidePolicies.baselineProvisions,
        baselineStatus: comparisonStatus,
        ownRecord,
        isDynamic: (path) => isDynamicParameter(modelAssumptionCatalog, path),
      },
      { name: recordTitle, dynamics: reformDynamic.dynamics }
    );
    nav.push(`/${countryId}/build`);
  };

  const linkRunId = linkRunReplaced
    ? null
    : new URLSearchParams(search).get(REPORT_RUN_PARAM) || null;
  // The owner's saved report in their account, opened at its current run:
  // its link names no other run (`?run=`). A report saved only in this
  // browser has no current run to bring up to date.
  const atCurrentRunOfAccount = !!ownRecord && isAccountId(ownRecord.id) && !linkRunId;
  // The owner's saved report whose current run changes only when they
  // choose, as on an economy report's page: it never runs again by itself,
  // and a re-run's new run opens at its own link until the owner makes it
  // current.
  const ownerRunChoice = useV2OwnerChoosesRun({
    ownRecord,
    currentRunId,
    openedRunId,
    linkRunId,
    shownRunId: reportRunId,
    shownRun: shownReport?.run,
    atOtherRun,
    saveCurrentRun,
  });
  const { runList, offer, reportRerun, openedOtherRun } = useV2ReportPageRerun({
    countryId,
    reportId: reportId ?? '',
    report: shownReport,
    householdVariables: pageVariables,
    readYears: NO_YEARS,
    setShownRuns,
    canRerun: mayRerun,
    sessionKey: ownRecord ? savedReportSessionKey(ownRecord) : undefined,
    // The owner's saved report with no current run starts its first run,
    // shown as soon as API v2 names it, once the variables it lists load.
    startFirstRun:
      canRerun &&
      variablesReady &&
      !policiesPending &&
      linkResolved &&
      !openedRunId &&
      !switchedRunId,
    // Out of date, it runs again by itself once API v2 has checked that its
    // policies run on the current model, as an economy report's page does
    // (Anthony's decisions of 2026-12-03); while that can't be known, its
    // owner can still re-run it. One whose owner chooses its current run
    // never does.
    automaticRerun:
      mayRerun &&
      atCurrentRunOfAccount &&
      reportPolicies.missingParametersChecked &&
      !ownerRunChoice.ownerChoosesRun,
    linkRunId: ownerRunChoice.rerunLinkRunId,
    onSwitched: ownerRunChoice.onRerunSwitched,
  });
  const rerunState = reportRerun.state;
  // A saved report with no current run whose first run the page shows:
  // calculating, failed, or succeeded and not yet saved. Its results so
  // far are that run's own, not an earlier run's.
  const firstRunShown =
    !openedRunId &&
    !!switchedRunId &&
    (shownReport?.run?.status !== 'succeeded' ||
      (rerunState.status === 'running' && rerunState.runs?.[reportId ?? ''] === switchedRunId));
  // A refusal shows in the page's notices, from the re-run's state.
  const runAgain = () => void reportRerun.rerun({ force: false }).catch(() => undefined);

  // The page has the tabs an economy report's page has: its sections once
  // its results are read, and "Run history" for a report with more than one
  // run. Until its runs are read, or when they could not be, only an address
  // opening Run history has that tab, so the tab says so rather than the
  // Overview opening.
  const listedRuns = runList.data?.items;
  const shownRun = shownReport?.run;
  const hasRunHistory =
    !!shownRun &&
    (listedRuns
      ? listedRuns.length > 1
      : new URLSearchParams(search).get(REPORT_TAB_PARAM) === REPORT_RUN_HISTORY_TAB);
  const resultsRead = variablesReady && !!opened?.run && !!opened.household && !!details;
  const sections = [
    ...(resultsRead ? RESULT_SECTIONS : [OVERVIEW_SECTION]),
    ...(hasRunHistory ? [RUN_HISTORY_SECTION] : []),
  ];
  const reportTabs = useReportTabs(sections, {
    onOpened: (tab) => {
      const output = HOUSEHOLD_BREAKDOWN_VIEWS.find(({ value }) => value === tab);
      if (output) {
        trackHouseholdOutputViewed({
          countryId,
          tab: HOUSEHOLD_BREAKDOWN_ANALYTICS_NAMES[output.value],
        });
      }
    },
  });
  // When the calculation both charts across earnings read started, for the
  // run shown: when the reader first opened either, or when Try again
  // started it again. Another run's is another calculation.
  const [variationStart, setVariationStart] = useState<{ runId: string | null; at: number }>();
  const variationStartedAt = variationStart?.runId === reportRunId ? variationStart.at : undefined;
  const restartVariation = useCallback(
    () => setVariationStart({ runId: reportRunId, at: Date.now() }),
    [reportRunId]
  );
  const startVariation = useCallback(
    () =>
      setVariationStart((start) =>
        start?.runId === reportRunId ? start : { runId: reportRunId, at: Date.now() }
      ),
    [reportRunId]
  );
  // The run history's links open each run on its Overview: they keep the
  // page's other parameters, but not the open tab.
  const overviewSearch = useMemo(() => {
    const parameters = new URLSearchParams(search);
    parameters.delete(REPORT_TAB_PARAM);
    return parameters.toString();
  }, [search]);

  const quietText = { margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary };

  // A read that failed with nothing to show. A background re-read that fails
  // keeps what is on screen.
  const linkQuery = isAccount ? shared : newestRun;
  // The household is read for the cover too: only once the run has succeeded
  // does a failure to read it take the results' place.
  const failedQuery = [linkQuery, report, completion, ...(report.data ? [stored] : [])].find(
    (query) => query.isError && query.data === undefined
  );
  const reportOutcome = report.data === undefined ? report.error : opened?.error;
  const rerunRunning = rerunState.status === 'running';
  // Whether the re-run notices show above the body: not for a link that
  // opens no household report, nor for a failed run with nothing running,
  // whose error offers the re-run itself.
  let showNotices = linkResolved;
  const variablesError = variablesStatus.status === 'error' && (
    <ErrorState
      title="The model's variables could not be loaded"
      description={variablesStatus.message ?? undefined}
      onRetry={() => variablesStatus.retry()}
    />
  );
  let body: ReactNode;
  if ((isAccount && shared.data === null) || (!isAccount && isV2ApiError(newestRun.error, 404))) {
    showNotices = false;
    body = <ReportLoadError notFound onRetry={() => linkQuery.refetch()} />;
  } else if (otherKind || failedQuery?.error instanceof V2NotHouseholdReportError) {
    // Reading it again cannot change its kind.
    showNotices = false;
    body = NOT_HOUSEHOLD;
  } else if (
    failedRun &&
    canRerun &&
    !rerunRunning &&
    (variablesStatus.status === 'loading' || reportPolicies.firstAnswerPending)
  ) {
    // Whether its owner may run it again isn't known yet, so nothing is
    // offered: Try again would only reload the page.
    showNotices = false;
    body = <RunLoading label="Loading report" />;
  } else if (failedRun) {
    // Reading the same run again cannot calculate it: only a new run can,
    // which its owner starts here, its progress showing above. A report
    // that can't be run again names the parameters that stop it instead,
    // as the economy report page does. The owner's new run lists the
    // model's variables, so until they load, the page says why it offers
    // none, with their own Try again.
    showNotices = rerunRunning;
    const reason = rerunState.status === 'failed' ? rerunState.message : failedRun.reason;
    body = rerunRunning ? null : missingParameters.length > 0 ? (
      <MissingParametersNotice subject="This household report" parameterPaths={missingParameters} />
    ) : (
      <Stack style={{ gap: spacing.md }}>
        <ReportCalculationError
          message={reason}
          messageIsPlain
          scope="for this household"
          // A reader who may not run the report again can only reload it.
          onRetry={mayRerun ? runAgain : undefined}
        />
        {canRerun && variablesError}
      </Stack>
    );
  } else if (reportOutcome instanceof V2HouseholdReportNotRunError) {
    body = NOT_CALCULATED;
  } else if (failedQuery || opened?.error) {
    body = (
      <ErrorState
        title="This household report could not be opened"
        description={
          <span style={{ overflowWrap: 'anywhere' }}>
            {plainV2HouseholdError(failedQuery?.error ?? opened?.error).message}
          </span>
        }
        onRetry={failedQuery ? () => failedQuery.refetch() : undefined}
      />
    );
  } else if (!linkResolved || (!reportRunId && recordQuery.isLoading)) {
    body = <RunLoading label="Loading report" />;
  } else if (!reportRunId) {
    // A saved report with no current run, or a report with no run at all.
    // Its owner's page starts the first run, whose progress or failure
    // shows in the notices above, once the variables it lists have loaded.
    // A reader of a saved report is told only that it has no results: its
    // report may have been calculated.
    body = !canRerun ? (
      isAccount ? (
        NO_CURRENT_RUN
      ) : (
        NOT_CALCULATED
      )
    ) : variablesError ? (
      variablesError
    ) : rerunState.status === 'idle' ? (
      <RunLoading label="Starting the calculation" />
    ) : null;
  } else if (!report.data) {
    // The first run the page started shows its progress in the notices.
    body =
      firstRunShown && rerunRunning ? null : (
        <RunWait>
          <RunProgress
            title="Calculating this household report"
            expectedMs={HOUSEHOLD_RUN_EXPECTED_MS}
          />
        </RunWait>
      );
  } else if (variablesError) {
    body = variablesError;
  } else if (!opened?.run || !opened.household || !details) {
    body = <RunLoading label="Loading report" />;
  } else {
    const { run, household } = opened;
    const { runsReform, summary } = details;
    const { baseline_simulation: baseline, reform_simulation: reform } = report.data;
    // A baseline with a policy or a dynamic of its own: both tables then show a Baseline column.
    const customBaseline = Boolean(baseline?.policy_id) || Boolean(baseline?.dynamic_id);
    body = (
      <>
        {completion.data && completion.data.lacking.length > 0 && (
          <Text role="status" style={quietText}>
            This report was calculated on an older version of the model, so some of its figures are
            missing here.{mayRerun && !rerunRunning ? ' Re-run it to see every figure.' : ''}
          </Text>
        )}
        {/* One column grid: Default value sits under Current law, each side under its own. */}
        <PolicyValuesGrid>
          <HouseholdReportPolicies
            countryId={countryId}
            baselinePolicyId={baseline?.policy_id ?? null}
            reformPolicyId={reform ? (reform.policy_id ?? null) : undefined}
            baselineName={baselineColumnName}
            customBaseline={customBaseline}
          />
          {/* Nothing for a report with no dynamic. */}
          <ReportDynamics
            countryId={countryId}
            year={details.year}
            baselineDynamicId={baseline?.dynamic_id ?? null}
            reformDynamicId={reform ? (reform.dynamic_id ?? null) : undefined}
            customBaseline={customBaseline}
            baselineName={baselineColumnName}
          />
        </PolicyValuesGrid>
        <HouseholdReportResult
          run={
            runsReform
              ? explainHouseholdChanges(run, countryId, details.year, metadata, partPolicies)
              : run
          }
          countryId={countryId as CountryId}
          summary={summary}
          runsReform={runsReform}
          onOpenNetIncome={() => reportTabs.selectTab('net-income')}
        />
        {/* A row of three for the report's owner, as in a society-wide report's Overview; without the last, the two fill it. */}
        <div style={reportCardColumns(VARIATION_CARDS.length + 1)}>
          {VARIATION_CARDS.map(({ id, ...card }) => (
            <ReportSectionCard key={id} {...card} onOpen={() => reportTabs.selectTab(id)} />
          ))}
          {ownAccountRecord && account && (
            <SocietyWideReportSection
              countryId={countryId as CountryId}
              account={account}
              title={recordTitle}
              sourceNote={ownAccountRecord.sourceNote ?? ''}
              year={Number(pageYear)}
              report={report.data}
              provisions={
                policiesRead && reformDynamic.status !== 'loading' ? sidePolicies.provisions : null
              }
              provisionsFailed={policiesFailed}
              missingParameters={[
                ...missingParameters,
                ...(reformDynamic.status === 'ready' ? reformDynamic.missingParameters : []),
              ]}
              reformId={ownAccountRecord.reformId ?? null}
              baselineReformId={ownAccountRecord.baselineReformId ?? null}
              baselineLabel={customBaselineLabel ?? ''}
              variables={pageVariables}
            />
          )}
        </div>
        <ReportCard title="Household inputs" icon={IconHome}>
          <HouseholdInputsTable household={household} variables={metadata.variables} />
        </ReportCard>
      </>
    );
  }

  // The Python tab: a block for each side, which sets its policy and
  // dynamic once they are read; until then each block says why it has no
  // code, and a failed read offers Try again.
  const pythonCode = resultsRead &&
    opened?.run &&
    opened.household &&
    details &&
    report.data &&
    stored.data && (
      <Stack style={{ gap: spacing.md }}>
        {sideValues.status === 'error' && (
          <ErrorState
            compact
            title="Could not load the report's policies and dynamics"
            description="The code sets them, so it shows once they load."
            onRetry={sideValues.retry}
          />
        )}
        <HouseholdReproducibility
          countryId={countryId}
          year={details.year}
          simulations={householdReproductions({
            countryId,
            run: opened.run,
            household: opened.household,
            sides: sideValues,
            hasReform: !!report.data.reform_simulation,
            personOrder: storedPersonNames(stored.data.household_data),
          })}
          offerDataFrame
        />
      </Stack>
    );

  const cover = (
    <ReportCover
      title={name}
      // A report on one policy alone compares nothing: "Policy changes" names that policy.
      customBaselineLabel={knownReport?.reform_simulation ? customBaselineLabel : null}
      customBaselineArchived={customBaselineArchived}
      details={[coverSummary]}
      runDetails={knownReport?.run ? runDetailsParts(knownReport.run, countryId) : undefined}
      actions={
        <Group gap="sm" wrap="wrap">
          {ownRecord && report.data && oneDynamic && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void editInBuild()}
              disabled={!!editInBuildWaitsFor || !!editInBuildFailure}
              title={
                editInBuildFailure ??
                (editInBuildWaitsFor
                  ? `Reading ${editInBuildWaitsFor}`
                  : dynamicUnread
                    ? 'The dynamic could not be read. Press to read it again.'
                    : savedHouseholdUnread
                      ? 'Your saved household could not be read. Press to try again.'
                      : undefined)
              }
            >
              <IconPencil aria-hidden />
              Edit in Build
            </Button>
          )}
          <PublishReportButton
            countryId={countryId}
            userReportId={link}
            ownRecord={recordQuery.data ?? null}
          />
          <ArchiveReportButton ownRecord={ownRecord} archive={archive} />
          {/* An admin's recalculation is offered only where the notices
              that show its progress and error are. */}
          <RecalculateButton
            canRerun={showNotices && mayRerun}
            offer={offer}
            rerun={rerunState}
            // A refusal shows in the notice, from the re-run's state.
            onRerun={(options) => void reportRerun.rerun(options).catch(() => undefined)}
          />
        </Group>
      }
    />
  );

  // What "Share" on a card posts, once the results of the run shown are read.
  const sharedChartPage: SharedChartPage | null =
    resultsRead && reportRunId && report.data
      ? {
          countryId: countryId as CountryId,
          link,
          // The saved report's own link opens its current run; any other run is named.
          linkRunId: isAccount && reportRunId === currentRunId ? null : reportRunId,
          runId: reportRunId,
          reports: [report.data],
          shownYear: null,
          isYearLoading: false,
          reportName: name,
          details: details.summary,
        }
      : null;

  return (
    <Stack style={{ width: '100%', minWidth: 0, gap: spacing.xl }}>
      {cover}
      {/* In every state of the page, as on the economy report's. */}
      <ArchivedReportNotice archived={archived} ownRecord={ownRecord} archive={archive} />
      {showNotices && (
        <ReportRunNotices
          countryId={countryId}
          currentRunHref={
            ownerRunChoice.notices.linksBack
              ? pathWithReportRun(linkPath, search, isAccount ? null : currentRunId)
              : null
          }
          onOpenRun={nav.push}
          ownerUnknown={ownerUnknown}
          onRetryOwner={() => void recordQuery.refetch()}
          saveCurrentRun={saveCurrentRun}
          shownRunId={reportRunId ?? undefined}
          // Their notice speaks of the results stored, so it waits for them.
          missingParameters={report.data ? missingParameters : []}
          mayRerun={mayRerun}
          // No earlier results are on show: the first run, before it is
          // named or once it is, or a failed run being run again.
          firstRun={firstRunShown || !reportRunId || !!failedRun}
          openedOtherRun={openedOtherRun}
          offer={offer}
          reportRerun={reportRerun}
          expectedMs={HOUSEHOLD_RUN_EXPECTED_MS}
          ownerChoosesCurrentRun={ownerRunChoice.notices.ownerChoosesCurrentRun}
          newRunQuestion={ownerRunChoice.notices.newRunQuestion}
          showOnLink={ownerRunChoice.notices.showOnLink}
          // So the progress sits where a society-wide report's does.
          collapseWhenEmpty={!resultsRead}
        />
      )}
      {resultsRead || (shownRun && hasRunHistory) ? (
        <SharedChartProvider page={sharedChartPage}>
          <Tabs
            value={reportTabs.activeTab}
            onValueChange={reportTabs.selectTab}
            style={{ gap: spacing.xl }}
          >
            <ReportTabList sections={sections} onTabFocus={reportTabs.markTabFocused} />
            <ReportTabPanel id={OVERVIEW_SECTION.id} tabs={reportTabs}>
              <Stack style={{ gap: spacing.xl }}>{body}</Stack>
            </ReportTabPanel>
            {resultsRead &&
              HOUSEHOLD_BREAKDOWN_VIEWS.map(({ value }) => (
                <ReportTabPanel key={value} id={value} tabs={reportTabs}>
                  <HouseholdBreakdowns
                    view={value}
                    source={details.breakdowns}
                    variationStartedAt={variationStartedAt}
                    onVariationOpen={startVariation}
                    onVariationRestart={restartVariation}
                  />
                </ReportTabPanel>
              ))}
            {pythonCode && (
              <ReportTabPanel id={PYTHON_CODE_SECTION.id} tabs={reportTabs}>
                <Stack style={{ gap: spacing.md, paddingBottom: spacing['2xl'] }}>
                  <ReportSectionHeading
                    id={PYTHON_CODE_SECTION.id}
                    title={PYTHON_CODE_SECTION.label}
                  />
                  {pythonCode}
                </Stack>
              </ReportTabPanel>
            )}
            {shownRun && hasRunHistory && (
              <ReportTabPanel id={RUN_HISTORY_SECTION.id} tabs={reportTabs}>
                <ReportRunHistorySection>
                  <HouseholdRunHistory
                    countryId={countryId as CountryId}
                    reportId={reportId!}
                    shownImpact={opened?.run ?? null}
                    shownFailed={reportUnread}
                    shownRead={report.data}
                    stored={stored.data}
                    storedFailed={stored.isError && stored.data === undefined}
                    runsReform={!!shownReport?.reform_simulation}
                    shownRunId={shownRun.id}
                    runs={listedRuns}
                    runsFailed={runList.isError}
                    onRetryRuns={() => void runList.refetch()}
                    currentRunId={currentRunId}
                    // Each other run that succeeded opens on its Overview by its
                    // link: the current one at the saved report's own, any other
                    // by `?run=`.
                    runHref={(run) =>
                      run.status !== 'succeeded' || run.id === shownRun.id
                        ? undefined
                        : pathWithReportRun(
                            linkPath,
                            overviewSearch,
                            run.id === currentRunId && isAccount ? null : run.id
                          )
                    }
                    onOpenRun={nav.push}
                  />
                </ReportRunHistorySection>
              </ReportTabPanel>
            )}
          </Tabs>
        </SharedChartProvider>
      ) : (
        body
      )}
    </Stack>
  );
}
