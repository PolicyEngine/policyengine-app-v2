import { render, screen } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  HistoricalTooltip,
  historicalValueTickLabel,
  historicalYearLabel,
} from '@/components/flagship/reform/HistoricalValues';

/** 6 April 2021, the UK tax year's first day, at midnight UTC: how the chart stores a value's start. */
const TAX_YEAR_START = Date.UTC(2021, 3, 6);

/** The first moment of 2015 in UTC: where the chart puts its 2015 tick. */
const START_OF_2015 = Date.UTC(2015, 0, 1);

describe('The historic values chart', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test.each([
    ['us', 'Apr 6, 2021'],
    ['uk', '6 Apr 2021'],
  ])(
    'given a %s page then the hovered point reads its day as the country writes dates',
    (countryId, expected) => {
      // When
      render(
        <HistoricalTooltip
          active
          label={TAX_YEAR_START}
          payload={[{ name: 'Current law', value: 12570, stroke: '#000000' }]}
          param={{ unit: 'currency-GBP' }}
        />,
        countryId
      );

      // Then
      expect(screen.getByText(expected)).toBeInTheDocument();
    }
  );

  test('given a parameter whose values are dates then the hovered value reads as a UK date', () => {
    // When
    render(
      <HistoricalTooltip
        active
        label={TAX_YEAR_START}
        payload={[{ name: 'Current law', value: 20210401, stroke: '#000000' }]}
        param={{ unit: 'date' }}
      />,
      'uk'
    );

    // Then
    expect(screen.getByText('Current law: 1 April 2021')).toBeInTheDocument();
  });

  test('given a parameter whose values are dates then the value axis reads years, not amounts', () => {
    // Then: dates stored as 20200000 and 20250000 mark the years 2020 and 2025.
    expect(historicalValueTickLabel('date')(20200000)).toBe('2020');
    expect(historicalValueTickLabel('date')(20250000)).toBe('2025');
  });

  test('given whole amounts then the value axis leaves out the empty decimal, and keeps one that says something', () => {
    expect(historicalValueTickLabel('currency-USD', [0, 50000, 100000])(100000)).toBe('$100,000');
    expect(historicalValueTickLabel('currency-USD', [0, 0.5, 1])(0.5)).toBe('$0.5');
  });

  test('given a reader west of UTC then each year tick reads its own year', () => {
    // Given
    vi.stubEnv('TZ', 'America/Los_Angeles');

    // Then
    expect(historicalYearLabel(START_OF_2015, 'us')).toBe('2015');
  });
});
