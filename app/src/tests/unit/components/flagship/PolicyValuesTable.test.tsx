import { render, screen, userEvent, within } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import PolicyValuesTable, {
  PolicyValuesGrid,
  provisionsColumn,
  reportPolicyColumns,
} from '@/components/flagship/PolicyValuesTable';
import { CURRENT_YEAR, FOREVER } from '@/constants';
import { colors, spacing, typography } from '@/designTokens';
import { provisionsFromPolicy } from '@/libs/flagship/reportProvenance';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  added,
  bullets,
  removed,
  shownText,
} from '@/tests/fixtures/components/flagship/bulletedLists';
import { seedMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  CTC_AGE_LIMIT_PROVISION,
  CTC_SCHEDULE,
  EITC_BASELINE,
  EITC_MAX_PATH,
  EITC_REFORM,
  ENACTED_DATED_NO_PRIOR_LAW_PROVISION,
  ENACTED_DATED_PROVISION,
  ENACTED_EARLIER_VALUE_PROVISION,
  ENACTED_LIST_CHANGING_LAW_PROVISION,
  ENACTED_LIST_PRIOR_LAW_PROVISION,
  ENACTED_LIST_PROVISION,
  ENACTED_MID_YEAR_PROVISION,
  ENACTED_NO_PRIOR_LAW_PROVISION,
  ENACTED_PROVISION,
  FORMULA_PATH,
  fromDate,
  ITEMIZING_LIST_PATH,
  LIST_PARAMETERS,
  LIST_PATH,
  LIST_VARIABLES,
  NO_OWN_LABEL_PATH,
  policyParameter,
  RATE_PATH,
  RECORDED_ONLY_PROVISION,
  REPORT_POLICIES,
  SNAP_LIST_PATH,
  STATUS_LIST_PATH,
  SWITCH_PATH,
  TRACKER_CHANGE,
  UK_ALLOWANCE_PATH,
  UK_LIST_PARAMETERS,
  UK_LIST_PATH,
  UK_PARAMETERS,
  UK_PROVISION,
  UK_YEAR_START_PROVISION,
  UNLABELLED_PATH,
  US_PARAMETERS,
  US_PROVISION,
} from '@/tests/fixtures/components/flagship/policyValuesTableFixtures';
import {
  expectAppTable,
  expectPostTable,
  InArticle,
} from '@/tests/fixtures/contexts/reportLookMocks';
import {
  HELD_IN_2028,
  INDEXED_CHANGE,
  INDEXED_PARAMETERS,
  INDEXED_POLICY_METADATA,
  METADATA_WITHOUT_INDEX,
  RESUMED_CHANGE,
  STANDARD_DEDUCTION_PATH,
} from '@/tests/fixtures/libs/flagship/storedPolicyValueMocks';
import type { ParameterMetadata } from '@/types/metadata/parameterMetadata';
import type { ValueIndexing } from '@/types/subIngredients/valueInterval';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

/** Each body row's value and date cells, as text, a list an option a row; the name is the row's header. */
function cellRows(table: HTMLElement = screen.getByRole('table')): string[][] {
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .queryAllByRole('cell')
        .map((cell) => shownText(cell))
    );
}

/** The lines a narrow screen shows under a parameter's name, as text. */
function foldLines(name: HTMLElement): string[] {
  return [...name.querySelectorAll('.tw\\:sm\\:hidden')].map((line) => shownText(line));
}

/** The texts a row's name cell shows teal and bold: the narrow fold's policy values. */
function boldTexts(name: HTMLElement): string[] {
  return [...name.querySelectorAll('span')]
    .filter((span) => span.style.fontWeight === String(typography.fontWeight.semibold))
    .map((span) => span.textContent ?? '');
}

/** A value shown plain, as current law is: the secondary colour, not bold. */
function expectPlain(cell: HTMLElement) {
  expect(cell).toHaveStyle({ color: colors.text.secondary });
  expect(cell.style.fontWeight).toBe('');
}

/** The new value's look in the narrow fold, as the old changes card had it. */
const NEW_VALUE_STYLE = {
  color: colors.primary[700],
  fontWeight: String(typography.fontWeight.semibold),
};

function columnHeadings(table: HTMLElement = screen.getByRole('table')): string[] {
  return within(table)
    .getAllByRole('columnheader')
    .map((heading) => heading.textContent ?? '');
}

