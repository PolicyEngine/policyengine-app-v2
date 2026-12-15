import { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useParams } from 'react-router-dom';
import { readsV2Report, REPORT_RUN_PARAM } from '@/api/flagshipReportStore';
import type { SocietyWideReportOutput as SocietyWideOutput } from '@/api/societyWideCalculation';
import { isAccountId } from '@/api/v2Associations';
import MissingParametersNotice from '@/components/flagship/MissingParametersNotice';
import {
  nationalPopulationLabel,
  populationLabel,
} from '@/components/flagship/reform/PopulationPicker';
import AllYearsView from '@/components/flagship/report/AllYearsView';
import LeadError from '@/components/flagship/report/LeadError';
import ReportCalculationError from '@/components/flagship/report/ReportCalculationError';
import ReportChanges from '@/components/flagship/report/ReportChanges';
import ReportCopyButton from '@/components/flagship/report/ReportCopyButton';
import ReportCopySavedNotice from '@/components/flagship/report/ReportCopySavedNotice';
import ReportDetailsError from '@/components/flagship/report/ReportDetailsError';
import ReportLoadError from '@/components/flagship/report/ReportLoadError';
import ReportNotSocietyWide from '@/components/flagship/report/ReportNotSocietyWide';
import ReportView from '@/components/flagship/report/ReportView';
import ReportYearSwitcher, { ALL_YEARS } from '@/components/flagship/report/ReportYearSwitcher';
import RunProgress, { RunLoading, runStartedAt } from '@/components/flagship/report/RunProgress';
import UKLocalAreaAutoStart from '@/components/flagship/report/UKLocalAreaAutoStart';
import V2ReportLinkPage from '@/components/flagship/report/V2ReportLinkPage';
import { ReportUnresolvable } from '@/components/flagship/ReportComputing';
import SavedReportTransferDialog from '@/components/flagship/SavedReportTransferDialog';
import { ErrorState } from '@/components/flagship/states';
import { Stack, Title } from '@/components/ui';
import { getDurationForRegion } from '@/constants/calculationDurations';
import { useAppLocation } from '@/contexts/LocationContext';
import { colors, spacing } from '@/designTokens';
import { useCalculationStatus } from '@/hooks/useCalculationStatus';
import { isApiReportId, useFlagshipReport } from '@/hooks/useFlagshipReport';
import {
  useFlagshipReportStore,
  useReformStore,
  useReportRecord,
  useSharedReport,
} from '@/hooks/useFlagshipStores';
import { useHydrateCalculationCache } from '@/hooks/useHydrateCalculationCache';
import { useReportCopy } from '@/hooks/useReportCopy';
import { reportChangedPaths, useReportLiveValidation } from '@/hooks/useReportLiveValidation';
import { useReportValidationSnapshot } from '@/hooks/useReportValidationSnapshot';
import { useReportYearEconomies } from '@/hooks/useReportYearEconomy';
import { useStartCalculationOnLoad } from '@/hooks/useStartCalculationOnLoad';
import { useUnreadableReportMeta } from '@/hooks/useUnreadableReportMeta';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { useEnsureV3Parameters } from '@/hooks/useV3Parameters';
import { useV3VariablesInBackground } from '@/hooks/useV3Variables';
import { useAuthStatus } from '@/libs/auth/AuthContext';
import { clearDraftAfterRun, loadProvisionsIntoDraft } from '@/libs/draftReform';
import { budgetWindowYears, windowYearStatuses } from '@/libs/flagship/budgetWindowYears';
import { describeCalculationError } from '@/libs/flagship/calculationError';
import {
  isUntitledReform,
  reportYearLabel,
  reportYearSpanLabel,
} from '@/libs/flagship/draftLabels';
import { isDynamicParameter } from '@/libs/flagship/modelAssumptionCatalog';
import {
  reportBaselineLabel,
  reportBaselineUnknown,
  reportRunBaseline,
  UNKNOWN_BASELINE_LABEL,
} from '@/libs/flagship/reportBaseline';
import { reportCopyPolicies, type ReportCopySource } from '@/libs/flagship/reportCopy';
import { withReportGrowthSettings } from '@/libs/flagship/reportGrowthSettings';
import { provisionsFromPolicy } from '@/libs/flagship/reportProvenance';
import {
  readReportMeta,
  readReportMetaCopyGrowthSettings,
  reportMetaFromRecord,
} from '@/libs/flagship/runReport';
import { signedInRequestedYears } from '@/libs/flagship/signedInRequestedYears';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { RootState } from '@/store';
import type { CalcStartConfig } from '@/types/calculation';
import { isUKLocalLevelRegion } from '@/utils/geographyUtils';
import { allSimulationsLoaded } from '@/utils/reportSimulations';

