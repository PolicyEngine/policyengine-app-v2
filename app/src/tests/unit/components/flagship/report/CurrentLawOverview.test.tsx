import { render, screen, userEvent, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import CurrentLawOverview from '@/components/flagship/report/CurrentLawOverview';
import type { V3VariablesStatus } from '@/hooks/useV3Variables';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  seedVariableLabels,
  UK_CURRENT_LAW_OUTPUT,
  US_CURRENT_LAW_OUTPUT,
} from '@/tests/fixtures/components/flagship/report/currentLawOverviewMocks';

const variablesStatus = vi.fn<() => V3VariablesStatus>();
vi.mock('@/hooks/useV3Variables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Variables')>()),
  useV3Variables: () => variablesStatus(),
}));

const VARIABLES_READY: V3VariablesStatus = { status: 'ready', message: null, retry: vi.fn() };

function renderOverview({
  output = US_CURRENT_LAW_OUTPUT,
  countryId = 'us',
  onOpenValidation = vi.fn(),
}: {
  output?: SocietyWideReportOutput;
  countryId?: 'us' | 'uk';
  onOpenValidation?: () => void;
} = {}) {
  render(
    <CurrentLawOverview
      output={output}
      countryId={countryId}
      year="2026"
      onOpenValidation={onOpenValidation}
    />,
    countryId
  );
}

/** A group of a table, by the name in its heading row. */
function groupOf(tableName: string, groupName: string): HTMLElement {
  const table = screen.getByRole('table', { name: tableName });
  return within(table).getByRole('columnheader', { name: groupName }).closest('tbody')!;
}

/** Each row of a group as its cells' texts, without the heading row. */
const rowsOf = (group: HTMLElement): string[][] =>
  within(group)
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent ?? ''));

/** The texts of a group's heading row. */
const headingsOf = (group: HTMLElement): string[] =>
  within(group)
    .getAllByRole('columnheader')
    .map((heading) => heading.textContent ?? '');

/** A headline number's text, which its label is under. */
const headlineNumber = (label: string) =>
  screen.getByText(label).previousElementSibling?.textContent;