describe('PolicyValuesTable', () => {
  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  describe('an indexed value', () => {
    const column = { heading: 'Your reform', parameters: INDEXED_PARAMETERS };
    const interrupted = {
      heading: 'Your reform',
      parameters: [{ name: STANDARD_DEDUCTION_PATH, values: [INDEXED_CHANGE, HELD_IN_2028] }],
    };
    /** The index entries that open a parameter's chart, in its columns and not in its narrow fold. */
    const indexEntries = (parameter = 'Standard deduction') =>
      screen
        .getAllByRole('button', { name: new RegExp(`^CPI-U: indexed values of ${parameter}`) })
        .filter((entry) => !entry.closest('th'));
    /** Opens the chart of indexed values, then the table of them under it. */
    const openValuesByYear = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(indexEntries()[0]);
      await user.click(screen.getByRole('button', { name: 'Show values by year' }));
      return screen.getByRole('table', { name: /^Values by year/ });
    };
    /** A table's body rows, each one's name and cells as text. */
    const namedRows = (shown: HTMLElement) =>
      within(shown)
        .getAllByRole('row')
        .slice(1)
        .map((row) => [...row.children].map((rowCell) => rowCell.textContent));

    test('given one with no end date then it is one row, with its index in a column of its own', () => {
      // When
      render(<PolicyValuesTable columns={[column]} parameters={INDEXED_POLICY_METADATA} />);

      // Then
      expect(columnHeadings()).toEqual([
        'Change',
        'Current law',
        'Your reform',
        'Indexed to',
        'Start',
        'End',
      ]);
      expect(cellRows()).toEqual([['$16,100', '$18,000', 'CPI-U', 'Jan 1, 2026', 'No end date']]);
      const name = screen.getByRole('rowheader');
      expect(foldLines(name)).toEqual(['$16,100 → $18,000', 'Indexed to CPI-U']);
    });

    test('given another value interrupts it then each period has its row, and the last starts at its grown amount', () => {
      // When
      render(<PolicyValuesTable columns={[interrupted]} parameters={INDEXED_POLICY_METADATA} />);

      // Then
      expect(cellRows()).toEqual([
        ['$16,100', '$18,000', 'CPI-U', 'Jan 1, 2026', 'Dec 31, 2027'],
        ['$16,950', '$20,000', '—', 'Jan 1, 2028', 'Dec 31, 2028'],
        ['$17,400', '$19,800', 'CPI-U', 'Jan 1, 2029', 'No end date'],
      ]);
    });

    test("given a report's change then its table has the same rows as the policy's", () => {
      // Given
      const provisions = provisionsFromPolicy(
        { parameters: interrupted.parameters },
        INDEXED_POLICY_METADATA,
        '2026'
      );

      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn(provisions, 'After')]}
          parameters={INDEXED_POLICY_METADATA}
        />
      );

      // Then
      expect(cellRows().map(([, after, indexedTo]) => [after, indexedTo])).toEqual([
        ['$18,000', 'CPI-U'],
        ['$20,000', '—'],
        ['$19,800', 'CPI-U'],
      ]);
    });

    test('given no indexed value then the table has no column for one and no chart to open', () => {
      // When
      const held = {
        heading: 'Held',
        parameters: [{ name: STANDARD_DEDUCTION_PATH, values: [HELD_IN_2028] }],
      };
      render(<PolicyValuesTable columns={[held]} parameters={INDEXED_POLICY_METADATA} />);

      // Then
      expect(columnHeadings()).toEqual(['Change', 'Current law', 'Held', 'Start', 'End']);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    test('given its index entry is clicked then a chart shows, and a table of the values opens under it', async () => {
      // Given
      const user = userEvent.setup();
      render(<PolicyValuesTable columns={[column]} parameters={INDEXED_POLICY_METADATA} />);
      const [entry] = indexEntries();
      expect(entry).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByLabelText('Legend')).not.toBeInTheDocument();

      // When
      await user.click(entry);

      // Then
      expect(entry).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByLabelText('Legend')).toHaveTextContent(/^Current lawYour reform$/);
      expect(screen.getAllByRole('table')).toHaveLength(1);

      // When
      await user.click(screen.getByRole('button', { name: 'Show values by year' }));

      // Then
      const byYear = screen.getByRole('table', { name: /^Values by year/ });
      expect(columnHeadings(byYear)).toEqual(['Year', 'Current law', 'Your reform']);
      expect(namedRows(byYear)).toEqual([
        ['2026', '$16,100', '$18,000'],
        ['2027', '$16,500', '$18,000'],
        ['2028', '$16,950', '$19,050'],
        ['2029 onward', '$17,400', '$19,800'],
      ]);

      // When
      await user.click(entry);

      // Then
      expect(screen.queryByLabelText('Legend')).not.toBeInTheDocument();
    });

    test("given its index entry then it has the policy's amount's green, and so has the one under its name on a phone", () => {
      // When
      render(<PolicyValuesTable columns={[column]} parameters={INDEXED_POLICY_METADATA} />);

      // Then
      const entries = screen.getAllByRole('button', { name: /^CPI-U/ });
      expect(entries).toHaveLength(2);
      const { color } = getComputedStyle(screen.getByRole('cell', { name: '$18,000' }));
      entries.forEach((entry) => expect(getComputedStyle(entry).color).toBe(color));
    });

    test('given another value interrupts it then each of its index entries opens the one chart', async () => {
      // Given
      const user = userEvent.setup();
      render(<PolicyValuesTable columns={[interrupted]} parameters={INDEXED_POLICY_METADATA} />);
      const [before, after] = indexEntries();

      // When
      await user.click(before);

      // Then
      expect(screen.getAllByLabelText('Legend')).toHaveLength(1);
      expect(after).toHaveAttribute('aria-expanded', 'true');

      // When
      await user.click(before);
      await user.click(after);

      // Then
      expect(screen.getAllByLabelText('Legend')).toHaveLength(1);
    });

    test('given it starts within a year then its yearly values keep that day', async () => {
      // Given
      const user = userEvent.setup();
      const midYear = {
        heading: 'Your reform',
        parameters: [
          {
            name: STANDARD_DEDUCTION_PATH,
            values: [{ ...INDEXED_CHANGE, startDate: '2026-07-01' }],
          },
        ],
      };
      render(<PolicyValuesTable columns={[midYear]} parameters={INDEXED_POLICY_METADATA} />);

      // Then
      expect(namedRows(await openValuesByYear(user)).slice(0, 2)).toEqual([
        ['Jul 1, 2026 – Dec 31, 2026', '$16,100', '$18,000'],
        ['2027', '$16,500', '$18,000'],
      ]);
    });

    test("given a row for part of a year then it reads current law on the row's own dates", async () => {
      // Given: current law and the policy both change on 1 July 2027
      const user = userEvent.setup();
      const policy = {
        heading: 'After',
        parameters: [
          {
            name: STANDARD_DEDUCTION_PATH,
            values: [
              { ...INDEXED_CHANGE, endDate: '2027-06-30' },
              { startDate: '2027-07-01', endDate: FOREVER, value: 20000 },
            ],
          },
        ],
      };
      const law = {
        ...INDEXED_POLICY_METADATA[STANDARD_DEDUCTION_PATH],
        values: { '2026-01-01': 16100, '2027-07-01': 17000 },
      };
      render(
        <PolicyValuesTable
          columns={[policy]}
          parameters={{ ...INDEXED_POLICY_METADATA, [STANDARD_DEDUCTION_PATH]: law }}
        />
      );

      // Then
      expect(namedRows(await openValuesByYear(user))).toEqual([
        ['2026', '$16,100', '$18,000'],
        ['Jan 1, 2027 – Jun 30, 2027', '$16,100', '$18,000'],
        ['From Jul 1, 2027', '$17,000', '$20,000'],
      ]);
    });

    test('given a UK row that goes by a tax year then it reads that tax year in current law', async () => {
      // Given: current law changes each 6 April, and the change ends in the middle of 2028
      const user = userEvent.setup();
      const policy = {
        heading: 'After',
        parameters: [
          {
            name: STANDARD_DEDUCTION_PATH,
            values: [{ ...INDEXED_CHANGE, startDate: '2027-01-01', endDate: '2028-06-30' }],
          },
        ],
      };
      const law = {
        ...INDEXED_POLICY_METADATA[STANDARD_DEDUCTION_PATH],
        values: { '2025-04-06': 12570, '2027-04-06': 13000, '2028-04-06': 13500 },
      };
      render(
        <PolicyValuesTable
          columns={[policy]}
          countryId="uk"
          parameters={{ ...INDEXED_POLICY_METADATA, [STANDARD_DEDUCTION_PATH]: law }}
        />
      );

      // Then
      const lawByRow = namedRows(await openValuesByYear(user)).map((row) => row.slice(0, 2));
      expect(lawByRow).toEqual([
        ['2027-28', '$13,000'],
        ['2028-29 – 30 Jun 2028', '$13,500'],
      ]);
    });

    test.each([
      ['us', '2027-07-01', '2026-01-01', '2027-06-30', 'Jan 1, 2027 – Jun 30, 2027'],
      ['uk', '2028-07-01', '2027-01-01', '2028-06-30', '2028-29 – 30 Jun 2028'],
    ])(
      'given a %s formula sets current law from %s then a row that ends before it has the amount in force',
      async (countryId, formulaStart, startDate, endDate, label) => {
        // Given
        const user = userEvent.setup();
        const policy = {
          heading: 'After',
          parameters: [
            {
              name: STANDARD_DEDUCTION_PATH,
              values: [{ ...INDEXED_CHANGE, startDate, endDate }],
            },
          ],
        };
        const law = {
          ...INDEXED_POLICY_METADATA[STANDARD_DEDUCTION_PATH],
          values: { '2025-01-01': 12570, [formulaStart]: null },
        } as unknown as ParameterMetadata;
        render(
          <PolicyValuesTable
            columns={[policy]}
            countryId={countryId}
            parameters={{ ...INDEXED_POLICY_METADATA, [STANDARD_DEDUCTION_PATH]: law }}
          />
        );

        // Then
        const lastRow = namedRows(await openValuesByYear(user)).at(-1);
        expect(lastRow?.slice(0, 2)).toEqual([label, '$12,570']);
      }
    );

    test('given a UK change from the start of a tax year then its first row is that tax year', async () => {
      // Given
      const user = userEvent.setup();
      const policy = {
        heading: 'After',
        parameters: [
          {
            name: STANDARD_DEDUCTION_PATH,
            values: [{ ...INDEXED_CHANGE, startDate: '2026-04-06' }],
          },
        ],
      };
      render(
        <PolicyValuesTable columns={[policy]} countryId="uk" parameters={INDEXED_POLICY_METADATA} />
      );

      // Then
      const years = namedRows(await openValuesByYear(user)).map(([year]) => year);
      expect(years.slice(0, 2)).toEqual(['2026-27', '2027-28']);
    });

    test.each([
      [
        'that ends',
        [{ ...INDEXED_CHANGE, endDate: '2027-12-31' }],
        [
          ['2026', '$16,100', '$18,000'],
          ['2027', '$16,500', '$18,000'],
        ],
      ],
      [
        'that a value with no end follows',
        [
          { ...INDEXED_CHANGE, endDate: '2026-12-31' },
          { startDate: '2027-01-01', endDate: FOREVER, value: 20000 },
        ],
        [
          ['2026', '$16,100', '$18,000'],
          ['2027', '$16,500', '$20,000'],
          ['2028', '$16,950', '$20,000'],
          ['2029 onward', '$17,400', '$20,000'],
        ],
      ],
      [
        'that ends on the first day of a year',
        [{ ...INDEXED_CHANGE, endDate: '2029-01-01' }],
        [
          ['2026', '$16,100', '$18,000'],
          ['2027', '$16,500', '$18,000'],
          ['2028', '$16,950', '$19,050'],
          ['Jan 1, 2029', '$17,400', '$19,800'],
        ],
      ],
    ])(
      'given one %s then its chart opens, and its table goes on while a value or current law changes',
      async (_when, values, expected) => {
        // Given
        const user = userEvent.setup();
        const policy = {
          heading: 'After',
          parameters: [{ name: STANDARD_DEDUCTION_PATH, values }],
        };
        render(<PolicyValuesTable columns={[policy]} parameters={INDEXED_POLICY_METADATA} />);

        // Then
        expect(namedRows(await openValuesByYear(user))).toEqual(expected);
      }
    );

    test('given two indexed parameters with one name then their entries say where each belongs', async () => {
      // Given
      const user = userEvent.setup();
      const pathIn = (program: string) => `gov.${program}.amount`;
      const parameters = {
        ...INDEXED_POLICY_METADATA,
        ...Object.fromEntries(
          ['first_program', 'second_program'].flatMap((program) => [
            [
              `gov.${program}`,
              { parameter: `gov.${program}`, label: program, type: 'parameterNode' as const },
            ],
            [
              pathIn(program),
              {
                ...INDEXED_POLICY_METADATA[STANDARD_DEDUCTION_PATH],
                parameter: pathIn(program),
                label: 'Amount',
              },
            ],
          ])
        ),
      };
      const both = {
        heading: 'After',
        parameters: ['first_program', 'second_program'].map((program) => ({
          name: pathIn(program),
          values: [INDEXED_CHANGE],
        })),
      };
      render(<PolicyValuesTable columns={[both]} parameters={parameters} />);

      // When
      const [, second] = screen
        .getAllByRole('button', { name: /program → Amount$/i })
        .filter((entry) => !entry.closest('th'));
      await user.click(second);

      // Then
      const chart = screen.getByRole('region', {
        name: /^Indexed values of .*second.program → Amount$/i,
      });
      expect(within(chart).getByLabelText('Legend')).toBeInTheDocument();
    });

    test('given a baseline that sets the parameter too then the chart and its table show both policies', async () => {
      // Given
      const user = userEvent.setup();
      const baseline = {
        heading: 'Baseline',
        comparedWith: true,
        parameters: [{ name: STANDARD_DEDUCTION_PATH, values: [HELD_IN_2028] }],
      };
      render(
        <PolicyValuesTable
          columns={[baseline, { ...column, heading: 'After' }]}
          parameters={INDEXED_POLICY_METADATA}
        />
      );

      // Then
      const byYear = await openValuesByYear(user);
      expect(screen.getByLabelText('Legend')).toHaveTextContent(/^Current lawBaselineAfter$/);
      expect(namedRows(byYear)).toEqual([
        ['2026', '$16,100', '$16,100', '$18,000'],
        ['2027', '$16,500', '$16,500', '$18,000'],
        ['2028', '$16,950', '$20,000', '$19,050'],
        ['2029 onward', '$17,400', '$17,400', '$19,800'],
      ]);
    });

    test('given two indexed parameters then the chart shows the one whose index entry was clicked last', async () => {
      // Given
      const user = userEvent.setup();
      const jointPath = 'gov.irs.deductions.standard.amount.JOINT';
      const parameters = {
        ...INDEXED_POLICY_METADATA,
        [jointPath]: {
          ...INDEXED_POLICY_METADATA[STANDARD_DEDUCTION_PATH],
          parameter: jointPath,
          label: 'Standard deduction (Joint)',
        },
      };
      const both = {
        heading: 'After',
        parameters: [
          ...INDEXED_PARAMETERS,
          { name: jointPath, values: [{ ...INDEXED_CHANGE, value: 36000 }] },
        ],
      };
      render(<PolicyValuesTable columns={[both]} parameters={parameters} />);
      await openValuesByYear(user);

      // When
      await user.click(indexEntries('Standard deduction \\(Joint\\)')[0]);

      // Then
      expect(screen.getAllByLabelText('Legend')).toHaveLength(1);
      const byYear = screen.getByRole('table', { name: /^Values by year.*Joint/ });
      expect(namedRows(byYear)[0]).toEqual(['2026', '$16,100', '$36,000']);
    });

    test('given its index entry is clicked then the page scrolls to the chart, which can be rows below it', async () => {
      // Given
      const user = userEvent.setup();
      const scrollIntoView = vi.spyOn(window.HTMLElement.prototype, 'scrollIntoView');
      render(<PolicyValuesTable columns={[column]} parameters={INDEXED_POLICY_METADATA} />);
      expect(scrollIntoView).not.toHaveBeenCalled();

      // When
      await user.click(indexEntries()[0]);

      // Then
      const chart = screen.getByRole('region', { name: /^Indexed values of Standard deduction/ });
      expect(scrollIntoView.mock.contexts).toEqual([chart]);
      scrollIntoView.mockRestore();
    });

    test('given its index is not loaded then it names the index as text, with no yearly values to open', () => {
      // When: another country's policy, shown without that country's metadata
      render(<PolicyValuesTable columns={[column]} parameters={{}} />);

      // Then
      expect(cellRows()).toEqual([['—', '18000', 'CPI-U', 'Jan 1, 2026', 'No end date']]);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    test("given an index's name then it wraps between words, and its path anywhere", () => {
      // Given
      const wrapOf = (parameter: string) => {
        const indexing = { ...INDEXED_CHANGE.indexing, index: { parameter } };
        const values = [{ ...INDEXED_CHANGE, indexing }];
        const policy = {
          heading: 'After',
          parameters: [{ name: STANDARD_DEDUCTION_PATH, values }],
        };
        const { unmount } = render(<PolicyValuesTable columns={[policy]} parameters={{}} />);
        const name = parameter === 'gov.irs.uprating' ? 'IRS inflation adjustment' : parameter;
        const { overflowWrap } = window.getComputedStyle(screen.getAllByText(name)[0]);
        unmount();
        return overflowWrap;
      };

      // Then
      expect(wrapOf('gov.irs.uprating')).not.toBe('anywhere');
      expect(wrapOf('gov.example.an_index')).toBe('anywhere');
    });

    test('given a part that resumes and an index that is not loaded then it says which year its amount is of', () => {
      // When
      const resumed = {
        heading: 'Your reform',
        parameters: [{ name: STANDARD_DEDUCTION_PATH, values: [HELD_IN_2028, RESUMED_CHANGE] }],
      };
      render(<PolicyValuesTable columns={[resumed]} parameters={{}} />);

      // Then
      expect(cellRows()[1]).toEqual(['—', '18000 in 2026', 'CPI-U', 'Jan 1, 2029', 'No end date']);
    });

    test('given a period after its amount and an index that is not loaded then it says which year its amount is of', () => {
      // When: another policy's value starts a period in 2028
      const held = {
        heading: 'Held',
        parameters: [{ name: STANDARD_DEDUCTION_PATH, values: [HELD_IN_2028] }],
      };
      render(<PolicyValuesTable columns={[column, held]} parameters={{}} />);

      // Then
      expect(columnHeadings()).toEqual([
        'Change',
        'Current law',
        'Your reform',
        'Indexed to',
        'Held',
        'Start',
        'End',
      ]);
      expect(
        cellRows().map(([, amount, indexedTo, , start]) => [amount, indexedTo, start])
      ).toEqual([
        ['18000', 'CPI-U', 'Jan 1, 2026'],
        ['18000 in 2026', 'CPI-U', 'Jan 1, 2028'],
        ['18000 in 2026', 'CPI-U', 'Jan 1, 2029'],
      ]);
    });

    test("given a report's change with a value inside its dates and an index that is not loaded then the table still draws", () => {
      // Given
      const provisions = provisionsFromPolicy(
        { parameters: [{ name: STANDARD_DEDUCTION_PATH, values: [INDEXED_CHANGE, HELD_IN_2028] }] },
        METADATA_WITHOUT_INDEX,
        '2028'
      );

      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn(provisions, 'After')]}
          parameters={METADATA_WITHOUT_INDEX}
        />
      );

      // Then: what the year runs is the later value
      expect(provisions[0].value).toBe(20000);
      expect(cellRows().slice(1)).toEqual([
        ['$16,950', '$20,000', '—', 'Jan 1, 2028', 'Dec 31, 2028'],
        ['$17,400', '$18,000 in 2026', 'CPI-U', 'Jan 1, 2029', 'No end date'],
      ]);
    });

    test('given a policy that holds the same value then the two keep their own columns', () => {
      // When
      const held = INDEXED_PARAMETERS.map(({ name, values }) => ({
        name,
        values: values.map(({ startDate, endDate, value }) => ({ startDate, endDate, value })),
      }));
      render(
        <PolicyValuesTable
          columns={[column, { heading: 'Held', parameters: held }]}
          parameters={{}}
        />
      );

      // Then
      expect(columnHeadings()).toEqual(expect.arrayContaining(['Your reform', 'Held']));
    });

    test('given two policies whose indexing is the same, one stating the defaults, then they share a column', () => {
      // When: from the value's own year is what core takes when a policy leaves it out
      const { rounding, index } = INDEXED_CHANGE.indexing!;
      const holding = (indexing: ValueIndexing) => [
        { name: STANDARD_DEDUCTION_PATH, values: [{ ...INDEXED_CHANGE, indexing }] },
      ];
      render(
        <PolicyValuesTable
          columns={[
            { heading: 'Baseline', parameters: holding({ rounding, index }) },
            {
              heading: 'After',
              parameters: holding({
                rounding,
                index,
                grow_from: { base: { period: 2026, first_year: 2027 } },
              }),
            },
          ]}
          parameters={INDEXED_POLICY_METADATA}
        />
      );

      // Then
      expect(columnHeadings()).toEqual([
        'Change',
        'Current law',
        'Baseline / After',
        'Indexed to',
        'Start',
        'End',
      ]);
    });

    test('given a table beside it in one column grid then that table leaves a blank column under "Indexed to"', () => {
      // When
      render(
        <PolicyValuesGrid>
          <PolicyValuesTable
            label="Policy"
            columns={[{ ...column, heading: 'After' }]}
            parameters={INDEXED_POLICY_METADATA}
          />
          <PolicyValuesTable
            label="Dynamics"
            currentLawHeading="Default value"
            columns={[{ heading: 'After', parameters: [EITC_REFORM] }]}
            parameters={US_PARAMETERS}
          />
        </PolicyValuesGrid>
      );

      // Then
      const headerCells = (name: string) =>
        [...screen.getByRole('table', { name }).querySelectorAll('thead tr > *')].map(
          (headerCell) => headerCell.textContent
        );
      expect(headerCells('Policy')).toEqual([
        'Change',
        'Current law',
        'After',
        'Indexed to',
        'Start',
        'End',
      ]);
      expect(headerCells('Dynamics')).toEqual([
        'Change',
        'Default value',
        'After',
        '',
        'Start',
        'End',
      ]);
    });
  });

  describe('dated values', () => {
    test('given values that overlap, as a phase-in writes them, then each later value applies from its start', () => {
      // When
      // Each runs to no end; the model lets each replace the one before from its start.
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Reform',
              parameters: [
                policyParameter(
                  EITC_MAX_PATH,
                  fromDate('2026-01-01', 2500),
                  fromDate('2027-01-01', 3000),
                  fromDate('2028-01-01', 3500)
                ),
              ],
            },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(cellRows()).toEqual([
        ['$632', '$2,500', 'Jan 1, 2026', 'Dec 31, 2026'],
        ['$632', '$3,000', 'Jan 1, 2027', 'Dec 31, 2027'],
        ['$632', '$3,500', 'Jan 1, 2028', 'No end date'],
      ]);
    });

    test('given a policy stored from "2026-1-1" then its value shows from that day, not current law', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Reform',
              parameters: [policyParameter(UK_ALLOWANCE_PATH, fromDate('2026-1-1', 5))],
            },
          ]}
          parameters={UK_PARAMETERS}
        />,
        'uk'
      );

      // Then
      expect(cellRows()).toEqual([['£320', '£5', '2026-27', 'No end date']]);
    });

    test('given a UK change in "GBP" then its values read in pounds and its date day first', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([UK_PROVISION], 'After')]}
          recorded={[UK_PROVISION]}
          parameters={{}}
        />,
        'uk'
      );

      // Then
      expect(cellRows()).toEqual([['£16,000', '£15,000', '6 Apr 2026', 'No end date']]);
      expect(screen.getByText('From 6 Apr 2026')).toBeInTheDocument();
      expect(foldLines(screen.getByRole('rowheader'))).toEqual(['£16,000 → £15,000']);
    });

    test('given a UK change to a date then its values are written as the UK writes dates', () => {
      // Given
      const cutoffChange: RunReportProvision = {
        path: 'gov.dwp.housing_benefit.allowances.pension_age_cutoff',
        breadcrumb: 'DWP → Housing Benefit → Allowances → Pension-age cutoff',
        unit: 'date',
        baselineValue: 20210401,
        value: 20230401,
        intervals: [fromDate('2026-04-06', 20230401)],
      };

      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([cutoffChange], 'After')]}
          recorded={[cutoffChange]}
          parameters={{}}
        />,
        'uk'
      );

      // Then
      expect(cellRows()[0].slice(0, 2)).toEqual(['1 April 2021', '1 April 2023']);
    });

    test("given a UK change from a year's start then it reads as the tax year, in pence", () => {
      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([UK_YEAR_START_PROVISION], 'After')]}
          recorded={[UK_YEAR_START_PROVISION]}
          parameters={{}}
        />,
        'uk'
      );

      // Then
      expect(cellRows()).toEqual([['£434.67', '£424.90', '2027-28', '2028-29']]);
      expect(screen.getByText('2027-28 – 2028-29')).toBeInTheDocument();
      expect(screen.queryByText('1 Jan 2027')).not.toBeInTheDocument();
    });

    test('given a US change then its date reads month first, as before', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([US_PROVISION], 'After')]}
          recorded={[US_PROVISION]}
          parameters={{}}
        />,
        'us'
      );

      // Then
      expect(cellRows()).toEqual([['$2,000', '$2,500', 'Jan 1, 2026', 'No end date']]);
      expect(screen.getByText('From Jan 1, 2026')).toBeInTheDocument();
    });

    test("given a schedule then each dated value is a row, read against current law in its start date's year", () => {
      // When
      render(
        <PolicyValuesTable
          columns={[{ heading: 'Reform', parameters: [CTC_SCHEDULE] }]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(columnHeadings()).toEqual(['Change', 'Current law', 'Reform', 'Start', 'End']);
      expect(cellRows()).toEqual([
        ['$1,700', '$2,000', 'Jan 1, 2026', 'Dec 31, 2029'],
        ['$1,800', '$2,500', 'Jan 1, 2030', 'No end date'],
      ]);
      expect(screen.getAllByRole('rowheader')).toHaveLength(1);
      // On a narrow screen each dated value folds under the name, with its dates.
      const name = screen.getByRole('rowheader');
      expect(foldLines(name)).toEqual(['$1,700 → $2,000', '$1,800 → $2,500']);
      expect(within(name).getByText('Jan 1, 2026 – Dec 31, 2029')).toBeInTheDocument();
      expect(within(name).getByText('From Jan 1, 2030')).toBeInTheDocument();
    });

    test('given a provision with no dates then it applies from this year with no end date', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            provisionsColumn([{ path: EITC_MAX_PATH, value: 700, intervals: undefined }], 'After'),
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(cellRows()).toEqual([['$632', '$700', `Jan 1, ${CURRENT_YEAR}`, 'No end date']]);
    });

    test('given a parameter set with no values then its row reads current law and dashes', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[{ heading: 'Reform', parameters: [policyParameter(EITC_MAX_PATH)] }]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(cellRows()).toEqual([['$632', '—', '—', '—']]);
    });

    test("given a UK change then current law is read on 30 April, after the tax year's rise", () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Reform',
              parameters: [policyParameter(UK_ALLOWANCE_PATH, fromDate('2026-04-06', 350))],
            },
          ]}
          parameters={UK_PARAMETERS}
        />,
        'uk'
      );

      // Then
      // 1 January 2026 would read £300, the 2025-26 value.
      expect(cellRows()).toEqual([['£320', '£350', '6 Apr 2026', 'No end date']]);
    });

    test('given a policy saved in another country then its dates read as that country writes them', () => {
      // When
      // A US policy on the UK admin page: its calendar year is no UK tax year.
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Reform',
              parameters: [
                policyParameter(EITC_MAX_PATH, {
                  startDate: '2026-01-01',
                  endDate: '2026-12-31',
                  value: 700,
                }),
              ],
            },
          ]}
          parameters={{}}
          countryId="us"
        />,
        'uk'
      );

      // Then
      expect(cellRows()).toEqual([['—', '700', 'Jan 1, 2026', 'Dec 31, 2026']]);
    });
  });

  describe('names', () => {
    test("given a parameter's metadata then its name leads and its description sits under it", () => {
      // When
      render(
        <PolicyValuesTable
          columns={[{ heading: 'Reform', parameters: [CTC_SCHEDULE] }]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      const name = screen.getByRole('rowheader');
      expect(within(name).getByText('Maximum refundable amount')).toBeInTheDocument();
      expect(
        within(name).getByText('Maximum refundable portion of the Child Tax Credit, per child.')
      ).toBeInTheDocument();
    });

    test('given no description then its place in the model sits under the name', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Reform',
              parameters: [policyParameter(EITC_MAX_PATH, fromDate('2026-01-01', 700))],
            },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      const name = screen.getByRole('rowheader');
      expect(within(name).getByText('Maximum EITC for 0 children')).toBeInTheDocument();
      expect(
        within(name).getByText('IRS → Credits → Earned Income Tax Credit')
      ).toBeInTheDocument();
    });

    test('given a parameter without metadata then its path is its name, as it is', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Reform',
              parameters: [policyParameter(UNLABELLED_PATH, fromDate('2026-01-01', 15000))],
            },
          ]}
          parameters={{}}
        />,
        'uk'
      );

      // Then
      expect(within(screen.getByRole('rowheader')).getByText(UNLABELLED_PATH)).toBeInTheDocument();
      expect(cellRows()).toEqual([['—', '15000', '2026-27', 'No end date']]);
    });

    test('given a recorded provision the metadata lacks then its breadcrumb names it and its current law shows', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([RECORDED_ONLY_PROVISION], 'After')]}
          recorded={[RECORDED_ONLY_PROVISION]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      const name = screen.getByRole('rowheader');
      expect(within(name).getByText('Maximum credit')).toBeInTheDocument();
      expect(within(name).getByText('State credits → Family credit')).toBeInTheDocument();
      expect(cellRows()[0].slice(0, 2)).toEqual(['$400', '$500']);
    });

    test('given the CTC base amount then it reads as reports name it', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([US_PROVISION], 'After')]}
          recorded={[US_PROVISION]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(
        within(screen.getByRole('rowheader')).getByText('Maximum credit per child')
      ).toBeInTheDocument();
      expect(cellRows()[0].slice(0, 2)).toEqual(['$2,000', '$2,500']);
    });

    test("given another field of the CTC's base schedule then it keeps its own name", () => {
      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([CTC_AGE_LIMIT_PROVISION], 'After')]}
          recorded={[CTC_AGE_LIMIT_PROVISION]}
          parameters={{}}
        />
      );

      // Then
      // Not "Maximum credit per child", the base amount's name.
      expect(screen.getByRole('rowheader').firstElementChild).toHaveTextContent(
        'Child tax credit base amount · Bracket 2 threshold'
      );
    });

    test('given a parameter whose metadata has no label of its own then its path is its name', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Reform',
              parameters: [policyParameter(NO_OWN_LABEL_PATH, fromDate('2026-01-01', 0.2))],
            },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      // Not "Refundability", its parent's label.
      expect(screen.getByRole('rowheader').firstElementChild).toHaveTextContent(NO_OWN_LABEL_PATH);
      expect(cellRows()[0].slice(0, 2)).toEqual(['15%', '20%']);
    });

    test('given no parameters prop then the names come from the loaded metadata', () => {
      // Given
      seedMetadata({
        countryId: 'us',
        parameters: US_PARAMETERS,
        regions: [],
        firstYear: 2025,
        lastYear: 2035,
      });

      // When
      render(<PolicyValuesTable columns={[{ heading: 'Reform', parameters: [CTC_SCHEDULE] }]} />);

      // Then
      expect(
        within(screen.getByRole('rowheader')).getByText('Maximum refundable amount')
      ).toBeInTheDocument();
      expect(cellRows()[0][0]).toBe('$1,700');
    });
  });

  describe('values', () => {
    test('given a percentage then it reads with a percent sign', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Reform',
              parameters: [policyParameter(RATE_PATH, fromDate('2026-01-01', 0.12))],
            },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(cellRows()[0].slice(0, 2)).toEqual(['10%', '12%']);
    });

    test('given a reform that sets an amount to zero then it reads $0, not current law', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Reform',
              parameters: [policyParameter(EITC_MAX_PATH, fromDate('2026-01-01', 0))],
            },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(cellRows()[0][1]).toBe('$0');
    });

    test('given a switch then its values read True and False', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Reform',
              parameters: [policyParameter(SWITCH_PATH, fromDate('2026-01-01', true))],
            },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(cellRows()[0].slice(0, 2)).toEqual(['False', 'True']);
    });

    test('given current law leaves the amount to a formula then the current law cell says so', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Reform',
              parameters: [policyParameter(FORMULA_PATH, fromDate('2028-01-01', 650))],
            },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(cellRows()[0].slice(0, 2)).toEqual(['Set by formula (not legislated)', '$650']);
    });
  });

  describe('several policies', () => {
    test('given a baseline and a reform that differ then each has a column after current law', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            { heading: 'Baseline', parameters: [EITC_BASELINE] },
            { heading: 'Reform', parameters: [EITC_REFORM] },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(columnHeadings()).toEqual([
        'Change',
        'Current law',
        'Baseline',
        'Reform',
        'Start',
        'End',
      ]);
      expect(cellRows()).toEqual([['$632', '$1,000', '$2,000', 'Jan 1, 2026', 'No end date']]);
      expect(foldLines(screen.getByRole('rowheader'))).toEqual(['$632 → $1,000 → $2,000']);
    });

    test('given a baseline and a reform whose dates differ then the rows split at each date either changes, without overlapping', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            { heading: 'Plan B', parameters: [EITC_BASELINE] },
            {
              heading: 'After',
              parameters: [
                policyParameter(
                  EITC_MAX_PATH,
                  { startDate: '2026-01-01', endDate: '2027-12-31', value: 2000 },
                  fromDate('2028-01-01', 2500)
                ),
              ],
            },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      // Plan B's one value, from 2026 with no end, sits beside each of the reform's.
      expect(cellRows()).toEqual([
        ['$632', '$1,000', '$2,000', 'Jan 1, 2026', 'Dec 31, 2027'],
        ['$632', '$1,000', '$2,500', 'Jan 1, 2028', 'No end date'],
      ]);
    });

    test('given a baseline and a reform with the same values then they share one column', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            { heading: 'Baseline', parameters: [EITC_BASELINE] },
            { heading: 'Reform', parameters: [EITC_BASELINE] },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(columnHeadings()).toEqual([
        'Change',
        'Current law',
        'Baseline / Reform',
        'Start',
        'End',
      ]);
      expect(cellRows()).toEqual([['$632', '$1,000', 'Jan 1, 2026', 'No end date']]);
    });

    test('given parameters across policies then each shows once, and a column that does not set one shows current law', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            { heading: 'Baseline', parameters: [EITC_BASELINE] },
            {
              heading: 'Reform',
              parameters: [policyParameter(RATE_PATH, fromDate('2026-01-01', 0.12))],
            },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(screen.getAllByRole('rowheader')).toHaveLength(2);
      expect(cellRows()).toEqual([
        ['$632', '$1,000', '$632', 'Jan 1, 2026', 'No end date'],
        ['10%', '10%', '12%', 'Jan 1, 2026', 'No end date'],
      ]);
    });
  });

  describe('a column grid', () => {
    /** The header row's cells as text, blank ones included: where each column sits. */
    const headerRowCells = (table: HTMLElement) =>
      [...table.querySelectorAll('thead tr > *')].map((cell) => cell.textContent ?? '');
    /** Each column's set width, from the table's column group, the name's first. */
    const columnWidths = (table: HTMLElement) =>
      [...table.querySelectorAll('col')].map((column) => column.style.width);

    test('given two tables in one column grid then their value and date columns share widths, and the table with fewer leaves a blank column after its first', () => {
      // When
      render(
        <PolicyValuesGrid>
          <PolicyValuesTable
            label="One policy"
            columns={[{ heading: 'After', parameters: [EITC_REFORM] }]}
            parameters={US_PARAMETERS}
          />
          <PolicyValuesTable
            label="Two policies"
            currentLawHeading="Default value"
            columns={[
              { heading: 'Baseline', parameters: [EITC_BASELINE] },
              { heading: 'After', parameters: [EITC_REFORM] },
            ]}
            parameters={US_PARAMETERS}
          />
        </PolicyValuesGrid>
      );

      // Then
      const onePolicy = screen.getByRole('table', { name: 'One policy' });
      const twoPolicies = screen.getByRole('table', { name: 'Two policies' });
      expect(headerRowCells(onePolicy)).toEqual([
        'Change',
        'Current law',
        '',
        'After',
        'Start',
        'End',
      ]);
      expect(headerRowCells(twoPolicies)).toEqual([
        'Change',
        'Default value',
        'Baseline',
        'After',
        'Start',
        'End',
      ]);
      expect(cellRows(onePolicy)).toEqual([['$632', '$2,000', 'Jan 1, 2026', 'No end date']]);
      const [bodyRow] = onePolicy.querySelectorAll('tbody tr');
      expect(bodyRow.children).toHaveLength(6);
      expect(bodyRow.children[2]).toHaveAttribute('aria-hidden', 'true');
      expect(bodyRow.children[2]).toBeEmptyDOMElement();
      expect(columnWidths(onePolicy)).toEqual(columnWidths(twoPolicies));
      const [nameWidth, ...otherWidths] = columnWidths(onePolicy);
      expect(nameWidth).toBe('');
      expect(otherWidths).toHaveLength(5);
      expect(otherWidths.every((width) => width !== '')).toBe(true);
      expect(new Set(otherWidths.slice(0, 3)).size).toBe(1);
      // The date columns show from the width the date cells do, the values' from theirs.
      const [, ...columns] = [...onePolicy.querySelectorAll('col')];
      const startCell = within(onePolicy).getByRole('columnheader', { name: 'Start' });
      const valueCell = within(onePolicy).getByRole('columnheader', { name: 'After' });
      const shownFrom = (className: string) => className.match(/tw:(\w+):table-/)?.[1];
      expect(shownFrom(columns[3].className)).toBe(shownFrom(startCell.className));
      expect(shownFrom(columns[4].className)).toBe(shownFrom(startCell.className));
      expect(shownFrom(columns[0].className)).toBe(shownFrom(valueCell.className));
      expect(onePolicy).toHaveStyle({ tableLayout: 'fixed' });
    });

    test('given two columns with the same values in a column grid then each keeps its own heading and column', () => {
      // When
      render(
        <PolicyValuesGrid>
          <PolicyValuesTable
            label="Same values"
            columns={[
              { heading: 'Baseline', parameters: [EITC_REFORM] },
              { heading: 'Reform', parameters: [EITC_REFORM] },
            ]}
            parameters={US_PARAMETERS}
          />
          <PolicyValuesTable
            label="Another table"
            columns={[{ heading: 'Reform', parameters: [EITC_REFORM] }]}
            parameters={US_PARAMETERS}
          />
        </PolicyValuesGrid>
      );

      // Then
      const table = screen.getByRole('table', { name: 'Same values' });
      expect(headerRowCells(table)).toEqual([
        'Change',
        'Current law',
        'Baseline',
        'Reform',
        'Start',
        'End',
      ]);
      expect(cellRows(table)).toEqual([['$632', '$2,000', '$2,000', 'Jan 1, 2026', 'No end date']]);
    });

    test('given one table alone in a column grid then it is laid out as outside one: nothing to line up with', () => {
      // When
      render(
        <PolicyValuesGrid>
          <PolicyValuesTable
            columns={[{ heading: 'After', parameters: [EITC_REFORM] }]}
            parameters={US_PARAMETERS}
          />
        </PolicyValuesGrid>
      );

      // Then
      const table = screen.getByRole('table');
      expect(table.querySelector('col')).toBeNull();
      expect(table).not.toHaveStyle({ tableLayout: 'fixed' });
      expect(headerRowCells(table)).toEqual(['Change', 'Current law', 'After', 'Start', 'End']);
    });

    test('given a table that draws nothing in a column grid then the other table is laid out as outside one', () => {
      // When
      render(
        <PolicyValuesGrid>
          <PolicyValuesTable
            label="No changes"
            columns={[
              { heading: 'Baseline', parameters: [] },
              { heading: 'Reform', parameters: [] },
            ]}
            parameters={US_PARAMETERS}
          />
          <PolicyValuesTable
            label="Same values"
            columns={[
              { heading: 'Baseline', parameters: [EITC_REFORM] },
              { heading: 'Reform', parameters: [EITC_REFORM] },
            ]}
            parameters={US_PARAMETERS}
          />
        </PolicyValuesGrid>
      );

      // Then
      expect(screen.getAllByRole('table')).toHaveLength(1);
      const table = screen.getByRole('table', { name: 'Same values' });
      expect(table.querySelector('col')).toBeNull();
      expect(table).not.toHaveStyle({ tableLayout: 'fixed' });
      expect(headerRowCells(table)).toEqual([
        'Change',
        'Current law',
        'Baseline / Reform',
        'Start',
        'End',
      ]);
    });

    test('given a table still loading in a column grid then the other is laid out in the grid from its first drawing', () => {
      // When
      render(
        <PolicyValuesGrid>
          <PolicyValuesTable
            label="Loaded"
            columns={[
              { heading: 'Baseline', parameters: [EITC_BASELINE] },
              { heading: 'Reform', parameters: [EITC_REFORM] },
            ]}
            parameters={US_PARAMETERS}
          />
          <PolicyValuesTable
            label="Loading"
            columns={[
              { heading: 'Baseline', parameters: [] },
              { heading: 'Reform', parameters: [] },
            ]}
            parameters={US_PARAMETERS}
            status="loading"
          />
        </PolicyValuesGrid>
      );

      // Then
      const table = screen.getByRole('table', { name: 'Loaded' });
      expect(table.querySelectorAll('col')).toHaveLength(6);
      expect(table).toHaveStyle({ tableLayout: 'fixed' });
    });

    test('given a failed table read again in a column grid then the other keeps its own widths while it loads', () => {
      // Given
      const loadedTable = (
        <PolicyValuesTable
          label="Loaded"
          columns={[
            { heading: 'Baseline', parameters: [EITC_BASELINE] },
            { heading: 'Reform', parameters: [EITC_REFORM] },
          ]}
          parameters={US_PARAMETERS}
        />
      );
      const failingTable = (status: 'error' | 'loading') => (
        <PolicyValuesTable
          label="Failing"
          columns={[
            { heading: 'Baseline', parameters: [] },
            { heading: 'Reform', parameters: [] },
          ]}
          parameters={US_PARAMETERS}
          status={status}
          onRetry={() => undefined}
        />
      );
      const { rerender } = render(
        <PolicyValuesGrid>
          {loadedTable}
          {failingTable('error')}
        </PolicyValuesGrid>
      );

      // When
      rerender(
        <PolicyValuesGrid>
          {loadedTable}
          {failingTable('loading')}
        </PolicyValuesGrid>
      );

      // Then
      const table = screen.getByRole('table', { name: 'Loaded' });
      expect(table.querySelector('col')).toBeNull();
      expect(table).not.toHaveStyle({ tableLayout: 'fixed' });
    });

    test("given a baseline's name in a column grid then its heading may wrap, to stay within its column", () => {
      // When
      render(
        <PolicyValuesGrid>
          <PolicyValuesTable
            label="One policy"
            columns={[{ heading: 'Reform', parameters: [EITC_REFORM] }]}
            parameters={US_PARAMETERS}
          />
          <PolicyValuesTable
            label="Two policies"
            columns={[
              { heading: 'Custom baseline policy', parameters: [EITC_BASELINE] },
              { heading: 'Reform', parameters: [EITC_REFORM] },
            ]}
            parameters={US_PARAMETERS}
          />
        </PolicyValuesGrid>
      );

      // Then
      const table = screen.getByRole('table', { name: 'Two policies' });
      expect(
        within(table).getByRole('columnheader', { name: 'Custom baseline policy' })
      ).toHaveStyle({ whiteSpace: 'normal' });
    });

    test('given a table outside a column grid then its columns take the widths their contents need', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[{ heading: 'Reform', parameters: [EITC_REFORM] }]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      const table = screen.getByRole('table');
      expect(table.querySelector('col')).toBeNull();
      expect(table).not.toHaveStyle({ tableLayout: 'fixed' });
      expect(headerRowCells(table)).toEqual(['Change', 'Current law', 'Reform', 'Start', 'End']);
    });
  });

  describe('lists of variables', () => {
    test('given a list a column does not set then that column reads no change', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Baseline',
              parameters: [policyParameter(LIST_PATH, fromDate('2026-01-01', ['snap', 'ssi']))],
            },
            { heading: 'Reform', parameters: [] },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(cellRows()).toEqual([
        [bullets('snap'), added('ssi'), 'No change', 'Jan 1, 2026', 'No end date'],
      ]);
    });

    test("given an enacted bill's list that is already current law then its value lists the variables", () => {
      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([ENACTED_LIST_PROVISION], 'After')]}
          recorded={[ENACTED_LIST_PROVISION]}
          priorLawBaseline
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(cellRows()).toEqual([['—', bullets('snap', 'ssi'), 'Jan 1, 2026', 'No end date']]);
    });

    /** The app's metadata with the lists' parameters and the variables that label their names. */
    const seedLists = (countryId: 'us' | 'uk' = 'us') =>
      seedMetadata({
        countryId,
        parameters: countryId === 'uk' ? UK_LIST_PARAMETERS : LIST_PARAMETERS,
        variables: LIST_VARIABLES,
        regions: [],
        firstYear: 2024,
        lastYear: 2035,
      });

    test("given a policy that removes a name then current law's list and the change read by label, with no code", () => {
      // Given
      seedLists();

      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Your reform',
              parameters: [
                policyParameter(SNAP_LIST_PATH, fromDate('2026-01-01', ['ssi', 'tanf'])),
              ],
            },
          ]}
        />
      );

      // Then
      expect(cellRows()).toEqual([
        [
          bullets('SSI', 'Eligibility for TANF non-cash benefit', 'TANF'),
          removed('Eligibility for TANF non-cash benefit'),
          'Jan 1, 2026',
          'No end date',
        ],
      ]);
      // A narrow screen shows each list under its column's heading.
      expect(foldLines(screen.getByRole('rowheader'))).toEqual([
        `Current law\n${bullets('SSI', 'Eligibility for TANF non-cash benefit', 'TANF')}`,
        `Your reform\n${removed('Eligibility for TANF non-cash benefit')}`,
      ]);
      expect(screen.queryByText(/is_tanf_non_cash_eligible/)).not.toBeInTheDocument();
    });

    test('given one list kept past a change in current law then each period reads against its own law', () => {
      // Given
      seedLists();

      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'After',
              parameters: [
                policyParameter(
                  ITEMIZING_LIST_PATH,
                  fromDate('2026-01-01', ['itemized', 'tip_income_deduction'])
                ),
              ],
            },
          ]}
        />
      );

      // Then
      // Current law drops the tip income deduction in 2029, which this list keeps.
      expect(cellRows()).toEqual([
        [
          bullets('Itemized deductions', 'Wagering losses deduction', 'Tip income deduction'),
          removed('Wagering losses deduction'),
          'Jan 1, 2026',
          'Dec 31, 2028',
        ],
        [
          bullets('Itemized deductions', 'Wagering losses deduction'),
          `${removed('Wagering losses deduction')}\n${added('Tip income deduction')}`,
          'Jan 1, 2029',
          'No end date',
        ],
      ]);
    });

    test('given a UK list current law changes on 6 April then the days before it read against the law of those days', () => {
      // Given
      seedLists('uk');

      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'After',
              parameters: [
                policyParameter(UK_LIST_PATH, fromDate('2026-01-01', ['basic_rate_tax'])),
              ],
            },
          ]}
        />,
        'uk'
      );

      // Then
      // The first row ends before tax year 2026-27 starts, so it reads "1 Jan 2026".
      expect(cellRows()).toEqual([
        [
          bullets('Basic rate tax', 'Higher rate tax'),
          removed('Higher rate tax'),
          '1 Jan 2026',
          '5 Apr 2026',
        ],
        [
          bullets('Basic rate tax', 'Higher rate tax', 'Savings tax'),
          removed('Higher rate tax', 'Savings tax'),
          '6 Apr 2026',
          'No end date',
        ],
      ]);
      // Current law and the policy, for each of the two periods.
      expect(foldLines(screen.getByRole('rowheader'))).toHaveLength(4);
      expect(screen.getByText('1 Jan 2026 – 5 Apr 2026')).toBeInTheDocument();
    });

    test('given a list stored with a start date that is only a year then it applies from 1 January, and each period reads its own law', () => {
      // Given
      seedLists();

      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Your reform',
              parameters: [
                policyParameter(
                  ITEMIZING_LIST_PATH,
                  fromDate('2026', ['itemized', 'tip_income_deduction'])
                ),
              ],
            },
          ]}
        />
      );

      // Then
      expect(cellRows()).toEqual([
        [
          bullets('Itemized deductions', 'Wagering losses deduction', 'Tip income deduction'),
          removed('Wagering losses deduction'),
          'Jan 1, 2026',
          'Dec 31, 2028',
        ],
        [
          bullets('Itemized deductions', 'Wagering losses deduction'),
          `${removed('Wagering losses deduction')}\n${added('Tip income deduction')}`,
          'Jan 1, 2029',
          'No end date',
        ],
      ]);
    });

    test('given a list stored from a month that does not exist then the table still draws it', () => {
      // Given
      seedLists();

      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Your reform',
              parameters: [
                policyParameter(SNAP_LIST_PATH, fromDate('2026-13-01', ['ssi', 'tanf'])),
              ],
            },
          ]}
        />
      );

      // Then
      expect(cellRows()[0][1]).toBe(removed('Eligibility for TANF non-cash benefit'));
    });

    test('given two policies whose dates differ, one stored from only a year, then the table still draws both', () => {
      // Given
      seedLists();

      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Baseline',
              parameters: [policyParameter(SNAP_LIST_PATH, fromDate('2026', ['ssi', 'tanf']))],
            },
            {
              heading: 'Reform',
              parameters: [policyParameter(SNAP_LIST_PATH, fromDate('2027-01-01', ['ssi']))],
            },
          ]}
        />
      );

      // Then
      const removesOne = removed('Eligibility for TANF non-cash benefit');
      const removesTwo = removed('Eligibility for TANF non-cash benefit', 'TANF');
      expect(cellRows().map(([, ...cells]) => cells)).toEqual([
        [removesOne, 'No change', 'Jan 1, 2026', 'Dec 31, 2026'],
        [removesOne, removesTwo, 'Jan 1, 2027', 'No end date'],
      ]);
    });

    test('given two policies from one day, written "2026" and "2026-01-01", then they share one row', () => {
      // Given
      seedLists();

      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Baseline',
              parameters: [policyParameter(SNAP_LIST_PATH, fromDate('2026', ['ssi', 'tanf']))],
            },
            {
              heading: 'Reform',
              parameters: [policyParameter(SNAP_LIST_PATH, fromDate('2026-01-01', ['ssi']))],
            },
          ]}
        />
      );

      // Then
      expect(cellRows().map(([, , , ...dates]) => dates)).toEqual([['Jan 1, 2026', 'No end date']]);
    });

    test('given the law recorded before a bill changes from only a year then the table still draws the bill, with no period twice', () => {
      // Given
      seedLists();
      const provision = {
        ...ENACTED_LIST_CHANGING_LAW_PROVISION,
        baselineIntervals: [
          { startDate: '2025-01-01', endDate: '2027-12-31', value: ['itemized'] },
          fromDate('2028', ['itemized', 'wagering_losses_deduction']),
        ],
      };

      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([provision], 'After')]}
          recorded={[provision]}
          priorLawBaseline
        />
      );

      // Then
      expect(cellRows()).toEqual([
        [
          bullets('Itemized deductions'),
          added('Wagering losses deduction', 'Tip income deduction'),
          'Jan 1, 2025',
          'Dec 31, 2027',
        ],
        [
          bullets('Itemized deductions', 'Wagering losses deduction'),
          added('Tip income deduction'),
          'Jan 1, 2028',
          'No end date',
        ],
      ]);
    });

    test("given a list with two periods then the second stands apart from the first's last name", () => {
      // Given
      seedLists();

      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'After',
              parameters: [
                policyParameter(
                  ITEMIZING_LIST_PATH,
                  fromDate('2026-01-01', ['itemized', 'tip_income_deduction'])
                ),
              ],
            },
          ]}
        />
      );

      // Then
      const secondRow = screen.getAllByRole('row')[2];
      within(secondRow)
        .getAllByRole('cell')
        .forEach((cell) => expect(cell).toHaveStyle({ paddingTop: spacing.md }));
    });

    test("given a list of an enum's values then they read by the enum's labels", () => {
      // Given
      seedLists();

      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'After',
              parameters: [policyParameter(STATUS_LIST_PATH, fromDate('2026-01-01', ['DACA']))],
            },
          ]}
        />
      );

      // Then
      expect(cellRows()[0].slice(0, 2)).toEqual([
        bullets('Undocumented', 'Deferred Action for Childhood Arrivals'),
        removed('Undocumented'),
      ]);
    });

    test('given a baseline and a reform then each says what it changes, by label, in its column and under its heading in the narrow fold', () => {
      // Given
      seedLists();

      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Plan B',
              parameters: [
                policyParameter(SNAP_LIST_PATH, fromDate('2026-01-01', ['ssi', 'tanf'])),
              ],
              comparedWith: true,
            },
            {
              heading: 'After',
              parameters: [policyParameter(SNAP_LIST_PATH, fromDate('2026-01-01', ['ssi']))],
            },
          ]}
        />
      );

      // Then
      expect(cellRows()).toEqual([
        [
          bullets('SSI', 'Eligibility for TANF non-cash benefit', 'TANF'),
          removed('Eligibility for TANF non-cash benefit'),
          removed('Eligibility for TANF non-cash benefit', 'TANF'),
          'Jan 1, 2026',
          'No end date',
        ],
      ]);
      expect(foldLines(screen.getByRole('rowheader'))).toEqual([
        `Current law\n${bullets('SSI', 'Eligibility for TANF non-cash benefit', 'TANF')}`,
        `Plan B\n${removed('Eligibility for TANF non-cash benefit')}`,
        `After\n${removed('Eligibility for TANF non-cash benefit', 'TANF')}`,
      ]);
    });

    test('given a bill already in law with the law before it recorded then it says what the bill added to that law', () => {
      // Given
      seedLists();

      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([ENACTED_LIST_PRIOR_LAW_PROVISION], 'After')]}
          recorded={[ENACTED_LIST_PRIOR_LAW_PROVISION]}
          priorLawBaseline
          currentLawHeading="Before the bill"
        />
      );

      // Then
      // Today's law already holds the tip income deduction.
      expect(cellRows()).toEqual([
        [
          bullets('Itemized deductions', 'Wagering losses deduction'),
          added('Tip income deduction'),
          'Jan 1, 2025',
          'Dec 31, 2028',
        ],
      ]);
    });

    test('given the law recorded before a bill changes while the bill applies then each period reads its own law', () => {
      // Given
      seedLists();

      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([ENACTED_LIST_CHANGING_LAW_PROVISION], 'After')]}
          recorded={[ENACTED_LIST_CHANGING_LAW_PROVISION]}
          priorLawBaseline
          currentLawHeading="Before the bill"
        />
      );

      // Then
      expect(cellRows()).toEqual([
        [
          bullets('Itemized deductions'),
          added('Wagering losses deduction', 'Tip income deduction'),
          'Jan 1, 2025',
          'Dec 31, 2027',
        ],
        [
          bullets('Itemized deductions', 'Wagering losses deduction'),
          added('Tip income deduction'),
          'Jan 1, 2028',
          'No end date',
        ],
      ]);
    });

    test('given a long list then current law shows its first options and a button for the rest, and a change shows every option', async () => {
      // Given
      const user = userEvent.setup();
      const counties = Array.from({ length: 12 }, (_, index) => `COUNTY_${index + 1}`);
      const listMetadata = US_PARAMETERS[LIST_PATH];

      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Reform',
              parameters: [policyParameter(LIST_PATH, fromDate('2026-01-01', ['snap']))],
            },
          ]}
          parameters={{
            ...US_PARAMETERS,
            [LIST_PATH]: { ...listMetadata, values: { '2020-01-01': ['snap', ...counties] } },
          }}
        />
      );

      // Then
      const [lawCell, changeCell] = within(screen.getAllByRole('row')[1]).getAllByRole('cell');
      expect(within(lawCell).getAllByRole('listitem')).toHaveLength(8);
      await user.click(within(lawCell).getByRole('button', { name: 'Show 5 more' }));
      expect(within(lawCell).getAllByRole('listitem')).toHaveLength(13);
      expect(shownText(changeCell)).toBe(removed(...counties));
      expect(within(changeCell).queryByRole('button')).not.toBeInTheDocument();
    });

    test('given only lists then their columns read from the left, headings too', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([ENACTED_LIST_PROVISION], 'After')]}
          recorded={[ENACTED_LIST_PROVISION]}
          priorLawBaseline
          parameters={US_PARAMETERS}
        />
      );

      // Then
      const valueCell = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[1];
      expect(valueCell).toHaveStyle({ textAlign: 'left' });
      expect(screen.getByRole('columnheader', { name: 'After' })).toHaveStyle({
        textAlign: 'left',
      });
    });

    test('given a list beside a number then the list reads from the left and the number and the heading stay on the right', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Reform',
              parameters: [
                policyParameter(LIST_PATH, fromDate('2026-01-01', ['snap', 'ssi'])),
                CTC_SCHEDULE,
              ],
            },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      const [listCell, numberCell] = screen
        .getAllByRole('row')
        .slice(1)
        .map((row) => within(row).getAllByRole('cell')[1]);
      expect(listCell).toHaveStyle({ textAlign: 'left' });
      expect(numberCell).toHaveStyle({ textAlign: 'right' });
      expect(screen.getByRole('columnheader', { name: 'Reform' })).toHaveStyle({
        textAlign: 'right',
      });
    });

    test("given a policy saved in another country then its list keeps its codes, not this country's labels", () => {
      // Given
      seedLists();

      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Reform',
              parameters: [policyParameter(UK_LIST_PATH, fromDate('2026-04-06', ['tanf', 'ssi']))],
            },
          ]}
          parameters={{}}
          countryId="uk"
        />
      );

      // Then
      expect(cellRows()[0].slice(0, 2)).toEqual(['—', bullets('tanf', 'ssi')]);
    });
  });

  describe('an enacted bill', () => {
    test('given dated values then each row reads the law before the bill on its own dates', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([ENACTED_DATED_PROVISION], 'After')]}
          recorded={[ENACTED_DATED_PROVISION]}
          priorLawBaseline
          currentLawHeading="Before the bill"
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(cellRows()).toEqual([
        ['$2,000', '$2,200', 'Jan 1, 2025', 'Dec 31, 2025'],
        ['$1,000', '$2,300', 'Jan 1, 2026', 'No end date'],
      ]);
      expect(
        screen.queryByText(/compare them with the law before the bill/)
      ).not.toBeInTheDocument();
    });

    test('given its value is already current law then the law before it reads unknown, under a note', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([ENACTED_NO_PRIOR_LAW_PROVISION], 'After')]}
          recorded={[ENACTED_NO_PRIOR_LAW_PROVISION]}
          priorLawBaseline
          currentLawHeading="Before the bill"
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(columnHeadings()).toEqual(['Change', 'Before the bill', 'After', 'Start', 'End']);
      expect(cellRows()).toEqual([['—', '$2,200', 'Jan 1, 2026', 'No end date']]);
      expect(screen.getByText(/compare them with the law before the bill/)).toBeInTheDocument();
    });

    test('given dated values and no law before it recorded then every row reads unknown, under a note', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([ENACTED_DATED_NO_PRIOR_LAW_PROVISION], 'After')]}
          recorded={[ENACTED_DATED_NO_PRIOR_LAW_PROVISION]}
          priorLawBaseline
          parameters={US_PARAMETERS}
        />
      );

      // Then
      // Today's $2,300 is the bill's own value, not the law before it.
      expect(cellRows()).toEqual([
        ['—', '$2,200', 'Jan 1, 2025', 'Dec 31, 2025'],
        ['—', '$2,300', 'Jan 1, 2026', 'No end date'],
      ]);
      expect(screen.getByText(/compare them with the law before the bill/)).toBeInTheDocument();
    });

    test('given a value from mid-year then the law before it is read on that date', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([ENACTED_MID_YEAR_PROVISION], 'After')]}
          recorded={[ENACTED_MID_YEAR_PROVISION]}
          priorLawBaseline
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(cellRows()).toEqual([
        ['$2,000', '$2,200', 'Jan 1, 2026', 'Jun 30, 2026'],
        ['$2,100', '$2,400', 'Jul 1, 2026', 'No end date'],
      ]);
    });

    test("given a value before the law the tracker recorded then it reads the bill run year's law", () => {
      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([ENACTED_EARLIER_VALUE_PROVISION], 'After')]}
          recorded={[ENACTED_EARLIER_VALUE_PROVISION]}
          priorLawBaseline
          parameters={US_PARAMETERS}
        />
      );

      // Then
      // The tracker recorded the law from 2026 only: 2025 reads the run year's, $2,000.
      expect(cellRows()).toEqual([
        ['$2,000', '$2,100', 'Jan 1, 2025', 'Dec 31, 2025'],
        ['$2,000', '$2,200', 'Jan 1, 2026', 'No end date'],
      ]);
    });

    test('given the law before it is recorded then it shows, with no note', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([ENACTED_PROVISION], 'After')]}
          recorded={[ENACTED_PROVISION]}
          priorLawBaseline
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(cellRows()).toEqual([['$2,000', '$2,200', 'Jan 1, 2026', 'No end date']]);
      expect(
        screen.queryByText(/compare them with the law before the bill/)
      ).not.toBeInTheDocument();
    });
  });

  describe("a tracked bill's write-up", () => {
    test('given the tracker wrote up the changes then its rows show them, dated by the parameters they name', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([ENACTED_PROVISION], 'After')]}
          recorded={[ENACTED_PROVISION]}
          billChanges={[TRACKER_CHANGE]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      const name = screen.getByRole('rowheader');
      expect(within(name).getByText('Refundable Child Tax Credit')).toBeInTheDocument();
      expect(
        within(name).getByText('Raises the refundable portion of the credit.')
      ).toBeInTheDocument();
      expect(within(name).getByText('Section 2')).toBeInTheDocument();
      expect(cellRows()).toEqual([['$1,700', '$2,200', 'Jan 1, 2026', 'No end date']]);
    });

    test("given a change that names no parameter then it takes the bill's shared dates", () => {
      // When
      render(
        <PolicyValuesTable
          columns={[provisionsColumn([ENACTED_PROVISION], 'After')]}
          billChanges={[{ ...TRACKER_CHANGE, parameter: undefined }]}
          parameters={US_PARAMETERS}
          status="loading"
        />
      );

      // Then
      // The write-up needs no metadata, so it shows while the parameters load.
      expect(cellRows()).toEqual([['$1,700', '$2,200', 'Jan 1, 2026', 'No end date']]);
    });
  });

  describe('look', () => {
    test("given a long policy name then its column's heading wraps, so the table keeps to its card, while a short one stays on one line", () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'A saved reform with a name long enough to need two lines',
              parameters: [EITC_BASELINE],
            },
            { heading: 'EITC_phase_in_2027_with_full_refundability_v2', parameters: [EITC_REFORM] },
            { heading: 'Your reform', parameters: [CTC_SCHEDULE] },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      // A short name keeps to one line, as before, even when the name column presses on it.
      expect(screen.getByRole('columnheader', { name: 'Your reform' })).toHaveStyle({
        whiteSpace: 'nowrap',
      });
      expect(
        screen.getByRole('columnheader', {
          name: 'A saved reform with a name long enough to need two lines',
        })
      ).toHaveStyle({ whiteSpace: 'normal' });
      // A name without spaces breaks anywhere rather than widen its column.
      const unbroken = screen.getByRole('columnheader', {
        name: 'EITC_phase_in_2027_with_full_refundability_v2',
      });
      expect(unbroken.style.overflowWrap).toBe('anywhere');
      // Current law's heading and the dates' stay on one line.
      expect(screen.getByRole('columnheader', { name: 'Current law' })).toHaveStyle({
        whiteSpace: 'nowrap',
      });
    });

    test('given a table then its rows have no background of their own, so it shows what it sits on', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[{ heading: 'Reform', parameters: [CTC_SCHEDULE] }]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      // The pages' style sheet gives every row a white background.
      for (const row of screen.getAllByRole('row')) {
        expect(row.style.backgroundColor).toBe('transparent');
      }
    });

    test('given one column then the narrow fold shows the new value teal and bold, after current law', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[{ heading: 'Reform', parameters: [CTC_SCHEDULE] }]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      const name = screen.getByRole('rowheader');
      expect(foldLines(name)).toEqual(['$1,700 → $2,000', '$1,800 → $2,500']);
      expect(within(name).getByText('$2,000')).toHaveStyle(NEW_VALUE_STYLE);
      expect(within(name).getByText('$2,500')).toHaveStyle(NEW_VALUE_STYLE);
    });

    test("given a parameter's dated values then its rows sit as close as its name and description, with the cells' padding only above the first and below the last", () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Reform',
              parameters: [
                policyParameter(
                  EITC_MAX_PATH,
                  { startDate: '2026-01-01', endDate: '2026-12-31', value: 2000 },
                  { startDate: '2027-01-01', endDate: '2027-12-31', value: 2500 },
                  fromDate('2028-01-01', 3000)
                ),
              ],
            },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      // The 2 px between rows is the gap between a parameter's name and its description.
      const paddings = screen
        .getAllByRole('row')
        .slice(1)
        .map((row) =>
          within(row)
            .getAllByRole('cell')
            .map((cell) => `${cell.style.paddingTop} ${cell.style.paddingBottom}`)
        );
      expect(paddings).toEqual([
        Array(4).fill(`${spacing.md} 0px`),
        Array(4).fill('2px 0px'),
        Array(4).fill(`2px ${spacing.md}`),
      ]);
    });

    test("given a parameter's dated values then each row but the last asks for no more height than it needs, so a tall name's extra height goes below the last value", () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            {
              heading: 'Reform',
              parameters: [
                policyParameter(
                  EITC_MAX_PATH,
                  { startDate: '2026-01-01', endDate: '2026-12-31', value: 2000 },
                  { startDate: '2027-01-01', endDate: '2027-12-31', value: 2500 },
                  fromDate('2028-01-01', 3000)
                ),
              ],
            },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      // Chrome spreads a spanning name cell's extra height over rows by their heights;
      // a 1 px height on every row but the last gives it all to the last row.
      expect(
        screen
          .getAllByRole('row')
          .slice(1)
          .map((row) => row.style.height)
      ).toEqual(['1px', '1px', '']);
    });

    test('given one dated value then its row keeps the padding above and below', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[{ heading: 'Reform', parameters: [EITC_REFORM] }]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      const cells = within(screen.getAllByRole('row')[1]).getAllByRole('cell');
      expect(cells.map((cell) => `${cell.style.paddingTop} ${cell.style.paddingBottom}`)).toEqual(
        Array(4).fill(`${spacing.md} ${spacing.md}`)
      );
    });

    test('given a baseline and a reform with dates then the narrow fold reads the baseline plain, then the reform teal and bold, then current law in brackets', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            { heading: 'Plan B', parameters: [EITC_BASELINE], comparedWith: true },
            { heading: 'After', parameters: [EITC_REFORM] },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(columnHeadings()).toEqual([
        'Change',
        'Current law',
        'Plan B',
        'After',
        'Start',
        'End',
      ]);
      const name = screen.getByRole('rowheader');
      expect(foldLines(name)).toEqual(['$1,000 → $2,000 (current law: $632)']);
      expect(within(name).getByText('$2,000')).toHaveStyle(NEW_VALUE_STYLE);
      expect(boldTexts(name)).toEqual(['$2,000']);
    });

    test("given a baseline and a reform then the baseline's column is plain, as current law's is, and only the reform's is teal and bold", () => {
      // When
      render(
        <PolicyValuesTable
          columns={[
            { heading: 'Plan B', parameters: [EITC_BASELINE], comparedWith: true },
            { heading: 'After', parameters: [EITC_REFORM] },
          ]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      const [currentLaw, baseline, reform] = within(screen.getAllByRole('row')[1]).getAllByRole(
        'cell'
      );
      expectPlain(currentLaw);
      expectPlain(baseline);
      expect(baseline).toHaveTextContent('$1,000');
      expect(reform).toHaveStyle(NEW_VALUE_STYLE);
    });

    test('given only a baseline it is compared with then its values are plain too', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[{ heading: 'Baseline', parameters: [EITC_BASELINE], comparedWith: true }]}
          parameters={US_PARAMETERS}
        />
      );

      // Then
      expect(boldTexts(screen.getByRole('rowheader'))).toEqual([]);
      expectPlain(within(screen.getAllByRole('row')[1]).getAllByRole('cell')[1]);
    });
  });

  describe('load states', () => {
    test('given the parameters still loading then the rows hold their places, without paths', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[{ heading: 'Reform', parameters: [CTC_SCHEDULE] }]}
          parameters={{}}
          status="loading"
        />
      );

      // Then
      expect(screen.getByRole('status', { name: 'Loading parameter names' })).toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      expect(screen.queryByText(/gov\./)).not.toBeInTheDocument();
    });

    test('given the parameters fail to load then it says so and try again asks again', async () => {
      // Given
      const user = userEvent.setup();
      const onRetry = vi.fn();
      render(
        <PolicyValuesTable
          columns={[{ heading: 'Reform', parameters: [CTC_SCHEDULE] }]}
          status="error"
          onRetry={onRetry}
        />
      );
      expect(screen.getByText('Could not load the parameters')).toBeInTheDocument();

      // When
      await user.click(screen.getByRole('button', { name: 'Try again' }));

      // Then
      expect(onRetry).toHaveBeenCalledOnce();
    });

    test('given no column sets a parameter then the empty text shows', () => {
      // When
      render(
        <PolicyValuesTable
          columns={[{ heading: 'Reform', parameters: [] }]}
          emptyText="No policy changes for this report"
        />
      );

      // Then
      expect(screen.getByText('No policy changes for this report')).toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });

    test('given no columns and no empty text then nothing draws', () => {
      // When
      const { container } = render(<PolicyValuesTable columns={[]} />);

      // Then
      expect(container.textContent).toBe('');
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });
  });

  test('given a title then the table sits in a section under that heading', () => {
    // When
    render(
      <PolicyValuesTable
        title="Policy changes"
        columns={[{ heading: 'After', parameters: [CTC_SCHEDULE] }]}
        parameters={US_PARAMETERS}
      />
    );

    // Then
    const section = screen.getByRole('region', { name: 'Policy changes' });
    expect(within(section).getByRole('heading', { level: 2 })).toHaveTextContent('Policy changes');
    expect(within(section).getByRole('table', { name: 'Policy changes' })).toBeInTheDocument();
  });

  test('given no title then the table is named Parameters, with its headings in order', () => {
    // When
    render(
      <PolicyValuesTable
        columns={[{ heading: 'Your reform', parameters: [CTC_SCHEDULE] }]}
        parameters={US_PARAMETERS}
      />
    );

    // Then
    expect(columnHeadings(screen.getByRole('table', { name: 'Parameters' }))).toEqual([
      'Change',
      'Current law',
      'Your reform',
      'Start',
      'End',
    ]);
  });
});

