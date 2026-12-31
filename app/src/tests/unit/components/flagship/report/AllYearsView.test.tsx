import { render, screen, userEvent, within } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import AllYearsView from '@/components/flagship/report/AllYearsView';
import {
  expectAppTable,
  expectPostTable,
  InArticle,
} from '@/tests/fixtures/contexts/reportLookMocks';

const budgetWindow = vi.hoisted(() => ({
  perYear: -600e6,
  /** The query's state in place of a finished window, when a test sets one. */
  queryState: null as Record<string, unknown> | null,
}));

vi.mock('@/hooks/useBudgetWindow', () => ({
  useBudgetWindow: () =>
    budgetWindow.queryState ?? {
      data: {
        status: 'ok',
        result: {
          annualImpacts: [
            { year: 2026, budgetaryImpact: budgetWindow.perYear },
            { year: 2027, budgetaryImpact: budgetWindow.perYear },
            { year: 2028, budgetaryImpact: budgetWindow.perYear },
          ],
          totals: { year: 'Total', budgetaryImpact: budgetWindow.perYear * 3 },
        },
      },
    },
}));

const OUTPUT_2026 = {
  intra_decile: {
    all: {
      'Gain more than 5%': 0.1,
      'Gain less than 5%': 0.041,
      'Lose more than 5%': 0,
      'Lose less than 5%': 0,
    },
  },
  poverty: {
    poverty: { all: { baseline: 0.1, reform: 0.099 }, child: { baseline: 0.12, reform: 0.105 } },
  },
  inequality: { gini: { baseline: 0.4, reform: 0.399 } },
} as unknown as SocietyWideReportOutput;