describe('CurrentLawOverview', () => {
  beforeEach(() => {
    variablesStatus.mockReturnValue(VARIABLES_READY);
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given a US report then its first card shows the households and their net income', () => {
    // When
    renderOverview();

    // Then
    expect(headlineNumber('Households')).toBe('150.0m');
    expect(headlineNumber('Total household net income')).toBe('$18.0tn');
    expect(headlineNumber('Average household net income')).toBe('$120,000');
  });

  test('given the first card is clicked then the Validation tab is asked for', async () => {
    // Given
    const onOpenValidation = vi.fn();
    renderOverview({ onOpenValidation });

    // When
    await userEvent.click(screen.getByRole('button', { name: 'Review validation' }));

    // Then
    expect(onOpenValidation).toHaveBeenCalledOnce();
  });

  test('given a US report then each program is under Taxes or Benefits, with its total and the name the model gives it, capitalized', async () => {
    // Given
    await seedVariableLabels('us', {
      income_tax: 'Federal income tax',
      employee_payroll_tax: 'employee-side payroll tax',
      snap: 'SNAP',
      medicare_cost: 'Medicare cost',
    });

    // When
    renderOverview();

    // Then
    expect(rowsOf(groupOf('Taxes and benefits', 'Taxes'))).toEqual([
      ['Federal income tax', '$2.3tn'],
      ['Employee-side payroll tax', '$905.4bn'],
    ]);
    expect(rowsOf(groupOf('Taxes and benefits', 'Benefits'))).toEqual([
      ['SNAP', '$98.7bn'],
      ['Medicare cost', '$1.0tn'],
    ]);
  });

  test('given a UK report then the tax credits are listed one by one, without the row that adds them up', () => {
    // When
    renderOverview({ output: UK_CURRENT_LAW_OUTPUT, countryId: 'uk' });

    // Then
    expect(headlineNumber('Average household net income')).toBe('£50,000');
    expect(rowsOf(groupOf('Taxes and benefits', 'Taxes'))).toEqual([
      ['income_tax', '£300.0bn'],
      ['ni_employer', '£120.0bn'],
    ]);
    expect(rowsOf(groupOf('Taxes and benefits', 'Benefits'))).toEqual([
      ['working_tax_credit', '£300.0m'],
      ['child_tax_credit', '£600.0m'],
      ['state_pension', '£140.0bn'],
    ]);
  });

  test("given the model's variables still loading then the programs wait for their names", () => {
    // Given
    variablesStatus.mockReturnValue({ ...VARIABLES_READY, status: 'loading' });

    // When
    renderOverview();

    // Then
    expect(screen.getByRole('status', { name: 'Loading program names' })).toBeInTheDocument();
    expect(screen.queryByText('employee_payroll_tax')).not.toBeInTheDocument();
    expect(headlineNumber('Households')).toBe('150.0m');
  });

  test('given a US report then poverty and deep poverty show for everyone, each age group, each sex and each race', () => {
    // When
    renderOverview();

    // Then
    expect(headingsOf(groupOf('Poverty', 'By age'))).toEqual([
      'By age',
      'Poverty rate',
      'Deep poverty rate',
    ]);
    expect(rowsOf(groupOf('Poverty', 'By age'))).toEqual([
      ['All', '13.9%', '3.1%'],
      ['Children', '18.0%', '2.4%'],
      ['Adults 18 to 64', '13.2%', '3.0%'],
      ['Adults 65 and over', '10.9%', '4.4%'],
    ]);
    expect(rowsOf(groupOf('Poverty', 'By gender'))).toEqual([
      ['Male', '13.6%', '3.2%'],
      ['Female', '14.1%', '3.0%'],
    ]);
    // Deep poverty isn't reported by race.
    expect(rowsOf(groupOf('Poverty', 'By race'))).toEqual([
      ['White (non-Hispanic)', '10.5%', '—'],
      ['Black (non-Hispanic)', '22.1%', '—'],
      ['Hispanic', '20.5%', '—'],
      ['Other', '12.6%', '—'],
    ]);
    expect(screen.getByRole('heading', { name: /Supplemental Poverty Measure/ })).toBeVisible();
  });

  test('given a phone-sized page then the poverty columns can fit, as their headings may wrap', () => {
    // When
    renderOverview();

    // Then
    const headings = screen.getAllByText('Deep poverty rate');
    expect(headings.length).toBeGreaterThan(0);
    headings.forEach((heading) => expect(heading).toHaveStyle({ whiteSpace: 'normal' }));
  });

  test("given a UK report then its year, '2026-27', stays on one line", () => {
    // When
    renderOverview({ output: UK_CURRENT_LAW_OUTPUT, countryId: 'uk' });

    // Then
    const years = screen.getAllByText('2026-27');
    expect(years.length).toBeGreaterThan(0);
    years.forEach((year) => expect(year).toHaveStyle({ whiteSpace: 'nowrap' }));
  });

  test('given a UK report then poverty is relative and absolute, before housing costs, with no race rows', () => {
    // When
    renderOverview({ output: UK_CURRENT_LAW_OUTPUT, countryId: 'uk' });

    // Then: API v2 answers relative poverty as `poverty`, and absolute poverty as `deep_poverty`.
    expect(headingsOf(groupOf('Poverty', 'By gender'))).toEqual([
      'By gender',
      'Relative poverty rate',
      'Absolute poverty rate',
    ]);
    expect(rowsOf(groupOf('Poverty', 'By gender'))).toHaveLength(2);
    expect(screen.queryByText('By race')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Poverty · before housing costs' })).toBeVisible();
  });

  test('given a report then its inequality shows the Gini index and the top income shares', () => {
    // When
    renderOverview();

    // Then
    expect(rowsOf(groupOf('Inequality', 'Net income'))).toEqual([
      ['Gini index', '0.475'],
      ['Top 10% share', '36.4%'],
      ['Top 1% share', '9.5%'],
    ]);
  });

  test('given results without some figures then each shows a dash', () => {
    // Given
    const output = {
      ...US_CURRENT_LAW_OUTPUT,
      budget: { ...US_CURRENT_LAW_OUTPUT.budget, households: null },
      detailed_budget: { snap: { baseline: null, reform: null, difference: null, is_tax: false } },
      poverty_by_gender: null,
      inequality: { ...US_CURRENT_LAW_OUTPUT.inequality, gini: null },
    } as unknown as SocietyWideReportOutput;

    // When
    renderOverview({ output });

    // Then
    expect(headlineNumber('Households')).toBe('—');
    expect(headlineNumber('Total household net income')).toBe('$18.0tn');
    expect(headlineNumber('Average household net income')).toBe('—');
    expect(rowsOf(groupOf('Taxes and benefits', 'Benefits'))).toEqual([['snap', '—']]);
    expect(rowsOf(groupOf('Poverty', 'By gender'))).toEqual([
      ['Male', '—', '—'],
      ['Female', '—', '—'],
    ]);
    expect(rowsOf(groupOf('Inequality', 'Net income'))[0]).toEqual(['Gini index', '—']);
  });
});
