import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import {
  completeV2HouseholdReport,
  V2HouseholdReportFailedError,
  V2HouseholdReportNotRunError,
  V2HouseholdReportOutOfDateError,
  V2NotHouseholdReportError,
  waitForV2HouseholdReport,
} from '@/api/v2HouseholdReports';
import { fetchV2Household } from '@/api/v2Households';
import { fetchNewestV2ReportRun } from '@/api/v2Reports';
import { isV2ApiError } from '@/api/v2UserClient';
import HouseholdNetIncomeResult from '@/components/flagship/household/HouseholdNetIncomeResult';
import MissingParametersNotice from '@/components/flagship/MissingParametersNotice';
import type { HouseholdBreakdownSource } from '@/components/flagship/report/household/HouseholdBreakdowns';
import HouseholdImpactResult from '@/components/flagship/report/household/HouseholdImpactResult';
import { householdResultCardStyle } from '@/components/flagship/report/household/householdResultParts';
import { HOUSEHOLD_RUN_EXPECTED_MS } from '@/components/flagship/report/household/householdRunParts';
import RunProgress from '@/components/flagship/report/RunProgress';
import { ErrorState } from '@/components/flagship/states';
import V3VariablesGate from '@/components/flagship/V3VariablesGate';
import { Spinner, Stack, Text, Title } from '@/components/ui';
import { ReportYearProvider } from '@/contexts/ReportYearContext';
import { colors, spacing, typography } from '@/designTokens';
import {
  useFlagshipReportStore,
  useReportRecordQuery,
  useSharedReport,
} from '@/hooks/useFlagshipStores';
import { useV2ReportPolicies } from '@/hooks/useV2ReportPolicies';
import { useEnsureV3Parameters } from '@/hooks/useV3Parameters';
import { useV3Variables } from '@/hooks/useV3Variables';
import type { CountryId } from '@/libs/countries';
import { describeHousehold } from '@/libs/flagship/householdDescription';
import { householdAmountInputs } from '@/libs/flagship/householdReport';
import { householdTabVariables } from '@/libs/flagship/householdTabVariables';
import { householdRunFromV2Report, plainV2HouseholdError } from '@/libs/flagship/v2HouseholdRun';
import { v2StoredHouseholdKeys } from '@/libs/queryKeys';
import { householdFromV2Item } from '@/models/household/v2DocumentCodec';
import HouseholdSubPage from '@/pages/report-output/HouseholdSubPage';
import PolicySubPage from '@/pages/report-output/PolicySubPage';
import type { RootState } from '@/store';
import type { Policy } from '@/types/ingredients/Policy';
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

/** A short wait the page names: opening the link, or reading the household. */
function LoadingStatus({ children }: { children: ReactNode }) {
  return (
    <div role="status" style={{ display: 'flex', alignItems: 'center', gap: spacing.sm }}>
      <Spinner size="sm" />
      <Text style={{ margin: 0, fontSize: typography.fontSize.sm }}>{children}</Text>
    </div>
  );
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
 * It shows the saved report's name, the net income headline (the change in
 * it when the report has a reform), the breakdowns, the household's inputs
 * and the report's policies, read from the policies the report links
 * (`/v2/policies`), with no SPM methodology footnote. When those policies set
 * parameters the current model no longer has, a notice names them above
 * the stored result, and nothing suggests running the report again. A
 * saved report with no current run shows that it has not been calculated:
 * re-running starts its first run (D2 · 5). No route renders it until the switch: see
 * `pages/flagship/householdEntryPoints.ts`.
 */
