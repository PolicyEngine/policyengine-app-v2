import type { ComponentProps } from 'react';
import { render, screen, within } from '@test-utils';
import { describe, expect, test } from 'vitest';
import HouseholdImpactResult from '@/components/flagship/report/household/HouseholdImpactResult';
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

const UK_IMPACT = compareHouseholds(UK_BASELINE_RESULT, UK_REFORM_RESULT, HOUSEHOLD_YEAR, 'uk');
const UK_SUMMARY = 'Single · no children · £30,000 earnings · 2026';

describe('HouseholdImpactResult', () => {
  test('given no country then the props do not type-check, so no result reads as the US', () => {
    // @ts-expect-error The household's country is required: it sets the currency.
    const propsWithoutCountry: ComponentProps<typeof HouseholdImpactResult> = {
      impact: UK_IMPACT,
      summary: UK_SUMMARY,
    };

    expect(propsWithoutCountry).not.toHaveProperty('countryId');
  });

  test('given a UK household then its change in net income reads in pounds', () => {
    render(<HouseholdImpactResult impact={UK_IMPACT} summary={UK_SUMMARY} countryId="uk" />);

    expect(screen.getByRole('group', { name: 'Change in annual net income' })).toHaveTextContent(
      '£'
    );
  });

  test('given a published report then its tables are those of a research post', () => {
    render(
      <InArticle>
        <HouseholdImpactResult impact={UK_IMPACT} summary={UK_SUMMARY} countryId="uk" />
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

    expect(screen.getByRole('group', { name: 'Change in annual net income' })).toHaveTextContent(
      '£'
    );
    expect(screen.getByText('What changes')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  /** The amounts in the box "What changes". */
  function changedAmounts() {
    const box = screen.getByText('What changes').parentElement!;
    return within(box).getAllByText(/£/);
  }

  test('given a published report then each amount of what changes stays on one line', () => {
    render(
      <InArticle>
        <HouseholdImpactResult impact={UK_IMPACT} summary={UK_SUMMARY} countryId="uk" />
      </InArticle>
    );

    changedAmounts().forEach((amount) => expect(amount).toHaveStyle({ whiteSpace: 'nowrap' }));
  });

  test("given the publish page's preview, a column narrower than the window, then the result and what drives it stack by the column's width", () => {
    const { container } = render(
      <InArticle>
        <HouseholdImpactResult impact={UK_IMPACT} summary={UK_SUMMARY} countryId="uk" />
      </InArticle>
    );

    const sideBySide = container.querySelector(
      '[class~="tw:md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"]'
    );
    expect(sideBySide).toHaveClass('tw:@max-[62rem]/article:grid-cols-none');
  });

  test("given the app's own page then the amounts of what changes wrap as before", () => {
    render(<HouseholdImpactResult impact={UK_IMPACT} summary={UK_SUMMARY} countryId="uk" />);

    changedAmounts().forEach((amount) => expect(amount.style.whiteSpace).toBe(''));
  });

  test("given the app's own page then its tables keep their look", () => {
    render(<HouseholdImpactResult impact={UK_IMPACT} summary={UK_SUMMARY} countryId="uk" />);

    screen.getAllByRole('table').forEach(expectAppTable);
  });
});