describe('provisionsColumn', () => {
  test("given provisions then the column holds each one's dated values, or its value from this year", () => {
    // When
    const column = provisionsColumn([US_PROVISION, { path: EITC_MAX_PATH, value: 700 }], 'After');

    // Then
    expect(column).toEqual({
      heading: 'After',
      parameters: [
        { name: US_PROVISION.path, values: US_PROVISION.intervals },
        {
          name: EITC_MAX_PATH,
          values: [{ startDate: `${CURRENT_YEAR}-01-01`, endDate: FOREVER, value: 700 }],
        },
      ],
    });
  });
});

describe('reportPolicyColumns', () => {
  test('given the baseline is current law then only the reform has a column', () => {
    // When
    const columns = reportPolicyColumns({
      baselinePolicyId: '2',
      reformPolicyId: 'reform',
      currentLawPolicyId: '2',
      policies: REPORT_POLICIES,
    });

    // Then
    expect(columns).toEqual([{ heading: 'After', parameters: [CTC_SCHEDULE] }]);
  });

  test('given another baseline then it comes first, then the reform', () => {
    // When
    const columns = reportPolicyColumns({
      baselinePolicyId: 'baseline',
      reformPolicyId: 'reform',
      currentLawPolicyId: '2',
      policies: REPORT_POLICIES,
    });

    // Then
    expect(columns.map((column) => column.heading)).toEqual(['Baseline', 'After']);
    // The report is compared with the baseline: its values show plain.
    expect(columns.map((column) => column.comparedWith ?? false)).toEqual([true, false]);
    expect(columns[0].parameters).toEqual(REPORT_POLICIES[0].parameters);
  });

  test("given the baseline's name then its column is headed with it", () => {
    // When
    const columns = reportPolicyColumns({
      baselinePolicyId: 'baseline',
      reformPolicyId: 'reform',
      currentLawPolicyId: '2',
      policies: REPORT_POLICIES,
      baselineName: 'A smaller credit',
    });

    // Then
    expect(columns.map((column) => column.heading)).toEqual(['A smaller credit', 'After']);
  });

  test('given no reform then only the baseline has a column, and a policy not loaded sets nothing', () => {
    // When
    const columns = reportPolicyColumns({
      baselinePolicyId: 'missing',
      reformPolicyId: null,
      currentLawPolicyId: '2',
      policies: REPORT_POLICIES,
    });

    // Then
    expect(columns).toEqual([{ heading: 'Baseline', parameters: [], comparedWith: true }]);
  });
});

