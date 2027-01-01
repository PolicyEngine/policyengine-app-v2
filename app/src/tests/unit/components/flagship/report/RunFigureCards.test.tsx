import { IconSum } from '@tabler/icons-react';
import { render, screen, within } from '@test-utils';
import { describe, expect, test } from 'vitest';
import RunFigureCards from '@/components/flagship/report/RunFigureCards';

const OLDEST_KEY = 'December 16, 2026 · policyengine.py v. 6.25.2';
const NEWEST_KEY = 'December 28, 2026 · policyengine.py v. 6.25.3';

/** The text of the Difference cell of the card's one row. */
function differenceOf(title: string) {
  const table = within(screen.getByRole('region', { name: title })).getByRole('table');
  const row = within(table).getAllByRole('row')[1];
  return Array.from(row.querySelectorAll('th, td')).at(-1)?.textContent;
}

describe('RunFigureCards', () => {
  test('given two values that differ but are written alike then the difference gives the amount', () => {
    // Given: −$1.04bn and −$1.00bn, each written to a tenth of a billion
    const billions = (value: number) =>
      `${value < 0 ? '−' : ''}$${(Math.abs(value) / 1e9).toFixed(1)}bn`;
    const amount = (value: number) =>
      Math.abs(value) >= 1e9 ? billions(value) : `+$${(value / 1e6).toFixed(1)}m`;

    // When
    render(
      <RunFigureCards
        oldestKey={OLDEST_KEY}
        newestKey={NEWEST_KEY}
        sections={[
          {
            title: 'Total',
            icon: IconSum,
            format: amount,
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
    const dollars = (value: number) => `$${Math.round(value).toLocaleString('en-US')}`;
    const signedDollars = (value: number) =>
      `${Math.round(value) > 0 ? '+' : Math.round(value) < 0 ? '−' : ''}${dollars(Math.abs(value))}`;

    // When
    render(
      <RunFigureCards
        oldestKey={OLDEST_KEY}
        newestKey={NEWEST_KEY}
        sections={[
          {
            title: 'Net income',
            icon: IconSum,
            format: dollars,
            formatDifference: signedDollars,
            rows: [{ name: 'Reform', oldest: 13500.4, newest: 13500.6 }],
          },
        ]}
      />
    );

    // Then
    expect(differenceOf('Net income')).toBe('No change');
  });
});
