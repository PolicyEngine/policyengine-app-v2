import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { isAccountId } from '@/api/v2Associations';
import { NOT_RUN_MESSAGE, simulationPolicyId, V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import { useCalibrationMatches } from '@/components/flagship/CalibrationMatches';
import {
  nationalPopulationLabel,
  populationLabel,
} from '@/components/flagship/reform/PopulationPicker';
import AllYearsView from '@/components/flagship/report/AllYearsView';
import LeadError from '@/components/flagship/report/LeadError';
import ReportCalculationError from '@/components/flagship/report/ReportCalculationError';
import ReportLoadError from '@/components/flagship/report/ReportLoadError';
import ReportRerunNotice from '@/components/flagship/report/ReportRerunNotice';
import ReportRunVersions from '@/components/flagship/report/ReportRunVersions';
import ReportView from '@/components/flagship/report/ReportView';
import ReportYearSwitcher, { ALL_YEARS } from '@/components/flagship/report/ReportYearSwitcher';
import RunProgress, { RunLoading, runStartedAt } from '@/components/flagship/report/RunProgress';
import { EmptyState, ErrorState } from '@/components/flagship/states';
import { trackRecordPrograms, useModelTrackRecord } from '@/components/flagship/ValidationPanel';
import { Stack, Title } from '@/components/ui';
import { getDurationForRegion } from '@/constants/calculationDurations';
import { KeptBudgetWindowContext, type KeptBudgetWindow } from '@/contexts/KeptBudgetWindowContext';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { ReportRerunContext } from '@/contexts/ReportRerunContext';
import { ShownReportRunsContext } from '@/contexts/ShownReportRunsContext';
import { V2ShownReportContext } from '@/contexts/V2ShownReportContext';
import { spacing } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import {
  savedReportQueryKeys,
  useFlagshipReportStore,
  useReportRecordQuery,
  type SharedReport,
} from '@/hooks/useFlagshipStores';
import { useReportValidationSnapshot } from '@/hooks/useReportValidationSnapshot';
import { useV2ReportPageRerun } from '@/hooks/useV2ReportPageRerun';
import { useV2ReportPolicies } from '@/hooks/useV2ReportPolicies';
import {
  useV2BudgetWindow,
  useV2EconomyReport,
  useV2ReportYearEconomies,
  v2Comparison,
} from '@/hooks/useV2Reports';
import { useEnsureV3Parameters } from '@/hooks/useV3Parameters';
import { clearDraftAfterRun, loadProvisionsIntoDraft } from '@/libs/draftReform';
import { budgetWindowYears, windowYearStatuses } from '@/libs/flagship/budgetWindowYears';
import { catalogRegionCode } from '@/libs/flagship/catalogRegions';
import {
  comparisonReports,
  sessionShownRuns,
  sessionYearReports,
} from '@/libs/flagship/comparisonReports';
import {
  isUntitledReform,
  reportYearLabel,
  reportYearSpanLabel,
} from '@/libs/flagship/draftLabels';
import { reportBaselineLabel, UNKNOWN_BASELINE_LABEL } from '@/libs/flagship/reportBaseline';
import { provenanceFromPolicy } from '@/libs/flagship/reportProvenance';
import {
  readReportMeta,
  reportMetaFromRecord,
  type RunReportBaseline,
} from '@/libs/flagship/runReport';
import type { RootState } from '@/store';

/**
 * The other years of a report's budget window this browser asked for, by
 * the v2 report each one is. Kept in this browser only for its own
 * records (a report saved here while signed out of the account routes);
 * for any other link they last the page session, as the v1 page keeps a
 * shared link's years.
 */
const yearReportsKey = (reportId: string) => `pe-flagship-v2-report-years-${reportId}`;

function readYearReports(reportId: string, persisted: boolean): Record<string, string> {
  if (!persisted) {
    return sessionYearReports.get(reportId) ?? {};
  }
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(yearReportsKey(reportId)) ?? '{}');
    return stored && typeof stored === 'object' && !Array.isArray(stored)
      ? Object.fromEntries(
          Object.entries(stored).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string'
          )
        )
      : {};
  } catch {
    return {};
  }
}

function writeYearReports(
  reportId: string,
  persisted: boolean,
  yearReports: Record<string, string>
): void {
  if (!persisted) {
    sessionYearReports.set(reportId, yearReports);
    return;
  }
  try {
    localStorage.setItem(yearReportsKey(reportId), JSON.stringify(yearReports));
  } catch {
    // A private window keeps them for this visit only.
  }
}