describe('PolicyValuesTable on a published report', () => {
  const table = (
    <PolicyValuesTable
      countryId="us"
      columns={[provisionsColumn([US_PROVISION], 'After')]}
      title="Policy changes"
    />
  );

  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  test('given a title then it is a figure with the table of a research post', () => {
    seedMetadata({
      countryId: 'us',
      parameters: US_PARAMETERS,
      regions: [],
      firstYear: 2025,
      lastYear: 2035,
    });

    render(<InArticle caption="Source: PolicyEngine.">{table}</InArticle>);

    const figure = screen.getByRole('figure', { name: 'Policy changes' });
    expectPostTable(within(figure).getByRole('table'));
    expect(figure.querySelector('figcaption')).toHaveTextContent('Source: PolicyEngine.');
  });

  test("given the app's own page then the table keeps its look", () => {
    seedMetadata({
      countryId: 'us',
      parameters: US_PARAMETERS,
      regions: [],
      firstYear: 2025,
      lastYear: 2035,
    });

    render(table);

    expectAppTable(screen.getByRole('table'));
    expect(screen.queryByRole('figure')).not.toBeInTheDocument();
  });

  test.each([
    ['tw:sm:table-cell', 'tw:@max-[48rem]/article:hidden'],
    ['tw:md:table-cell', 'tw:@max-[62rem]/article:hidden'],
    ['tw:sm:hidden', 'tw:@max-[48rem]/article:block'],
    ['tw:md:hidden', 'tw:@max-[62rem]/article:block'],
  ])(
    "given the publish page's preview, a column narrower than the window, then what %s switches by the window's width %s switches by the column's",
    (windowClass, columnClass) => {
      seedMetadata({
        countryId: 'us',
        parameters: US_PARAMETERS,
        regions: [],
        firstYear: 2025,
        lastYear: 2035,
      });

      const { container } = render(<InArticle>{table}</InArticle>);

      const switched = [...container.querySelectorAll(`[class~="${windowClass}"]`)];
      expect(switched.length).toBeGreaterThan(0);
      switched.forEach((element) => expect(element).toHaveClass(columnClass));
    }
  );
});
