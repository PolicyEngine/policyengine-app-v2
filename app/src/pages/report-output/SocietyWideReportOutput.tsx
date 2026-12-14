import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { ukLocalAreaBreakdownRequest } from '@/adapters/ukLocalAreaBreakdownAdapter';
import type { SocietyWideReportOutput as SocietyWideOutput } from '@/api/societyWideCalculation';
import { Text } from '@/components/ui';
import { useCalculationStatus } from '@/hooks/useCalculationStatus';
import { useReportProgressDisplay } from '@/hooks/useReportProgressDisplay';
import { useStartCalculationOnLoad } from '@/hooks/useStartCalculationOnLoad';
import { RootState } from '@/store';
import type { CalcStartConfig } from '@/types/calculation';
import type { Geography } from '@/types/ingredients/Geography';
import type { Policy } from '@/types/ingredients/Policy';
import type { Report } from '@/types/ingredients/Report';
import type { Simulation } from '@/types/ingredients/Simulation';
import type { UserPolicy } from '@/types/ingredients/UserPolicy';
import type { UserSimulation } from '@/types/ingredients/UserSimulation';
import { resolveDefaultReportOutputSubpage } from '@/utils/reportOutputSubpage';
import { allSimulationsLoaded } from '@/utils/reportSimulations';
import { convertPoliciesToV1Format } from '@/utils/reproducibilityCode';
import { getDisplayStatus } from '@/utils/statusMapping';
import { ComparativeAnalysisPage } from './ComparativeAnalysisPage';
import { ConstituencySubPage } from './ConstituencySubPage';
import DynamicsSubPage from './DynamicsSubPage';
import ErrorPage from './ErrorPage';
import LoadingPage from './LoadingPage';
import { LocalAuthoritySubPage } from './LocalAuthoritySubPage';
import MigrationSubPage from './MigrationSubPage';
import NotFoundSubPage from './NotFoundSubPage';
import PolicySubPage from './PolicySubPage';
import PopulationSubPage from './PopulationSubPage';
import PolicyReproducibility from './reproduce-in-python/PolicyReproducibility';

/**
 * Dataset entry from metadata economy options
 */
interface DatasetEntry {
  name: string;
  label: string;
  title: string;
  default: boolean;
}

/**
 * Props available to input-only tabs (don't need calculation output)
 */
interface InputTabProps {
  report: Report;
  simulations?: Simulation[];
  policies?: Policy[];
  userPolicies?: UserPolicy[];
  geographies?: Geography[];
  datasets?: DatasetEntry[];
  reportOutput?: Partial<SocietyWideOutput> | null;
}

/**
 * Props available to output tabs (need calculation results)
 */
interface OutputTabProps extends InputTabProps {
  output: SocietyWideOutput;
  runsBlocked?: boolean;
  activeView?: string;
}

/**
 * Input-only tabs - can render immediately after data loads, before calculation completes
 * These tabs only need the INPUT data (policies, geographies, simulations metadata)
 */
const INPUT_ONLY_TABS: Record<string, (props: InputTabProps) => React.ReactElement> = {
  policy: ({ policies, userPolicies }) => (
    <PolicySubPage policies={policies} userPolicies={userPolicies} reportType="economy" />
  ),

  population: ({ simulations, geographies }) => (
    <PopulationSubPage
      baselineSimulation={simulations?.[0]}
      reformSimulation={simulations?.[1]}
      geographies={geographies}
    />
  ),

  dynamics: ({ policies, userPolicies }) => (
    <DynamicsSubPage policies={policies} userPolicies={userPolicies} reportType="economy" />
  ),

  reproduce: ({ report, policies, simulations, datasets, reportOutput }) => {
    const policyV1 = convertPoliciesToV1Format(policies);
    const defaultDataset = datasets?.find((d) => d.default);
    const datasetName = reportOutput?.dataset || defaultDataset?.name || null;
    const isResolvedDataset = typeof datasetName === 'string' && datasetName.includes('://');
    return (
      <PolicyReproducibility
        countryId={report.countryId}
        policy={policyV1}
        region={simulations?.[0]?.populationId || report.countryId}
        dataset={datasetName}
        policyengineVersion={reportOutput?.policyengine_version ?? null}
        isDefaultDataset={
          !datasetName || (!isResolvedDataset && datasetName === defaultDataset?.name)
        }
      />
    );
  },
};

/**
 * Output tabs - require calculation results before rendering
 * These tabs need the OUTPUT data (calculated society-wide impacts)
 */
const OUTPUT_TABS: Record<string, (props: OutputTabProps) => React.ReactElement> = {
  migration: ({ output, report, simulations, geographies, runsBlocked }) => (
    <MigrationSubPage
      output={output}
      runsBlocked={runsBlocked}
      report={report}
      simulations={simulations}
      geographies={geographies}
    />
  ),

  'comparative-analysis': ({ output, simulations, report, activeView, runsBlocked }) => (
    <ComparativeAnalysisPage
      output={output}
      runsBlocked={runsBlocked}
      view={activeView}
      reformPolicyId={simulations?.[1]?.policyId}
      baselinePolicyId={simulations?.[0]?.policyId}
      year={report.year}
      region={simulations?.[0]?.populationId}
    />
  ),

  // A UK result without area impacts offers to compute them for the report.
  constituency: ({ output, report, simulations, geographies }) => (
    <ConstituencySubPage
      output={output}
      {...ukLocalAreaBreakdownRequest({ report, simulations, geographies })}
    />
  ),

  'local-authority': ({ output, report, simulations, geographies }) => (
    <LocalAuthoritySubPage
      output={output}
      {...ukLocalAreaBreakdownRequest({ report, simulations, geographies })}
    />
  ),
};

