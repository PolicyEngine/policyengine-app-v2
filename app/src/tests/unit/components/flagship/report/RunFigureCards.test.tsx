import { IconSum } from '@tabler/icons-react';
import { render, screen, within } from '@test-utils';
import { describe, expect, test } from 'vitest';
import RunFigureCards from '@/components/flagship/report/RunFigureCards';
import {
  budgetAmount,
  NEWEST_RUN_KEY,
  OLDEST_RUN_KEY,
  signedWholeDollars,
  wholeDollars,
} from '@/tests/fixtures/components/flagship/report/runFigureCardsMocks';

/** The text of the Difference cell of the card's one row. */
function differenceOf(title: string) {
  const table = within(screen.getByRole('region', { name: title })).getByRole('table');
  const row = within(table).getAllByRole('row')[1];
  return Array.from(row.querySelectorAll('th, td')).at(-1)?.textContent;
}

describe('RunFigureCards', () => {
  test('given two values that differ but are written alike then the difference gives the amount', () => {
    // Given: −$1.04bn and −$1.00bn, each written to a tenth of a billion

    // When
    render(
      <RunFigureCards
        oldestKey={OLDEST_RUN_KEY}
        newestKey={NEWEST_RUN_KEY}
        sections={[
          {
            title: 'Total',
            icon: IconSum,
            format: budgetAmount,
            rows: [{ name: 'Budgetary impact', oldest: -1.04e9, newest: -1.0e9 }],
          },
        ]}
      />
    );

    // Then
    expect(differenceOf('Total')).toBe('+$40.0m');
  });

  test('given two values whose difference is written as zero then the difference says No change', () => {
    // Given: net incomes 20 cents apart, in whole dollars

    // When
    render(
      <RunFigureCards
        oldestKey={OLDEST_RUN_KEY}
        newestKey={NEWEST_RUN_KEY}
        sections={[
          {
            title: 'Net income',
            icon: IconSum,
            format: wholeDollars,
            formatDifference: signedWholeDollars,
            rows: [{ name: 'Reform', oldest: 13500.4, newest: 13500.6 }],
          },
        ]}
      />
    );

    // Then
    expect(differenceOf('Net income')).toBe('No change');
  });
});
