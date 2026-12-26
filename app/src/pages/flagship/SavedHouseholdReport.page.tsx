import { useMemo, useState, type ReactNode } from 'react';
import { IconPencil } from '@tabler/icons-react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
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
import { fetchNewestV2ReportRun, type V2ReportItem } from '@/api/v2Reports';
import { isV2ApiError } from '@/api/v2UserClient';
import MissingParametersNotice from '@/components/flagship/MissingParametersNotice';
import PublishReportButton from '@/components/flagship/publishedReport/PublishReportButton';
import { householdReportDetails } from '@/components/flagship/report/household/householdReportDetails';
import HouseholdReportPolicies from '@/components/flagship/report/household/HouseholdReportPolicies';
import HouseholdReportResult from '@/components/flagship/report/household/HouseholdReportResult';
import {
  householdResultCardStyle,
  LoadingStatus,
} from '@/components/flagship/report/household/householdResultParts';
import { HOUSEHOLD_RUN_EXPECTED_MS } from '@/components/flagship/report/household/householdRunParts';
import HouseholdSubPage from '@/components/flagship/report/household/HouseholdSubPage';
import SocietyWideReportSection from '@/components/flagship/report/household/SocietyWideReportSection';
import RecalculateButton from '@/components/flagship/report/RecalculateButton';
import ReportRunHistory from '@/components/flagship/report/ReportRunHistory';
import ReportRunNotices from '@/components/flagship/report/ReportRunNotices';
import ReportRunVersions from '@/components/flagship/report/ReportRunVersions';
import {
  OVERVIEW_SECTION,
  ReportRunHistorySection,
  ReportTabList,
  ReportTabPanel,
  RUN_HISTORY_SECTION,
  useReportTabs,
} from '@/components/flagship/report/ReportTabs';
import RunProgress from '@/components/flagship/report/RunProgress';
import { ErrorState } from '@/components/flagship/states';
import V3VariablesGate from '@/components/flagship/V3VariablesGate';
import { Button, Group, Stack, Tabs, Text, Title } from '@/components/ui';
import { useAppLocation } from '@/contexts/LocationContext';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { colors, spacing, typography } from '@/designTokens';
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
import { useV2SaveCurrentRun } from '@/hooks/useV2SaveCurrentRun';
import { useV3Variables } from '@/hooks/useV3Variables';
import type { CountryId } from '@/libs/countries';
import { loadProvisionsIntoDraft } from '@/libs/draftReform';
import { householdTabVariables } from '@/libs/flagship/householdTabVariables';
import { householdRunFromV2Report, plainV2HouseholdError } from '@/libs/flagship/v2HouseholdRun';
import { v2StoredHouseholdKeys } from '@/libs/queryKeys';
import { householdFromV2Item } from '@/models/household/v2DocumentCodec';
import type { RootState } from '@/store';
import type { MetadataState } from '@/types/metadata';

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
}

/** One section of the report, named for assistive technology. */
function ReportSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} style={{ ...householdResultCardStyle, minWidth: 0 }}>
      {children}
    </section>
  );
}

const NOT_CALCULATED = (
  <ErrorState
    title="This household report has not been calculated"
    description="Its calculation has not run, so there is no result to show."
  />
);

const NOT_HOUSEHOLD = (
  <ErrorState
    title="This is not a household report"
    description="The link names a report of another kind."
  />
);

const NOT_FOUND = (
  <ErrorState
    title="This report could not be found"
    description="It may have been deleted, or the link may be incomplete."
  />
);

/** A household report has no years of its own to read before a re-run switches. */
const NO_YEARS: readonly string[] = [];

/**
 * The page's tabs for a report with more than one run: everything else it
 * shows under Overview, its runs under Run history.
 */
