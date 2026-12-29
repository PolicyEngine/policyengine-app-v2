import { render, screen } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  HistoricalTooltip,
  historicalValueTickLabel,
  historicalYearLabel,
  lineStretches,
  ParameterOverTimeChart,
} from '@/components/flagship/reform/HistoricalValues';
import { FOREVER } from '@/constants';
import type { ParameterMetadata } from '@/types/metadata/parameterMetadata';
import { ValueIntervalCollection } from '@/types/subIngredients/valueInterval';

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

  describe('the points of a line', () => {
    const stretchesOf = (values: Record<string, unknown>) =>
      lineStretches(new ValueIntervalCollection(values as never)).stretches;

    test('given values with no gap then it is one stretch, which goes on past the chart', () => {
      expect(stretchesOf({ '2025-01-01': 15000, '2026-01-01': 16100 })).toEqual([
        [
          { date: '2025-01-01', value: 15000 },
          { date: '2026-01-01', value: 16100 },
          { date: '2099-12-31', value: 16100 },
        ],
      ]);
    });

    test('given years a formula sets then the line stops before them, and does not fall to zero', () => {
      expect(stretchesOf({ '2025-01-01': 15000, '2026-01-01': null, '2028-01-01': 17000 })).toEqual(
        [
          [
            { date: '2025-01-01', value: 15000 },
            { date: '2025-12-31', value: 15000 },
          ],
          [
            { date: '2028-01-01', value: 17000 },
            { date: '2099-12-31', value: 17000 },
          ],
        ]
      );
    });

    test('given values that end then the line ends with them', () => {
      const ended = new ValueIntervalCollection([
        { startDate: '2026-01-01', endDate: '2027-12-31', value: 18000 },
      ]);

      expect(lineStretches(ended).stretches).toEqual([
        [
          { date: '2026-01-01', value: 18000 },
          { date: '2027-12-31', value: 18000 },
        ],
      ]);
    });

    test('given a value starts after the chart would otherwise stop then the line ends at it', () => {
      const late = new ValueIntervalCollection([
        { startDate: '2100-01-01', endDate: FOREVER, value: 90000 },
      ]);

      expect(lineStretches(late).stretches).toEqual([[{ date: '2100-01-01', value: 90000 }]]);
    });
  });

  test.each([
    ['one value', { '2013-01-01': 'Infinity', '2018-01-01': 10000 }],
    ['two values', { '2013-01-01': 'Infinity', '2015-01-01': 1, '2018-01-01': '-Infinity' }],
  ])('given %s with no limit then a note says the chart leaves them out', (_count, values) => {
    // When
    render(
      <ParameterOverTimeChart
        param={{ parameter: 'gov.cap', unit: 'currency-USD' } as ParameterMetadata}
        baseValuesCollection={new ValueIntervalCollection(values as never)}
      />
    );

    // Then
    expect(screen.getByText(/do not currently display parameters with values of/)).toBeVisible();
  });

  test('given current law with no limit then the reform still has its line', () => {
    // When
    render(
      <ParameterOverTimeChart
        param={{ parameter: 'gov.cap', unit: 'currency-USD' } as ParameterMetadata}
        baseValuesCollection={new ValueIntervalCollection({ '2018-01-01': 'Infinity' } as never)}
        reformValuesCollection={new ValueIntervalCollection({ '2026-01-01': 18000 })}
      />
    );

    // Then
    expect(screen.queryByText('No data available to display')).not.toBeInTheDocument();
    expect(screen.getByText(/do not currently display parameters with values of/)).toBeVisible();
  });

  test('given values that all ended before the chart starts then it says there is nothing to display', () => {
    // When
    render(
      <ParameterOverTimeChart
        param={{ parameter: 'gov.cap', unit: 'currency-USD' } as ParameterMetadata}
        baseValuesCollection={
          new ValueIntervalCollection([
            { startDate: '2001-01-01', endDate: '2009-12-31', value: 500 },
          ])
        }
      />
    );

    // Then
    expect(screen.getByText('No data available to display')).toBeInTheDocument();
  });

  test('given a reader west of UTC then each year tick reads its own year', () => {
    // Given
    vi.stubEnv('TZ', 'America/Los_Angeles');

    // Then
    expect(historicalYearLabel(START_OF_2015, 'us')).toBe('2015');
  });
});