interface SocietyWideReportOutputProps {
  reportId: string;
  metadataUnavailable?: boolean;
  subpage?: string;
  activeView?: string;
  report?: Report;
  simulations?: Simulation[];
  userSimulations?: UserSimulation[];
  userPolicies?: UserPolicy[];
  policies?: Policy[];
  geographies?: Geography[];
}

/**
 * Society-wide report output page
 *
 * ARCHITECTURE:
 * - Tab Maps: Declarative configuration of which tabs need what data
 * - Input-only tabs render immediately after data loads
 * - Output tabs wait for calculation to complete
 * - Hook: Orchestration side effects
 */
export function SocietyWideReportOutput({
  reportId: _reportId,
  metadataUnavailable,
  subpage = 'migration',
  activeView,
  report,
  simulations,
  userPolicies,
  policies,
  geographies,
}: SocietyWideReportOutputProps) {
  const normalizedSubpage = resolveDefaultReportOutputSubpage('societyWide', subpage);
  const runsBlocked =
    metadataUnavailable || policies?.some((policy) => policy.missingParameters?.length);

  // Read datasets from metadata for the reproduce tab
  const datasets = useSelector((state: RootState) => state.metadata.economyOptions?.datasets);

  // Get calculation status for report (for state decisions)
  const calcStatus = useCalculationStatus(report?.id || '', 'report');

  // Get real-time progress display (for UI enhancement only)
  const {
    displayProgress,
    hasCalcStatus,
    message: progressMessage,
  } = useReportProgressDisplay(report?.id);

  // Build calculation config for auto-start
  const calcConfigs = useMemo(() => {
    // Wait for every simulation: starting on the baseline alone scores
    // current law against itself and persists zeros as the result.
    if (runsBlocked || !report || !simulations?.[0] || !allSimulationsLoaded(report, simulations)) {
      return null;
    }

    const simulation1 = simulations[0];
    const simulation2 = simulations[1] || null;

    if (!report.id) {
      return null;
    }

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
        simulations: {
          simulation1,
          simulation2,
        },
        populations: {
          household1: null,
          household2: null,
          geography1: geography,
          geography2: null,
        },
      } as CalcStartConfig,
    ];
  }, [report, simulations, runsBlocked]);

  // Auto-start calculation if needed (direct URL loads)
  useStartCalculationOnLoad({
    enabled: !!report && !!calcConfigs,
    configs: calcConfigs || [],
    isComplete: calcStatus.isComplete,
  });

  // ============================================================
  // RENDER FLOW: Linear progression through data availability
  // ============================================================

  // 1. Show error if no report data
  if (!report) {
    return <ErrorPage error={new Error('Report not found')} />;
  }

  // 2. Data loaded - render input-only tabs immediately (no calculation needed)
  const InputTabRenderer = INPUT_ONLY_TABS[normalizedSubpage];
  if (InputTabRenderer) {
    const liveOrStoredOutput =
      (calcStatus.result as Partial<SocietyWideOutput> | null) ||
      (report.output as Partial<SocietyWideOutput> | null);
    return InputTabRenderer({
      report,
      simulations,
      policies,
      userPolicies,
      geographies,
      datasets,
      reportOutput: liveOrStoredOutput,
    });
  }

  // A blocked report never starts the orchestrator that would populate the
  // calculation cache. Read its saved result directly, even on a fresh load.
  const output = runsBlocked
    ? (report.output ?? calcStatus.result)
    : calcStatus.isComplete && calcStatus.result;
  if (output) {
    const OutputTabRenderer = OUTPUT_TABS[normalizedSubpage];
    if (OutputTabRenderer) {
      return OutputTabRenderer({
        report,
        runsBlocked,
        // A UK area tab can request another calculation if given the policy IDs.
        simulations:
          runsBlocked && report.countryId === 'uk'
            ? simulations?.map((simulation) => ({ ...simulation, policyId: undefined }))
            : simulations,
        policies,
        userPolicies,
        geographies,
        output: output as SocietyWideOutput,
        activeView,
      });
    }
  }

  if (runsBlocked) {
    return OUTPUT_TABS[normalizedSubpage] ? (
      <Text>No saved results for this report.</Text>
    ) : (
      <NotFoundSubPage />
    );
  }

  // 3. Show loading if calculation status is still initializing
  if (calcStatus.isInitializing) {
    return <LoadingPage message="Loading calculation status..." />;
  }

  // 4. Show error page if calculation failed
  if (calcStatus.isError) {
    const errorMessage = calcStatus.error?.message || 'Calculation failed';
    return <ErrorPage error={new Error(errorMessage)} />;
  }

  // 5. Show loading page if calculation is still running
  if (calcStatus.isPending) {
    const displayStatusLabel = getDisplayStatus('pending');
    const message = progressMessage || `${displayStatusLabel} society-wide impacts...`;
    return <LoadingPage message={message} progress={hasCalcStatus ? displayProgress : undefined} />;
  }

  // 6. Unknown tab or no output
  return <NotFoundSubPage />;
}
