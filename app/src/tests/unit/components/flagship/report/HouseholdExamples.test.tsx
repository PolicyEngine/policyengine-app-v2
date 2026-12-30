import { render, screen, userEvent, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import HouseholdExamples, {
  householdBuilderNote,
  netIncomeChangeText,
} from '@/components/flagship/report/household/HouseholdExamples';
import {
  GA_EXAMPLE_YEAR,
  GA_EXAMPLES_FOOTNOTE,
  GA_HOUSEHOLD_EXAMPLES,
  HIGHER_EARNER_EXAMPLE,
  LOSING_EXAMPLE,
  MEDIAN_FAMILY_EXAMPLE,
  SINGLE_PARENT_EXAMPLE,
  TWO_HOUSEHOLD_EXAMPLES,
} from '@/tests/fixtures/components/flagship/report/householdExamplesMocks';

const card = (label: string) => screen.getByRole('article', { name: label });

describe('HouseholdExamples', () => {
  test('given three examples then a card shows each, under a heading that counts them', () => {
    render(<HouseholdExamples examples={GA_HOUSEHOLD_EXAMPLES} countryId="us" />);

    expect(
      screen.getByRole('heading', { name: 'How the bill affects three households' })
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByRole('article')
        .map((article) => within(article).getByRole('heading').textContent)
    ).toEqual([
      SINGLE_PARENT_EXAMPLE.label,
      MEDIAN_FAMILY_EXAMPLE.label,
      HIGHER_EARNER_EXAMPLE.label,
    ]);
  });

  test('given an example then its card says why it was chosen', () => {
    render(<HouseholdExamples examples={GA_HOUSEHOLD_EXAMPLES} countryId="us" />);

    expect(
      within(card(SINGLE_PARENT_EXAMPLE.label)).getByText(SINGLE_PARENT_EXAMPLE.reason!)
    ).toBeInTheDocument();
  });

  test('given a gain and no change then each headline reads for the year', () => {
    render(<HouseholdExamples examples={GA_HOUSEHOLD_EXAMPLES} countryId="us" />);
    const gain = within(card(SINGLE_PARENT_EXAMPLE.label)).getByText(/^\+\$500/);
    const none = within(card(HIGHER_EARNER_EXAMPLE.label)).getByText('No change');

    expect([gain.textContent, none.textContent]).toEqual(['+$500 a year', 'No change']);
  });

  test('given a loss then its headline has a minus sign', () => {
    render(<HouseholdExamples examples={TWO_HOUSEHOLD_EXAMPLES} countryId="us" />);

    expect(within(card(LOSING_EXAMPLE.label)).getByText(/^−\$120/)).toHaveTextContent(
      '−$120 a year'
    );
  });

  test('given two examples then the heading counts two', () => {
    render(<HouseholdExamples examples={TWO_HOUSEHOLD_EXAMPLES} countryId="us" />);

    expect(
      screen.getByRole('heading', { name: 'How the bill affects two households' })
    ).toBeInTheDocument();
  });

  test('given changed amounts then the table lists them, and state income tax, under current law and the bill', () => {
    render(<HouseholdExamples examples={GA_HOUSEHOLD_EXAMPLES} countryId="us" />);

    const rows = within(within(card(SINGLE_PARENT_EXAMPLE.label)).getByRole('table')).getAllByRole(
      'row'
    );
    expect(rows.map((row) => row.textContent)).toEqual([
      'AmountCurrent lawUnder the bill',
      'Georgia child tax credit$500$1,000',
      'State income tax$912$412',
    ]);
  });

  test('given an example the bill leaves unchanged then it says so, with no table', () => {
    render(<HouseholdExamples examples={GA_HOUSEHOLD_EXAMPLES} countryId="us" />);
    const unchanged = card(HIGHER_EARNER_EXAMPLE.label);

    expect(within(unchanged).queryByRole('table')).not.toBeInTheDocument();
    expect(
      within(unchanged).getByText("No change in this household's taxes or benefits.")
    ).toBeInTheDocument();
  });

  test('given the examples then every card names their year and model version', () => {
    render(<HouseholdExamples examples={GA_HOUSEHOLD_EXAMPLES} countryId="us" />);

    expect(screen.getAllByText(GA_EXAMPLES_FOOTNOTE)).toHaveLength(3);
  });

  test('given a bare model version then the footnote names the country model', () => {
    render(
      <HouseholdExamples
        examples={{ ...GA_HOUSEHOLD_EXAMPLES, modelVersion: '2.2.2' }}
        countryId="us"
      />
    );

    expect(screen.getAllByText(GA_EXAMPLES_FOOTNOTE)).toHaveLength(3);
  });

  test('given no examples then the section is hidden', () => {
    const { container } = render(
      <HouseholdExamples examples={{ ...GA_HOUSEHOLD_EXAMPLES, examples: [] }} countryId="us" />
    );

    expect(container).toBeEmptyDOMElement();
  });

  test('given examples the builder can open then only those cards offer it, and a press opens that example', async () => {
    // Given
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(
      <HouseholdExamples
        examples={GA_HOUSEHOLD_EXAMPLES}
        countryId="us"
        openable={new Set([SINGLE_PARENT_EXAMPLE.id, HIGHER_EARNER_EXAMPLE.id])}
        onOpen={onOpen}
      />
    );
    expect(within(card(MEDIAN_FAMILY_EXAMPLE.label)).queryByRole('button')).not.toBeInTheDocument();

    // When
    await user.click(
      within(card(HIGHER_EARNER_EXAMPLE.label)).getByRole('button', {
        name: 'Open in the household builder',
      })
    );

    // Then
    expect(onOpen).toHaveBeenCalledWith(HIGHER_EARNER_EXAMPLE);
  });

  test('given no way to open them then no card offers the builder', () => {
    render(<HouseholdExamples examples={GA_HOUSEHOLD_EXAMPLES} countryId="us" />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('given a card the builder can open then a line says the builder may differ from the cards', () => {
    render(
      <HouseholdExamples
        examples={GA_HOUSEHOLD_EXAMPLES}
        countryId="us"
        openable={new Set([SINGLE_PARENT_EXAMPLE.id])}
        onOpen={vi.fn()}
      />
    );

    expect(
      screen.getByText(
        'The household builder uses the report’s year and national poverty thresholds, so its results may differ from these cards.'
      )
    ).toBeInTheDocument();
  });

  test('given the report in the examples’ year then the builder line names only the poverty thresholds', () => {
    // When
    render(
      <HouseholdExamples
        examples={GA_HOUSEHOLD_EXAMPLES}
        countryId="us"
        year={String(GA_EXAMPLE_YEAR)}
        openable={new Set([SINGLE_PARENT_EXAMPLE.id])}
        onOpen={vi.fn()}
      />
    );

    // Then
    expect(
      screen.getByText(
        'The household builder uses national poverty thresholds, so its results may differ from these cards.'
      )
    ).toBeInTheDocument();
  });

  test('given a non-US report in the examples’ year then no line speaks of the builder', () => {
    // When
    render(
      <HouseholdExamples
        examples={GA_HOUSEHOLD_EXAMPLES}
        countryId="uk"
        year={String(GA_EXAMPLE_YEAR)}
        openable={new Set([SINGLE_PARENT_EXAMPLE.id])}
        onOpen={vi.fn()}
      />
    );

    // Then
    expect(screen.queryByText(/household builder uses/)).not.toBeInTheDocument();
  });

  test('given no card the builder can open then no line speaks of the builder', () => {
    render(
      <HouseholdExamples
        examples={GA_HOUSEHOLD_EXAMPLES}
        countryId="us"
        openable={new Set()}
        onOpen={vi.fn()}
      />
    );

    expect(screen.queryByText(/household builder/)).not.toBeInTheDocument();
  });
});

describe('householdBuilderNote', () => {
  test('given another country then it names only the report year', () => {
    expect(householdBuilderNote('uk')).toBe(
      'The household builder uses the report’s year, so its results may differ from these cards.'
    );
  });

  test('given a US example already in the report’s year then it names only the poverty thresholds', () => {
    expect(householdBuilderNote('us', true)).toBe(
      'The household builder uses national poverty thresholds, so its results may differ from these cards.'
    );
  });

  test('given another country’s example already in the report’s year then there is nothing to say', () => {
    expect(householdBuilderNote('uk', true)).toBeNull();
  });
});

describe('netIncomeChangeText', () => {
  test.each([
    [450, '+$450 a year'],
    [-120, '−$120 a year'],
    [0, 'No change'],
    [0.4, 'No change'],
  ])('given %s then it reads %s', (change, text) => {
    expect(netIncomeChangeText(change, 'us')).toBe(text);
  });
});