interface V2EconomyReportPageProps {
  /** The page's link: an account row's ID, or the v2 report's own. */
  link: string;
  /** The v2 economy report the link opens. */
  reportId: string;
  /** The saved report the link names, as anyone holding it reads it; none for a report's own link. */
  shared?: SharedReport | null;
}

/**
 * An app v3 report on the v2 routes: an API v2 economy report, read (and read
 * again while its run calculates) from `/v2/reports`, shown in the same
 * views as a v1 report. Its title, source note, changes and budget window
 * come from the run's details in this session, else from the saved
 * report (the owner's, for a shared link, or this session's record),
 * else from the reform's v2 policy. The budget window is the budget-window
 * report of the same comparison, and each other year of the window an
 * economy report of its own (useV2BudgetWindow, useV2ReportYearEconomies).
 */
export default function V2EconomyReportPage({ link, reportId, shared }: V2EconomyReportPageProps) {
  const countryId = useCurrentCountry();
  // The run each report on the page is read by: the run its first read
  // answered, or the one a re-run switched it to (useV2ReportPageRerun);
  // until then, API v2's default run. They last the session, so the page
  // opened again reads the same runs.
  const [shownRuns, setShownRuns] = useState<Record<string, string>>(
    () => sessionShownRuns.get(reportId) ?? {}
  );
  useEffect(() => {
    if (Object.keys(shownRuns).length > 0) {
      sessionShownRuns.set(reportId, shownRuns);
    }
  }, [reportId, shownRuns]);
  const economy = useV2EconomyReport(countryId, reportId, { runId: shownRuns[reportId] });
  const report = economy.report;
  const state = economy.state;
  // A saved report's link (`shared`) is that row's ID: only the row is read.
  const recordQuery = useReportRecordQuery(link, { savedRowLink: !!shared });
  const reportRecord = recordQuery.data ?? null;
  const queryClient = useQueryClient();
  const { store } = useFlagshipReportStore();
  const economyRegions = useSelector((root: RootState) => root.metadata.economyOptions.region);
  const parameters = useSelector((root: RootState) => root.metadata.parameters);

  const reformPolicyId = report ? simulationPolicyId(report.reform_simulation) : undefined;
  const baselinePolicyId = report ? simulationPolicyId(report.baseline_simulation) : undefined;
  const comparedWithCurrentLaw = baselinePolicyId === V2_CURRENT_LAW_POLICY_ID;
  const reportPolicies = useV2ReportPolicies(countryId, [reformPolicyId, baselinePolicyId]);
  const reformPolicy = reportPolicies.policies.find((policy) => policy.id === reformPolicyId);
  const baselinePolicy = reportPolicies.policies.find((policy) => policy.id === baselinePolicyId);
  const year = report?.year ? String(report.year) : '';
  const region = report?.region_code ?? undefined;
  const nationalRegion = catalogRegionCode(undefined, countryId, economyRegions);

  const storedMeta = readReportMeta(link);
  const parameterNames = useMemo(
    () => [
      ...new Set([
        ...(storedMeta?.provisions.map((provision) => provision.path) ?? []),
        ...(reformPolicy?.parameters?.map((parameter) => parameter.name) ?? []),
        ...(baselinePolicy?.parameters?.map((parameter) => parameter.name) ?? []),
      ]),
    ],
    [storedMeta, reformPolicy, baselinePolicy]
  );
  const reportParameters = useEnsureV3Parameters(parameterNames);
  const sharedBaseline =
    shared?.baselineReform && baselinePolicyId && !comparedWithCurrentLaw
      ? {
          reformId: reportRecord?.baselineReformId ?? null,
          policyId: baselinePolicyId,
          label: shared.baselineReform.name || 'Untitled reform',
        }
      : undefined;
  const meta =
    storedMeta ??
    reportMetaFromRecord(shared?.record ?? reportRecord, year || undefined, sharedBaseline) ??
    provenanceFromPolicy(
      reportParameters.status === 'ready' ? reformPolicy : undefined,
      parameters,
      undefined,
      year || undefined,
      countryId
    );
  const reformPolicyFailed =
    !!reformPolicyId && reportPolicies.failedPolicyIds.includes(reformPolicyId);
  // Rebuilt from the reform's policy, the changes are on their way until it
  // and its parameters load; a failure shows the report without them.
  // A reform simulation that runs current law changes nothing to wait for.
  const awaitingProvisions =
    !meta &&
    !!reformPolicyId &&
    reformPolicyId !== V2_CURRENT_LAW_POLICY_ID &&
    !reformPolicyFailed &&
    reportParameters.status !== 'error';

  // A baseline policy that failed to load is unknown, not current law.
  const baselineUnknown =
    !meta?.baseline &&
    !comparedWithCurrentLaw &&
    !!baselinePolicyId &&
    reportPolicies.failedPolicyIds.includes(baselinePolicyId);
  const customBaselineLabel = comparedWithCurrentLaw
    ? null
    : baselineUnknown
      ? UNKNOWN_BASELINE_LABEL
      : (meta?.baseline?.label ?? reportBaselineLabel(meta, baselinePolicy));
  // Adjusted, the report keeps what it was compared with: its v2 policy.
  const runBaseline: RunReportBaseline | undefined =
    !comparedWithCurrentLaw && !baselineUnknown && baselinePolicyId && customBaselineLabel
      ? {
          reformId: meta?.baseline?.reformId ?? reportRecord?.baselineReformId ?? null,
          label: customBaselineLabel,
          v2PolicyId: baselinePolicyId,
        }
      : undefined;
  const regionLabel =
    region && region !== nationalRegion ? populationLabel(region, economyRegions) : undefined;

  // The run handed its draft over to this report; Build starts fresh.
  useEffect(() => {
    clearDraftAfterRun(link);
  }, [link]);

  // A budget window's years; the report itself is the first year.
  const budgetWindow = meta?.budgetWindow;
  const windowYears = budgetWindowYears(budgetWindow, year);
  const comparison =
    reformPolicyId && region
      ? v2Comparison(countryId, reformPolicyId, baselinePolicyId, region)
      : null;
  // This browser's own record keeps its window's report and other years.
  const browserRecord = !!reportRecord && !isAccountId(reportRecord.id);
  // The window and the other years are asked for once the session's
  // record is known, so a report this browser kept is read rather than
  // submitted again; each lookup is given what the record kept.
  const recordKnown = !recordQuery.isLoading;
  const keptWindowReportId = reportRecord?.budgetWindowReportId ?? null;
  const keptWindow = useMemo<KeptBudgetWindow>(
    () => ({ recordKnown, reportId: keptWindowReportId }),
    [recordKnown, keptWindowReportId]
  );
  const windowRequest = {
    region: region ?? nationalRegion,
    startYear: budgetWindow?.startYear ?? 0,
    windowSize: budgetWindow?.windowSize ?? 0,
  };
  // The query every budget-window view on the page shares (they read it
  // under ReportCalculationRoutesContext 'v2'), so the page receives the
  // window's report when it is found.
  const budgetWindowQuery = useV2BudgetWindow(
    countryId,
    reformPolicyId,
    baselinePolicyId,
    windowRequest,
    {
      enabled: !!budgetWindow && windowYears.length > 1 && recordKnown,
      keptReportId: keptWindowReportId,
      shownRuns,
    }
  );
  // A window this browser's record lacked, or replaced, is kept on it once found.
  const foundWindowReport =
    comparison && budgetWindow && budgetWindowQuery.data
      ? comparisonReports.budgetWindow(comparison, budgetWindow, keptWindowReportId)
      : undefined;
  useEffect(() => {
    if (
      browserRecord &&
      reportRecord &&
      foundWindowReport &&
      foundWindowReport !== reportRecord.budgetWindowReportId
    ) {
      void store.saveBudgetWindowReport?.(reportRecord.id, foundWindowReport);
      // The record as this session holds it keeps the window too, so the
      // page opened again tells the session the new report, not the old.
      queryClient.setQueriesData<FlagshipReportRecord | null>(
        { queryKey: savedReportQueryKeys.record },
        (cached) =>
          cached?.id === reportRecord.id
            ? { ...cached, budgetWindowReportId: foundWindowReport }
            : cached
      );
    }
  }, [browserRecord, reportRecord, foundWindowReport, store, queryClient]);

  const [view, setView] = useState<string | null>(null);
  const [yearReports, setYearReports] = useState<Record<string, string>>(() =>
    readYearReports(reportId, false)
  );
  // This browser's record keeps the years it asked for, once it is known to be one.
  useEffect(() => {
    if (browserRecord) {
      setYearReports((current) => ({ ...readYearReports(reportId, true), ...current }));
    }
  }, [browserRecord, reportId]);
  const requestedYears = Object.keys(yearReports).filter((requested) => requested !== year);
  const yearEconomies = useV2ReportYearEconomies({
    countryId,
    reformPolicyId,
    baselinePolicyId,
    region,
    years: recordKnown ? requestedYears : [],
    keptYearReports: yearReports,
    shownRuns,
  });
  // Each year asked for is kept with the report it became.
  const knownYearReports = comparison
    ? Object.fromEntries(
        requestedYears.map((requested) => [
          requested,
          comparisonReports.year(comparison, Number(requested), yearReports[requested]) ?? '',
        ])
      )
    : {};
  const knownYearKey = JSON.stringify(knownYearReports);
  useEffect(() => {
    const known: Record<string, string> = JSON.parse(knownYearKey);
    if (recordKnown && Object.keys(known).length > 0) {
      writeYearReports(reportId, browserRecord, known);
    }
  }, [knownYearKey, recordKnown, browserRecord, reportId]);

  // One re-run runs again every report the page shows: the report itself,
  // its budget window's report and each other year opened. The page keeps
  // showing their earlier runs until every new one has succeeded.
  const windowReportId =
    comparison && budgetWindow && windowYears.length > 1
      ? comparisonReports.budgetWindow(comparison, budgetWindow, keptWindowReportId)
      : undefined;
  const { runList, offer, reportRerun, choosingRun } = useV2ReportPageRerun({
    countryId,
    reportId,
    report,
    shownRunId: shownRuns[reportId],
    otherReportIds: [
      ...(windowReportId ? [windowReportId] : []),
      ...Object.values(knownYearReports).filter(Boolean),
    ],
    comparison,
    budgetWindow,
    setShownRuns,
  });

  const provisionPaths = meta?.provisions.map((provision) => provision.path) ?? [];
  const trackRecord = useModelTrackRecord(provisionPaths, countryId);
  const calibration = useCalibrationMatches(provisionPaths, region, countryId);
  // The pin looks up only the record the page found: an account row by its
  // own ID (one read, where the page's lookup by report listed the rows),
  // this browser's by the link. Without one there is nothing to pin.
  const pinLink =
    recordKnown && reportRecord
      ? isAccountId(reportRecord.id)
        ? reportRecord.id
        : link
      : undefined;
  const pin = useReportValidationSnapshot(
    pinLink,
    { calibration, programs: trackRecordPrograms(trackRecord) },
    shared?.record.validation ?? null
  );

  const title = meta?.title || 'Impact report';
  const scopeLabel = regionLabel
    ? `for ${regionLabel}`
    : countryId === 'uk'
      ? 'UK-wide'
      : 'nationwide';
  const layout = (main: React.ReactNode) => (
    <div style={{ width: '100%', minWidth: 0 }}>{main}</div>
  );
  const withTitle = (content: React.ReactNode) =>
    layout(
      <Stack style={{ width: '100%', minWidth: 0, gap: spacing.xl }}>
        <Title order={1} style={{ margin: 0 }}>
          {title}
        </Title>
        {content}
      </Stack>
    );

  const output = state?.status === 'complete' ? state.output : null;
  const rerunState = reportRerun.state;
  const runAgain = () => void reportRerun.rerun({ force: false }).catch(() => undefined);
  if (!output || awaitingProvisions) {
    if (economy.error || economy.notFound) {
      return withTitle(
        <ReportLoadError notFound={economy.notFound} onRetry={() => economy.refetch()} />
      );
    }
    // A report with no run (one the one-time migration created) has not
    // been calculated: nothing failed, and trying again would change nothing.
    if (report?.status === 'not_run') {
      return withTitle(<EmptyState title="Not calculated yet" description={NOT_RUN_MESSAGE} />);
    }
    // A run that failed with nothing earlier to show: "Try again" re-runs
    // the report, and its progress shows here until it switches.
    if (state?.status === 'error' && !choosingRun && rerunState.status !== 'running') {
      return withTitle(
        <ReportCalculationError
          message={rerunState.status === 'failed' ? rerunState.message : state.message}
          onRetry={runAgain}
          scope={scopeLabel}
          // The reform comes back as a draft to edit; without it, Build starts blank.
          onEdit={
            meta?.provisions.length
              ? () =>
                  loadProvisionsIntoDraft(countryId, meta.provisions, {
                    label: isUntitledReform(meta.title) ? '' : meta.title,
                    year: Number(year) || undefined,
                    region: region && region !== nationalRegion ? region : undefined,
                    reformId: reportRecord?.reformId,
                    baselineReformId: meta.baseline?.reformId,
                  })
              : undefined
          }
        />
      );
    }
    return layout(
      <Stack
        style={{
          maxWidth: 1080,
          margin: '0 auto',
          padding: spacing['2xl'],
          gap: spacing.md,
          alignItems: 'center',
        }}
      >
        {!choosingRun && (state?.status === 'pending' || rerunState.status === 'running') ? (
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
      </Stack>
    );
  }

  const shownView = view ?? (windowYears.length > 1 ? ALL_YEARS : year);
  const allYears = shownView === ALL_YEARS;
  const shownYear = allYears || !windowYears.includes(shownView) ? year : shownView;
  const otherYear = shownYear !== year;
  const yearEconomy = yearEconomies[shownYear];
  // The report's own year is in: the page shows it only once its results are.
  const statusByYear = windowYearStatuses(windowYears, year, true, yearEconomies);
  const requestYears = (years: string[]) =>
    setYearReports((current) => ({
      ...Object.fromEntries(years.filter((requested) => requested !== year).map((y) => [y, ''])),
      ...current,
    }));
  const selectView = (next: string) => {
    setView(next);
    if (next !== ALL_YEARS && next !== year) {
      requestYears([next]);
    }
  };
  const yearPending =
    otherYear && yearEconomy?.status !== 'complete' ? (
      yearEconomy?.status === 'error' ? (
        <ErrorState
          compact
          title={`Could not calculate ${reportYearLabel(shownYear, countryId)}`}
          description={yearEconomy.message}
          onRetry={yearEconomy.retry}
        />
      ) : (
        <RunProgress
          title={`Calculating ${reportYearLabel(shownYear, countryId)}`}
          runStage={yearEconomy?.runStage}
          expectedMs={getDurationForRegion(countryId, region)}
        />
      )
    ) : undefined;
  const shownOutput = otherYear ? (yearEconomy?.output ?? null) : output;
  // The report the shown results come from, whose local-area report the
  // Local areas tab finds or creates.
  const shownReport = otherYear ? yearEconomy?.report : report;

  return (
    <ReportCalculationRoutesContext.Provider value="v2">
      <KeptBudgetWindowContext.Provider value={keptWindow}>
        <ShownReportRunsContext.Provider value={shownRuns}>
          <ReportRerunContext.Provider value={reportRerun}>
            <V2ShownReportContext.Provider value={shownReport ? { report: shownReport } : null}>
              <ReportView
                title={title}
                sourceNote={meta?.sourceNote || ''}
                populationLabel={regionLabel ?? nationalPopulationLabel(countryId)}
                budgetWindow={budgetWindow}
                provisions={meta?.provisions ?? []}
                overviewLead={
                  <>
                    {!meta && reportParameters.status === 'error' && (
                      <LeadError>
                        <ErrorState
                          compact
                          title="Could not load the parameters"
                          onRetry={reportParameters.retry}
                        />
                      </LeadError>
                    )}
                    {!meta && reformPolicyFailed && (
                      <LeadError>
                        <ErrorState
                          compact
                          title="Could not load the reform policy"
                          description="The results show, but the changes it makes are missing."
                          onRetry={reportPolicies.retry}
                        />
                      </LeadError>
                    )}
                    {baselineUnknown && (
                      <LeadError>
                        <ErrorState
                          compact
                          title="Could not load the baseline policy"
                          description="The results compare with it, but its name and values are missing."
                          onRetry={reportPolicies.retry}
                        />
                      </LeadError>
                    )}
                  </>
                }
                customBaselineLabel={customBaselineLabel}
                baselineUnknown={baselineUnknown}
                baseline={runBaseline}
                year={shownYear}
                region={region}
                reformPolicyId={reformPolicyId}
                baselinePolicyId={baselinePolicyId}
                output={shownOutput}
                pending={yearPending}
                coverYear={
                  allYears
                    ? reportYearSpanLabel(
                        windowYears[0],
                        windowYears[windowYears.length - 1],
                        countryId
                      )
                    : reportYearLabel(shownYear, countryId)
                }
                yearSwitcher={
                  windowYears.length > 1 ? (
                    <ReportYearSwitcher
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
                      onCalculateAll={() => requestYears(windowYears)}
                    />
                  ) : undefined
                }
                coverDetails={
                  report?.run ? (
                    <ReportRunVersions
                      countryId={countryId}
                      shownRun={report.run}
                      runs={runList.data?.items}
                      runsFailed={runList.isError}
                      onRetryRuns={() => void runList.refetch()}
                    />
                  ) : undefined
                }
                notice={
                  <ReportRerunNotice
                    countryId={countryId}
                    offer={offer}
                    rerun={reportRerun.state}
                    expectedMs={getDurationForRegion(countryId, region)}
                    // A refusal shows in the notice, from the re-run's state.
                    onRerun={(options) => void reportRerun.rerun(options).catch(() => undefined)}
                  />
                }
                calibration={calibration}
                calibrationPin={pin}
                trackRecord={trackRecord}
              />
            </V2ShownReportContext.Provider>
          </ReportRerunContext.Provider>
        </ShownReportRunsContext.Provider>
      </KeptBudgetWindowContext.Provider>
    </ReportCalculationRoutesContext.Provider>
  );
}
