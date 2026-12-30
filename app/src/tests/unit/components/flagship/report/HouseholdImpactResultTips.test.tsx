import { render, screen, userEvent, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import type { HouseholdBreakdownSource } from '@/components/flagship/report/household/HouseholdBreakdowns';
import HouseholdImpactResult from '@/components/flagship/report/household/HouseholdImpactResult';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import type { FlagshipHouseholdImpact, HouseholdLineChange } from '@/libs/flagship/householdRun';
import {
  BASELINE_POLICY_ID,
  BASELINE_RESULT,
  CREATED_HOUSEHOLD_ID,
  HOUSEHOLD_YEAR,
  REFORM_POLICY_ID,
  REFORM_RESULT,
} from '@/tests/fixtures/libs/flagship/householdRunMocks';

// The v2 breakdowns, tested on their own: a stand-in names the view open.
vi.mock('@/components/flagship/report/household/HouseholdBreakdowns', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/components/flagship/report/household/HouseholdBreakdowns')
  >()),
  default: ({ view }: { view: string }) => <div aria-label="Breakdown">{view}</div>,
}));

const BREAKDOWNS: HouseholdBreakdownSource = {
  countryId: 'uk',
  year: HOUSEHOLD_YEAR,
  householdId: String(CREATED_HOUSEHOLD_ID),
  baselinePolicyId: BASELINE_POLICY_ID,
  reformPolicyId: REFORM_POLICY_ID,
  baseline: BASELINE_RESULT,
  reform: REFORM_RESULT,
  gains: true,
};

const IMPACT: FlagshipHouseholdImpact = {
  netIncome: { baseline: 72000, reform: 73000, change: 1000 },
  changes: [
    {
      id: 'federal_income_tax',
      label: 'Federal income tax',
      variable: 'income_tax',
      baseline: 3000,
      reform: 2000,
      effect: 1000,
    },
    {
      id: 'payroll_tax',
      label: 'Payroll tax',
      baseline: 500,
      reform: 600,
      effect: -100,
    },
  ],
};

const DESCRIPTIONS: Record<string, string> = {
  income_tax: 'Total federal individual income tax liability.',
  household_net_income: 'Market income plus benefits, less taxes.',
};

/** One of the table's rows. */
const row = (label: string, effect: number, variable?: string): HouseholdLineChange => ({
  id: label,
  label,
  variable,
  baseline: 0,
  reform: Math.abs(effect),
  effect,
});
const impactOf = (...changes: HouseholdLineChange[]): FlagshipHouseholdImpact => {
  const change = changes.reduce((sum, { effect }) => sum + effect, 0);
  return { netIncome: { baseline: 50000, reform: 50000 + change, change }, changes };
};

const MANY_ROWS = impactOf(
  row('Payroll tax', -100),
  row('Medicaid', 0),
  row('Child Tax Credit', 400),
  row('SNAP', -300),
  row('SSI', -50),
  row('TANF', 20)
);

/** The list "What changes", above the table. */
const whatChanges = () => screen.getByText('What changes').parentElement!;

describe('HouseholdImpactResult what changes', () => {
  test('given one change then it is named alone, with its tip and no total', async () => {
    const user = userEvent.setup();
    render(
      <HouseholdImpactResult
        impact={impactOf(row('Universal Credit', 100, 'universal_credit'))}
        summary="Single · no children"
        countryId="uk"
        describe={() => 'A means-tested benefit.'}
      />
    );

    expect(whatChanges()).toHaveTextContent(/^What changesUniversal Credit\+£100$/);
    await user.click(within(whatChanges()).getByRole('button', { name: 'About Universal Credit' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('Per yearA means-tested benefit.');
  });

  test("given a tax and a benefit then the table's rows are named, signed by net income, then the total", () => {
    render(
      <HouseholdImpactResult
        impact={impactOf(row('Income Tax', -40), row('Universal Credit', 1040))}
        summary="Single · no children"
        countryId="uk"
      />
    );

    expect(whatChanges()).toHaveTextContent(
      /^What changesUniversal Credit\+£1,040Income Tax−£40Net income\+£1,000$/
    );
  });

  test('given more than 4 changes then the 4 largest show, and the rest open the Net income view', async () => {
    const user = userEvent.setup();
    render(
      <HouseholdImpactResult
        impact={MANY_ROWS}
        summary="Single · no children"
        countryId="us"
        breakdowns={BREAKDOWNS}
      />
    );

    expect(whatChanges()).toHaveTextContent(
      /^What changesChild Tax Credit\+\$400SNAP−\$300Payroll tax−\$100SSI−\$50and 1 moreNet income−\$30$/
    );
    await user.click(within(whatChanges()).getByRole('button', { name: 'and 1 more' }));

    expect(screen.getByRole('tab', { name: 'Net income' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });

  test('given a narrow list then no amount breaks after its sign', () => {
    render(
      <HouseholdImpactResult
        impact={impactOf(row('Federal income tax before credits', -995), row('SNAP', 400))}
        summary="Single · no children"
        countryId="us"
      />
    );

    ['−$995', '+$400', '−$595'].forEach((amount) =>
      expect(within(whatChanges()).getByText(amount)).toHaveStyle({ whiteSpace: 'nowrap' })
    );
  });

  test("given a link's picture then the 3 largest changes show, without the total", () => {
    render(
      <ReportLookContext.Provider value={{ look: 'picture' }}>
        <HouseholdImpactResult
          impact={MANY_ROWS}
          summary="Single · no children"
          countryId="us"
          breakdowns={BREAKDOWNS}
        />
      </ReportLookContext.Provider>
    );

    expect(whatChanges()).toHaveTextContent(
      /^What changesChild Tax Credit\+\$400SNAP−\$300Payroll tax−\$100and 2 more$/
    );
    expect(within(whatChanges()).queryByRole('button', { name: /more/ })).not.toBeInTheDocument();
  });
});

describe('HouseholdImpactResult variable tips', () => {
  test('given result lines then each tip says per year, then the variable described', async () => {
    const user = userEvent.setup();
    render(
      <HouseholdImpactResult
        impact={IMPACT}
        summary="Single · no children"
        countryId="us"
        describe={(variable) => DESCRIPTIONS[variable]}
      />
    );
    const parts = screen.getByRole('table', { name: 'What changes' });

    await user.click(
      within(within(parts).getByRole('row', { name: /Federal income tax/ })).getByRole('button', {
        name: 'About Federal income tax',
      })
    );
    expect(screen.getByRole('tooltip')).toHaveTextContent(`Per year${DESCRIPTIONS.income_tax}`);
    expect(
      within(within(parts).getByRole('row', { name: /Net income/ })).getByRole('button', {
        name: 'About Net income',
      })
    ).toBeInTheDocument();
    // Payroll tax sums two variables, so no one description explains it: its tip has the period only.
    await user.click(
      within(within(parts).getByRole('row', { name: /Payroll tax/ })).getByRole('button', {
        name: 'About Payroll tax',
      })
    );
    expect(screen.getByRole('tooltip')).toHaveTextContent(/^Per year$/);
    // "What changes" names the same lines, with the same tips.
    expect(screen.getAllByRole('button', { name: 'About Federal income tax' })).toHaveLength(2);
  });

  test('given no descriptions then each line still says per year', async () => {
    const user = userEvent.setup();
    render(<HouseholdImpactResult impact={IMPACT} summary="Single · no children" countryId="us" />);
    const parts = screen.getByRole('table', { name: 'What changes' });

    await user.click(within(parts).getByRole('button', { name: 'About Federal income tax' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent(/^Per year$/);
  });
});