/**
 * The budget-window years asked for on reports opened by a saved report's
 * link, kept for this page session only: the link opens the report for
 * anyone, so it is never left in this browser's storage for the next
 * person here to find.
 */
const sharedLinkRequestedYears = new Map<string, string[]>();

/** Where a link's requested years are kept, when not in this browser's storage. */
interface RequestedYearsStore {
  get: (link: string) => string[] | undefined;
  set: (link: string, years: string[]) => void;
}

interface FlagshipReportPageProps {
  /** Passed by the Next.js route bridge; react-router falls back to params. */
  userReportId?: string;
  /**
   * On the v2 routes, a numbered link opens its API v1 report here with
   * accounts too: API v2 keeps no record of which of its reports an API v1
   * report became. A reader's saved row it finds may also name an API v2
   * report, which the one-time migration linked; that row is offered no
   * transfer (readsV2Report).
   */
  openNumberedLink?: boolean;
}

/**
 * The flagship report — the one output artifact every door leads to,
 * structured like the one-off policy dashboards: policy overview,
 * economic impacts, district impacts, household view, and validation.
 * The calculation auto-starts and streams in via the standard report
 * machinery.
 */

function FlagshipReportPage({ userReportId: propId, openNumberedLink }: FlagshipReportPageProps) {
  const params = useParams<{ userReportId: string }>();
  const userReportId = propId ?? params.userReportId ?? '';
  // On v2, the variables (household builder, breakdown, programme names) start loading at once.
  useV3VariablesInBackground();
  // A report's link is its saved report's ID, which anyone can open with its
  // owner's details. Without accounts (sign-in off, or outside the US and
  // UK) nothing is shared, so the link is the v1 report's number; where
  // accounts exist, such a link is an old one and no longer opens, nor does
  // an old browser-only "sur-" link.
  const { isAccount } = useFlagshipReportStore();
  const signedIn = useAuthStatus().status === 'signed_in';
  const sharedLink = isAccountId(userReportId);
  const browserLink = (!isAccount || !!openNumberedLink) && isApiReportId(userReportId);
  const unresolvable = !!userReportId && !sharedLink && !browserLink;
  const sharedQuery = useSharedReport(sharedLink ? userReportId : undefined);
  const shared = sharedQuery.data ?? null;
  const {
    report,
    simulations,
    policies,
    isLoading,
    error: reportLoadError,
    notFound: reportNotFound,
    failedPolicyIds,
    policiesChecked,
    missingParameters,
    retry: retryReport,
  } = useFlagshipReport(
    (sharedLink ? shared?.record.apiReportId : browserLink ? userReportId : undefined) ?? ''
  );
  // No saved report has the link's ID (deleted, or a bad link).
  const sharedNotFound = sharedLink && sharedQuery.isSuccess && !shared;
  const sharedLoadError = sharedLink ? sharedQuery.error : null;
  const loadError = sharedLoadError ?? reportLoadError;
  const notFound = sharedNotFound || reportNotFound;
  const retry = sharedLoadError ? sharedQuery.refetch : retryReport;
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const economyRegions = useSelector((state: RootState) => state.metadata.economyOptions.region);
  const currentLawId = useSelector((state: RootState) => state.metadata.currentLawId);
  // This session's own record, when it ran the report: it names the saved
  // reform the report was run from, and holds the validation pin.
  const reportRecord = useReportRecord(unresolvable ? undefined : userReportId);
  // Provenance (its title, source, window and comparison): the run's
  // details, else the saved report's, the same for anyone holding the link.
  // What the reform changes is never stored with either: it is read from
  // the reform policy (below).
  const reformPolicyId = simulations?.[1]?.policyId;
  const reformPolicy = policies.find((policy) => policy.id === reformPolicyId);
  const baselinePolicyId = simulations?.[0]?.policyId;
  const baselinePolicy = policies.find((policy) => policy.id === baselinePolicyId);
  // Names and current law for what the report changes (and what it is
  // compared with): with the whole metadata on the v1 routes; on the v2
  // routes they load together once the report's policies are in (see
  // useEnsureV3Parameters).
  const storedMeta = readReportMeta(userReportId);
  const reportParameterNames = useMemo(
    () => [
      ...new Set([
        ...(reformPolicy?.parameters?.map((parameter) => parameter.name) ?? []),
        ...(baselinePolicy?.parameters?.map((parameter) => parameter.name) ?? []),
      ]),
    ],
    [reformPolicy, baselinePolicy]
  );
  const reportParameters = useEnsureV3Parameters(reportParameterNames);
  // The saved report names the reform it was compared with; only its owner
  // links to that reform.
  const sharedBaseline =
    shared?.baselineReform && baselinePolicyId
      ? {
          reformId: reportRecord?.baselineReformId ?? null,
          policyId: String(baselinePolicyId),
          label: shared.baselineReform.name || 'Untitled reform',
        }
      : undefined;
  const meta = storedMeta ?? reportMetaFromRecord(shared?.record, report?.year, sharedBaseline);
  // What the reform changes, from its policy once its parameters' names
  // and current law are in: read in the report's year, with every dated
  // value the run had, for anyone holding the link. An indexed change gets
  // back the growth settings the saved report keeps, so Edit in Build
  // reopens it as indexed.
  const changesYear = report?.year || undefined;
  const reportCountryId = report?.countryId;
  // A browser record rewritten without them still has them in the copy
  // of the changes its details kept before 2026-12.
  const detailsCopyGrowthSettings = useMemo(
    () => readReportMetaCopyGrowthSettings(userReportId),
    [userReportId]
  );
  const growthSettings =
    (shared?.record ?? reportRecord)?.growthSettings ?? detailsCopyGrowthSettings;
  const provisions = useMemo(
    () =>
      reformPolicy && reportParameters.status === 'ready'
        ? withReportGrowthSettings(
            provisionsFromPolicy(reformPolicy, parameters, changesYear, reportCountryId),
            growthSettings
          )
        : [],
    [
      reformPolicy,
      reportParameters.status,
      parameters,
      changesYear,
      reportCountryId,
      growthSettings,
    ]
  );
  // On the API v2 routes a reform from before dynamics had their own
  // control can set dynamic parameters: taken to Build, they go into its
  // dynamics. (On v1 the category is empty.)
  const { catalog: modelAssumptionCatalog } = useV3ModelAssumptions();

  // The report's policies set parameters the model no longer has: its
  // stored results may show, but nothing on the page may calculate.
  const runsBlocked = missingParameters.length > 0;
  // Anything on the page may calculate only once the policies are checked
  // and none sets a parameter the model no longer has.
  const runsAllowed = policiesChecked && !runsBlocked;
  // The user's own saved report offers, as the page opens, to run again
  // without those parameters, until "Not now" puts it off; a report
  // someone else saved only says why it cannot run.
  const reformStore = useReformStore();
  const [transferPutOffFor, setTransferPutOffFor] = useState<string | null>(null);

  const calcStatus = useCalculationStatus(report?.id || '', 'report');
  // Stored provenance that can't be read: readReportMeta answers none for it.
  const unreadableMeta = useUnreadableReportMeta(userReportId);
  // The reform's provisions are rebuilt from metadata; without it they cannot show.
  const metadata = reportParameters;
  // The changes are on their way until the reform policy and its
  // parameters load. The results do not wait for them: only the list of
  // changes, the Adjust panel's rows and the edit actions do. A policy or
  // metadata that failed shows the report without them.
  const reformPolicyFailed = !!reformPolicyId && failedPolicyIds.includes(reformPolicyId);
  const provisionsLoading =
    !unresolvable &&
    !!reformPolicyId &&
    !reformPolicyFailed &&
    metadata.status !== 'error' &&
    !(reformPolicy && metadata.status === 'ready');

  // A household report is the classic calculator's: this page shows
  // society-wide results only. Run here, it would score one household
  // and write that over the report's stored outputs.
  const householdReport = simulations.some(
    (simulation) => simulation.populationType === 'household'
  );

  // The run handed its draft over to this report; Build starts fresh.
  useEffect(() => {
    clearDraftAfterRun(userReportId);
  }, [userReportId]);

  const calcConfigs = useMemo(() => {
    // Wait for the reform simulation too: starting on the baseline alone
    // scores current law against itself and persists zeros as the result.
    if (!report?.id || householdReport || !allSimulationsLoaded(report, simulations)) {
      return null;
    }
    const simulation1 = simulations[0];
    const geography = {
      id: `${report.countryId}-${simulation1.populationId}`,
      countryId: report.countryId,
      scope: 'national' as const,
      geographyId: simulation1.populationId || '',
    };
    return [
      {
        calcId: report.id,
        targetType: 'report' as const,
        countryId: report.countryId,
        year: report.year,
        simulations: { simulation1, simulation2: simulations[1] || null },
        // The bar follows a typical run for this region, not the country.
        estimateByRegion: true,
        // A failed run says so on its record, so Your reforms can say Failed.
        recordReportErrors: true,
        // A run begun from Build, then opened again (or reloaded), keeps its clock.
        startedAt: runStartedAt(meta?.createdAt, report.requestedAt),
        populations: {
          household1: null,
          household2: null,
          geography1: geography,
          geography2: null,
        },
      } as CalcStartConfig,
    ];
  }, [report, simulations, householdReport, meta?.createdAt]);

  // A report whose record is complete opens from the results stored on
  // it: run again, each open would ask for the economy once more and
  // write the same results back over the public record. Seeded before
  // the start below looks, so no run starts for it.
  useHydrateCalculationCache({
    report,
    outputType: calcConfigs && report?.status === 'complete' ? 'societyWide' : undefined,
  });

  useStartCalculationOnLoad({
    // Not before the policies are checked, and never with missing parameters.
    enabled: !!report && !!calcConfigs && runsAllowed,
    configs: calcConfigs || [],
    isComplete: calcStatus.isComplete,
  });

  const output = calcStatus.isComplete ? (calcStatus.result as SocietyWideOutput) : null;

  // A baseline policy that failed to load is unknown, not current law.
  const baselineUnknown = reportBaselineUnknown(meta, baselinePolicyId, {
    currentLawId,
    failedPolicyIds,
  });
  const customBaselineLabel = baselineUnknown
    ? UNKNOWN_BASELINE_LABEL
    : reportBaselineLabel(meta, baselinePolicy);
  // Adjusted, the report keeps what it was compared with; an unknown one gives it nothing to keep.
  const runBaseline = baselineUnknown
    ? undefined
    : reportRunBaseline(meta, baselinePolicyId, customBaselineLabel);
  const region = simulations?.[0]?.populationId;
  // A report on part of the country names it: "California".
  const regionLabel =
    region && report && region !== report.countryId
      ? populationLabel(region, economyRegions)
      : undefined;
  // Where the reform ran, as a failed calculation's message says it.
  const calculationScope = regionLabel
    ? `for ${regionLabel}`
    : report?.countryId === 'uk'
      ? 'UK-wide'
      : 'nationwide';
  // A budget window's years. The run scored the first in full; another
  // year runs once it is opened, or with the rest from the All years view.
  // Blocked, the report shows its own year only: another would need a run.
  const windowYears = runsAllowed ? budgetWindowYears(meta?.budgetWindow, report?.year) : [];
  const reportYear = report?.year ?? '';
  const [view, setView] = useState<string | null>(null);
  // The years asked for keep running on the server after the page closes,
  // so the browser remembers them: back on the report, they show where they
  // stand rather than as never run. A saved report's link keeps them for
  // this page session only (see sharedLinkRequestedYears); a signed-in
  // session, which writes nothing to this browser's storage, keeps a
  // numbered link's until it ends (see signedInRequestedYears).
  const yearsKey = `pe-flagship-report-years-${userReportId}`;
  const yearsInMemory: RequestedYearsStore | null = sharedLink
    ? sharedLinkRequestedYears
    : signedIn
      ? signedInRequestedYears
      : null;
  const [requestedYears, setRequestedYearsState] = useState<string[]>(() => {
    if (yearsInMemory) {
      return yearsInMemory.get(userReportId) ?? [];
    }
    try {
      const stored = JSON.parse(localStorage.getItem(yearsKey) ?? '[]');
      return Array.isArray(stored) ? stored.filter((year) => typeof year === 'string') : [];
    } catch {
      return [];
    }
  });
  const setRequestedYears = (update: (current: string[]) => string[]) =>
    setRequestedYearsState((current) => {
      const next = update(current);
      if (yearsInMemory) {
        yearsInMemory.set(userReportId, next);
        return next;
      }
      try {
        localStorage.setItem(yearsKey, JSON.stringify(next));
      } catch {
        // A private window keeps them for this visit only.
      }
      return next;
    });
  const yearEconomies = useReportYearEconomies({
    countryId: report?.countryId ?? 'us',
    reformPolicyId: reformPolicyId ? String(reformPolicyId) : undefined,
    baselinePolicyId: baselinePolicyId ? String(baselinePolicyId) : undefined,
    region,
    years: runsAllowed ? requestedYears.filter((year) => year !== reportYear) : [],
  });
  // The checks run on the changes once they are known; the pin keeps
  // nothing while they load, or when they cannot be read.
  const { trackRecord, calibration, live } = useReportLiveValidation(
    reportChangedPaths({
      reformPolicyId,
      runsCurrentLaw: false,
      failed: reformPolicyFailed || metadata.status === 'error',
      provisions: reformPolicy && metadata.status === 'ready' ? provisions : undefined,
    }),
    region,
    report?.countryId
  );
  const pin = useReportValidationSnapshot(
    unresolvable ? undefined : userReportId,
    live,
    shared?.record.validation ?? null,
    report?.id
  );

  // Without the run's or saved report's details, the report's own label, else its reform policy's.
  const reformLabel = meta?.title || report?.label || reformPolicy?.label || '';
  const title = reformLabel || 'Impact report';

  // What a reader's copy of a shared report (Save to my reports) is made
  // from: the same API v1 report, with user-policy associations of their
  // own for its reform and for a baseline that isn't current law. Known
  // once the report's policies and current law are in. On the API v2
  // routes, a shared user-report association that names only an API v1
  // report (not yet migrated) offers no copy.
  const copySource = useMemo((): ReportCopySource | null => {
    const apiReportId = shared?.record.apiReportId;
    if (
      V3_API_ROUTES !== 'v1' ||
      !shared ||
      !apiReportId ||
      !report ||
      !reformPolicyId ||
      !baselinePolicyId ||
      !policiesChecked ||
      !currentLawId
    ) {
      return null;
    }
    return {
      countryId: report.countryId,
      target: {
        apiReportId,
        reportId: null,
        reportRunId: null,
        budgetWindowYears: shared.record.budgetWindowYears ?? null,
      },
      shared: shared.record,
      ...reportCopyPolicies(shared, {
        reformPolicyId: String(reformPolicyId),
        baselinePolicyId: String(baselinePolicyId),
        currentLawId: String(currentLawId),
        reformPolicy,
        baselinePolicy,
        title,
      }),
    };
  }, [
    shared,
    report,
    reformPolicyId,
    baselinePolicyId,
    policiesChecked,
    currentLawId,
    reformPolicy,
    baselinePolicy,
    title,
  ]);
  const reportCopy = useReportCopy(sharedLink ? userReportId : undefined, copySource);

  // Until the results are in, the page is the wait (or what went wrong):
  // adjusting a reform that has no results yet has nothing to adjust
  // against, so the side panel comes with the finished report.
  const layout = (main: React.ReactNode) => (
    <div style={{ width: '100%', minWidth: 0 }}>{main}</div>
  );

  // The transfer moves a saved item that names only a v1 report; a row the
  // one-time migration linked to a v2 report is read through that report.
  const transferDialog = reportRecord && runsBlocked && !readsV2Report(reportRecord) && (
    <SavedReportTransferDialog
      open={transferPutOffFor !== userReportId}
      onOpenChange={(open) => !open && setTransferPutOffFor(userReportId)}
      report={reportRecord}
      missingParameters={missingParameters}
      changedPaths={
        reformPolicy
          ? (reformPolicy.parameters ?? []).map((parameter) => parameter.name)
          : undefined
      }
      keepsLink={isAccount}
      findReform={(reformId) => reformStore.findById(reformId)}
      title={reportRecord.title || title}
      sourceNote={reportRecord.sourceNote || meta?.sourceNote || ''}
      currentLink={userReportId}
      // The saved report now points at the new run, which is not blocked.
      onTransferred={() => setTransferPutOffFor(userReportId)}
    />
  );

  // Unreadable stored provenance says so, until the report is opened without it.
  if (unreadableMeta.error) {
    return layout(
      <Stack style={{ width: '100%', minWidth: 0, gap: spacing.xl }}>
        <Title order={1} style={{ margin: 0 }}>
          {title}
        </Title>
        <ReportDetailsError error={unreadableMeta.error} onOpenWithout={unreadableMeta.setAside} />
      </Stack>
    );
  }

  if (householdReport) {
    return layout(
      <Stack style={{ width: '100%', minWidth: 0, gap: spacing.xl }}>
        <Title order={1} style={{ margin: 0 }}>
          {title}
        </Title>
        <ReportNotSocietyWide />
      </Stack>
    );
  }

  // Even without stored results the saved policy's changes can still be read.
  if (runsBlocked && !output) {
    return layout(
      <Stack style={{ width: '100%', minWidth: 0, gap: spacing.xl }}>
        <Title order={1} style={{ margin: 0 }}>
          {title}
        </Title>
        <MissingParametersNotice subject="This report" parameterPaths={missingParameters} />
        <ReportChanges
          provisions={provisions}
          loading={provisionsLoading}
          beforeLabel={customBaselineLabel ? 'Current law' : undefined}
        />
        {transferDialog}
      </Stack>
    );
  }

  // Until the policies are checked, nothing on the page may calculate: the
  // results wait, as they wait for the policies' details.
  if (!output || isLoading || !policiesChecked) {
    if (unresolvable) {
      return layout(
        <Stack
          style={{
            width: `calc(100% + ${spacing['2xl']} + ${spacing['2xl']})`,
            minWidth: 0,
            minHeight: `calc(100vh - ${spacing['2xl']})`,
            margin: `-${spacing['2xl']} -${spacing['2xl']} 0`,
            padding: spacing['2xl'],
            gap: spacing.xl,
            background: `linear-gradient(155deg, ${colors.primary[50]} 0%, ${colors.gray[50]} 65%)`,
          }}
        >
          <Title order={1} style={{ margin: 0 }}>
            {title}
          </Title>
          <ReportUnresolvable />
        </Stack>
      );
    }
    // A report that failed to load would otherwise wait here for good.
    if (loadError || notFound) {
      return layout(
        <Stack style={{ width: '100%', minWidth: 0, gap: spacing.xl }}>
          <Title order={1} style={{ margin: 0 }}>
            {title}
          </Title>
          <ReportLoadError notFound={notFound} onRetry={retry} />
        </Stack>
      );
    }
    if (calcStatus.isError) {
      return layout(
        <Stack style={{ width: '100%', minWidth: 0, gap: spacing.xl }}>
          <Title order={1} style={{ margin: 0 }}>
            {title}
          </Title>
          <ReportCalculationError
            message={calcStatus.error?.message}
            scope={calculationScope}
            // The reform comes back as a draft to edit; without it, Build starts blank.
            onEdit={
              provisions.length && report
                ? () =>
                    loadProvisionsIntoDraft(report.countryId, provisions, {
                      label: isUntitledReform(reformLabel) ? '' : reformLabel,
                      year: Number(report.year) || undefined,
                      // Back in Build on the population it ran on.
                      region: region && region !== report.countryId ? region : undefined,
                      // Saving the edit changes the reform it was run from.
                      reformId: reportRecord?.reformId,
                      baselineReformId: meta?.baseline?.reformId,
                      isDynamic: (path) => isDynamicParameter(modelAssumptionCatalog, path),
                    })
                : undefined
            }
          />
        </Stack>
      );
    }
    // The run card and its placeholder are each a status of their own.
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
        {/* A UK report's local areas calculate alongside its national run, once runs are allowed. */}
        {runsAllowed &&
          report?.countryId === 'uk' &&
          report.status !== 'complete' &&
          !householdReport &&
          !isUKLocalLevelRegion(region) && (
            <UKLocalAreaAutoStart
              output={null}
              resultsRunning
              region={region}
              year={reportYear}
              reformPolicyId={reformPolicyId}
              baselinePolicyId={baselinePolicyId}
            />
          )}
        {calcStatus.status === 'pending' ? (
          <RunProgress
            title={
              regionLabel
                ? `Calculating the results for ${regionLabel}`
                : report?.countryId === 'uk'
                  ? 'Calculating the UK-wide results'
                  : 'Calculating the nationwide results'
            }
            progress={calcStatus.progress}
            runStage={'runStage' in calcStatus ? calcStatus.runStage : undefined}
            detail={
              typeof calcStatus.queuePosition === 'number' && calcStatus.queuePosition > 0
                ? `In queue, position ${calcStatus.queuePosition}`
                : undefined
            }
            expectedMs={getDurationForRegion(report?.countryId ?? 'us', region)}
            // The run's start time as its cached status keeps it, which its
            // progress at each poll is measured from.
            startedAt={'metadata' in calcStatus ? calcStatus.metadata?.startedAt : undefined}
            waitsForServerTime
          />
        ) : (
          <RunLoading label="Loading report" />
        )}
      </Stack>
    );
  }

  const singleProvision = provisions.length === 1 ? provisions[0] : null;
  const isSingleCtc = singleProvision?.path.startsWith('gov.irs.credits.ctc.amount.base');
  // Against a saved reform, current law says nothing of the direction.
  const coverTitle =
    isSingleCtc && singleProvision
      ? customBaselineLabel
        ? 'Changing the Child Tax Credit'
        : `${Number(singleProvision.value) > Number(singleProvision.baselineValue) ? 'Increasing' : Number(singleProvision.value) < Number(singleProvision.baselineValue) ? 'Reducing' : 'Setting'} the Child Tax Credit`
      : title;

  const shownView = view ?? (windowYears.length > 1 ? ALL_YEARS : reportYear);
  const allYears = shownView === ALL_YEARS;
  const year = allYears || !windowYears.includes(shownView) ? reportYear : shownView;
  const otherYear = year !== reportYear;
  const yearEconomy = yearEconomies[year];
  const statusByYear = windowYearStatuses(windowYears, reportYear, !!output, yearEconomies);
  const requestYears = (years: string[]) =>
    setRequestedYears((current) => [...new Set([...current, ...years])]);
  const selectView = (next: string) => {
    setView(next);
    if (next !== ALL_YEARS && next !== reportYear) {
      requestYears([next]);
    }
  };
  const shownOutput = otherYear ? (yearEconomy?.output ?? null) : output;
  // A failed year, said plainly: the API's error as a reader can act on it
  // (a year outside the model's data in the API's own words), not the raw
  // response, and a retry only where one can help.
  const yearError =
    yearEconomy?.status === 'error'
      ? describeCalculationError(yearEconomy.message, calculationScope)
      : null;
  const yearPending =
    otherYear && yearEconomy?.status !== 'complete' ? (
      yearError ? (
        <ErrorState
          compact
          title={`Could not calculate ${reportYearLabel(year, report?.countryId)}`}
          description={yearError.body}
          onRetry={yearError.retryable ? yearEconomy?.retry : undefined}
        />
      ) : (
        <RunProgress
          // Each year's own bar, so one year's highest value never shows on another's.
          key={year}
          title={`Calculating ${reportYearLabel(year, report?.countryId)}`}
          progress={yearEconomy?.progress}
          runStage={yearEconomy?.runStage}
          expectedMs={getDurationForRegion(report?.countryId ?? 'us', region)}
          startedAt={yearEconomy?.startedAt}
          waitsForServerTime
        />
      )
    ) : undefined;

  const reportView = (
    <ReportView
      title={title}
      heading={coverTitle}
      coverActions={reportCopy.shown ? <ReportCopyButton reportCopy={reportCopy} /> : undefined}
      notice={sharedLink ? <ReportCopySavedNotice link={userReportId} /> : undefined}
      sourceNote={meta?.sourceNote || ''}
      populationLabel={regionLabel ?? nationalPopulationLabel(report?.countryId)}
      // A window asked for in Build opens running.
      budgetWindow={runsAllowed ? meta?.budgetWindow : undefined}
      provisions={provisions}
      provisionsLoading={provisionsLoading}
      overviewLead={
        <>
          {runsBlocked && (
            <MissingParametersNotice subject="This report" parameterPaths={missingParameters}>
              Its stored results are shown as they were calculated.
            </MissingParametersNotice>
          )}
          {metadata.status === 'error' && (
            <LeadError>
              <ErrorState compact title="Could not load the parameters" onRetry={metadata.retry} />
            </LeadError>
          )}
          {/* On the v1 routes the report shows without its changes and with no
              message, as v1's failure displays always have. With no saved
              copy of the changes, that now holds for an owner's report too. */}
          {reformPolicyFailed && V3_API_ROUTES === 'v2' && (
            <LeadError>
              <ErrorState
                compact
                title="Could not load the reform policy"
                description="The results show, but the changes it makes are missing."
                onRetry={retry}
              />
            </LeadError>
          )}
          {baselineUnknown && !runsBlocked && (
            <LeadError>
              <ErrorState
                compact
                title="Could not load the baseline policy"
                description="The results compare with it, but its name and values are missing."
                onRetry={retry}
              />
            </LeadError>
          )}
        </>
      }
      customBaselineLabel={customBaselineLabel}
      baselineUnknown={baselineUnknown}
      baseline={runBaseline}
      runsBlocked={runsBlocked}
      year={year}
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
              report?.countryId
            )
          : reportYearLabel(year, report?.countryId)
      }
      yearSwitcher={
        windowYears.length > 1 ? (
          <ReportYearSwitcher
            years={windowYears}
            value={shownView}
            onChange={selectView}
            statusByYear={statusByYear}
            countryId={report?.countryId}
          />
        ) : undefined
      }
      sectionsOverride={
        allYears ? (
          <AllYearsView
            countryId={report?.countryId ?? 'us'}
            reformPolicyId={reformPolicyId ? String(reformPolicyId) : undefined}
            baselinePolicyId={baselinePolicyId ? String(baselinePolicyId) : undefined}
            region={region}
            years={windowYears}
            outputs={Object.fromEntries(
              windowYears.map((windowYear) => [
                windowYear,
                windowYear === reportYear ? output : (yearEconomies[windowYear]?.output ?? null),
              ])
            )}
            statusByYear={statusByYear}
            onCalculateAll={() => requestYears(windowYears)}
          />
        ) : undefined
      }
      calibration={calibration}
      calibrationPin={pin}
      trackRecord={trackRecord}
    />
  );
  // Beside the report, not in one of its sections: it opens on whichever
  // section the link names.
  return transferDialog ? (
    <>
      {transferDialog}
      {reportView}
    </>
  ) : (
    reportView
  );
}

/**
 * The report page on the v2 routes: a link is resolved to a v2 report
 * (V2ReportLinkPage), at the run its `?run=` names, or to the v1 report
 * page above for what is not on v2 yet. The query string is the app's
 * location (as the report's tabs read theirs), which the Next.js routes
 * provide as well as react-router.
 */
function V2RoutesReportPage({ userReportId: propId }: FlagshipReportPageProps) {
  const params = useParams<{ userReportId: string }>();
  const { search } = useAppLocation();
  return (
    <V2ReportLinkPage
      link={propId ?? params.userReportId ?? ''}
      // An empty `?run=` names no run.
      runId={new URLSearchParams(search).get(REPORT_RUN_PARAM) || null}
      renderV1Report={(v1Props) => <FlagshipReportPage {...v1Props} />}
    />
  );
}

/** The report page for the routes v3 uses (V3_API_ROUTES, a constant). */
export default V3_API_ROUTES === 'v2' ? V2RoutesReportPage : FlagshipReportPage;
