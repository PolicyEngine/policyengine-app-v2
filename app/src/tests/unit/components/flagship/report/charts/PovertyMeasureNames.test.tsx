import React from 'react';
import { render, screen, userEvent } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import DeepPovertyImpactByAgeSubPage from '@/components/flagship/report/charts/DeepPovertyImpactByAgeSubPage';
import DeepPovertyImpactByGenderSubPage from '@/components/flagship/report/charts/DeepPovertyImpactByGenderSubPage';
import PovertyImpactByAgeSubPage from '@/components/flagship/report/charts/PovertyImpactByAgeSubPage';
import PovertyImpactByGenderSubPage from '@/components/flagship/report/charts/PovertyImpactByGenderSubPage';
import CurrentLawOverview from '@/components/flagship/report/CurrentLawOverview';
import { PovertyImpactChart } from '@/components/flagship/report/economyOutputCards';
import { REPORT_4332_OUTPUT } from '@/tests/fixtures/components/flagship/report/charts/reportChartMocks';

const country = vi.hoisted(() => ({ id: 'uk' }));

vi.mock('@/hooks/useCurrentCountry', () => ({ useCurrentCountry: vi.fn(() => country.id) }));

// jsdom has no layout, so the container hands the chart a fixed size.
vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  const size = { width: 700, height: 400 };
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactElement }) => (
      <div style={size}>{React.cloneElement(children, size as any)}</div>
    ),
  };
});

const RELATIVE_CHARTS = [
  ['by age', PovertyImpactByAgeSubPage],
  ['by gender', PovertyImpactByGenderSubPage],
] as const;
const ABSOLUTE_CHARTS = [
  ['by age', DeepPovertyImpactByAgeSubPage],
  ['by gender', DeepPovertyImpactByGenderSubPage],
] as const;

describe('names of the poverty measures', () => {
  beforeEach(() => {
    country.id = 'uk';
  });

  test.each(RELATIVE_CHARTS)(
    'given a UK report then its first poverty chart %s says relative poverty',
    (_breakdown, Chart) => {
      // When
      const { container } = render(<Chart output={REPORT_4332_OUTPUT} chartHeight={400} />);

      // Then
      expect(screen.getByText(/^This reform would .* the relative poverty rate/)).toBeVisible();
      expect(
        screen.getByText(/relative poverty before housing costs.*below 60% of the median/)
      ).toBeVisible();
      expect(screen.getByText('Change in relative poverty rate (%)')).toBeInTheDocument();
      expect(container).not.toHaveTextContent(/absolute poverty|resource units/);
    }
  );

  test.each(ABSOLUTE_CHARTS)(
    'given a UK report then its second poverty chart %s says absolute poverty and halves nothing',
    (_breakdown, Chart) => {
      // When
      const { container } = render(<Chart output={REPORT_4332_OUTPUT} chartHeight={400} />);

      // Then
      expect(screen.getByText(/^This reform would .* the absolute poverty rate/)).toBeVisible();
      expect(
        screen.getByText(/absolute poverty before housing costs.*in a fixed reference year/)
      ).toBeVisible();
      expect(screen.getByText('Change in absolute poverty rate (%)')).toBeInTheDocument();
      expect(container).not.toHaveTextContent(/deep poverty|half|resource units/i);
    }
  );

  test.each([
    ['poverty', PovertyImpactByAgeSubPage, /the poverty rate/, /below their poverty threshold/],
    [
      'deep poverty',
      DeepPovertyImpactByAgeSubPage,
      /the deep poverty rate/,
      /below half their poverty threshold/,
    ],
  ] as const)(
    'given a US report then its %s chart keeps its names and counts resource units',
    (_measure, Chart, title, threshold) => {
      // Given
      country.id = 'us';

      // When
      const { container } = render(<Chart output={REPORT_4332_OUTPUT} chartHeight={400} />);

      // Then
      expect(screen.getByText(/^This reform would/)).toHaveTextContent(title);
      expect(screen.getByText(threshold)).toHaveTextContent(
        /Supplemental Poverty Measure.*in resource units with/
      );
      expect(container).not.toHaveTextContent(/relative poverty|absolute poverty|households/);
    }
  );

  test('given a UK report then the switch opens absolute poverty from relative poverty', async () => {
    // Given
    const user = userEvent.setup();
    render(<PovertyImpactChart output={REPORT_4332_OUTPUT} />);
    expect(screen.getByRole('tab', { name: 'Relative poverty' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.queryByRole('tab', { name: /deep|regular/i })).not.toBeInTheDocument();

    // When
    await user.click(screen.getByRole('tab', { name: 'Absolute poverty' }));

    // Then
    expect(screen.getByRole('tab', { name: 'Absolute poverty' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });

  test.each([
    ['uk', 'Relative poverty rate · child', 'Absolute poverty rate · child'],
    ['us', 'Poverty rate · child', 'Deep poverty rate · child'],
  ])(
    'given current law in %s then its table names both rates',
    (countryId, firstRate, secondRate) => {
      // When
      render(<CurrentLawOverview output={REPORT_4332_OUTPUT} countryId={countryId} />);

      // Then: each rate beside its own figure.
      expect(screen.getByRole('row', { name: `${firstRate} 18.02%` })).toBeVisible();
      expect(screen.getByRole('row', { name: `${secondRate} 2.36%` })).toBeVisible();
    }
  );
});
