import { render, screen } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import EarningsVariationSubPage from '@/components/flagship/report/household/EarningsVariationSubPage';
import MarginalTaxRatesSubPage from '@/components/flagship/report/household/MarginalTaxRatesSubPage';
import { v3Wrapper } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  REPORT_YEAR,
  TIPS_POINT_OUTPUT,
  TIPS_VARIATION,
} from '@/tests/fixtures/libs/flagship/householdReportMocks';

const reportYear = vi.hoisted(() => ({ current: null as string | null }));

vi.mock('@/hooks/useReportYear', () => ({ useReportYear: () => reportYear.current }));

const EMPTY_VARIATION = {} as typeof TIPS_VARIATION;

describe('a chart across earnings that has nothing to draw', () => {
  beforeEach(() => {
    reportYear.current = REPORT_YEAR;
  });

  test.each([
    ['Varying earnings', EarningsVariationSubPage],
    ['Marginal tax rates', MarginalTaxRatesSubPage],
  ])('given %s then its message is an alert, so no picture is taken of it', (_name, Page) => {
    const Wrapper = v3Wrapper();
    const shown = (baseline: typeof TIPS_VARIATION, reform: typeof TIPS_VARIATION) => {
      const { unmount } = render(
        <Wrapper>
          <Page
            baseline={TIPS_POINT_OUTPUT}
            reform={TIPS_POINT_OUTPUT}
            simulations={[]}
            baselineVariation={baseline}
            reformVariation={reform}
          />
        </Wrapper>
      );
      const message = screen.getByRole('alert').textContent;
      unmount();
      return message;
    };

    expect(shown(EMPTY_VARIATION, TIPS_VARIATION)).toBe('No baseline variation data available');
    expect(shown(TIPS_VARIATION, EMPTY_VARIATION)).toBe('Invalid reform variation data');
    reportYear.current = null;
    expect(shown(TIPS_VARIATION, TIPS_VARIATION)).toBe('Error: Report year not available');
  });
});