export default function SavedHouseholdReportPage({
  countryId,
  link,
  runId,
}: SavedHouseholdReportPageProps) {
  const metadata = useSelector((state: RootState) => state.metadata);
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
  const browserRecord = useReportRecordQuery(isAccount ? undefined : link, runId);

  const sharedRecord = shared.data?.record ?? null;
  const reportId = isAccount ? (sharedRecord?.reportId ?? null) : link;
  const reportRunId =
    runId ?? (isAccount ? (sharedRecord?.reportRunId ?? null) : (newestRun.data?.runId ?? null));
  const linkResolved = isAccount
    ? shared.data !== undefined
    : !!runId || newestRun.data !== undefined;
  const otherKind =
    (isAccount && !!sharedRecord && !sharedRecord.reportId) ||
    (!isAccount && !!newestRun.data && newestRun.data.kind !== 'household');

  const report = useQuery({
    queryKey: ['v2-household-report', countryId, reportId, reportRunId] as const,
    queryFn: ({ signal }) =>
      waitForV2HouseholdReport(countryId, reportId!, reportRunId, { signal }),
    enabled: linkResolved && !otherKind && !!reportId && !!reportRunId,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  });
  // The run read may have calculated fewer variables than this page reads
  // (an older run): the rest are calculated for it, once the model's
  // variables have loaded, so the list of what the page reads is whole.
  const variablesStatus = useV3Variables();
  const pageVariables = useMemo(
    () =>
      report.data
        ? householdTabVariables(
            countryId,
            String(report.data.year ?? ''),
            metadata as unknown as MetadataState
          )
        : [],
    [report.data, countryId, metadata]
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
    enabled: !!report.data && variablesStatus.status === 'ready',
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
  const householdInputs = useMemo(
    () => (opened?.household ? householdAmountInputs(opened.household) : []),
    [opened]
  );
  // The policies the report links (`/v2/policies`), for its Policy section,
  // with the parameters they set; current law has no policy to read.
  const reportPolicies = useV2ReportPolicies(countryId, [
    report.data?.baseline_simulation?.policy_id ?? undefined,
    report.data?.reform_simulation?.policy_id ?? undefined,
  ]);
  const policyParameterNames = useMemo(
    () => [
      ...new Set(
        reportPolicies.policies.flatMap(
          (policy) => policy.parameters?.map((parameter) => parameter.name) ?? []
        )
      ),
    ],
    [reportPolicies.policies]
  );
  const policyParameters = useEnsureV3Parameters(policyParameterNames);
  // A report whose policies set parameters the current model no longer has
  // cannot be run again: the page names them over its stored results, as the
  // economy report page does. Until each policy read has answered, whether
  // it can be run again is unknown, so the page suggests no re-run; a read
  // that failed, or policies API v2 could not check, don't stop one, as on
  // the economy report page.
  const { missingParameters } = reportPolicies;
  const runsBlocked = missingParameters.length > 0;
  const policiesAllowRerun = !runsBlocked && !reportPolicies.firstAnswerPending;

  const quietText = { margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary };
  const name = (isAccount ? sharedRecord?.title : browserRecord.data?.title) || 'Household report';
  const heading = (
    <Title order={1} style={{ margin: 0 }}>
      {name}
    </Title>
  );

  // A read that failed with nothing to show. A background re-read that fails
  // keeps what is on screen.
  const linkQuery = isAccount ? shared : newestRun;
  const failedQuery = [linkQuery, report, completion, stored].find(
    (query) => query.isError && query.data === undefined
  );
  const reportOutcome = report.data === undefined ? report.error : opened?.error;
  let body: ReactNode;
  if ((isAccount && shared.data === null) || (!isAccount && isV2ApiError(newestRun.error, 404))) {
    body = NOT_FOUND;
  } else if (otherKind || failedQuery?.error instanceof V2NotHouseholdReportError) {
    // Reading it again cannot change its kind.
    body = NOT_HOUSEHOLD;
  } else if (reportOutcome instanceof V2HouseholdReportFailedError) {
    // Reading the same run again cannot calculate it: only a new run can.
    body = (
      <ErrorState
        title="This household report's calculation failed"
        description={
          reportOutcome.reason ? (
            <span style={{ overflowWrap: 'anywhere' }}>{reportOutcome.reason}</span>
          ) : undefined
        }
      />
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
  } else if (!linkResolved) {
    body = <LoadingStatus>Opening the saved report</LoadingStatus>;
  } else if (!reportRunId) {
    // A saved report with no current run, or a report with no run at all.
    body = NOT_CALCULATED;
  } else if (!report.data) {
    body = (
      <RunProgress
        title="Calculating this household report"
        expectedMs={HOUSEHOLD_RUN_EXPECTED_MS}
      />
    );
  } else if (variablesStatus.status === 'error') {
    body = (
      <ErrorState
        title="The model's variables could not be loaded"
        description={variablesStatus.message ?? undefined}
        onRetry={() => variablesStatus.retry()}
      />
    );
  } else if (!opened?.run || !opened.household) {
    body = <LoadingStatus>Reading the household</LoadingStatus>;
  } else {
    const { run, household } = opened;
    const year = String(report.data.year ?? stored.data?.default_year);
    const runsReform = !!report.data.reform_simulation;
    // The policies as app v3 holds them: the catalog's current-law ID for none.
    const currentLaw = String(metadata.currentLawId);
    const baselinePolicyId = report.data.baseline_simulation?.policy_id ?? currentLaw;
    const reformPolicyId = runsReform
      ? (report.data.reform_simulation?.policy_id ?? currentLaw)
      : baselinePolicyId;
    const summary = `${describeHousehold(household, year, countryId, metadata?.variables)} · ${year}`;
    // The Policy section's policies, baseline first; current law is the
    // catalog's current-law policy, which sets nothing.
    const policyFor = (policyId: string): Policy[] => {
      if (policyId === currentLaw) {
        return [{ id: currentLaw, countryId: countryId as CountryId, parameters: [] }];
      }
      const policy = reportPolicies.policies.find((loaded) => loaded.id === policyId);
      return policy ? [policy] : [];
    };
    const shownPolicies = (
      runsReform ? [baselinePolicyId, reformPolicyId] : [baselinePolicyId]
    ).flatMap(policyFor);
    const policiesFailed =
      reportPolicies.failedPolicyIds.length > 0 || policyParameters.status === 'error';
    const retryPolicies = () => {
      void reportPolicies.retry();
      if (policyParameters.status === 'error') {
        void policyParameters.retry();
      }
    };
    const breakdowns: HouseholdBreakdownSource = {
      countryId,
      year,
      householdId: run.householdId,
      baselinePolicyId,
      reformPolicyId,
      baseline: run.baseline,
      reform: runsReform ? run.reform : run.baseline,
      gains: runsReform && Math.round(run.netIncome.change) > 0,
      householdInputs,
      report: run.report,
    };
    body = (
      <V3VariablesGate label="Loading the household report">
        {runsBlocked && (
          <MissingParametersNotice subject="This report" parameterPaths={missingParameters}>
            Its stored results are shown as they were calculated.
          </MissingParametersNotice>
        )}
        {completion.data && completion.data.lacking.length > 0 && (
          <Text role="status" style={quietText}>
            This report was calculated on an older version of the model, so some of its figures are
            missing here.{policiesAllowRerun ? ' Re-run it to see every figure.' : ''}
          </Text>
        )}
        <Text style={quietText}>
          {runsReform
            ? `Reform compared with ${report.data.baseline_simulation?.policy_id ? 'its baseline policy' : 'current law'}`
            : 'Under one policy'}
        </Text>
        {runsReform ? (
          <div style={{ ...householdResultCardStyle, gap: spacing.xs, minWidth: 0 }}>
            <Title order={3} style={{ margin: 0 }}>
              Household impact
            </Title>
            <HouseholdImpactResult
              impact={run}
              countryId={countryId as CountryId}
              summary={summary}
              breakdowns={breakdowns}
            />
          </div>
        ) : (
          <HouseholdNetIncomeResult
            netIncome={run.netIncome.baseline}
            countryId={countryId as CountryId}
            summary={summary}
            breakdowns={breakdowns}
          />
        )}
        <ReportSection label="Household inputs">
          <HouseholdSubPage baselineHousehold={household} />
        </ReportSection>
        <ReportSection label="Policy">
          {policiesFailed ? (
            <ErrorState
              compact
              title="The report's policies could not be loaded"
              description={
                policyParameters.status === 'error'
                  ? (policyParameters.message ?? undefined)
                  : undefined
              }
              onRetry={retryPolicies}
            />
          ) : reportPolicies.isLoading || policyParameters.waiting ? (
            <LoadingStatus>Loading the report&apos;s policies</LoadingStatus>
          ) : (
            <ReportYearProvider year={year}>
              <PolicySubPage policies={shownPolicies} reportType="household" />
            </ReportYearProvider>
          )}
        </ReportSection>
      </V3VariablesGate>
    );
  }

  return (
    <Stack style={{ width: '100%', minWidth: 0, gap: spacing.xl }}>
      {heading}
      {body}
    </Stack>
  );
}