describe('AllYearsView', () => {
  test('given a window then the budget totals, and each year shows its own rates', async () => {
    const user = userEvent.setup();
    const onCalculateAll = vi.fn();
    render(
      <AllYearsView
        countryId="us"
        reformPolicyId="1"
        baselinePolicyId="2"
        years={['2026', '2027', '2028']}
        outputs={{ '2026': OUTPUT_2026, '2027': null, '2028': null }}
        statusByYear={{ '2026': 'done', '2027': 'computing', '2028': 'not-run' }}
        onCalculateAll={onCalculateAll}
      />
    );

    const table = screen.getByRole('table');
    const budget = within(table).getByRole('row', { name: /budgetary impact/i });
    expect(budget).toHaveTextContent('−$600.0m');
    expect(budget).toHaveTextContent('−$1.8bn');
    const gaining = within(table).getByRole('row', { name: /people gaining income/i });
    expect(gaining).toHaveTextContent('14.1%');
    expect(gaining).toHaveTextContent('Calculating…');

    await user.click(screen.getByRole('button', { name: 'Calculate 2028' }));
    expect(onCalculateAll).toHaveBeenCalled();
  });

  test.each([
    [
      'us',
      'Poverty relative change',
      'Child poverty relative change',
      'Inequality (Gini) relative change',
    ],
    [
      'uk',
      'Relative poverty before housing costs · percentage change',
      'Relative child poverty before housing costs · percentage change',
      'Inequality (Gini) percentage change',
    ],
  ])('given a %s window then its rows name the measure and the change', (countryId, ...names) => {
    render(
      <AllYearsView
        countryId={countryId}
        years={['2026']}
        outputs={{ '2026': OUTPUT_2026 }}
        statusByYear={{ '2026': 'done' }}
      />
    );

    const rowNames = screen
      .getAllByRole('rowheader')
      .map((row) => Array.from(row.childNodes, (part) => part.textContent).join(' '));
    expect(rowNames).toEqual(expect.arrayContaining(names));
  });

  test('given a UK window with one year left then the button names its fiscal year', () => {
    render(
      <AllYearsView
        countryId="uk"
        reformPolicyId="1"
        baselinePolicyId="2"
        years={['2026', '2027']}
        outputs={{ '2026': OUTPUT_2026, '2027': null }}
        statusByYear={{ '2026': 'done', '2027': 'not-run' }}
        onCalculateAll={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: 'Calculate 2027-28' })).toBeInTheDocument();
  });

  test('given a UK window with no budget change then it reads £0', () => {
    budgetWindow.perYear = 0;
    render(
      <AllYearsView
        countryId="uk"
        reformPolicyId="1"
        baselinePolicyId="2"
        years={['2026', '2027', '2028']}
        outputs={{ '2026': OUTPUT_2026, '2027': null, '2028': null }}
        statusByYear={{ '2026': 'done', '2027': 'computing', '2028': 'not-run' }}
        onCalculateAll={vi.fn()}
      />
    );

    const budget = within(screen.getByRole('table')).getByRole('row', {
      name: /budgetary impact/i,
    });
    expect(budget).toHaveTextContent('£0');
    expect(budget).not.toHaveTextContent('$');
    budgetWindow.perYear = -600e6;
  });

  describe('when the budget window failed', () => {
    afterEach(() => {
      budgetWindow.queryState = null;
    });

    test('given the window failed then the error shows with a retry, as on a single year', async () => {
      // Given
      const user = userEvent.setup();
      const refetch = vi.fn();
      budgetWindow.queryState = {
        data: { status: 'error', result: null, error: 'Budget window request failed (502)' },
        isError: false,
        isFetching: false,
        refetch,
      };
      render(
        <AllYearsView
          countryId="us"
          reformPolicyId="1"
          baselinePolicyId="2"
          years={['2026', '2027']}
          outputs={{ '2026': OUTPUT_2026, '2027': null }}
          statusByYear={{ '2026': 'done', '2027': 'computing' }}
          onCalculateAll={vi.fn()}
        />
      );

      // When
      await user.click(screen.getByRole('button', { name: 'Try again' }));

      // Then
      expect(screen.getByText('The budget window could not be calculated')).toBeInTheDocument();
      expect(screen.getByText('Budget window request failed (502)')).toBeInTheDocument();
      expect(refetch).toHaveBeenCalledTimes(1);
    });

    test('given the window is requested again then its figures read as calculating', () => {
      // Given
      budgetWindow.queryState = {
        data: { status: 'error', result: null, error: 'Budget window request failed (502)' },
        isError: false,
        isFetching: true,
        refetch: vi.fn(),
      };

      // When
      render(
        <AllYearsView
          countryId="us"
          reformPolicyId="1"
          baselinePolicyId="2"
          years={['2026', '2027']}
          outputs={{ '2026': OUTPUT_2026, '2027': null }}
          statusByYear={{ '2026': 'done', '2027': 'computing' }}
          onCalculateAll={vi.fn()}
        />
      );

      // Then
      const budget = within(screen.getByRole('table')).getByRole('row', {
        name: /budgetary impact/i,
      });
      expect(budget).toHaveTextContent('Calculating…');
      expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    });

    test('given a retry of the failed window fails then the latest failure shows', () => {
      // Given: the window's answer is the first failure; the retry's request failed after it.
      budgetWindow.queryState = {
        data: { status: 'error', result: null, error: 'Budget window request failed (502)' },
        isError: true,
        error: new Error('Failed to fetch'),
        isFetching: false,
        refetch: vi.fn(),
      };

      // When
      render(
        <AllYearsView
          countryId="us"
          reformPolicyId="1"
          baselinePolicyId="2"
          years={['2026', '2027']}
          outputs={{ '2026': OUTPUT_2026, '2027': null }}
          statusByYear={{ '2026': 'done', '2027': 'computing' }}
          onCalculateAll={vi.fn()}
        />
      );

      // Then
      expect(screen.getByText('Failed to fetch')).toBeInTheDocument();
      expect(screen.queryByText('Budget window request failed (502)')).not.toBeInTheDocument();
    });
  });

  describe('on a published report', () => {
    const table = (
      <AllYearsView
        countryId="us"
        years={['2026', '2027']}
        outputs={{ '2026': OUTPUT_2026, '2027': null }}
        statusByYear={{ '2026': 'done', '2027': 'computing' }}
      />
    );

    test('given the years then the table is that of a research post', () => {
      render(<InArticle>{table}</InArticle>);

      expectPostTable(screen.getByRole('table'));
    });

    test('given the years then each amount stays on one line, sign and all', () => {
      render(<InArticle>{table}</InArticle>);

      const budget = screen.getByRole('row', { name: /budgetary impact/i });
      within(budget)
        .getAllByRole('cell')
        .forEach((cell) => expect(cell).toHaveStyle({ whiteSpace: 'nowrap' }));
    });

    test('given 10 years then its type is smaller than that of a table of two', () => {
      const tenYears = Array.from({ length: 10 }, (_, index) => String(2026 + index));
      const { unmount } = render(<InArticle>{table}</InArticle>);
      const ordinarySize = screen.getByRole('columnheader', { name: 'Total' }).style.fontSize;
      unmount();

      render(
        <InArticle>
          <AllYearsView countryId="us" years={tenYears} outputs={{}} statusByYear={{}} />
        </InArticle>
      );

      const smallSize = screen.getByRole('columnheader', { name: 'Total' }).style.fontSize;
      expect(parseFloat(smallSize)).toBeLessThan(parseFloat(ordinarySize));
    });

    test("given the app's own page then the table keeps its look", () => {
      render(table);

      expectAppTable(screen.getByRole('table'));
    });
  });
});
