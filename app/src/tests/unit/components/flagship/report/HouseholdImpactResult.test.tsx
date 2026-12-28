import type { ComponentProps } from 'react';
import { render, screen } from '@test-utils';
import { describe, expect, test } from 'vitest';
import HouseholdImpactResult from '@/components/flagship/report/household/HouseholdImpactResult';
import HouseholdReportResult from '@/components/flagship/report/household/HouseholdReportResult';
import { compareHouseholds } from '@/libs/flagship/householdRun';
import {
  expectAppTable,
  expectPostTable,
  InArticle,
} from '@/tests/fixtures/contexts/reportLookMocks';
import { InPicture } from '@/tests/fixtures/contexts/sharedChartMocks';
import {
  HOUSEHOLD_YEAR,
  UK_BASELINE_RESULT,
  UK_REFORM_RESULT,
} from '@/tests/fixtures/libs/flagship/householdRunMocks';
import { V2_RUN } from '@/tests/fixtures/pages/flagship/householdReportPagePoliciesV2Mocks';

const UK_IMPACT = compareHouseholds(UK_BASELINE_RESULT, UK_REFORM_RESULT, HOUSEHOLD_YEAR, 'uk');
const UK_SUMMARY = 'Single · no children · £30,000 earnings · 2026';

/** The headline number over a label. */
const headlineNumber = (label: string) =>
  screen.getByText(label).previousElementSibling?.textContent;

describe('HouseholdImpactResult', () => {
  test('given no country then the props do not type-check, so no result reads as the US', () => {
    // @ts-expect-error The household's country is required: it sets the currency.
    const propsWithoutCountry: ComponentProps<typeof HouseholdImpactResult> = {
      impact: UK_IMPACT,
      summary: UK_SUMMARY,
    };

    expect(propsWithoutCountry).not.toHaveProperty('countryId');
  });

  test("given a UK household then the report's three headline numbers lead, in pounds", () => {
    render(<HouseholdImpactResult impact={UK_IMPACT} summary={UK_SUMMARY} countryId="uk" />);

    expect(headlineNumber('Annual net income gain')).toBe('£500');
    expect(headlineNumber('Annual net income after the reform')).toBe('£25,440');
    expect(headlineNumber('Net income · relative change')).toBe('2.0% increase');
  });

  test('given a result then every amount it lists is in one table', () => {
    render(<HouseholdImpactResult impact={UK_IMPACT} summary={UK_SUMMARY} countryId="uk" />);

    expect(screen.getAllByRole('table')).toEqual([
      screen.getByRole('table', { name: 'What changes' }),
    ]);
  });

  test('given a published report then its tables are those of a research post', () => {
    render(
      <InArticle>
        <HouseholdReportResult
          run={{ ...V2_RUN, ...UK_IMPACT }}
          summary={UK_SUMMARY}
          countryId="uk"
          runsReform
        />
      </InArticle>
    );

    const tables = screen.getAllByRole('table');
    expect(tables.length).toBeGreaterThan(0);
    tables.forEach(expectPostTable);
  });

  test("given a link's picture then it is the change in net income and what changes, without the tables or the switch of views", () => {
    render(
      <InPicture>
        <HouseholdImpactResult
          impact={UK_IMPACT}
          summary={UK_SUMMARY}
          countryId="uk"
          breakdowns={{} as never}
        />
      </InPicture>
    );

    expect(headlineNumber('Annual net income gain')).toBe('£500');
    expect(screen.getByText('What changes')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test("given the app's own page then its tables keep their look", () => {
    render(<HouseholdImpactResult impact={UK_IMPACT} summary={UK_SUMMARY} countryId="uk" />);

    screen.getAllByRole('table').forEach(expectAppTable);
  });
});
