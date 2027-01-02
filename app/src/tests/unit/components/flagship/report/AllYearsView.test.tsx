import { render, screen, userEvent, within } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import AllYearsView from '@/components/flagship/report/AllYearsView';
import { reportMetrics } from '@/components/flagship/ReportContents';
import {
  AS_MANY_LOSE_AS_GAIN,
  LOSERS_ONLY,
  mockYearWithShares,
  mockYearWithUnreadableShare,
  MORE_GAIN,
  MORE_LOSE,
  NO_ONE_AFFECTED,
  SHARES_NOT_NUMBERS,
  WINNERS_ONLY,
  type PeopleShares,
} from '@/tests/fixtures/components/flagship/report/allYearsViewMocks';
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

  describe('the shares of people gaining and losing income', () => {
    const YEARS = ['2026', '2027', '2028'];

    /** The table of these years' results; a year without results is still calculating. */
    function renderYears(results: Array<SocietyWideReportOutput | null>) {
      const byYear = results.map((output, index) => [YEARS[index], output] as const);
      return render(
        <AllYearsView
          countryId="us"
          years={byYear.map(([year]) => year)}
          outputs={Object.fromEntries(byYear)}
          statusByYear={Object.fromEntries(
            byYear.map(([year, output]) => [year, output ? 'done' : 'computing'])
          )}
        />
      );
    }

    /** The table of these years' shares; a year without shares is still calculating. */
    function renderShares(sharesByYear: Array<PeopleShares | null>) {
      return renderYears(sharesByYear.map((shares) => shares && mockYearWithShares(shares)));
    }

    /** Each row about people gaining or losing income: its name, then its figure in each year. */
    function peopleRows(): Record<string, Array<string | null>> {
      return Object.fromEntries(
        screen.getAllByRole('row', { name: /^people /i }).map((row) => [
          within(row).getByRole('rowheader').textContent,
          within(row)
            .getAllByRole('cell')
            .slice(0, -1) // the Total column
            .map((cell) => cell.textContent),
        ])
      );
    }

    test('given a reform with losers only then the share shows as people losing income', () => {
      renderShares([LOSERS_ONLY, LOSERS_ONLY]);

      expect(peopleRows()).toEqual({
        'People gaining income': ['0.0%', '0.0%'],
        'People losing income': ['1.5%', '1.5%'],
      });
    });

    test('given a reform with winners only then the share shows as people gaining income', () => {
      renderShares([WINNERS_ONLY, WINNERS_ONLY]);

      expect(peopleRows()).toEqual({
        'People gaining income': ['14.1%', '14.1%'],
        'People losing income': ['0.0%', '0.0%'],
      });
    });

    test('given more people gain in one year and more lose in another then each row keeps to its own share', () => {
      renderShares([WINNERS_ONLY, MORE_LOSE, MORE_GAIN]);

      expect(peopleRows()).toEqual({
        'People gaining income': ['14.1%', '2.0%', '25.0%'],
        'People losing income': ['0.0%', '30.0%', '4.0%'],
      });
    });

    test('given a year still calculating then both rows are there and say so', () => {
      renderShares([LOSERS_ONLY, null]);

      expect(peopleRows()).toEqual({
        'People gaining income': ['0.0%', 'Calculating…'],
        'People losing income': ['1.5%', 'Calculating…'],
      });
    });

    test('given shares that are not numbers then they are unavailable', () => {
      renderShares([SHARES_NOT_NUMBERS]);

      expect(peopleRows()).toEqual({
        'People gaining income': ['Unavailable'],
        'People losing income': ['Unavailable'],
      });
    });

    test.each([
      ['Gain less than 5%', null, 'Unavailable', '30.0%'],
      ['Gain less than 5%', undefined, 'Unavailable', '30.0%'],
      ['Lose less than 5%', null, '2.0%', 'Unavailable'],
      ['Lose less than 5%', undefined, '2.0%', 'Unavailable'],
    ] as const)(
      'given "%s" is %s then only its own row is unavailable',
      (share, value, gaining, losing) => {
        renderYears([mockYearWithUnreadableShare(share, value)]);

        expect(peopleRows()).toEqual({
          'People gaining income': [gaining],
          'People losing income': [losing],
        });
      }
    );

    test.each([
      ['losers only', LOSERS_ONLY],
      ['winners only', WINNERS_ONLY],
      ['more losers', MORE_LOSE],
      ['more winners', MORE_GAIN],
      ['as many of each', AS_MANY_LOSE_AS_GAIN],
      ['no one affected', NO_ONE_AFFECTED],
    ])(
      "given a year with %s then the row its own page's headline names has the headline's figure",
      (_case, shares) => {
        const headline = reportMetrics(mockYearWithShares(shares), 'us')[1];

        renderShares([shares]);

        expect(peopleRows()[headline.label]).toEqual([headline.value]);
      }
    );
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
