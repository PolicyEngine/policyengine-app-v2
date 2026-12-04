import { render, screen } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import HouseholdVariationPage from '@/components/flagship/report/household/HouseholdVariationPage';
import { CREATED_HOUSEHOLD_ID } from '@/tests/fixtures/libs/flagship/householdRunMocks';
import type { HouseholdCalculationOutput } from '@/types/calculation/household';

// The variation pages, tested on their own: stand-ins show the settings they are given.
function pageStandIn(label: string) {
  return function VariationPageStandIn(props: Record<string, unknown>) {
    const settings = ['hideSpmFootnote', 'tidyChart', 'currencyAwareText']
      .filter((setting) => props[setting] === true)
      .join(' ');
    return (
      <div aria-label={label} data-settings={settings}>
        {JSON.stringify(props.alsoOfferInputs ?? null)}
      </div>
    );
  };
}
vi.mock('@/pages/report-output/earnings-variation/EarningsVariationSubPage', () => ({
  default: pageStandIn('Earnings variation'),
}));
vi.mock('@/pages/report-output/marginal-tax-rates/MarginalTaxRatesSubPage', () => ({
  default: pageStandIn('Marginal tax rates'),
}));

/** A calculated household, as either API path hands it to the page. */
const CALCULATED: HouseholdCalculationOutput = {
  id: String(CREATED_HOUSEHOLD_ID),
  countryId: 'us',
  householdData: { people: {} },
};
const TIP_INCOME_INPUTS = ['tip_income'];

describe('HouseholdVariationPage', () => {
  test("given Varying earnings then it is shown with app v3's settings and the household's own amounts offered", () => {
    // When
    render(
      <HouseholdVariationPage
        view="earnings-variation"
        householdInputs={TIP_INCOME_INPUTS}
        baseline={CALCULATED}
        reform={null}
        simulations={[]}
      />
    );

    // Then
    const page = screen.getByLabelText('Earnings variation');
    expect(page).toHaveAttribute('data-settings', 'hideSpmFootnote tidyChart');
    expect(page).toHaveTextContent(JSON.stringify(TIP_INCOME_INPUTS));
  });

  test("given Marginal tax rates then it is shown with app v3's settings and its currency named", () => {
    // When
    render(
      <HouseholdVariationPage
        view="marginal-tax-rates"
        baseline={CALCULATED}
        reform={null}
        simulations={[]}
      />
    );

    // Then
    expect(screen.getByLabelText('Marginal tax rates')).toHaveAttribute(
      'data-settings',
      'hideSpmFootnote tidyChart currencyAwareText'
    );
  });
});
