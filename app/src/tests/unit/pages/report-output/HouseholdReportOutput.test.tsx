import { render, screen } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import { Household } from '@/models/Household';
import { HouseholdReportOutput } from '@/pages/report-output/HouseholdReportOutput';
import OverviewSubPage from '@/pages/report-output/OverviewSubPage';
import { BASELINE_RESULT, REFORM_RESULT } from '@/tests/fixtures/libs/flagship/householdRunMocks';
import { savedPolicyWithRemovedParameter } from '@/tests/fixtures/pages/policiesMocks';
import type { Report } from '@/types/ingredients/Report';
import type { Simulation } from '@/types/ingredients/Simulation';
import type { HouseholdReproduction } from '@/utils/reproducibilityCode';

vi.mock('@/hooks/household', () => ({
  useSimulationProgressDisplay: () => ({
    displayProgress: 0,
    hasCalcStatus: false,
    message: null,
  }),
}));

vi.mock('@/pages/report-output/useHouseholdCalculations', () => ({
  useHouseholdCalculations: () => ({ orchestrator: null }),
}));

vi.mock('@/pages/report-output/OverviewSubPage', () => ({ default: vi.fn(() => null) }));

vi.mock('@/pages/report-output/reproduce-in-python/HouseholdReproducibility', () => ({
  default: ({ simulations }: { simulations: HouseholdReproduction[] }) => (
    <div>
      {simulations.map(({ role, household }) => (
        <div key={role} data-testid={`repro-${role}-household-id`}>
          {household?.id ?? 'none'}
        </div>
      ))}
    </div>
  ),
}));

const report: Report = {
  id: 'report-1',
  countryId: 'us',
  year: '2026',
  apiVersion: null,
  simulationIds: ['simulation-baseline', 'simulation-reform'],
  status: 'complete',
  outputType: 'household',
  output: null,
};

const baselineSimulation: Simulation = {
  id: 'simulation-baseline',
  countryId: 'us',
  policyId: 'policy-baseline',
  populationId: 'household-baseline',
  populationType: 'household',
  label: 'Baseline',
  isCreated: true,
  status: 'complete',
  output: null,
};

const reformSimulation: Simulation = {
  id: 'simulation-reform',
  countryId: 'us',
  policyId: 'policy-reform',
  populationId: 'household-reform',
  populationType: 'household',
  label: 'Reform',
  isCreated: true,
  status: 'complete',
  output: null,
};

function makeHousehold(id: string): Household {
  return Household.fromAppInput({
    id,
    countryId: 'us',
    year: 2026,
    householdData: {
      people: {
        you: {
          age: { '2026': 30 },
        },
      },
      households: {
        household: {
          members: ['you'],
        },
      },
    },
  });
}

describe('HouseholdReportOutput', () => {
  test('given a blocked household report with results only on the report then the overview keeps both results without enabling variations', () => {
    render(
      <HouseholdReportOutput
        report={{
          ...report,
          output: {
            [baselineSimulation.id!]: BASELINE_RESULT,
            [reformSimulation.id!]: REFORM_RESULT,
          },
        }}
        simulations={[baselineSimulation, reformSimulation]}
        policies={[savedPolicyWithRemovedParameter.policy]}
        subpage="overview"
        isLoading={false}
        error={null}
      />
    );

    expect(vi.mocked(OverviewSubPage).mock.lastCall?.[0]).toMatchObject({
      output: [{ householdData: BASELINE_RESULT }, { householdData: REFORM_RESULT }],
      simulations: undefined,
    });
  });

  test('given reproduce tab then passes the baseline simulation household by population ID', () => {
    render(
      <HouseholdReportOutput
        report={report}
        simulations={[baselineSimulation, reformSimulation]}
        households={[makeHousehold('household-reform'), makeHousehold('household-baseline')]}
        subpage="reproduce"
        isLoading={false}
        error={null}
      />
    );

    expect(screen.getByTestId('repro-baseline-household-id')).toHaveTextContent(
      'household-baseline'
    );
    expect(screen.getByTestId('repro-reform-household-id')).toHaveTextContent('household-reform');
  });
});
