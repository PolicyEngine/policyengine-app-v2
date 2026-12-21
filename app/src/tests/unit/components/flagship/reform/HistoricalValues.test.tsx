import { render, screen } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  HistoricalTooltip,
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

  test('given a reader west of UTC then each year tick reads its own year', () => {
    // Given
    vi.stubEnv('TZ', 'America/Los_Angeles');

    // Then
    expect(historicalYearLabel(START_OF_2015, 'us')).toBe('2015');
  });
});
