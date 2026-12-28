import { cloneElement, type ReactElement } from 'react';
import { render, screen } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import DeepPovertyImpactByAgeSubPage from '@/components/flagship/report/charts/DeepPovertyImpactByAgeSubPage';
import DeepPovertyImpactByGenderSubPage from '@/components/flagship/report/charts/DeepPovertyImpactByGenderSubPage';
import InequalityImpactSubPage from '@/components/flagship/report/charts/InequalityImpactSubPage';
import PovertyImpactByAgeSubPage from '@/components/flagship/report/charts/PovertyImpactByAgeSubPage';
import PovertyImpactByGenderSubPage from '@/components/flagship/report/charts/PovertyImpactByGenderSubPage';
import PovertyImpactByRaceSubPage from '@/components/flagship/report/charts/PovertyImpactByRaceSubPage';
import {
  REPORT_4332_OUTPUT,
  withRacePoverty,
} from '@/tests/fixtures/components/flagship/report/charts/reportChartMocks';
import { InPicture } from '@/tests/fixtures/contexts/sharedChartMocks';

vi.mock('@/hooks/useCurrentCountry', () => ({ useCurrentCountry: () => 'us' }));

// jsdom has no layout, so the container hands the chart a fixed size.
vi.mock('recharts', async () => ({
  ...(await vi.importActual<typeof import('recharts')>('recharts')),
  ResponsiveContainer: ({ children }: { children: ReactElement<object> }) =>
    cloneElement(children, { width: 740, height: 310 } as object),
}));

const OUTPUT = withRacePoverty(REPORT_4332_OUTPUT, 'white', { baseline: 0.1, reform: 0.1 });

describe("a chart in a link's picture", () => {
  test.each([
    ['poverty by age', PovertyImpactByAgeSubPage],
    ['poverty by gender', PovertyImpactByGenderSubPage],
    ['poverty by race', PovertyImpactByRaceSubPage],
    ['deep poverty by age', DeepPovertyImpactByAgeSubPage],
    ['deep poverty by gender', DeepPovertyImpactByGenderSubPage],
    ['inequality', InequalityImpactSubPage],
  ])(
    'given %s then its bars have their values at once, so the picture is never taken without them',
    (_name, Chart) => {
      const { container } = render(
        <InPicture>
          <Chart output={OUTPUT} compact fillHeight />
        </InPicture>
      );

      const bars = container.querySelectorAll('.recharts-bar-rectangle');
      expect(bars.length).toBeGreaterThan(0);
      expect(container.querySelectorAll('.recharts-label-list text')).toHaveLength(bars.length);
      expect(screen.queryByText('About this chart')).not.toBeInTheDocument();
    }
  );
});