const TABS_WITH_RUN_HISTORY = [OVERVIEW_SECTION, RUN_HISTORY_SECTION];
const OVERVIEW_ONLY = [OVERVIEW_SECTION];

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
 * It shows the saved report's name, the versions and date of the run shown,
 * the net income headline (the change in it when the report has a reform),
 * the breakdowns, the household's inputs and the report's policies, read
 * from the policies the report links (`/v2/policies`), with no SPM
 * methodology footnote.
 *
 * It runs again as an economy report's page does (useV2ReportPageRerun),
 * with the same notices (ReportRunNotices): only the saved report's owner
 * runs it, when its run is out of date, or, for an admin, on the same
 * versions, and a reader of someone else's link sees the out-of-date
 * notice without the action. The owner's saved report in their account,
 * opened at its current run (no `?run=`), runs again by itself when that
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
 * The report's owner can also go on from it: "Edit in Build" beside the
 * title loads its reform, dynamic, year and household into Build's draft,
 * and, for a report saved in their account, the "Society-wide report"
 * section (SocietyWideReportSection) runs a society-wide report with the
 * same policies, dynamic and year, with this household on its Household
 * tab. Neither is offered when the two sides use different dynamics.
 * API v2's report link page (`V2ReportLinkPage`) renders it for a link
 * whose report is a household report: see
 * `pages/flagship/householdEntryPoints.ts`.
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
function SavedHouseholdReportContent({ countryId, link, runId }: SavedHouseholdReportPageProps) {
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
  // The variables the page reads, for the year the report calculates
  // (else the saved report's, before its first run): a re-run's new run
  // calculates them, and those a run read did not calculate (an older run)
  // are calculated for it, once the model's variables have loaded, so the
  // list of what the page reads is whole. Without a year, none is listed,
  // and a re-run calculates every variable.
  const variablesStatus = useV3Variables();
  const variablesReady = variablesStatus.status === 'ready';
  const pageYear =
    shownReport?.year !== undefined && shownReport.year !== null
      ? String(shownReport.year)
      : (ownRecord?.year ?? null);
  const pageVariables = useMemo(
    () =>
      pageYear
        ? householdTabVariables(countryId, pageYear, metadata as unknown as MetadataState)
        : [],
    [pageYear, countryId, metadata]
  );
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
    enabled: !!report.data && variablesReady,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const completedReport = completion.data?.report;
  const householdId = report.data?.household_id ?? null;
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
  // The policies the report links (`/v2/policies`), checked against the
  // current model; its Policy section reads them too.
  const reportPolicies = useV2ReportPolicies(countryId, [
    shownReport?.baseline_simulation?.policy_id ?? undefined,
    shownReport?.reform_simulation?.policy_id ?? undefined,
  ]);

  // A report whose policies set parameters the current model no longer has
  // cannot be run again, and until its policies are read, none is offered;
  // nor until the model's variables, which a re-run lists, have loaded.
  const { missingParameters } = reportPolicies;
  const mayRerun =
    canRerun &&
    variablesReady &&
    missingParameters.length === 0 &&
    !reportPolicies.firstAnswerPending;

  // Going on from the report. Its owner takes it back to Build ("Edit in
  // Build"), and, with the report saved in their account in this country,
  // on to a society-wide report with the same policies, dynamic and year
  // (SocietyWideReportSection), as the economy report's page finds the
  // owner of its Household tab.
  const { account, scope } = useV3SavedWork();
  const ownAccountRecord =
    ownRecord && isAccountId(ownRecord.id) && account?.countryId === countryId ? ownRecord : null;
  const recordTitle = (isAccount ? sharedRecord?.title : reportRecord?.title) || '';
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
  // What the reform changes, with the growth settings the saved report
  // keeps, as the economy report's page reads it.
  const reformChanges = useV2ReportProvisions(
    countryId,
    ownerSides,
    (sharedRecord ?? ownRecord)?.growthSettings
  );
  const reformChangesFailed =
    reformChanges.reformPolicyFailed || reformChanges.reportParameters.status === 'error';
  const reformChangesRead = !reformChanges.provisionsLoading && !reformChangesFailed;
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
  const editInBuildWaitsFor = !opened?.household
    ? 'the household'
    : !reformChangesRead
      ? reformChangesFailed
        ? null
        : 'the reform'
      : reformDynamic.status === 'loading'
        ? 'the dynamic'
        : ownAccountRecord && (ownSavedHousehold.isPending || ownSavedHousehold.isFetching)
          ? 'your saved household'
          : null;
  const editInBuildFailure = reformChangesFailed ? 'The reform could not be read.' : null;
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
    // A report without a reform shows its one policy as the reform: Build
    // gets it as the reform, under its saved reform, compared with current law.
    const withoutReform = !report.data?.reform_simulation;
    loadProvisionsIntoDraft(countryId as CountryId, reformChanges.provisions, {
      label: recordTitle,
      year: Number(pageYear) || undefined,
      reformId: withoutReform ? ownRecord.baselineReformId : ownRecord.reformId,
      baselineReformId: withoutReform ? null : ownRecord.baselineReformId,
      dynamics: reformDynamic.dynamics,
      household: {
        household: opened.household.toJSON(),
        name: savedHousehold ? (savedHousehold.label ?? '') : recordTitle,
        ...(savedHousehold ? { savedHouseholdId: savedHousehold.id } : {}),
      },
    });
    nav.push(`/${countryId}/build`);
  };

  const linkRunId = new URLSearchParams(search).get(REPORT_RUN_PARAM) || null;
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
    sessionKey: ownRecord?.id,
    // The owner's saved report with no current run starts its first run,
    // shown as soon as API v2 names it, once the variables it lists load.
    startFirstRun: canRerun && variablesReady && linkResolved && !openedRunId && !switchedRunId,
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

  // A report with more than one run has "Overview" and "Run history" tabs,
  // as an economy report's page does. Until its runs are read, or when
  // they could not be, only an address opening Run history keeps the tabs,
  // so the tab says so rather than the Overview opening.
  const listedRuns = runList.data?.items;
  const shownRun = shownReport?.run;
  const hasRunHistory =
    !!shownRun &&
    (listedRuns
      ? listedRuns.length > 1
      : new URLSearchParams(search).get(REPORT_TAB_PARAM) === REPORT_RUN_HISTORY_TAB);
  const reportTabs = useReportTabs(hasRunHistory ? TABS_WITH_RUN_HISTORY : OVERVIEW_ONLY);
  // The run history's links open each run on its Overview: they keep the
  // page's other parameters, but not the open tab.
  const overviewSearch = useMemo(() => {
    const parameters = new URLSearchParams(search);
    parameters.delete(REPORT_TAB_PARAM);
    return parameters.toString();
  }, [search]);

  const quietText = { margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary };
  const name = (isAccount ? sharedRecord?.title : reportRecord?.title) || 'Household report';

  // A read that failed with nothing to show. A background re-read that fails
  // keeps what is on screen.
  const linkQuery = isAccount ? shared : newestRun;
  const failedQuery = [linkQuery, report, completion, stored].find(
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
    body = NOT_FOUND;
  } else if (otherKind || failedQuery?.error instanceof V2NotHouseholdReportError) {
    // Reading it again cannot change its kind.
    showNotices = false;
    body = NOT_HOUSEHOLD;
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
        <ErrorState
          title="This household report's calculation failed"
          description={
            reason ? <span style={{ overflowWrap: 'anywhere' }}>{reason}</span> : undefined
          }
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
    body = <LoadingStatus>Opening the saved report</LoadingStatus>;
  } else if (!reportRunId) {
    // A saved report with no current run, or a report with no run at all.
    // Its owner's page starts the first run, whose progress or failure
    // shows in the notices above, once the variables it lists have loaded.
    body = !canRerun ? (
      NOT_CALCULATED
    ) : variablesError ? (
      variablesError
    ) : rerunState.status === 'idle' ? (
      <LoadingStatus>Starting the calculation</LoadingStatus>
    ) : null;
  } else if (!report.data) {
    // The first run the page started shows its progress in the notices.
    body =
      firstRunShown && rerunRunning ? null : (
        <RunProgress
          title="Calculating this household report"
          expectedMs={HOUSEHOLD_RUN_EXPECTED_MS}
        />
      );
  } else if (variablesError) {
    body = variablesError;
  } else if (!opened?.run || !opened.household || !details) {
    body = <LoadingStatus>Reading the household</LoadingStatus>;
  } else {
    const { run, household } = opened;
    const { year, runsReform, summary, breakdowns } = details;
    const { baseline_simulation: baseline, reform_simulation: reform } = report.data;
    body = (
      <V3VariablesGate label="Loading the household report">
        {completion.data && completion.data.lacking.length > 0 && (
          <Text role="status" style={quietText}>
            This report was calculated on an older version of the model, so some of its figures are
            missing here.{mayRerun && !rerunRunning ? ' Re-run it to see every figure.' : ''}
          </Text>
        )}
        <Text style={quietText}>
          {runsReform
            ? `Reform compared with ${baseline?.policy_id ? 'its baseline policy' : 'current law'}`
            : 'Under one policy'}
        </Text>
        <HouseholdReportResult
          run={run}
          countryId={countryId as CountryId}
          summary={summary}
          runsReform={runsReform}
          breakdowns={breakdowns}
        />
        {ownAccountRecord && account && (
          <SocietyWideReportSection
            countryId={countryId as CountryId}
            account={account}
            title={recordTitle}
            sourceNote={ownAccountRecord.sourceNote ?? ''}
            year={Number(year)}
            report={report.data}
            provisions={reformChangesRead ? reformChanges.provisions : null}
            provisionsFailed={reformChangesFailed}
            reformId={ownAccountRecord.reformId ?? null}
            baselineReformId={ownAccountRecord.baselineReformId ?? null}
            baselineLabel={shared.data?.baselineReform?.name || 'Untitled reform'}
            variables={pageVariables}
          />
        )}
        <ReportSection label="Household inputs">
          <HouseholdSubPage baselineHousehold={household} />
        </ReportSection>
        <ReportSection label="Policy">
          <HouseholdReportPolicies
            countryId={countryId}
            year={year}
            baselinePolicyId={baseline?.policy_id ?? null}
            reformPolicyId={reform ? (reform.policy_id ?? null) : undefined}
          />
        </ReportSection>
      </V3VariablesGate>
    );
  }

  // After the notices' choice above: an admin's recalculation sits beside
  // the title only where the notices that show its progress and error do.
  const heading = (
    <Stack style={{ gap: spacing.xs }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.md,
        }}
      >
        <Title order={1} style={{ margin: 0 }}>
          {name}
        </Title>
        {/* Hidden while no button shows, so that a title filling the
            row leaves no empty item to wrap under it, with a gap above. */}
        <Group gap="sm" wrap="wrap" className="tw:empty:hidden">
          {ownRecord && report.data && oneDynamic && (
            <Button
              variant="outline"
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
              <IconPencil size={16} aria-hidden />
              Edit in Build
            </Button>
          )}
          <PublishReportButton
            countryId={countryId}
            userReportId={link}
            ownRecord={recordQuery.data ?? null}
          />
          <RecalculateButton
            canRerun={showNotices && mayRerun}
            offer={offer}
            rerun={rerunState}
            // A refusal shows in the notice, from the re-run's state.
            onRerun={(options) => void reportRerun.rerun(options).catch(() => undefined)}
          />
        </Group>
      </div>
      {shownRun && <ReportRunVersions countryId={countryId} shownRun={shownRun} />}
    </Stack>
  );

  return (
    <Stack style={{ width: '100%', minWidth: 0, gap: spacing.xl }}>
      <Stack style={{ gap: spacing.md }}>
        {heading}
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
            missingParameters={missingParameters}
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
          />
        )}
      </Stack>
      {shownRun && hasRunHistory ? (
        <Tabs
          value={reportTabs.activeTab}
          onValueChange={reportTabs.selectTab}
          style={{ gap: spacing.xl }}
        >
          <ReportTabList sections={TABS_WITH_RUN_HISTORY} onTabFocus={reportTabs.markTabFocused} />
          <ReportTabPanel id={OVERVIEW_SECTION.id} tabs={reportTabs}>
            <Stack style={{ gap: spacing.xl }}>{body}</Stack>
          </ReportTabPanel>
          <ReportTabPanel id={RUN_HISTORY_SECTION.id} tabs={reportTabs}>
            <ReportRunHistorySection>
              <ReportRunHistory
                countryId={countryId}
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
        </Tabs>
      ) : (
        body
      )}
    </Stack>
  );
}
