import { configureStore } from '@reduxjs/toolkit';
import { render, screen } from '@test-utils';
import { Provider } from 'react-redux';
import { afterEach, expect, test, vi } from 'vitest';
import HouseholdImpactResult from '@/components/flagship/report/household/HouseholdImpactResult';
import { HouseholdCardChanges } from '@/components/flagship/report/household/householdOutputCards';
import HouseholdReportResult from '@/components/flagship/report/household/HouseholdReportResult';
import * as hooks from '@/hooks/useFlagshipHousehold';
import { compareHouseholds } from '@/libs/flagship/householdRun';
import { explainHouseholdChanges } from '@/libs/flagship/netIncomeTree';
import metadataReducer from '@/reducers/metadataReducer';
import {
  BENEFITS_PARTS,
  household,
  V2_METADATA,
} from '@/tests/fixtures/components/household/variableArithmeticParameterPartsMocks';
import { InPicture } from '@/tests/fixtures/contexts/sharedChartMocks';

const year = '2026';
const metadata = {
  ...V2_METADATA,
  variables: {
    ...V2_METADATA.variables,
    household_net_income: { adds: ['household_benefits'] },
  },
};
const policy = (id: string, value: string[]) => ({
  id,
  parameters: [
    { name: BENEFITS_PARTS, values: [{ startDate: '2026-01-01', endDate: '2026-12-31', value }] },
  ],
});
const policies = { baseline: policy('a', ['snap']), reform: policy('b', ['ssi']) };
const result = (benefits: number) => {
  const data = household(year).householdData;
  const group = data.households!['your household'];
  group.household_benefits = { [year]: benefits };
  group.household_net_income = { [year]: 1000 + benefits };
  return data;
};
const baseline = result(100);
const reform = result(200);
const provenance = { policyengineBundle: null };
const run = {
  ...compareHouseholds(baseline, reform, year, 'us'),
  householdId: '1',
  baseline,
  reform,
  provenance: { baseline: provenance, reform: provenance },
};
const explained = explainHouseholdChanges(run, 'us', year, metadata, policies);

afterEach(() => {
  if (vi.isMockFunction(hooks.useFlagshipHouseholdPolicies)) {
    vi.mocked(hooks.useFlagshipHouseholdPolicies).mockRestore();
  }
});

function expectMembership() {
  expect(screen.getByRole('table', { name: 'What changes' })).toBeInTheDocument();
  expect(screen.getByText('The reform excludes SNAP')).toBeInTheDocument();
  expect(screen.getByText('The reform includes SSI')).toBeInTheDocument();
  expect(explained.changes).toEqual(run.changes);
  expect(explained.netIncome.change).toBe(100);
}

test('given unchanged payments on the household tab then both list changes show', () => {
  render(<HouseholdImpactResult impact={explained} countryId="us" summary="Single" />);
  expectMembership();
});

test('given a saved household report then both list changes show', () => {
  render(<HouseholdReportResult run={explained} countryId="us" summary="Single" runsReform />);
  expectMembership();
});

function renderCard(reformPolicyId: string, picture = false) {
  const store = configureStore({
    reducer: { metadata: metadataReducer },
    preloadedState: { metadata },
  });
  const source = {
    ...run,
    countryId: 'us',
    year,
    baselinePolicyId: 'a',
    reformPolicyId,
    gains: true,
  };
  render(
    <Provider store={store}>
      <HouseholdCardChanges run={run} countryId="us" source={source}>
        {picture
          ? (impact) => (
              <InPicture>
                <HouseholdReportResult run={impact} countryId="us" summary="Single" runsReform />
              </InPicture>
            )
          : undefined}
      </HouseholdCardChanges>
    </Provider>
  );
}

test('given a changes card then it reads the same two policies', () => {
  vi.spyOn(hooks, 'useFlagshipHouseholdPolicies').mockReturnValue({
    policies: Object.values(policies),
    isLoading: false,
    error: null,
  });
  renderCard('b');
  expectMembership();
});

test.each([true, false])('given unavailable policies (loading %s) the table stays', (loading) => {
  vi.spyOn(hooks, 'useFlagshipHouseholdPolicies').mockReturnValue({
    policies: [policies.baseline],
    isLoading: loading,
    error: loading ? null : new Error('Unavailable'),
  });
  renderCard('b');
  expect(screen.getByRole('table', { name: 'What changes' })).toBeInTheDocument();
  expect(screen.queryByText(/The reform/)).toBeNull();
});

test('given current law alone then no reform policy is requested or explained', () => {
  const read = vi.spyOn(hooks, 'useFlagshipHouseholdPolicies').mockReturnValue({
    policies: [],
    isLoading: false,
    error: null,
  });
  renderCard('a');
  expect(read).toHaveBeenCalledWith(expect.objectContaining({ policyIds: [], enabled: false }));
  expect(screen.queryByText(/The reform/)).toBeNull();
});

test('given a summary picture then the list explains both changes without a table', () => {
  vi.spyOn(hooks, 'useFlagshipHouseholdPolicies').mockReturnValue({
    policies: Object.values(policies),
    isLoading: false,
    error: null,
  });
  renderCard('b', true);
  expect(screen.getByText('The reform excludes SNAP')).toBeInTheDocument();
  expect(screen.getByText('The reform includes SSI')).toBeInTheDocument();
  expect(screen.queryByRole('table')).toBeNull();
});
