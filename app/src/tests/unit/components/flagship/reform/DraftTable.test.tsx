import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  userEvent,
  waitFor,
  within,
} from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import DraftTable from '@/components/flagship/reform/DraftTable';
import { FOREVER } from '@/constants';
import { colors, spacing } from '@/designTokens';
import {
  addDraftProvision,
  clearDraftReform,
  getDraftReform,
  loadProvisionsIntoDraft,
  setDraftProvisionIntervals,
  setDraftYear,
  startDraftReform,
  useDraftReform,
} from '@/libs/draftReform';
import {
  clearProvisionFocus,
  focusProvision,
  useProvisionFocus,
} from '@/libs/flagship/draftEditorFocus';
import { provisionsFromPolicy } from '@/libs/flagship/reportProvenance';
import { selectParameterSearchEntries } from '@/libs/parameterSearch';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { bullets, shownText } from '@/tests/fixtures/components/flagship/bulletedLists';
import {
  CTC_PATH,
  DEDUCTION_PARAMETERS,
  EXEMPTION_PATH,
  JOINT_PATH,
  LIST_PATH,
  NO_LIMIT_PATH,
  PHASE_IN_RATE_PATH,
  seedDeductionMetadata,
  seedMetadata,
  SINGLE_PATH,
} from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import { pointerFocusIsNotVisible } from '@/tests/fixtures/hooks/infoTipOpenStateMocks';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

const CTC = {
  path: CTC_PATH,
  breadcrumb: 'IRS → Credits → Child tax credit → Base amount',
  unit: 'currency-USD',
  baselineValue: 2200,
  value: 2200,
};
/** Current law grows it: $5,000 in 2026, $5,100 in 2027. */
const EXEMPTION = {
  path: EXEMPTION_PATH,
  breadcrumb: 'IRS → Income → Exemption → Amount',
  unit: 'currency-USD',
  baselineValue: 5000,
  value: 5000,
};
const SINGLE = {
  path: SINGLE_PATH,
  breadcrumb: 'IRS → Deductions → Standard → Amount → SINGLE',
  unit: 'currency-USD',
  baselineValue: 16100,
  value: 16100,
};

/** Mirrors real usage: the page passes the live-subscribed draft. */
function TableHarness() {
  const draft = useDraftReform();
  return draft ? <DraftTable draft={draft} /> : null;
}

const provision = (path: string) => getDraftReform()!.provisions.find((p) => p.path === path);
/** A value's number box, by its accessible name. */
const cell = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
/** The opened row's editor. */
const valueEditor = () => within(screen.getByRole('region', { name: 'New value' }));
const textsOf = (elements: HTMLElement[]) => elements.map((element) => element.textContent);
/** The table's row that holds an element. */
const tableRow = (element: HTMLElement) => element.closest('[role="row"]') as HTMLElement;
const rowValue = (path: string) =>
  document.querySelector(`[data-path="${path}"] input`) as HTMLInputElement;

describe('DraftTable', () => {
  beforeEach(() => {
    seedDeductionMetadata();
    clearProvisionFocus();
    clearDraftReform();
    startDraftReform('us', 'manual');
    addDraftProvision('us', CTC);
    addDraftProvision('us', SINGLE);
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  test('given a lone parameter then its row edits the value in place, from the report year on', () => {
    render(<TableHarness />);

    fireEvent.change(rowValue(CTC_PATH), { target: { value: '3000' } });

    expect(provision(CTC_PATH)?.intervals).toEqual([
      { startDate: '2026-01-01', endDate: FOREVER, value: 3000 },
    ]);
    expect(screen.getByText('2026 onward')).toBeInTheDocument();
  });

  test('given a search for the next parameter then it is its own block after the table, not a row of it', () => {
    // Given
    const draft = getDraftReform()!;

    // When
    render(<DraftTable draft={draft} addRow={<p>Search for another parameter</p>} />);

    // Then
    const table = screen.getByText('New value').closest('[class~="tw:@container"]')!;
    const search = screen.getByText('Search for another parameter');
    expect(table).not.toContainElement(search);
    expect(table.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('given a later report year then the row reads and edits from current law in that year', () => {
    // Added while 2026 current law ($5,000) applied, then the report moves to 2027.
    addDraftProvision('us', EXEMPTION);
    setDraftYear(2027);
    render(<TableHarness />);

    expect(rowValue(EXEMPTION_PATH).value).toBe('5100');
    expect(within(tableRow(rowValue(EXEMPTION_PATH))).getByText('$5,100')).toBeInTheDocument();
    expect(screen.queryByText('$5,000')).not.toBeInTheDocument();

    // Raising it by $200 raises it against 2027 current law.
    fireEvent.change(rowValue(EXEMPTION_PATH), { target: { value: '5300' } });
    expect(provision(EXEMPTION_PATH)?.intervals).toEqual([
      { startDate: '2027-01-01', endDate: FOREVER, value: 5300 },
    ]);
  });

  test('given a single value from 2026 and a later report year then the row reads it as its summary', () => {
    // As Ask or a saved reform adds it: one value, no dates, from the current year on.
    addDraftProvision('us', { ...EXEMPTION, value: 6000 });
    setDraftYear(2027);
    render(<TableHarness />);

    // The box would edit from 2027 and split the change in two; the summary opens the editor.
    expect(rowValue(EXEMPTION_PATH)).toBeNull();
    expect(screen.getByRole('button', { name: '$6,000' })).toBeInTheDocument();
  });

  test('given a breakdown member then the row stands for the whole breakdown', () => {
    render(<TableHarness />);

    const open = screen.getByRole('button', { name: 'Open Standard deduction amount' });
    expect(open).toHaveTextContent(/^Standard deduction amount$/);
    expect(within(tableRow(open)).getByText('No values changed yet')).toBeInTheDocument();
  });

  test('given a breakdown of a few members then, closed, it lists each with its current law and a box, and typing in one adds it', () => {
    // Given
    render(<TableHarness />);
    expect(screen.getAllByRole('rowheader').map((name) => name.textContent)).toEqual([
      'Base amount',
      'Standard deduction amount',
      'Single',
      'Joint',
      'Head of household',
    ]);
    const joint = screen.getByLabelText('New value for Standard deduction amount, Joint');
    expect(within(tableRow(joint)).getByText('$32,200')).toBeInTheDocument();

    // When
    fireEvent.change(joint, { target: { value: '35000' } });

    // Then
    expect(provision(JOINT_PATH)?.intervals).toEqual([
      { startDate: '2026-01-01', endDate: FOREVER, value: 35000 },
    ]);
    const heading = screen.getByRole('button', { name: 'Open Standard deduction amount' });
    expect(within(tableRow(heading)).getByText('1 value changed')).toBeInTheDocument();
    expect(within(tableRow(joint)).getByText('2026 onward')).toBeInTheDocument();
  });

  test('given a saved change to a member search leaves out then the closed row names it, with its value and date', () => {
    // Given: current law leaves this status to a formula, so search doesn't offer it
    const survivingSpouse = 'gov.irs.deductions.standard.amount.SURVIVING_SPOUSE';
    seedMetadata({
      countryId: 'us',
      parameters: {
        ...DEDUCTION_PARAMETERS,
        [survivingSpouse]: {
          parameter: survivingSpouse,
          label: 'SURVIVING SPOUSE',
          type: 'parameter',
          unit: 'currency-USD',
          economy: true,
          household: true,
          values: { '2025-01-01': null },
        },
      },
      regions: [],
      firstYear: 2025,
      lastYear: 2027,
    });
    addDraftProvision('us', {
      ...SINGLE,
      path: survivingSpouse,
      baselineValue: null,
      value: 40000,
      intervals: [{ startDate: '2026-01-01', endDate: FOREVER, value: 40000 }],
    });

    // When
    render(<TableHarness />);

    // Then
    const group = tableRow(screen.getByRole('button', { name: 'Open Standard deduction amount' }));
    expect(within(group).getByText(`${survivingSpouse} $40,000`)).toBeInTheDocument();
    expect(within(group).getByText('2026 onward')).toBeInTheDocument();
  });

  describe('given a breakdown of more than 12 members', () => {
    // A size for each of 13 households
    const sizePath = (size: number) => `gov.usda.snap.max_allotment.main.${size}`;
    beforeEach(() => {
      const sizes = Array.from({ length: 13 }, (_, index) => index + 1);
      seedMetadata({
        countryId: 'us',
        parameters: Object.fromEntries(
          sizes.map((size) => [
            sizePath(size),
            {
              parameter: sizePath(size),
              label: String(size),
              type: 'parameter',
              unit: 'currency-USD',
              economy: true,
              household: true,
              values: { '2025-01-01': size * 100 },
            },
          ])
        ),
        regions: [],
        firstYear: 2025,
        lastYear: 2027,
      });
      clearDraftReform();
      startDraftReform('us', 'manual');
      addDraftProvision('us', {
        path: sizePath(2),
        breadcrumb: 'SNAP → Maximum allotment → Main → 2',
        unit: 'currency-USD',
        baselineValue: 200,
        value: 250,
      });
    });

    test('given two members grow with different indexes then the closed row lists both', () => {
      // Given
      const indexedSize = (size: number, growth: string, growthStart = 2027) => ({
        path: sizePath(size),
        breadcrumb: `SNAP → Maximum allotment → Main → ${size}`,
        unit: 'currency-USD',
        baselineValue: 200,
        value: 300,
        intervals: [{ startDate: '2026-01-01', endDate: FOREVER, value: 300 }],
        growth,
        growthStart,
        growthBase: 2026,
      });
      addDraftProvision('us', indexedSize(1, 'gov.bls.cpi.cpi_u'));
      addDraftProvision('us', indexedSize(3, 'gov.ssa.nawi', 2028));

      // When
      render(<TableHarness />);

      // Then
      const group = tableRow(screen.getByRole('button', { name: /^Open / }));
      expect(textsOf(within(group).getAllByRole('listitem'))).toEqual([
        'CPI-U',
        'Average wage index',
      ]);
      // On hover, a growth that starts late says so.
      expect(within(group).getByRole('list').closest('[title]')).toHaveAttribute(
        'title',
        'CPI-U\nAverage wage index, from 2028 on a 2026 base'
      );
      expect(within(group).getByText('2026 onward')).toBeInTheDocument();
    });

    test('then, closed, its one row names what changed', () => {
      // When
      render(<TableHarness />);

      // Then
      expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: '2 $250' })).toBeInTheDocument();
      expect(screen.getByText('2026 onward')).toBeInTheDocument();
    });

    test('then, opened, a filter stands over its rows, in New value and in the year chosen by year', async () => {
      // Given
      const user = userEvent.setup();
      render(<TableHarness />);
      await user.click(screen.getByRole('button', { name: /^Open / }));
      expect(valueEditor().getAllByRole('spinbutton')).toHaveLength(13);

      // When
      await user.click(screen.getByRole('tab', { name: 'By year' }));
      await user.click(screen.getByRole('tab', { name: '2027' }));
      expect(valueEditor().getAllByRole('spinbutton')).toHaveLength(13);
      await user.type(screen.getByLabelText('Filter the values'), '12');

      // Then
      expect(textsOf(valueEditor().getAllByRole('rowheader'))).toEqual(['12']);
      expect(cell('12, 2027')).toHaveValue(1200);
    });

    test('then a pick the filter hides never takes the cursor from the box in use', async () => {
      // Given: the filter leaves the picked size no box to land on
      const user = userEvent.setup();
      render(<TableHarness />);
      await user.click(screen.getByRole('button', { name: /^Open / }));
      await user.type(screen.getByLabelText('Filter the values'), '1');
      act(() => focusProvision(sizePath(2)));

      // When
      await user.clear(screen.getByLabelText('Filter the values'));
      await user.clear(cell('12, 2026'));
      await user.type(cell('12, 2026'), '900');

      // Then
      expect(cell('12, 2026')).toHaveValue(900);
      expect(cell('2, 2026')).toHaveValue(250);
      // Nor does it wait for the next table, such as Build's opened again.
      const { result } = renderHook(() => useProvisionFocus());
      expect(result.current).toBeNull();
    });
  });

  test('given a breakdown by state then each box is named as its row is', async () => {
    // Given
    const user = userEvent.setup();
    const statePath = (code: string) => `gov.aca.family_tier_states.${code}`;
    const codes = ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA', 'HI', 'ID', 'IL'];
    seedMetadata({
      countryId: 'us',
      parameters: Object.fromEntries(
        codes.map((code) => [
          statePath(code),
          {
            parameter: statePath(code),
            label: `Family tier rating states (${code})`,
            type: 'parameter',
            unit: 'bool',
            economy: true,
            household: true,
            values: { '2025-01-01': false },
          },
        ])
      ),
      regions: [],
      firstYear: 2025,
      lastYear: 2027,
    });
    clearDraftReform();
    startDraftReform('us', 'manual');
    addDraftProvision('us', {
      path: statePath('CA'),
      breadcrumb: 'ACA → Family tier states → CA',
      unit: 'bool',
      baselineValue: false,
      value: true,
    });
    render(<TableHarness />);

    // When
    await user.click(screen.getByRole('button', { name: /^Open / }));

    // Then
    expect(screen.getByRole('switch', { name: 'California, 2026' })).toBeChecked();

    // When: its values over a range of dates
    await user.click(screen.getByRole('tab', { name: 'Custom dates' }));

    // Then
    expect(screen.getByRole('switch', { name: /^California, Jan 1, 2026/ })).toBeInTheDocument();
  });

  test('given one value by year then no filter stands over its years, however many', async () => {
    // Given
    const user = userEvent.setup();
    seedMetadata({
      countryId: 'us',
      parameters: {
        [CTC_PATH]: {
          parameter: CTC_PATH,
          label: 'Child tax credit base amount',
          type: 'parameter',
          unit: 'currency-USD',
          economy: true,
          household: true,
          values: { '2025-01-01': 2200 },
        },
      },
      regions: [],
      firstYear: 2025,
      lastYear: 2040,
    });
    render(<TableHarness />);
    await user.click(screen.getByRole('button', { name: 'Open Base amount' }));
    await user.click(screen.getByRole('tab', { name: 'By year' }));

    // When
    for (let more = screen.queryByRole('button', { name: /^Add \d+ years$/ }); more; ) {
      await user.click(more);
      more = screen.queryByRole('button', { name: /^Add \d+ years$/ });
    }

    // Then
    expect(valueEditor().getAllByRole('spinbutton').length).toBeGreaterThan(12);
    expect(screen.queryByLabelText('Filter the values')).not.toBeInTheDocument();
  });

  test('given any width then current law, the new value and when it applies all show, under their headings', () => {
    // When
    render(<TableHarness />);

    // Then
    const table = screen.getByRole('table', { name: 'Parameters' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent)
    ).toEqual(['Parameter', 'Current law', 'New value', 'Effective']);
    expect(table.querySelector('[class*="hidden"]')).toBeNull();
  });

  test('given a breakdown is opened then every member has a row and editing one adds it', async () => {
    const user = userEvent.setup();
    render(<TableHarness />);

    await user.click(screen.getByRole('button', { name: 'Open Standard deduction amount' }));
    // Every column is there before any change, so a first change moves nothing.
    expect(textsOf(valueEditor().getAllByRole('columnheader'))).toEqual([
      'Parameter',
      'Current law',
      'New value',
      'Effective',
    ]);
    expect(valueEditor().queryByText('2026 onward')).not.toBeInTheDocument();
    fireEvent.change(cell('Joint, 2026'), { target: { value: '35000' } });

    // The start stands once, above the members' rows.
    const table = valueEditor().getByRole('table', { name: 'Standard deduction amount' });
    expect(table).not.toContainElement(screen.getByRole('combobox', { name: 'Applies from' }));
    expect(valueEditor().getByText('Applies from')).toBeInTheDocument();
    expect(textsOf(within(table).getAllByRole('rowheader'))).toEqual([
      'Single',
      'Joint',
      'Head of household',
    ]);
    expect(provision(JOINT_PATH)?.intervals).toEqual([
      { startDate: '2026-01-01', endDate: FOREVER, value: 35000 },
    ]);
    const joint = within(tableRow(cell('Joint, 2026')));
    expect(joint.getByText('$32,200')).toBeInTheDocument();
    expect(joint.getByText('2026 onward')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close Standard deduction amount' }));
    // Closed, the row counts what changed, and the member says its value and when.
    expect(screen.getByText('1 value changed')).toBeInTheDocument();
    expect(rowValue(JOINT_PATH)).toHaveValue(35000);
    expect(within(tableRow(rowValue(JOINT_PATH))).getByText('2026 onward')).toBeInTheDocument();
  });

  test('given by year then one year changes alone and the row says so', async () => {
    const user = userEvent.setup();
    render(<TableHarness />);
    await user.click(screen.getByRole('button', { name: 'Open Standard deduction amount' }));

    await user.click(screen.getByRole('tab', { name: 'By year' }));
    // The years stand once, above a row for each member in the chosen one.
    await user.click(
      within(screen.getByRole('group', { name: 'Years shown' })).getByRole('tab', { name: '2027' })
    );
    expect(textsOf(valueEditor().getAllByRole('rowheader'))).toEqual([
      'Single',
      'Joint',
      'Head of household',
    ]);
    expect(cell('Single, 2027').value).toBe('16500');
    fireEvent.change(cell('Single, 2027'), { target: { value: '17000' } });
    const single = within(tableRow(cell('Single, 2027')));
    expect(single.getByText('$16,500')).toBeInTheDocument();
    expect(single.getByText('2027 only')).toBeInTheDocument();

    expect(provision(SINGLE_PATH)?.intervals).toEqual([
      { startDate: '2027-01-01', endDate: '2027-12-31', value: 17000 },
    ]);
    await user.click(screen.getByRole('button', { name: 'Close Standard deduction amount' }));
    expect(screen.getByRole('button', { name: 'Single $17,000' })).toBeInTheDocument();
    expect(screen.getByText('2027 only')).toBeInTheDocument();
  });

  test("given a lone parameter by year then each year has its row, the last running on, and more can be added, up to the model's last", async () => {
    seedDeductionMetadata({ lastYear: 2035 });
    const user = userEvent.setup();
    render(<TableHarness />);
    await user.click(screen.getByRole('button', { name: 'Open Base amount' }));
    await user.click(screen.getByRole('tab', { name: 'By year' }));

    // The year's own name says when its value applies: no Effective beside it.
    expect(textsOf(valueEditor().getAllByRole('columnheader'))).toEqual([
      'Year',
      'Current law',
      'New value',
    ]);
    // Five years to start; the next ones come with a click on a secondary button.
    expect(textsOf(valueEditor().getAllByRole('rowheader'))).toEqual([
      '2026',
      '2027',
      '2028',
      '2029',
      '2030+',
    ]);
    // One value's years are one run of rows, as they are once it is indexed.
    expect(valueEditor().getAllByRole('rowgroup')).toHaveLength(1);
    const addYears = screen.getByRole('button', { name: /^Add \d+ years$/ });
    expect(addYears).toHaveAttribute('data-variant', 'secondary');
    await user.click(addYears);
    fireEvent.change(cell('Child tax credit base amount, 2031'), { target: { value: '18000' } });

    expect(provision(CTC_PATH)?.intervals).toContainEqual(
      expect.objectContaining({ startDate: '2031-01-01', value: 18000 })
    );
    // 2026 to 2035 is the whole model: nothing further to add.
    expect(screen.queryByRole('button', { name: /^Add \d+ years$/ })).not.toBeInTheDocument();
  });

  test('given a lone parameter is opened then its value shows once, under current law', async () => {
    const user = userEvent.setup();
    render(<TableHarness />);

    await user.click(screen.getByRole('button', { name: 'Open Base amount' }));

    // The row's own input gives way to the editor: one input, not two.
    expect(document.querySelectorAll(`[data-path="${CTC_PATH}"] input`)).toHaveLength(1);
    // One row: its start, current law and the new value. The start says when it applies.
    expect(textsOf(valueEditor().getAllByRole('columnheader'))).toEqual([
      'Applies from',
      'Current law',
      'New value',
    ]);
    const row = tableRow(cell('Child tax credit base amount, 2026'));
    expect(row).toContainElement(screen.getByRole('combobox', { name: 'Applies from' }));
    expect(within(row).getByText('$2,200')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'New value' })).toHaveAttribute('data-state', 'active');
  });

  test('given custom dates then every member is set over the same range together', async () => {
    const user = userEvent.setup();
    render(<TableHarness />);
    await user.click(screen.getByRole('button', { name: 'Open Standard deduction amount' }));

    await user.click(screen.getByRole('tab', { name: 'Custom dates' }));
    // The dates stand once, above a row for each member.
    const table = valueEditor().getByRole('table', { name: 'Standard deduction amount' });
    for (const date of ['From: Jan 1, 2026', 'To: Dec 31, 2026']) {
      expect(table).not.toContainElement(screen.getByRole('button', { name: date }));
    }
    const range2026 = 'Jan 1, 2026 – Dec 31, 2026';
    fireEvent.change(cell(`Single, ${range2026}`), { target: { value: '18000' } });
    fireEvent.change(cell(`Joint, ${range2026}`), { target: { value: '36000' } });
    // A value typed for the dates says when it would apply; one left alone says nothing.
    const effectiveOf = (member: string) =>
      within(tableRow(cell(`${member}, ${range2026}`))).queryByText('2026 only');
    expect(effectiveOf('Single')).toBeInTheDocument();
    expect(effectiveOf('Head of household')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add change to 2 values' }));

    const range = { startDate: '2026-01-01', endDate: '2026-12-31' };
    expect(provision(SINGLE_PATH)?.intervals).toEqual([{ ...range, value: 18000 }]);
    expect(provision(JOINT_PATH)?.intervals).toEqual([{ ...range, value: 36000 }]);
    expect(screen.getByText('Joint: 2026 only')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add change' })).toBeDisabled();
  });

  test('given custom dates then a mid-year start with no end is two picks', async () => {
    const user = userEvent.setup();
    render(<TableHarness />);
    await user.click(screen.getByRole('button', { name: 'Open Base amount' }));
    await user.click(screen.getByRole('tab', { name: 'Custom dates' }));

    await user.click(screen.getByRole('button', { name: 'From: Jan 1, 2026' }));
    await user.click(screen.getByRole('button', { name: 'Jul 1, 2026' }));
    await user.click(screen.getByRole('button', { name: 'To: Dec 31, 2026' }));
    await user.click(screen.getByRole('button', { name: 'No end date' }));
    // The dates stand in the value's own row, in its first column.
    const box = cell('Child tax credit base amount, Jul 1, 2026 onward');
    for (const date of ['From: Jul 1, 2026', 'To: No end date']) {
      expect(tableRow(box)).toContainElement(screen.getByRole('button', { name: date }));
    }
    expect(textsOf(valueEditor().getAllByRole('columnheader'))).toEqual([
      'From',
      'Current law',
      'New value',
    ]);
    fireEvent.change(box, { target: { value: '2500' } });
    await user.click(screen.getByRole('button', { name: 'Add change' }));

    expect(provision(CTC_PATH)?.intervals).toEqual([
      { startDate: '2026-07-01', endDate: FOREVER, value: 2500 },
    ]);
    // The open row's Effective, and the editor's list of changes.
    expect(screen.getAllByText('Jul 1, 2026 onward')).toHaveLength(2);
  });

  test('given a click anywhere on a row then it opens and closes, but not from its value box', async () => {
    const user = userEvent.setup();
    render(<TableHarness />);
    const name = screen.getByRole('button', { name: 'Open Base amount' });
    const row = tableRow(name);

    // Its current law, not a control: the row opens.
    await user.click(within(row).getByText('$2,200'));
    expect(screen.getByRole('button', { name: 'Close Base amount' })).toHaveAttribute(
      'aria-expanded',
      'true'
    );

    // Open, the new value reads the same: the first is current law.
    await user.click(within(row).getAllByText('$2,200')[0]);
    expect(screen.getByRole('button', { name: 'Open Base amount' })).toHaveAttribute(
      'aria-expanded',
      'false'
    );

    // The value box keeps its own job.
    await user.click(row.querySelector('input')!);
    expect(screen.getByRole('button', { name: 'Open Base amount' })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
  });

  test('given a row opens then it keeps its columns: current law, the new value and when', async () => {
    const user = userEvent.setup();
    render(<TableHarness />);
    await user.click(screen.getByRole('button', { name: 'Open Base amount' }));
    fireEvent.change(cell('Child tax credit base amount, 2026'), { target: { value: '3000' } });

    const row = tableRow(screen.getByRole('button', { name: 'Close Base amount' }));
    expect(within(row).getByText('$2,200')).toBeInTheDocument();
    // Read-only here: the editor below is where it changes.
    expect(within(row).getByRole('button', { name: '$3,000' })).toBeInTheDocument();
    expect(within(row).queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(row).getByText('2026 onward')).toBeInTheDocument();
  });

  test('given the editor then its historic values come after it, without a description', async () => {
    const user = userEvent.setup();
    render(<TableHarness />);
    await user.click(screen.getByRole('button', { name: 'Open Base amount' }));

    const regions = screen
      .getAllByRole('region')
      .map((region) => region.getAttribute('aria-label'));
    expect(regions).toEqual(['New value', 'Historic values']);
    expect(screen.queryByText('About this parameter')).not.toBeInTheDocument();
    const history = screen.getByRole('button', { name: /show historic values/i });
    await user.click(history);
    expect(history).toHaveAttribute('aria-expanded', 'true');
  });

  test('given a breakdown then its past values can be shown for any member', async () => {
    const user = userEvent.setup();
    render(<TableHarness />);
    await user.click(screen.getByRole('button', { name: 'Open Standard deduction amount' }));

    await user.click(screen.getByRole('button', { name: /show historic values/i }));
    const members = within(screen.getByRole('group', { name: 'Historic values of' }));
    expect(members.getAllByRole('button').map((chip) => chip.textContent)).toEqual([
      'Single',
      'Joint',
      'Head of household',
    ]);
    await user.click(members.getByRole('button', { name: 'Joint' }));

    expect(members.getByRole('button', { name: 'Joint' })).toHaveAttribute('aria-pressed', 'true');
  });

  test("given a breakdown's members to show past values for then their border colours are classes, so their hover border shows (review round 9)", async () => {
    // Given
    const user = userEvent.setup();
    render(<TableHarness />);
    await user.click(screen.getByRole('button', { name: 'Open Standard deduction amount' }));

    // When
    await user.click(screen.getByRole('button', { name: /show historic values/i }));

    // Then: an inline border colour would override the hover class
    const members = within(screen.getByRole('group', { name: 'Historic values of' }));
    for (const chip of members.getAllByRole('button')) {
      expect(chip).toHaveClass('tw:hover:border-primary-500');
      expect(chip).toHaveClass(
        chip.getAttribute('aria-pressed') === 'true'
          ? 'tw:border-primary-500'
          : 'tw:border-border-light'
      );
      expect(chip.style.borderColor).toBe('');
    }
  });

  test("given a breakdown's rows then its member names leave their text colour to classes, so an unfocused name's hover colour shows (review round 10)", async () => {
    // Given
    const user = userEvent.setup();
    render(<TableHarness />);

    // When
    await user.click(screen.getByRole('button', { name: 'Open Standard deduction amount' }));

    // Then: an inline colour would override the hover class
    const names = within(screen.getByRole('region', { name: 'New value' }))
      .getAllByRole('button')
      .filter((button) => button.hasAttribute('aria-pressed'));
    expect(names.length).toBeGreaterThanOrEqual(2);
    for (const name of names) {
      if (name.getAttribute('aria-pressed') === 'true') {
        expect(name).toHaveClass('tw:text-primary-700');
      } else {
        expect(name).toHaveClass('tw:text-text-primary', 'tw:hover:text-primary-700');
      }
      expect(name.style.color).toBe('');
    }
  });

  describe('given a schedule of brackets', () => {
    const PHASE_IN = {
      path: PHASE_IN_RATE_PATH,
      breadcrumb: 'IRS → Credits → EITC → Phase-in rate → Bracket 2 → Amount',
      unit: '/1',
      baselineValue: 0.34,
      value: 0.34,
    };
    const openSchedule = async (user: ReturnType<typeof userEvent.setup>) => {
      addDraftProvision('us', PHASE_IN);
      render(<TableHarness />);
      await user.click(
        screen.getByRole('button', { name: 'Open EITC phase-in rate by number of children' })
      );
    };

    const SCHEDULE = 'EITC phase-in rate by number of children';
    const SECOND_THRESHOLD_PATH = 'gov.irs.credits.eitc.phase_in_rate[1].threshold';
    /** A bracket field's box in the schedule's closed row: "Bracket 2", "rate". */
    const listedBox = (bracket: string, field: string) =>
      screen.getByLabelText(`New value for ${SCHEDULE}, ${bracket}, ${field}`) as HTMLInputElement;
    const listedLabels = () =>
      screen
        .queryAllByLabelText(new RegExp(`^New value for ${SCHEDULE}, `))
        .map((box) => box.getAttribute('aria-label'));
    /** The schedule's own row, which its name button leads. */
    const scheduleRow = () => tableRow(screen.getByRole('button', { name: `Open ${SCHEDULE}` }));
    const fieldRow = (path: string) => tableRow(rowValue(path));

    /** The schedule with a change to each value given, all from another year than the report's. */
    const addLaterChanges = (values: [path: string, value: number][]) =>
      values.forEach(([path, value]) =>
        addDraftProvision('us', {
          ...PHASE_IN,
          path,
          intervals: [{ startDate: '2028-01-01', endDate: FOREVER, value }],
        })
      );

    test('then, closed, each change its boxes cannot edit stands whole on a row of its own', () => {
      // Given
      addLaterChanges([
        ['gov.irs.credits.eitc.phase_in_rate[0].amount', 0.1],
        [PHASE_IN_RATE_PATH, 0.4],
      ]);

      // When
      render(<TableHarness />);

      // Then
      const rate = within(scheduleRow()).getByText('Bracket 2 rate 40%');
      expect(rate.style.display).toBe('block');
      expect(within(scheduleRow()).getByText('Bracket 1 rate 10%')).toBeInTheDocument();
      // No amount is lost to an ellipsis.
      expect(rate.closest('button')!.style.textOverflow).toBe('');
    });

    test('then, closed, more than three changes its boxes cannot edit read as how many', () => {
      // Given
      addLaterChanges([
        ['gov.irs.credits.eitc.phase_in_rate[0].amount', 0.1],
        [PHASE_IN_RATE_PATH, 0.4],
        [SECOND_THRESHOLD_PATH, 2],
        ['gov.irs.credits.eitc.phase_in_rate[0].threshold', 1],
      ]);

      // When
      render(<TableHarness />);

      // Then
      expect(
        within(scheduleRow()).getByRole('button', { name: '4 values changed' })
      ).toBeInTheDocument();
    });

    test('then, closed, a change its boxes cannot edit reads as its bracket, its field and its value', () => {
      // Given: a change that starts in another year than the report's
      addDraftProvision('us', {
        ...PHASE_IN,
        intervals: [{ startDate: '2028-01-01', endDate: FOREVER, value: 0.4 }],
      });

      // When
      render(<TableHarness />);

      // Then: named as its row is, not by the schedule's own name again
      expect(
        within(scheduleRow()).getByRole('button', { name: 'Bracket 2 rate 40%' })
      ).toBeInTheDocument();
      expect(within(scheduleRow()).getByText('2028 onward')).toBeInTheDocument();
    });

    test('then, closed, its row counts its changes and lists every bracket, threshold then rate, each with current law and a box', async () => {
      // Given: one rate in the reform, at current law
      addDraftProvision('us', PHASE_IN);
      const user = userEvent.setup();
      render(<TableHarness />);

      // Then: the schedule's row has a count, not a value or a date
      expect(within(scheduleRow()).getByText('No values changed yet')).toBeInTheDocument();
      expect(within(scheduleRow()).queryByText(/onward/)).not.toBeInTheDocument();
      // Every bracket, in the reform or not, its threshold first
      expect(listedLabels()).toEqual([
        `New value for ${SCHEDULE}, Bracket 1, threshold (children)`,
        `New value for ${SCHEDULE}, Bracket 1, rate`,
        `New value for ${SCHEDULE}, Bracket 2, threshold (children)`,
        `New value for ${SCHEDULE}, Bracket 2, rate`,
      ]);
      expect(
        within(fieldRow(SECOND_THRESHOLD_PATH)).getByText('Threshold (children)')
      ).toBeInTheDocument();
      expect(within(fieldRow(PHASE_IN_RATE_PATH)).getByText('34%')).toBeInTheDocument();
      expect(listedBox('Bracket 2', 'rate')).toBeInTheDocument();

      // When: opened, the same rows edit it in its details instead
      await user.click(screen.getByRole('button', { name: `Open ${SCHEDULE}` }));

      // Then
      expect(listedLabels()).toEqual([]);
      expect(textsOf(valueEditor().getAllByRole('rowheader'))).toEqual([
        'Bracket 1',
        'Threshold (children)',
        'Rate',
        'Bracket 2',
        'Threshold (children)',
        'Rate',
      ]);
    });

    test("then a bracket's name stands over a row for its threshold and one for its rate, at every width", () => {
      // Given
      addDraftProvision('us', PHASE_IN);

      // When
      render(<TableHarness />);

      // Then: the name once, and each field in a row of its own
      expect(screen.getAllByText('Bracket 2')).toHaveLength(1);
      const bracket = within(screen.getByRole('rowgroup', { name: 'Bracket 2' }));
      expect(bracket.getAllByRole('rowheader').map((name) => name.textContent)).toEqual([
        'Bracket 2',
        'Threshold (children)',
        'Rate',
      ]);
      expect(fieldRow(SECOND_THRESHOLD_PATH)).not.toBe(fieldRow(PHASE_IN_RATE_PATH));
    });

    test('then a value typed into a bracket field the reform leaves out adds it from the report year, tinted and dated, and the count follows', () => {
      // Given
      addDraftProvision('us', PHASE_IN);
      render(<TableHarness />);
      expect(provision(SECOND_THRESHOLD_PATH)).toBeUndefined();

      // When
      fireEvent.change(listedBox('Bracket 2', 'threshold (children)'), { target: { value: '2' } });

      // Then
      expect(provision(SECOND_THRESHOLD_PATH)?.intervals).toEqual([
        { startDate: '2026-01-01', endDate: FOREVER, value: 2 },
      ]);
      expect(within(scheduleRow()).getByText('1 value changed')).toBeInTheDocument();
      expect(within(scheduleRow()).queryByText(/onward/)).not.toBeInTheDocument();
      expect(within(fieldRow(SECOND_THRESHOLD_PATH)).getByText('2026 onward')).toBeInTheDocument();
      expect(rowValue(SECOND_THRESHOLD_PATH).closest('[data-path]')).toHaveStyle({
        background: colors.primary[50],
      });
      // An untouched field stays plain
      expect(within(fieldRow(PHASE_IN_RATE_PATH)).queryByText(/onward/)).not.toBeInTheDocument();
    });

    test("then a bracket whose amount's label only repeats the schedule's name lists by its number", () => {
      // Given: each amount labelled as the Child Tax Credit's are, "<schedule> (tier 1 amount)"
      const relabelled = (index: number) => {
        const path = `gov.irs.credits.eitc.phase_in_rate[${index}].amount`;
        const parameter = DEDUCTION_PARAMETERS[path as keyof typeof DEDUCTION_PARAMETERS];
        return { [path]: { ...parameter, label: `${SCHEDULE} (tier ${index + 1} amount)` } };
      };
      seedMetadata({
        countryId: 'us',
        parameters: { ...DEDUCTION_PARAMETERS, ...relabelled(0), ...relabelled(1) },
        regions: [],
        firstYear: 2025,
        lastYear: 2027,
      });
      addDraftProvision('us', PHASE_IN);
      render(<TableHarness />);

      // Then
      expect(listedLabels()).toEqual([
        `New value for ${SCHEDULE}, Bracket 1, threshold (children)`,
        `New value for ${SCHEDULE}, Bracket 1, rate`,
        `New value for ${SCHEDULE}, Bracket 2, threshold (children)`,
        `New value for ${SCHEDULE}, Bracket 2, rate`,
      ]);
    });

    test('then a schedule whose values change over several periods keeps its one summary row', () => {
      // Given: no growth rule, one rate for 2026 and another from 2027
      addDraftProvision('us', {
        ...PHASE_IN,
        intervals: [
          { startDate: '2026-01-01', endDate: '2026-12-31', value: 0.36 },
          { startDate: '2027-01-01', endDate: FOREVER, value: 0.38 },
        ],
      });
      render(<TableHarness />);

      // Then
      expect(listedLabels()).toEqual([]);
      expect(within(scheduleRow()).queryByText('1 value changed')).not.toBeInTheDocument();
    });

    test('then a click beside the start year does not open the year list', async () => {
      const user = userEvent.setup();
      await openSchedule(user);

      // The start's row is not a label: a label spans the row and opens its list on any click.
      const caption = screen.getByText('Applies from');
      expect(caption.closest('label')).toBeNull();
      await user.click(caption.parentElement!);
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    test('then it opens to its brackets, each with a row for its threshold and one for its rate, never side by side', async () => {
      const user = userEvent.setup();
      await openSchedule(user);

      const bracket = within(valueEditor().getByRole('rowgroup', { name: 'Bracket 2' }));
      expect(textsOf(bracket.getAllByRole('rowheader'))).toEqual([
        'Bracket 2',
        'Threshold (children)',
        'Rate',
      ]);
      expect(textsOf(valueEditor().getAllByRole('columnheader'))).toEqual([
        'Parameter',
        'Current law',
        'New value',
        'Effective',
      ]);
      fireEvent.change(cell('Bracket 2 · rate, 2026'), { target: { value: '36' } });

      expect(provision(PHASE_IN_RATE_PATH)?.intervals).toEqual([
        { startDate: '2026-01-01', endDate: FOREVER, value: 0.36 },
      ]);
      const rate = within(tableRow(cell('Bracket 2 · rate, 2026')));
      expect(rate.getByText('34%')).toBeInTheDocument();
      expect(rate.getByText('2026 onward')).toBeInTheDocument();
    });

    test('then by year shows one year at a time, and a year changes alone', async () => {
      const user = userEvent.setup();
      await openSchedule(user);

      await user.click(screen.getByRole('tab', { name: 'By year' }));
      await user.click(screen.getByRole('tab', { name: '2028' }));
      fireEvent.change(cell('Bracket 2 · rate, 2028'), { target: { value: '40' } });

      expect(provision(PHASE_IN_RATE_PATH)?.intervals).toEqual([
        { startDate: '2028-01-01', endDate: '2028-12-31', value: 0.4 },
      ]);
    });

    test('then by year offers more years as a secondary button of its own beside the year control, which adds them to the control and changes nothing (audit 20, visual review)', async () => {
      // Given
      seedDeductionMetadata({ lastYear: 2035 });
      const user = userEvent.setup();
      await openSchedule(user);
      await user.click(screen.getByRole('tab', { name: 'By year' }));
      const yearControl = screen.getByRole('group', { name: 'Years shown' });
      expect(within(yearControl).queryByRole('tab', { name: '2031' })).not.toBeInTheDocument();
      const intervalsBefore = provision(PHASE_IN_RATE_PATH)?.intervals;
      // Offered once, outside the control: not one of its options.
      const addYears = screen.getByRole('button', { name: /^Add \d+ years$/ });
      expect(screen.getAllByRole('button', { name: /^Add \d+ years$/ })).toHaveLength(1);
      expect(yearControl).not.toContainElement(addYears);
      expect(addYears).toHaveAttribute('data-variant', 'secondary');

      // When
      await user.click(addYears);

      // Then: the control holds the years added
      expect(within(yearControl).getByRole('tab', { name: '2031' })).toBeInTheDocument();
      expect(within(yearControl).getByRole('tab', { name: '2035+' })).toBeInTheDocument();
      expect(provision(PHASE_IN_RATE_PATH)?.intervals).toEqual(intervalsBefore);
    });

    test('then on a phone the year control is as tall as its options, and its more-years button as tall as the control', async () => {
      // Given
      seedDeductionMetadata({ lastYear: 2035 });
      const user = userEvent.setup();
      await openSchedule(user);

      // When
      await user.click(screen.getByRole('tab', { name: 'By year' }));

      // Then: the shell makes a segmented control 48px tall on a phone (h-12).
      const yearControl = screen.getByRole('group', { name: 'Years shown' });
      expect(yearControl).toHaveClass('tw:max-sm:h-12');
      expect(screen.getByRole('button', { name: /^Add \d+ years$/ })).toHaveClass(
        'tw:h-7',
        'tw:max-sm:h-12'
      );
    });

    test('then custom dates set the schedule over one range', async () => {
      const user = userEvent.setup();
      await openSchedule(user);

      await user.click(screen.getByRole('tab', { name: 'Custom dates' }));
      fireEvent.change(cell('Bracket 2 · rate, Jan 1, 2026 – Dec 31, 2026'), {
        target: { value: '38' },
      });
      await user.click(screen.getByRole('button', { name: 'Add change' }));

      expect(provision(PHASE_IN_RATE_PATH)?.intervals).toEqual([
        { startDate: '2026-01-01', endDate: '2026-12-31', value: 0.38 },
      ]);
    });
  });

  describe('given a value set from one year on', () => {
    beforeEach(() => {
      // Radix Select scrolls its options and captures the pointer, which jsdom lacks.
      Element.prototype.scrollIntoView ??= vi.fn();
      Element.prototype.hasPointerCapture ??= vi.fn(() => false);
    });

    /** What a value is indexed to: the link under "Indexed to" that opens its indexing. */
    const indexLink = (value: string) =>
      screen.getByRole('button', { name: new RegExp(`: edit indexing of ${value}$`) });

    /** Picks an option in one of the indexing pop-up's menus. */
    const pick = async (user: ReturnType<typeof userEvent.setup>, menu: string, option: string) => {
      await user.click(screen.getByRole('combobox', { name: menu }));
      await user.click(await screen.findByRole('option', { name: option }));
    };

    test('then an unindexed amount opens as one value, and the Indexed mode grows it', async () => {
      const user = userEvent.setup();
      render(<TableHarness />);
      await user.click(screen.getByRole('button', { name: 'Open Base amount' }));

      expect(screen.getByRole('tab', { name: 'New value' })).toHaveAttribute(
        'data-state',
        'active'
      );
      // One value is one box: no later years, no indexing row.
      expect(screen.queryByLabelText('Child tax credit base amount, 2027')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /edit indexing/i })).not.toBeInTheDocument();

      await user.click(screen.getByRole('tab', { name: 'Indexed' }));
      expect(indexLink('Child tax credit base amount')).toHaveTextContent(/^CPI-U$/);
      fireEvent.change(cell('Child tax credit base amount, 2026'), { target: { value: '3000' } });

      // CPI-U runs to 2028, a year past the model's: the value grows to then.
      expect(provision(CTC_PATH)?.intervals).toEqual([
        { startDate: '2026-01-01', endDate: '2026-12-31', value: 3000 },
        { startDate: '2027-01-01', endDate: '2027-12-31', value: 3090 },
        { startDate: '2028-01-01', endDate: FOREVER, value: 3180 },
      ]);
      await user.click(screen.getByRole('button', { name: 'Close Base amount' }));
      const closedRow = within(tableRow(screen.getByRole('button', { name: 'Open Base amount' })));
      expect(closedRow.getByText('CPI-U')).toBeInTheDocument();
      expect(closedRow.getByText('2026 onward')).toBeInTheDocument();
    });

    test('then choosing Indexed grows an amount still at current law', async () => {
      const user = userEvent.setup();
      render(<TableHarness />);
      await user.click(screen.getByRole('button', { name: 'Open Base amount' }));

      await user.click(screen.getByRole('tab', { name: 'Indexed' }));

      // Indexing a flat amount is itself the change: 2,200 × 1.03.
      expect(provision(CTC_PATH)?.intervals).toEqual([
        { startDate: '2026-01-01', endDate: '2026-12-31', value: 2200 },
        { startDate: '2027-01-01', endDate: '2027-12-31', value: 2266 },
        { startDate: '2028-01-01', endDate: FOREVER, value: 2332 },
      ]);
      expect(screen.getByLabelText('Child tax credit base amount, 2027')).toHaveTextContent(
        '$2,266'
      );
    });

    test('then back to one value, an amount never edited returns to current law', async () => {
      const user = userEvent.setup();
      render(<TableHarness />);
      await user.click(screen.getByRole('button', { name: 'Open Base amount' }));

      await user.click(screen.getByRole('tab', { name: 'Indexed' }));
      await user.click(screen.getByRole('tab', { name: 'New value' }));

      expect(provision(CTC_PATH)?.intervals).toBeUndefined();
      expect(provision(CTC_PATH)?.growth).toBeUndefined();
    });

    test('then back to one value, an edited amount holds from its year', async () => {
      const user = userEvent.setup();
      render(<TableHarness />);
      await user.click(screen.getByRole('button', { name: 'Open Base amount' }));

      await user.click(screen.getByRole('tab', { name: 'Indexed' }));
      fireEvent.change(cell('Child tax credit base amount, 2026'), { target: { value: '3000' } });
      await user.click(screen.getByRole('tab', { name: 'New value' }));

      const intervals = provision(CTC_PATH)?.intervals ?? [];
      expect(intervals.at(-1)).toMatchObject({ endDate: FOREVER, value: 3000 });
      expect(intervals.every((interval) => interval.value === 3000)).toBe(true);
    });

    test("then an amount current law indexes opens as a new value; Indexed starts at current law's rate", async () => {
      const user = userEvent.setup();
      addDraftProvision('us', {
        path: EXEMPTION_PATH,
        breadcrumb: 'IRS → Income → Exemption → Amount',
        unit: 'currency-USD',
        baselineValue: 5000,
        value: 5000,
      });
      render(<TableHarness />);
      await user.click(screen.getByRole('button', { name: 'Open Amount' }));

      // A new value holds as set unless Indexed is chosen.
      expect(screen.getByRole('tab', { name: 'New value' })).toHaveAttribute(
        'data-state',
        'active'
      );
      await user.click(screen.getByRole('tab', { name: 'Indexed' }));
      // What it is indexed to stands in its row, not as a button or a row of its own.
      expect(screen.queryByRole('button', { name: 'Edit indexing' })).not.toBeInTheDocument();
      expect(screen.queryByRole('rowheader', { name: 'Indexing' })).not.toBeInTheDocument();
      fireEvent.change(cell('Personal exemption amount, 2026'), { target: { value: '6000' } });

      // 6,000 grows as 5,000 → 5,100 does (2%) to 6,120, then rounds down
      // to $100, the step current law's projected values all land on — and
      // goes on growing to 2029, as far as current law projects it.
      expect(provision(EXEMPTION_PATH)?.intervals).toEqual([
        { startDate: '2026-01-01', endDate: '2026-12-31', value: 6000 },
        { startDate: '2027-01-01', endDate: '2027-12-31', value: 6100 },
        { startDate: '2028-01-01', endDate: '2028-12-31', value: 6200 },
        { startDate: '2029-01-01', endDate: FOREVER, value: 6300 },
      ]);
      expect(indexLink('Personal exemption amount')).toHaveTextContent(/^Current law's rate$/);
      await user.click(indexLink('Personal exemption amount'));
      expect(screen.getByRole('combobox', { name: 'Indexing' })).toHaveTextContent(
        "Current law's rate"
      );
      // The formula reads in the pop-up.
      expect(screen.getByText(/grows at current law's rate from 2026/)).toBeInTheDocument();
      // For a parameter with one value, "None" is the New value mode, and there are no others to index.
      expect(screen.queryByRole('combobox', { name: 'Apply to' })).not.toBeInTheDocument();
      await user.click(screen.getByRole('combobox', { name: 'Indexing' }));
      expect(screen.queryByRole('option', { name: 'None' })).not.toBeInTheDocument();
    });

    test('then a new value can start in a later year, the years before at current law', async () => {
      const user = userEvent.setup();
      render(<TableHarness />);
      await user.click(screen.getByRole('button', { name: 'Open Base amount' }));
      fireEvent.change(cell('Child tax credit base amount, 2026'), { target: { value: '3000' } });

      await pick(user, 'Applies from', '2027');

      // 2026 is current law again; the 3,000 runs from 2027.
      expect(provision(CTC_PATH)?.intervals).toEqual([
        { startDate: '2027-01-01', endDate: FOREVER, value: 3000 },
      ]);
      expect(screen.getByLabelText('Child tax credit base amount, 2027')).toBeInTheDocument();

      // Closed, the row reads the new value and its start, not a 2026 box at current law.
      await user.click(screen.getByRole('button', { name: 'Close Base amount' }));
      expect(screen.getByRole('button', { name: '$3,000' })).toBeInTheDocument();
      expect(screen.getByText('2027 onward')).toBeInTheDocument();
    });

    test('then a new value can start before the report year, read in that year', async () => {
      const user = userEvent.setup();
      render(<TableHarness />);
      await user.click(screen.getByRole('button', { name: 'Open Base amount' }));
      fireEvent.change(cell('Child tax credit base amount, 2026'), { target: { value: '3000' } });

      await pick(user, 'Applies from', '2025');

      expect(provision(CTC_PATH)?.intervals).toEqual([
        { startDate: '2025-01-01', endDate: FOREVER, value: 3000 },
      ]);
      // The column is 2025, against current law in 2025.
      expect(screen.getByLabelText('Child tax credit base amount, 2025')).toBeInTheDocument();
      expect(
        within(screen.getByRole('region', { name: 'New value' })).getByText('$2,000')
      ).toBeInTheDocument();

      // Closed, the row reads its summary, not a 2026 box that would split it.
      await user.click(screen.getByRole('button', { name: 'Close Base amount' }));
      expect(screen.getByRole('button', { name: '$3,000' })).toBeInTheDocument();
      expect(screen.getByText('2025 onward')).toBeInTheDocument();
    });

    test('then a value set before indexing existed opens as one value', async () => {
      const user = userEvent.setup();
      addDraftProvision('us', {
        path: EXEMPTION_PATH,
        breadcrumb: 'IRS → Income → Exemption → Amount',
        unit: 'currency-USD',
        baselineValue: 5000,
        value: 6000,
      });
      render(<TableHarness />);
      await user.click(screen.getByRole('button', { name: 'Open Amount' }));

      expect(screen.getByRole('tab', { name: 'New value' })).toHaveAttribute(
        'data-state',
        'active'
      );
    });

    test('then the years after preview what the indexing makes of it', async () => {
      const user = userEvent.setup();
      render(<TableHarness />);
      await user.click(screen.getByRole('button', { name: 'Open Base amount' }));
      await user.click(screen.getByRole('tab', { name: 'Indexed' }));

      fireEvent.change(cell('Child tax credit base amount, 2026'), { target: { value: '3000' } });

      // CPI-U goes 100 → 103 from 2026 to 2027, the model's last year here.
      const laterYear = screen.getByLabelText('Child tax credit base amount, 2027');
      expect(laterYear).toHaveTextContent('$3,090');
      // It reads as the row under the box: its year, current law then and the value, as text.
      expect(textsOf(within(tableRow(laterYear)).getAllByRole('cell'))).toEqual([
        '$2,200',
        '$3,090',
        '',
      ]);
      expect(within(tableRow(laterYear)).getByRole('rowheader')).toHaveTextContent('2027+');
      expect(textsOf(valueEditor().getAllByRole('columnheader'))).toEqual([
        'Applies from',
        'Current law',
        'New value',
        'Indexed to',
      ]);
      // The formula reads in the pop-up that the index opens.
      await user.click(indexLink('Child tax credit base amount'));
      expect(
        screen.getByText('From 2027: $3,000 × CPI-U that year ÷ CPI-U in 2026.')
      ).toBeInTheDocument();
    });

    test('then an indexed breakdown shows the year chosen above its rows, with boxes in its start year only', async () => {
      // Given
      const user = userEvent.setup();
      render(<TableHarness />);
      await user.click(screen.getByRole('button', { name: 'Open Standard deduction amount' }));
      await user.click(screen.getByRole('tab', { name: 'Indexed' }));
      fireEvent.change(cell('Single, 2026'), { target: { value: '20000' } });
      const table = valueEditor().getByRole('table', { name: 'Standard deduction amount' });
      const years = within(screen.getByRole('group', { name: 'Years shown' }));
      expect(textsOf(years.getAllByRole('tab'))).toEqual(['2026', '2027+']);
      expect(table).toContainElement(indexLink('Single'));
      expect(within(table).getAllByRole('spinbutton')).toHaveLength(3);

      // When
      await user.click(years.getByRole('tab', { name: '2027+' }));

      // Then
      expect(valueEditor().queryByRole('spinbutton')).not.toBeInTheDocument();
      const single = screen.getByLabelText('Single, 2027');
      expect(single).toHaveTextContent('$20,600');
      expect(textsOf(within(table).getAllByRole('columnheader'))).toEqual([
        'Parameter',
        'Current law',
        'New value',
        'Indexed to',
        'Effective',
      ]);
      expect(textsOf(within(tableRow(single)).getAllByRole('cell')).slice(2)).toEqual([
        'CPI-U',
        '2026 onward',
      ]);
      // No year is added here: the model's last one ends them.
      expect(screen.queryByRole('button', { name: /^Add \d+ years$/ })).not.toBeInTheDocument();

      // When: another tab, whose first year shows again
      await user.click(screen.getByRole('tab', { name: 'By year' }));

      // Then
      expect(cell('Single, 2026')).toBeInTheDocument();
    });

    test('then a pick while an indexed breakdown shows a later year lands on its box, in the start year', async () => {
      // Given: a later year's values are text
      const user = userEvent.setup();
      render(<TableHarness />);
      await user.click(screen.getByRole('button', { name: 'Open Standard deduction amount' }));
      await user.click(screen.getByRole('tab', { name: 'Indexed' }));
      await user.click(screen.getByRole('tab', { name: '2027+' }));

      // When: search adds the member it finds, and moves to it
      act(() => {
        addDraftProvision('us', {
          ...SINGLE,
          path: JOINT_PATH,
          baselineValue: 32200,
          value: 32200,
        });
        focusProvision(JOINT_PATH);
      });

      // Then
      expect(cell('Joint, 2026')).toHaveFocus();

      // When: another member's box is typed in, it keeps the cursor
      await user.clear(cell('Single, 2026'));
      await user.type(cell('Single, 2026'), '25000');

      // Then
      expect(cell('Single, 2026')).toHaveValue(25000);
      expect(cell('Joint, 2026')).toHaveValue(32200);
    });

    test('then the pop-up shows the start and base years', async () => {
      const user = userEvent.setup();
      addDraftProvision('us', {
        path: EXEMPTION_PATH,
        breadcrumb: 'IRS → Income → Exemption → Amount',
        unit: 'currency-USD',
        baselineValue: 5000,
        value: 5000,
      });
      render(<TableHarness />);
      await user.click(screen.getByRole('button', { name: 'Open Amount' }));
      await user.click(screen.getByRole('tab', { name: 'Indexed' }));
      fireEvent.change(cell('Personal exemption amount, 2026'), { target: { value: '6000' } });

      // The model runs to 2027 here, so 2027 is the only later start.
      await user.click(indexLink('Personal exemption amount'));
      expect(screen.getByRole('combobox', { name: 'Indexing starts' })).toHaveTextContent('2027');
      expect(screen.getByRole('combobox', { name: 'Base year' })).toHaveTextContent('2026');
      expect(provision(EXEMPTION_PATH)).toMatchObject({ growthStart: 2027, growthBase: 2026 });
    });

    test('then the rounding can change, and the values follow on Apply', async () => {
      const user = userEvent.setup();
      render(<TableHarness />);
      await user.click(screen.getByRole('button', { name: 'Open Base amount' }));
      await user.click(screen.getByRole('tab', { name: 'Indexed' }));
      fireEvent.change(cell('Child tax credit base amount, 2026'), { target: { value: '3000' } });

      await user.click(indexLink('Child tax credit base amount'));
      await pick(user, 'Rounding step', '$50');
      await pick(user, 'Rounding', 'down to');
      await user.click(screen.getByRole('button', { name: 'Apply' }));

      // 3,000 × 1.03 = 3,090, down to a multiple of $50.
      expect(provision(CTC_PATH)?.intervals?.[1]).toMatchObject({ value: 3050 });
      expect(provision(CTC_PATH)).toMatchObject({ growthRoundTo: 50, growthRound: 'down' });
      await user.click(indexLink('Child tax credit base amount'));
      expect(
        screen.getByText(
          'From 2027: $3,000 × CPI-U that year ÷ CPI-U in 2026, rounded down to a multiple of $50.'
        )
      ).toBeInTheDocument();
    });

    test('then cancelling the pop-up changes nothing', async () => {
      const user = userEvent.setup();
      render(<TableHarness />);
      await user.click(screen.getByRole('button', { name: 'Open Base amount' }));
      await user.click(screen.getByRole('tab', { name: 'Indexed' }));

      await user.click(indexLink('Child tax credit base amount'));
      await pick(user, 'Rounding step', '$50');
      await pick(user, 'Rounding', 'down to');
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(provision(CTC_PATH)?.intervals?.[1]).toMatchObject({ value: 2266 });
    });

    describe('given a breakdown whose values are indexed', () => {
      const CPI_U = 'gov.bls.cpi.cpi_u';
      const WAGE_INDEX = 'gov.ssa.nawi';
      /** What each value of the open breakdown is indexed to, by its name. */
      const indexesShown = () =>
        Object.fromEntries(
          screen
            .getAllByRole('button', { name: /: edit indexing of / })
            .map((link) => [
              within(tableRow(link)).getByRole('rowheader').textContent,
              link.textContent,
            ])
        );
      const growths = () =>
        Object.fromEntries(getDraftReform()!.provisions.map(({ path, growth }) => [path, growth]));

      /** Single and Joint where current law indexes them: it has a value for each later year. */
      const INDEXED_BY_CURRENT_LAW: ParameterMetadataCollection = Object.fromEntries(
        [SINGLE_PATH, JOINT_PATH].map((path) => {
          const parameter = (DEDUCTION_PARAMETERS as ParameterMetadataCollection)[path];
          const amount = Number(parameter.values?.['2026-01-01']);
          const values = Object.fromEntries(
            [0, 1, 2, 3].map((later) => [`${2026 + later}-01-01`, amount + later * 350])
          );
          return [path, { ...parameter, values }];
        })
      );

      /** Opens the standard deduction in Indexed; by default current law indexes none of its values. */
      const openIndexed = async (
        user: ReturnType<typeof userEvent.setup>,
        parameters: ParameterMetadataCollection = {}
      ) => {
        seedMetadata({
          countryId: 'us',
          parameters: {
            ...DEDUCTION_PARAMETERS,
            [WAGE_INDEX]: {
              ...DEDUCTION_PARAMETERS[CPI_U],
              parameter: WAGE_INDEX,
              label: 'Average wage index',
              values: { '2026-01-01': 100, '2027-01-01': 110, '2028-01-01': 120 },
            },
            ...parameters,
          },
          regions: [],
          firstYear: 2025,
          lastYear: 2027,
        });
        render(<TableHarness />);
        await user.click(screen.getByRole('button', { name: 'Open Standard deduction amount' }));
        await user.click(screen.getByRole('tab', { name: 'Indexed' }));
        fireEvent.change(cell('Single, 2026'), { target: { value: '20000' } });
      };

      test('then each value, changed or not, links what it is indexed to', async () => {
        // Given
        const user = userEvent.setup();

        // When
        await openIndexed(user);

        // Then
        const shown = { Single: 'CPI-U', Joint: 'None', 'Head of household': 'None' };
        expect(indexesShown()).toEqual(shown);
        expect(indexLink('Joint')).toHaveStyle({ color: colors.primary[700] });

        // When
        await user.click(screen.getByRole('tab', { name: '2027+' }));

        // Then
        expect(indexesShown()).toEqual(shown);
      });

      test('then a link changes the indexing of its own value', async () => {
        // Given
        const user = userEvent.setup();
        await openIndexed(user);

        // When
        await user.click(indexLink('Joint'));
        await pick(user, 'Indexing', 'Average wage index');
        await user.click(screen.getByRole('button', { name: 'Apply' }));

        // Then: 32,200 × 1.1
        expect(indexesShown()).toEqual({
          Single: 'CPI-U',
          Joint: 'Average wage index',
          'Head of household': 'None',
        });
        expect(provision(JOINT_PATH)?.intervals?.[1]).toMatchObject({ value: 35420 });
        expect(growths()).toMatchObject({ [SINGLE_PATH]: CPI_U, [JOINT_PATH]: WAGE_INDEX });
      });

      /** The info icon beside one of the pop-up's choices. */
      const infoBeside = (label: string) =>
        within(within(popUp()).getByText(label).parentElement!).getByRole('button');
      const popUp = () => screen.getByRole('dialog', { name: 'Indexing' });

      test('then an info icon beside each choice of the pop-up explains it', async () => {
        // Given
        const user = userEvent.setup();
        await openIndexed(user);
        await user.click(indexLink('Single'));

        for (const [label, words] of [
          ['Grow with', 'What makes the amount change after 2026.'],
          ['Starting', 'The first year the amount changes.'],
          ['Base year', 'this amount is 5% above its 2026 value, before rounding.'],
          ['Rounding', 'How each indexed amount is rounded.'],
          [
            'Apply to',
            'Whether only the amount you clicked is indexed like this, or every amount of this parameter.',
          ],
        ]) {
          // When
          await user.hover(infoBeside(label));

          // Then
          expect(await screen.findByRole('tooltip')).toHaveTextContent(words);

          // When
          await user.unhover(infoBeside(label));

          // Then
          await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
        }
      });

      describe('with the "Grow with" menu open', () => {
        const EXPLANATIONS = {
          None: 'The amount stays the same every year.',
          'CPI-U': 'Prices paid by all urban consumers: the usual measure of US inflation.',
          'Average wage index':
            "Average US wages. Social Security's limit on taxable earnings rises with it. It usually rises faster than prices.",
        };
        const row = (index: string) => screen.getByRole('option', { name: index });
        const explanations = () => screen.queryAllByRole('tooltip').map((tip) => tip.textContent);

        const openMenu = async (user: ReturnType<typeof userEvent.setup>) => {
          await openIndexed(user);
          await user.click(indexLink('Single'));
          await user.click(within(popUp()).getByRole('combobox', { name: 'Indexing' }));
        };

        test('then each index has an icon beside it that explains that index alone', async () => {
          // Given
          pointerFocusIsNotVisible();
          const user = userEvent.setup();
          await openMenu(user);
          expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(
            Object.keys(EXPLANATIONS)
          );

          for (const [index, explanation] of Object.entries(EXPLANATIONS)) {
            // When
            const icon = within(row(index)).getByRole('button', { name: explanation });
            await user.hover(icon);

            // Then
            expect(explanations()).toEqual([explanation]);
            expect(row(index)).toHaveAttribute('aria-describedby', icon.id);
          }
        });

        test.each(['MouseLeft', 'TouchA'])(
          'then pressing an icon (%s) keeps its explanation open and picks nothing',
          async (pointer) => {
            // Given
            pointerFocusIsNotVisible();
            const user = userEvent.setup();
            await openMenu(user);

            // When
            await user.pointer({
              keys: `[${pointer}]`,
              target: within(row('Average wage index')).getByRole('button'),
            });

            // Then
            expect(explanations()).toEqual([EXPLANATIONS['Average wage index']]);
            expect(row('CPI-U')).toHaveAttribute('data-state', 'checked');

            // When
            await user.pointer({
              keys: `[${pointer}]`,
              target: within(row('None')).getByRole('button'),
            });

            // Then
            expect(explanations()).toEqual([EXPLANATIONS.None]);
          }
        );

        test('then an explanation stays open while the mouse moves onto it', async () => {
          // Given
          pointerFocusIsNotVisible();
          const user = userEvent.setup();
          await openMenu(user);
          await user.hover(within(row('CPI-U')).getByRole('button'));

          // When
          await user.hover(screen.getByRole('tooltip'));

          // Then
          expect(explanations()).toEqual([EXPLANATIONS['CPI-U']]);
        });

        test.each(['MouseLeft', 'TouchA'])(
          'then pressing an explanation (%s) closes it and picks nothing (review round 15)',
          async (pointer) => {
            // Given
            pointerFocusIsNotVisible();
            const user = userEvent.setup();
            await openMenu(user);
            const icon = within(row('Average wage index')).getByRole('button');
            await user.pointer({ keys: `[${pointer}]`, target: icon });

            // When
            await user.pointer({ keys: `[${pointer}]`, target: screen.getByRole('tooltip') });

            // Then
            expect(explanations()).toEqual([]);
            expect(row('CPI-U')).toHaveAttribute('data-state', 'checked');
          }
        );

        test('then the mouse on a name explains nothing, even after the arrow keys (review round 15)', async () => {
          // Given
          const user = userEvent.setup();
          await openMenu(user);
          await user.keyboard('{ArrowDown}');
          await waitFor(() => expect(explanations()).toEqual([EXPLANATIONS['Average wage index']]));

          // When
          await user.hover(within(row('None')).getByText('None'));

          // Then
          expect(row('None')).toHaveFocus();
          expect(explanations()).toEqual([]);
        });

        test('then the arrow keys explain the index they reach, and Enter picks it', async () => {
          // Given
          const user = userEvent.setup();
          await openMenu(user);
          await waitFor(() => expect(explanations()).toEqual([EXPLANATIONS['CPI-U']]));

          // When
          await user.keyboard('{ArrowDown}');

          // Then
          await waitFor(() => expect(explanations()).toEqual([EXPLANATIONS['Average wage index']]));

          // When
          await user.keyboard('{Enter}');

          // Then
          expect(screen.queryByRole('option')).not.toBeInTheDocument();
          expect(within(popUp()).getByRole('combobox', { name: 'Indexing' })).toHaveTextContent(
            'Average wage index'
          );
          expect(explanations()).toEqual([]);
        });
      });

      test('then opening the pop-up by keyboard starts on its first menu, with no explanation open', async () => {
        // Given
        const user = userEvent.setup();
        await openIndexed(user);

        // When
        act(() => indexLink('Single').focus());
        await user.keyboard('{Enter}');

        // Then
        expect(within(popUp()).getByRole('combobox', { name: 'Indexing' })).toHaveFocus();
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
      });

      test('then Tab goes round the pop-up, past an explanation it opens (review round 13)', async () => {
        // Given
        const user = userEvent.setup();
        await openIndexed(user);
        act(() => indexLink('Single').focus());
        await user.keyboard('{Enter}');

        // When: back from the first menu to the first icon, which opens its explanation
        await user.tab({ shift: true });

        // Then
        expect(infoBeside('Grow with')).toHaveFocus();
        expect(await screen.findByRole('tooltip')).toBeInTheDocument();

        // When
        await user.tab({ shift: true });

        // Then
        expect(within(popUp()).getByRole('button', { name: 'Apply' })).toHaveFocus();

        // When
        await user.tab();

        // Then
        expect(infoBeside('Grow with')).toHaveFocus();
      });

      test('then Escape closes an open explanation and leaves the pop-up open', async () => {
        // Given
        const user = userEvent.setup();
        await openIndexed(user);
        await user.click(indexLink('Single'));
        await user.click(infoBeside('Rounding'));
        await screen.findByRole('tooltip');

        // When
        await user.keyboard('{Escape}');

        // Then
        await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
        expect(popUp()).toBeInTheDocument();
      });

      test('then "All values" indexes every value alike', async () => {
        // Given
        const user = userEvent.setup();
        await openIndexed(user);

        // When
        await user.click(indexLink('Single'));
        await pick(user, 'Indexing', 'Average wage index');
        await pick(user, 'Apply to', 'All values');
        await user.click(screen.getByRole('button', { name: 'Apply' }));

        // Then
        expect(indexesShown()).toEqual({
          Single: 'Average wage index',
          Joint: 'Average wage index',
          'Head of household': 'Average wage index',
        });
        expect(provision(SINGLE_PATH)?.intervals?.[1]).toMatchObject({ value: 22000 });
        expect(provision(JOINT_PATH)?.intervals?.[1]).toMatchObject({ value: 35420 });
      });

      test('then "None" holds one value while the others grow', async () => {
        // Given
        const user = userEvent.setup();
        await openIndexed(user);
        fireEvent.change(cell('Joint, 2026'), { target: { value: '40000' } });
        expect(indexesShown()).toMatchObject({ Single: 'CPI-U', Joint: 'CPI-U' });

        // When
        await user.click(indexLink('Joint'));
        await pick(user, 'Indexing', 'None');
        await user.click(screen.getByRole('button', { name: 'Apply' }));

        // Then
        expect(indexesShown()).toMatchObject({ Single: 'CPI-U', Joint: 'None' });
        expect(new Set(provision(JOINT_PATH)?.intervals?.map(({ value }) => value))).toEqual(
          new Set([40000])
        );

        // When: a new amount keeps what its row says
        fireEvent.change(cell('Joint, 2026'), { target: { value: '41000' } });

        // Then
        expect(indexesShown()).toMatchObject({ Joint: 'None' });
      });

      test("then applying a value's indexing unchanged adds no change", async () => {
        // Given
        const user = userEvent.setup();
        await openIndexed(user);

        // When
        await user.click(indexLink('Joint'));
        await user.click(screen.getByRole('button', { name: 'Apply' }));

        // Then
        expect(provision(JOINT_PATH)).toBeUndefined();
      });

      test('then another start, and New value and back, keep the index of each value', async () => {
        // Given
        const user = userEvent.setup();
        await openIndexed(user);
        fireEvent.change(cell('Joint, 2026'), { target: { value: '40000' } });
        await user.click(indexLink('Joint'));
        await pick(user, 'Indexing', 'Average wage index');
        await user.click(screen.getByRole('button', { name: 'Apply' }));
        const each = { [SINGLE_PATH]: CPI_U, [JOINT_PATH]: WAGE_INDEX };

        // When
        await pick(user, 'Applies from', '2025');

        // Then
        expect(growths()).toMatchObject(each);

        // When
        await user.click(screen.getByRole('tab', { name: 'New value' }));
        expect(growths()).toMatchObject({ [SINGLE_PATH]: 'fixed', [JOINT_PATH]: 'fixed' });
        await user.click(screen.getByRole('tab', { name: 'Indexed' }));

        // Then
        expect(growths()).toMatchObject(each);
      });

      test('then a value set to "None" is still "None" after New value and back', async () => {
        // Given
        const user = userEvent.setup();
        await openIndexed(user);
        fireEvent.change(cell('Joint, 2026'), { target: { value: '40000' } });
        await user.click(indexLink('Joint'));
        await pick(user, 'Indexing', 'None');
        await user.click(screen.getByRole('button', { name: 'Apply' }));

        // When
        await user.click(screen.getByRole('tab', { name: 'New value' }));
        await user.click(screen.getByRole('tab', { name: 'Indexed' }));

        // Then
        expect(indexesShown()).toMatchObject({ Single: 'CPI-U', Joint: 'None' });
      });

      test('then a start changed in New value moves when each value starts to grow', async () => {
        // Given
        const user = userEvent.setup();
        await openIndexed(user);
        await user.click(screen.getByRole('tab', { name: 'New value' }));

        // When
        await pick(user, 'Applies from', '2025');
        await user.click(screen.getByRole('tab', { name: 'Indexed' }));

        // Then
        expect(provision(SINGLE_PATH)).toMatchObject({
          growth: CPI_U,
          growthStart: 2026,
          growthBase: 2025,
        });
      });

      test("then an index chosen for current law's own amount is kept through New value", async () => {
        // Given
        const user = userEvent.setup();
        await openIndexed(user, INDEXED_BY_CURRENT_LAW);
        await user.click(indexLink('Single'));
        await pick(user, 'Indexing', 'CPI-U');
        await pick(user, 'Rounding', 'up to');
        await user.click(screen.getByRole('button', { name: 'Apply' }));
        fireEvent.change(cell('Single, 2026'), { target: { value: '16100' } });

        // When
        await user.click(screen.getByRole('tab', { name: 'New value' }));
        await user.click(screen.getByRole('tab', { name: 'Indexed' }));

        // Then
        expect(provision(SINGLE_PATH)).toMatchObject({ growth: CPI_U, growthRound: 'up' });
      });

      test('then an amount current law indexes, held with "None", is a change New value keeps', async () => {
        // Given
        const user = userEvent.setup();
        await openIndexed(user, INDEXED_BY_CURRENT_LAW);
        await user.click(indexLink('Joint'));
        await pick(user, 'Indexing', 'None');
        await user.click(screen.getByRole('button', { name: 'Apply' }));

        // When
        await user.click(screen.getByRole('tab', { name: 'New value' }));

        // Then
        expect(provision(JOINT_PATH)?.intervals).toEqual([
          { startDate: '2026-01-01', endDate: FOREVER, value: 32200 },
        ]);

        // When
        await user.click(screen.getByRole('tab', { name: 'Indexed' }));

        // Then
        expect(indexesShown()).toMatchObject({ Single: "Current law's rate", Joint: 'None' });
      });

      /** Joint's years set by hand and Single indexed, so the breakdown opens in Indexed. */
      const setJointByHand = (in2026: number, from2027: number) => {
        const held = [{ startDate: '2026-01-01', endDate: FOREVER, value: 18000 }];
        const schedule = [
          { startDate: '2026-01-01', endDate: '2026-12-31', value: in2026 },
          { startDate: '2027-01-01', endDate: FOREVER, value: from2027 },
        ];
        setDraftProvisionIntervals('us', SINGLE, held, CPI_U, { start: 2027, base: 2026 });
        setDraftProvisionIntervals(
          'us',
          { ...SINGLE, path: JOINT_PATH, baselineValue: 32200, value: 32200 },
          schedule
        );
        return schedule;
      };

      test('then a change of mode leaves years set by hand as they are', async () => {
        // Given: from current law's own amount, which must not turn into a held one
        const user = userEvent.setup();
        const schedule = setJointByHand(32200, 50000);
        await openIndexed(user, INDEXED_BY_CURRENT_LAW);
        expect(indexesShown()).toMatchObject({ Joint: 'None' });

        for (const mode of ['New value', 'Indexed', 'By year', 'Indexed']) {
          // When
          await user.click(screen.getByRole('tab', { name: mode }));

          // Then
          expect(provision(JOINT_PATH)?.intervals).toEqual(schedule);
        }
      });

      test('then "None" for all values also holds one whose years were set by hand', async () => {
        // Given
        const user = userEvent.setup();
        setJointByHand(41000, 45000);
        await openIndexed(user);

        // When
        await user.click(indexLink('Single'));
        await pick(user, 'Indexing', 'None');
        await pick(user, 'Apply to', 'All values');
        await user.click(screen.getByRole('button', { name: 'Apply' }));

        // Then
        expect(provision(JOINT_PATH)?.intervals).toEqual([
          { startDate: '2026-01-01', endDate: FOREVER, value: 41000 },
        ]);
      });

      test('then "None" for all values also holds one that changes from a later year', async () => {
        // Given
        const user = userEvent.setup();
        setJointByHand(32200, 50000);
        setDraftProvisionIntervals('us', { ...SINGLE, path: JOINT_PATH, baselineValue: 32200 }, [
          { startDate: '2028-01-01', endDate: FOREVER, value: 50000 },
        ]);
        await openIndexed(user, INDEXED_BY_CURRENT_LAW);

        // When
        await user.click(indexLink('Single'));
        await pick(user, 'Indexing', 'None');
        await pick(user, 'Apply to', 'All values');
        await user.click(screen.getByRole('button', { name: 'Apply' }));

        // Then
        expect(provision(JOINT_PATH)?.intervals).toEqual([
          { startDate: '2026-01-01', endDate: FOREVER, value: 32200 },
        ]);
      });

      test.each(['None', 'Average wage index'])(
        'then a change to "%s" that is removed in Custom dates stays removed',
        async (index) => {
          // Given
          const user = userEvent.setup();
          await openIndexed(user, INDEXED_BY_CURRENT_LAW);
          await user.click(indexLink('Joint'));
          await pick(user, 'Indexing', index);
          await user.click(screen.getByRole('button', { name: 'Apply' }));
          await user.click(screen.getByRole('tab', { name: 'Custom dates' }));

          // When
          while (screen.queryAllByRole('button', { name: /^Remove Joint/ }).length > 0) {
            await user.click(screen.getAllByRole('button', { name: /^Remove Joint/ })[0]);
          }
          await user.click(screen.getByRole('tab', { name: 'Indexed' }));

          // Then
          expect(indexesShown()).toMatchObject({ Joint: "Current law's rate" });
        }
      );

      test("then Apply with nothing changed leaves a value's own schedule as it is", async () => {
        // Given
        const user = userEvent.setup();
        const schedule = setJointByHand(41000, 45000);
        await openIndexed(user);

        // When
        await user.click(indexLink('Joint'));
        await user.click(screen.getByRole('button', { name: 'Apply' }));

        // Then
        expect(provision(JOINT_PATH)?.intervals).toEqual(schedule);
      });

      test('then a reset in New value forgets the index', async () => {
        // Given
        const user = userEvent.setup();
        await openIndexed(user);
        await user.click(indexLink('Single'));
        await pick(user, 'Indexing', 'Average wage index');
        await user.click(screen.getByRole('button', { name: 'Apply' }));
        await user.click(screen.getByRole('tab', { name: 'New value' }));

        // When
        await user.click(screen.getByRole('button', { name: 'Reset to current law' }));
        await user.click(screen.getByRole('tab', { name: 'Indexed' }));

        // Then
        expect(indexesShown()).toMatchObject({ Single: 'CPI-U' });
      });

      test('then back at current law, a value says how current law moves it', async () => {
        // Given
        const user = userEvent.setup();
        await openIndexed(user);

        // When
        await user.click(screen.getByRole('button', { name: 'Reset to current law' }));

        // Then
        expect(indexesShown()).toMatchObject({ Single: 'None' });
      });
    });

    test('then a rate has no Indexed mode', async () => {
      const user = userEvent.setup();
      addDraftProvision('us', {
        path: PHASE_IN_RATE_PATH,
        breadcrumb: 'IRS → Credits → EITC → Phase-in rate → Bracket 2 → Amount',
        unit: '/1',
        baselineValue: 0.34,
        value: 0.34,
      });
      render(<TableHarness />);
      await user.click(
        screen.getByRole('button', { name: 'Open EITC phase-in rate by number of children' })
      );

      expect(screen.queryByRole('tab', { name: 'Indexed' })).not.toBeInTheDocument();
    });
  });

  test("given the last row is open then its grey details stay inside the box's rounded corners", async () => {
    // Given
    const user = userEvent.setup();
    render(<TableHarness />);

    // When
    await user.click(screen.getByRole('button', { name: 'Open Base amount' }));

    // Then: clipped, not a box that scrolls when a value in it takes the cursor
    const box = screen.getByRole('table', { name: 'Parameters' }).closest('.tw\\:overflow-clip');
    expect(box).toHaveStyle({ borderRadius: spacing.radius.feature });
    expect(box).toContainElement(valueEditor().getByRole('table'));
  });

  test('given a pick then its row opens and the open one closes', () => {
    render(<TableHarness />);
    act(() => focusProvision(SINGLE_PATH));
    expect(
      screen.getByRole('button', { name: 'Close Standard deduction amount' })
    ).toBeInTheDocument();

    act(() => focusProvision(CTC_PATH));

    expect(
      screen.getByRole('button', { name: 'Open Standard deduction amount' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close Base amount' })).toBeInTheDocument();
    expect(rowValue(CTC_PATH)).toHaveFocus();
  });

  test('given a pick lands on a lone parameter then its value is focused', () => {
    render(<TableHarness />);

    act(() => focusProvision(CTC_PATH));

    expect(rowValue(CTC_PATH)).toHaveFocus();
  });

  test('given a pick lands on a breakdown member then its row opens on that member', () => {
    render(<TableHarness />);

    act(() => focusProvision(SINGLE_PATH));

    expect(cell('Single, 2026')).toHaveFocus();
  });

  test('given a row then its details and remove buttons have their resting background as a class, so their hover background shows (found by E9 · 3)', () => {
    // When
    render(<TableHarness />);

    // Then
    const rowButtons = [
      ...screen.getAllByRole('button', { name: /^Show .* details$/ }),
      ...screen.getAllByRole('button', { name: /^Remove / }),
    ];
    expect(rowButtons.length).toBeGreaterThanOrEqual(2);
    for (const rowButton of rowButtons) {
      // An inline background would override the hover class.
      expect(rowButton).toHaveClass('tw:bg-transparent', 'tw:hover:bg-gray-100');
      expect(rowButton.style.background).toBe('');
    }
  });

  test('given a breakdown row is removed then all its members leave the draft', async () => {
    const user = userEvent.setup();
    addDraftProvision('us', { ...SINGLE, path: JOINT_PATH, breadcrumb: 'IRS → JOINT' });
    render(<TableHarness />);

    await user.click(screen.getByRole('button', { name: 'Remove Standard deduction amount' }));

    expect(getDraftReform()!.provisions.map((p) => p.path)).toEqual([CTC_PATH]);
  });

  test('given a list of names then its row opens a checklist that drops a name from the report year on', async () => {
    const user = userEvent.setup();
    const list = ['employee_social_security_tax', 'employee_medicare_tax'];
    seedDeductionMetadata({
      variables: { employee_medicare_tax: { label: 'Employee Medicare tax' } },
    });
    addDraftProvision('us', {
      path: LIST_PATH,
      breadcrumb: 'IRS → Credits → Child tax credit → Refundability → Social security → Added',
      unit: 'list',
      baselineValue: list,
      value: [...list],
    });
    render(<TableHarness />);

    // A checklist is too tall for the row: its options, by label, open the details.
    expect(screen.queryByText(/can.t be changed here/i)).not.toBeInTheDocument();
    const closedRow = screen.getByRole('button', {
      name: 'employee_social_security_tax Employee Medicare tax',
    });
    expect(shownText(closedRow)).toBe(
      bullets('employee_social_security_tax', 'Employee Medicare tax')
    );
    await user.click(closedRow);
    // Open, the options show beside the checklist; the row says how many there are.
    expect(screen.getByRole('button', { name: '2 options' })).toBeInTheDocument();
    // A list sets one value or dated values: no value per year, no chart of its history.
    expect(screen.getByText('Custom dates')).toBeInTheDocument();
    expect(screen.queryByText('By year')).not.toBeInTheDocument();
    expect(screen.queryByText(/historic values/i)).not.toBeInTheDocument();
    // A variable reads by its label.
    const medicare = screen.getByRole('checkbox', { name: 'Employee Medicare tax' });
    expect(medicare).toBeChecked();
    await user.click(medicare);

    expect(provision(LIST_PATH)?.intervals).toEqual([
      { startDate: '2026-01-01', endDate: FOREVER, value: ['employee_social_security_tax'] },
    ]);
    // The row says what the change removes, by label.
    const changedRow = screen.getByRole('button', {
      name: 'Removed from 2026 Employee Medicare tax',
    });
    expect(shownText(changedRow)).toBe(`Removed from 2026\n${bullets('Employee Medicare tax')}`);
    expect(changedRow.title).toBe('Removed from 2026\n• Employee Medicare tax');
    expect(screen.queryByText(/employee_medicare_tax/)).not.toBeInTheDocument();
    // The last name stays ticked: the model reads an empty list as none at all.
    expect(screen.getByRole('checkbox', { name: /employee_social_security_tax/ })).toBeDisabled();
    // Ticked again, the list returns to current law with no retained interval overriding future law.
    await user.click(screen.getByRole('checkbox', { name: /Employee Medicare tax/ }));
    expect(provision(LIST_PATH)?.value).toEqual(list);
    expect(provision(LIST_PATH)?.intervals ?? []).toEqual([]);
  });

  test("given a value indexed at current law's rate where current law grows for two more years only then a new amount stays indexed", () => {
    // Given
    const metadata = {
      [SINGLE_PATH]: {
        ...(DEDUCTION_PARAMETERS as ParameterMetadataCollection)[SINGLE_PATH],
        values: { '2026-01-01': 1000, '2027-01-01': 1100, '2028-01-01': 1210 },
      },
    } as unknown as ParameterMetadataCollection;
    seedMetadata({
      countryId: 'us',
      parameters: metadata,
      regions: [],
      firstYear: 2025,
      lastYear: 2028,
    });
    loadProvisionsIntoDraft(
      'us',
      provisionsFromPolicy(
        {
          parameters: [
            {
              name: SINGLE_PATH,
              values: [
                {
                  startDate: '2026-01-01',
                  endDate: FOREVER,
                  value: 2000,
                  indexing: { rounding: { type: 'nearest', interval: 1 } },
                },
              ],
            },
          ],
        },
        metadata,
        '2026'
      ),
      { year: 2026 }
    );
    render(<TableHarness />);
    act(() => focusProvision(SINGLE_PATH));

    // When
    const editor = within(screen.getByRole('region', { name: 'New value' }));
    fireEvent.change(editor.getByDisplayValue('2000'), { target: { value: '2100' } });

    // Then
    expect(provision(SINGLE_PATH)?.growth).toBe('current_law');
    expect(provision(SINGLE_PATH)?.intervals?.map((interval) => interval.value)).toEqual([
      2100, 2310, 2541,
    ]);
  });

  test('given a list held a name more often in a later period then ticking it again in Custom dates gives the first period its own count', async () => {
    const user = userEvent.setup();
    // Current law's two names, and one it doesn't hold.
    const lawNames = ['employee_social_security_tax', 'employee_medicare_tax'];
    const extra = 'additional_medicare_tax';
    seedDeductionMetadata();
    // As a report or saved reform brings it in: the extra name once in 2026, twice from 2027.
    loadProvisionsIntoDraft(
      'us',
      [
        {
          path: LIST_PATH,
          breadcrumb: 'IRS → Credits → Child tax credit → Refundability → Social security → Added',
          unit: 'list',
          baselineValue: lawNames,
          value: [...lawNames, extra],
          intervals: [
            { startDate: '2026-01-01', endDate: '2026-12-31', value: [...lawNames, extra] },
            { startDate: '2027-01-01', endDate: FOREVER, value: [...lawNames, extra, extra] },
          ],
        },
      ],
      { year: 2026 }
    );
    render(<TableHarness />);
    await user.click(screen.getByRole('button', { name: 'Show Added details' }));

    // Unticked for 2026 and added: 2026 is current law again. Then ticked again and added.
    await user.click(screen.getByRole('checkbox', { name: extra }));
    await user.click(screen.getByRole('button', { name: 'Add change' }));
    expect(provision(LIST_PATH)?.intervals).toEqual([
      { startDate: '2027-01-01', endDate: FOREVER, value: [...lawNames, extra, extra] },
    ]);
    await user.click(screen.getByRole('checkbox', { name: extra }));
    await user.click(screen.getByRole('button', { name: 'Add change' }));

    expect(provision(LIST_PATH)?.intervals).toEqual([
      { startDate: '2026-01-01', endDate: '2026-12-31', value: [...lawNames, extra] },
      { startDate: '2027-01-01', endDate: FOREVER, value: [...lawNames, extra, extra] },
    ]);
  });

  test('given a yes/no value then its row reads True or False once opened, and in its list of changes, as its switch does', async () => {
    // Given
    const REQUIREMENT_PATH = 'gov.irs.credits.ctc.adult_ssn_requirement_applies';
    seedMetadata({
      countryId: 'us',
      parameters: {
        ...DEDUCTION_PARAMETERS,
        [REQUIREMENT_PATH]: {
          parameter: REQUIREMENT_PATH,
          label: 'Identification requirement applies',
          type: 'parameter',
          unit: 'bool',
          economy: true,
          household: true,
          values: { '2025-01-01': true },
        },
      },
      regions: [],
      firstYear: 2025,
      lastYear: 2027,
    });
    addDraftProvision('us', {
      path: REQUIREMENT_PATH,
      breadcrumb: 'IRS → Credits → Child tax credit → Identification requirement applies',
      unit: 'bool',
      baselineValue: true,
      value: true,
    });
    const user = userEvent.setup();
    render(<TableHarness />);
    const openRow = () =>
      tableRow(screen.getByRole('button', { name: 'Close Identification requirement applies' }));

    // When
    await user.click(
      screen.getByRole('button', { name: 'Open Identification requirement applies' })
    );

    // Then: current law, then the value, the same
    expect(within(openRow()).getAllByText('True')).toHaveLength(2);
    expect(screen.queryByText('true')).not.toBeInTheDocument();

    // When
    await user.click(
      valueEditor().getByRole('switch', { name: /Identification requirement applies/ })
    );
    await user.click(screen.getByRole('tab', { name: 'Custom dates' }));

    // Then
    expect(within(openRow()).getByText('False')).toBeInTheDocument();
    expect(screen.queryByText('false')).not.toBeInTheDocument();
  });

  test('given a pick lands on a list whose one name is locked then the pick is used up', () => {
    const ONE_NAME_PATH = 'gov.usda.snap.income.sources.earned';
    seedMetadata({
      countryId: 'us',
      parameters: {
        ...DEDUCTION_PARAMETERS,
        [ONE_NAME_PATH]: {
          parameter: ONE_NAME_PATH,
          label: 'SNAP earned income sources',
          type: 'parameter',
          unit: 'list',
          economy: true,
          household: true,
          values: { '2026-01-01': ['employment_income'] },
        },
      },
      regions: [],
      firstYear: 2025,
      lastYear: 2027,
    });
    addDraftProvision('us', {
      path: ONE_NAME_PATH,
      breadcrumb: 'USDA → SNAP → Income → Sources → Earned',
      unit: 'list',
      baselineValue: ['employment_income'],
      value: ['employment_income'],
    });
    const { unmount } = render(<TableHarness />);

    act(() => focusProvision(ONE_NAME_PATH));
    // The row opens on its one name, which can't be unticked, so nothing takes focus.
    const box = () =>
      document.querySelector(`[data-path="${ONE_NAME_PATH}"] button[role="checkbox"]`);
    expect(box()).toBeDisabled();

    // Build opened again: the pick was used, so the row stays closed.
    unmount();
    render(<TableHarness />);
    expect(box()).toBeNull();
  });

  describe('given a date parameter in the table', () => {
    const CUTOFF_PATH = 'gov.example.pension_age_cutoff';
    const seedCutoff = () => {
      seedMetadata({
        countryId: 'us',
        parameters: {
          ...DEDUCTION_PARAMETERS,
          [CUTOFF_PATH]: {
            parameter: CUTOFF_PATH,
            label: 'Pension-age cutoff',
            type: 'parameter',
            unit: 'date',
            economy: true,
            household: true,
            values: { '2020-01-01': 20210401 },
          },
        },
        regions: [],
        firstYear: 2025,
        lastYear: 2027,
      });
      addDraftProvision('us', {
        path: CUTOFF_PATH,
        breadcrumb: 'Example → Pension-age cutoff',
        unit: 'date',
        baselineValue: 20210401,
        value: 20210401,
      });
    };
    const dateBox = () =>
      document.querySelector(`[data-path="${CUTOFF_PATH}"] [data-slot="date-picker"]`);

    test('then a click inside the calendar its closed row opened leaves the row closed and the calendar open (review round 4)', async () => {
      // Given
      seedCutoff();
      const user = userEvent.setup();
      render(<TableHarness />);
      await user.click(dateBox()!);
      const calendar = await screen.findByRole('dialog');

      // When: on the calendar itself, not one of its buttons
      await user.click(calendar);

      // Then
      expect(screen.getByRole('button', { name: 'Open Pension-age cutoff' })).toBeInTheDocument();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    test('then a pick that lands on it focuses its date box, and is used, so the table drawn again leaves the row closed (review round 4)', () => {
      // Given
      seedCutoff();
      const { unmount } = render(<TableHarness />);

      // When
      act(() => focusProvision(CUTOFF_PATH));

      // Then
      expect(screen.getByRole('button', { name: 'Close Pension-age cutoff' })).toBeInTheDocument();
      expect(dateBox()).toHaveFocus();

      // When: Build opened again
      unmount();
      render(<TableHarness />);

      // Then
      expect(screen.getByRole('button', { name: 'Open Pension-age cutoff' })).toBeInTheDocument();
    });
  });

  test('given a date parameter opened then current law in its details is written as a date', async () => {
    // Given
    const CUTOFF_PATH = 'gov.example.pension_age_cutoff';
    seedMetadata({
      countryId: 'us',
      parameters: {
        ...DEDUCTION_PARAMETERS,
        [CUTOFF_PATH]: {
          parameter: CUTOFF_PATH,
          label: 'Pension-age cutoff',
          type: 'parameter',
          unit: 'date',
          economy: true,
          household: true,
          values: { '2020-01-01': 20210401 },
        },
      },
      regions: [],
      firstYear: 2025,
      lastYear: 2027,
    });
    addDraftProvision('us', {
      path: CUTOFF_PATH,
      breadcrumb: 'Example → Pension-age cutoff',
      unit: 'date',
      baselineValue: 20210401,
      value: 20210401,
    });
    const user = userEvent.setup();
    render(<TableHarness />);

    // When
    await user.click(screen.getByRole('button', { name: 'Open Pension-age cutoff' }));

    // Then
    expect(screen.queryByText(/2021-04-01/)).not.toBeInTheDocument();
    expect(screen.getAllByText(/April 1, 2021/).length).toBeGreaterThan(1);
  });

  test('given a date parameter shown by year then its current-law row is written as a date', async () => {
    // Given
    const CUTOFF_PATH = 'gov.example.pension_age_cutoff';
    seedMetadata({
      countryId: 'us',
      parameters: {
        ...DEDUCTION_PARAMETERS,
        [CUTOFF_PATH]: {
          parameter: CUTOFF_PATH,
          label: 'Pension-age cutoff',
          type: 'parameter',
          unit: 'date',
          economy: true,
          household: true,
          values: { '2020-01-01': 20210401 },
        },
      },
      regions: [],
      firstYear: 2025,
      lastYear: 2027,
    });
    addDraftProvision('us', {
      path: CUTOFF_PATH,
      breadcrumb: 'Example → Pension-age cutoff',
      unit: 'date',
      baselineValue: 20210401,
      value: 20210401,
    });
    const user = userEvent.setup();
    render(<TableHarness />);

    // When
    await user.click(screen.getByRole('button', { name: 'Open Pension-age cutoff' }));
    await user.click(screen.getByRole('tab', { name: 'By year' }));

    // Then
    expect(screen.queryAllByText('20,210,401')).toHaveLength(0);
    expect(screen.getAllByText('April 1, 2021').length).toBeGreaterThan(1);
  });

  test('given a text value from an older reform then it shows read only', () => {
    addDraftProvision('us', {
      path: 'gov.example.status',
      breadcrumb: 'Example → Status',
      unit: null,
      baselineValue: 'CITIZEN',
      value: 'CITIZEN',
    });
    render(<TableHarness />);

    expect(screen.getByText(/can.t be changed here/i)).toBeInTheDocument();
    expect(document.querySelector('[data-path="gov.example.status"]')).toBeNull();
  });

  test('given a parameter current law leaves without a limit then its row sets one in place', () => {
    addDraftProvision('us', {
      path: NO_LIMIT_PATH,
      breadcrumb: 'IRS → Credits → CDCC → Phase-out → Second start',
      unit: 'currency-USD',
      baselineValue: 'Infinity',
      value: 'Infinity',
    });
    render(<TableHarness />);

    expect(screen.queryByText(/can.t be changed here/i)).not.toBeInTheDocument();
    expect(rowValue(NO_LIMIT_PATH)).toHaveAttribute('placeholder', 'No limit');
    fireEvent.change(rowValue(NO_LIMIT_PATH), { target: { value: '150000' } });

    expect(provision(NO_LIMIT_PATH)?.intervals).toEqual([
      { startDate: '2026-01-01', endDate: FOREVER, value: 150000 },
    ]);
  });

  test('given a parameter without a limit is opened then its details set a limit too', async () => {
    const user = userEvent.setup();
    addDraftProvision('us', {
      path: NO_LIMIT_PATH,
      breadcrumb: 'IRS → Credits → CDCC → Phase-out → Second start',
      unit: 'currency-USD',
      baselineValue: 'Infinity',
      value: 'Infinity',
    });
    render(<TableHarness />);

    await user.click(screen.getByRole('button', { name: /^Open .*second/i }));
    const box = document.querySelector(`[data-path="${NO_LIMIT_PATH}"] input`) as HTMLInputElement;
    expect(box).toHaveAttribute('placeholder', 'No limit');
    fireEvent.change(box, { target: { value: '200000' } });

    expect(provision(NO_LIMIT_PATH)?.intervals).toEqual([
      { startDate: '2026-01-01', endDate: FOREVER, value: 200000 },
    ]);
  });

  test('given a list of names then search and browse offer it', () => {
    const offered = selectParameterSearchEntries(store.getState()).map((entry) => entry.path);

    expect(offered).toContain(CTC_PATH);
    expect(offered).toContain(LIST_PATH);
  });
});

describe('DraftTable with a list that current law changes', () => {
  const ITEMIZING_PATH = 'gov.irs.deductions.deductions_if_itemizing';
  const ITEMIZING_2026 = [
    'qualified_business_income_deduction',
    'wagering_losses_deduction',
    'itemized_taxable_income_deductions',
    'tip_income_deduction',
    'overtime_income_deduction',
    'senior_deduction',
    'auto_loan_interest_deduction',
  ];
  // Current law ends the four new deductions after 2028.
  const ITEMIZING_2029 = ITEMIZING_2026.slice(0, 3);
  const LABELS: Record<string, string> = {
    qualified_business_income_deduction: 'Qualified business income deduction for tax unit',
    wagering_losses_deduction: 'Wagering losses deduction',
    itemized_taxable_income_deductions: 'Itemized taxable income deductions',
    tip_income_deduction: 'Tip income deduction',
    overtime_income_deduction: 'Overtime income deduction',
    senior_deduction: 'Senior deduction',
    auto_loan_interest_deduction: 'Auto loan interest deduction',
  };
  const pick = async (user: ReturnType<typeof userEvent.setup>, menu: string, option: string) => {
    await user.click(screen.getByRole('combobox', { name: menu }));
    await user.click(await screen.findByRole('option', { name: option }));
  };

  beforeEach(() => {
    // Radix Select scrolls its options and captures the pointer, which jsdom lacks.
    Element.prototype.scrollIntoView ??= vi.fn();
    Element.prototype.hasPointerCapture ??= vi.fn(() => false);
    seedMetadata({
      countryId: 'us',
      parameters: {
        [ITEMIZING_PATH]: {
          parameter: ITEMIZING_PATH,
          label: 'Deductions if itemizing',
          type: 'parameter',
          unit: 'list',
          economy: true,
          household: true,
          values: { '2026-01-01': ITEMIZING_2026, '2029-01-01': ITEMIZING_2029 },
        },
      },
      variables: Object.fromEntries(
        Object.entries(LABELS).map(([name, label]) => [name, { label }])
      ),
      regions: [],
      firstYear: 2025,
      lastYear: 2035,
    });
    clearProvisionFocus();
    clearDraftReform();
    startDraftReform('us', 'manual');
    addDraftProvision('us', {
      path: ITEMIZING_PATH,
      breadcrumb: 'IRS → Deductions → Deductions if itemizing',
      unit: 'list',
      baselineValue: ITEMIZING_2026,
      value: [...ITEMIZING_2026],
    });
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  test('given a name unticked then moved to 2029 then the same name goes from 2029, by label', async () => {
    const user = userEvent.setup();
    render(<TableHarness />);
    // Current law's cell names the list by label.
    expect(screen.queryByText(/wagering_losses_deduction/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open Deductions if itemizing' }));

    await user.click(screen.getByRole('checkbox', { name: 'Wagering losses deduction' }));
    // Each list current law takes loses it: the four new deductions still end after 2028.
    expect(provision(ITEMIZING_PATH)?.intervals).toEqual([
      {
        startDate: '2026-01-01',
        endDate: '2028-12-31',
        value: ITEMIZING_2026.filter((name) => name !== 'wagering_losses_deduction'),
      },
      {
        startDate: '2029-01-01',
        endDate: FOREVER,
        value: ['qualified_business_income_deduction', 'itemized_taxable_income_deductions'],
      },
    ]);
    expect(
      screen.getByRole('button', { name: 'Removed from 2026 Wagering losses deduction' })
    ).toBeInTheDocument();

    await pick(user, 'Applies from', '2029');

    expect(provision(ITEMIZING_PATH)?.intervals).toEqual([
      {
        startDate: '2029-01-01',
        endDate: FOREVER,
        value: ['qualified_business_income_deduction', 'itemized_taxable_income_deductions'],
      },
    ]);
    // 2029's checklist: current law's three names, without the four it ends.
    expect(
      screen.getAllByRole('checkbox').map((box) => box.closest('label')?.getAttribute('title'))
    ).toEqual(
      expect.arrayContaining([
        'qualified_business_income_deduction',
        'wagering_losses_deduction',
        expect.stringMatching(/^itemized_taxable_income_deductions/),
      ])
    );
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    expect(
      screen.getByRole('button', { name: 'Removed from 2029 Wagering losses deduction' })
    ).toBeInTheDocument();
    // Unticking the itemized deductions would leave the QBI deduction alone.
    expect(
      screen.getByRole('checkbox', { name: 'Itemized taxable income deductions' })
    ).toBeDisabled();
    expect(screen.queryByText(/_deduction\b/)).not.toBeInTheDocument();
  });

  test('given a change that removes a name current law ends after 2028 then Applies from offers no later year', async () => {
    const user = userEvent.setup();
    render(<TableHarness />);
    await user.click(screen.getByRole('button', { name: 'Open Deductions if itemizing' }));

    await user.click(screen.getByRole('checkbox', { name: 'Tip income deduction' }));
    await user.click(screen.getByRole('combobox', { name: 'Applies from' }));

    // From 2029 current law has no tip income deduction to remove: the change would be lost.
    expect(await screen.findByRole('option', { name: '2028' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: '2029' })).not.toBeInTheDocument();
  });

  test('given custom dates widened past 2028 after unticking then a list the model cannot calculate is not added', async () => {
    const user = userEvent.setup();
    render(<TableHarness />);
    await user.click(screen.getByRole('button', { name: 'Open Deductions if itemizing' }));
    await user.click(screen.getByRole('tab', { name: 'Custom dates' }));

    // In 2026 alone, four other names stay beside the QBI deduction.
    await user.click(screen.getByRole('checkbox', { name: 'Wagering losses deduction' }));
    await user.click(screen.getByRole('checkbox', { name: 'Itemized taxable income deductions' }));
    expect(screen.getByRole('button', { name: 'Add change' })).toBeEnabled();
    // From 2029 the QBI deduction would be left on its own.
    await user.click(screen.getByRole('button', { name: 'To: Dec 31, 2026' }));
    await user.click(screen.getByRole('button', { name: 'No end date' }));

    expect(screen.getByRole('button', { name: 'Add change' })).toBeDisabled();
    expect(
      screen.getByText(
        /From Jan 1, 2029 this change leaves a list the model can't calculate\. Keep at least one option besides Qualified business income deduction for tax unit/
      )
    ).toBeInTheDocument();
  });

  test('given a list in Custom dates then it reads as New value does: From and To first, then current law beside the checklist', async () => {
    const user = userEvent.setup();
    render(<TableHarness />);
    await user.click(screen.getByRole('button', { name: 'Open Deductions if itemizing' }));
    await user.click(screen.getByRole('tab', { name: 'Custom dates' }));

    // Current law lists its options, one a row, in the checklist's order.
    const currentLaw = screen.getByRole('list', { name: 'Current law' });
    expect(
      within(currentLaw)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual(ITEMIZING_2026.map((name) => LABELS[name]));
    // The two boxes share one width, wide enough that no option wraps.
    const checklist = screen.getByRole('group', { name: /Deductions if itemizing/ });
    expect(parseFloat(currentLaw.style.width)).toBeGreaterThan(320);
    expect(checklist.style.width).toBe(currentLaw.style.width);
    // The dates stand where "Applies from" does, before current law, in one row.
    const dates = screen
      .getByRole('button', { name: /^From: / })
      .closest<HTMLElement>('[role="rowheader"]')!;
    expect(dates).toContainElement(screen.getByRole('button', { name: /^To: / }));
    expect(tableRow(dates)).toContainElement(currentLaw);
    expect(
      dates.compareDocumentPosition(currentLaw) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  test("given one list kept to 2100, as Max's editor wrote it, then moving Applies from moves the list", async () => {
    const user = userEvent.setup();
    // 2026's list kept from 2026 on: it keeps the four deductions current law ends after 2028.
    setDraftProvisionIntervals('us', provision(ITEMIZING_PATH)!, [
      { startDate: '2026-01-01', endDate: FOREVER, value: [...ITEMIZING_2026] },
    ]);
    render(<TableHarness />);
    await user.click(screen.getByRole('button', { name: 'Open Deductions if itemizing' }));

    await pick(user, 'Applies from', '2027');

    expect(provision(ITEMIZING_PATH)?.intervals).toEqual([
      { startDate: '2027-01-01', endDate: FOREVER, value: ITEMIZING_2026 },
    ]);
  });

  test('given a change from 2026 then a name whose removal breaks a lock in 2029 stays ticked', async () => {
    const user = userEvent.setup();
    render(<TableHarness />);
    await user.click(screen.getByRole('button', { name: 'Open Deductions if itemizing' }));

    await user.click(screen.getByRole('checkbox', { name: 'Wagering losses deduction' }));

    // 2026 keeps five other names, but 2029 would keep only the QBI deduction.
    const itemized = screen.getByRole('checkbox', { name: 'Itemized taxable income deductions' });
    expect(itemized).toBeDisabled();
    expect(itemized.closest('label')?.getAttribute('title')).toMatch(
      /^itemized_taxable_income_deductions\nKeep at least one option besides Qualified business income deduction for tax unit/
    );
  });
});

describe('DraftTable with a group of lists changed from different years', () => {
  const NORTH = 'gov.test.region.counties.NORTH';
  const SOUTH = 'gov.test.region.counties.SOUTH';
  const listMetadata = (path: string, names: string[]) => ({
    parameter: path,
    label: path.split('.').pop(),
    type: 'parameter',
    unit: 'list',
    economy: true,
    household: true,
    values: { '2020-01-01': names },
  });

  beforeEach(() => {
    seedMetadata({
      countryId: 'us',
      parameters: {
        'gov.test.region.counties': {
          parameter: 'gov.test.region.counties',
          label: 'Counties',
          type: 'parameterNode',
        },
        [NORTH]: listMetadata(NORTH, ['n1', 'n2', 'n3']),
        [SOUTH]: listMetadata(SOUTH, ['s1', 's2', 's3']),
      },
      regions: [],
      firstYear: 2025,
      lastYear: 2035,
    });
    clearProvisionFocus();
    clearDraftReform();
    startDraftReform('us', 'manual');
    for (const [path, names] of [
      [NORTH, ['n1', 'n2', 'n3']],
      [SOUTH, ['s1', 's2', 's3']],
    ] as const) {
      addDraftProvision('us', {
        path,
        breadcrumb: path,
        unit: 'list',
        baselineValue: [...names],
        value: [...names],
      });
    }
    // NORTH changes from 2026, SOUTH from 2028.
    setDraftProvisionIntervals('us', provision(NORTH)!, [
      { startDate: '2026-01-01', endDate: FOREVER, value: ['n1', 'n2'] },
    ]);
    setDraftProvisionIntervals('us', provision(SOUTH)!, [
      { startDate: '2028-01-01', endDate: FOREVER, value: ['s1', 's2'] },
    ]);
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  test("given members changed then the group's row lists what went at each date, each list under its name", () => {
    render(<TableHarness />);

    const summary = screen.getByRole('button', { name: /^Removed from/ });
    expect(shownText(summary)).toBe(
      [
        'Removed from 2026',
        `North:\n${bullets('n3')}`,
        'Removed from 2028',
        `South:\n${bullets('s3')}`,
      ].join('\n')
    );
    expect(summary.title).toBe('Removed from 2026\nNorth:\n• n3\nRemoved from 2028\nSouth:\n• s3');
  });

  test("given a group's lists added out of order then the row names them in the group's order", () => {
    clearDraftReform();
    startDraftReform('us', 'manual');
    for (const [path, names] of [
      [SOUTH, ['s1', 's2', 's3']],
      [NORTH, ['n1', 'n2', 'n3']],
    ] as const) {
      addDraftProvision('us', {
        path,
        breadcrumb: path,
        unit: 'list',
        baselineValue: [...names],
        value: names.slice(0, 2),
      });
    }

    render(<TableHarness />);

    expect(shownText(screen.getByRole('button', { name: /^Removed from/ }))).toBe(
      ['Removed from 2026', `North:\n${bullets('n3')}`, `South:\n${bullets('s3')}`].join('\n')
    );
  });

  test('given many lists of a group changed from one year then every one shows, under one heading', () => {
    const regions = ['NORTH', 'SOUTH', 'EAST', 'WEST', 'MIDDLE'];
    const pathOf = (region: string) => `gov.test.region.counties.${region}`;
    seedMetadata({
      countryId: 'us',
      parameters: {
        'gov.test.region.counties': {
          parameter: 'gov.test.region.counties',
          label: 'Counties',
          type: 'parameterNode',
        },
        ...Object.fromEntries(
          regions.map((region) => [pathOf(region), listMetadata(pathOf(region), ['c1', 'c2'])])
        ),
      },
      regions: [],
      firstYear: 2025,
      lastYear: 2035,
    });
    clearDraftReform();
    startDraftReform('us', 'manual');
    for (const region of regions) {
      addDraftProvision('us', {
        path: pathOf(region),
        breadcrumb: pathOf(region),
        unit: 'list',
        baselineValue: ['c1', 'c2'],
        value: ['c1'],
      });
    }

    render(<TableHarness />);

    const names = ['North', 'South', 'East', 'West', 'Middle'];
    expect(shownText(screen.getByRole('button', { name: /^Removed from/ }))).toBe(
      ['Removed from 2026', ...names.map((name) => `${name}:\n${bullets('c2')}`)].join('\n')
    );
  });

  test('given the group in Custom dates then From and To stand once, above the lists, and each list has its two boxes under its name', async () => {
    const user = userEvent.setup();
    render(<TableHarness />);

    await user.click(screen.getAllByRole('button', { name: /^Open / })[0]);

    const table = valueEditor().getByRole('table');
    for (const picker of [/^From: /, /^To: /]) {
      const date = screen.getByRole('button', { name: picker });
      expect(table).not.toContainElement(date);
      expect(date.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    for (const [name, options] of [
      ['North', ['n1', 'n2', 'n3']],
      ['South', ['s1', 's2', 's3']],
    ] as const) {
      const list = tableRow(valueEditor().getByRole('rowheader', { name }));
      expect(shownText(within(list).getByRole('list', { name: 'Current law' }))).toBe(
        bullets(...options)
      );
      expect(within(list).getAllByRole('checkbox')).toHaveLength(3);
    }
  });

  test('given a number beside the lists then its row says when it applies under the same heading', () => {
    // Given
    addDraftProvision('us', {
      path: 'gov.test.amount',
      breadcrumb: 'Amount',
      unit: 'currency-USD',
      baselineValue: 100,
      value: 200,
    });

    // When
    render(<TableHarness />);

    // Then
    expect(screen.getAllByText('Effective')).toHaveLength(1);
    const amount = tableRow(screen.getByRole('button', { name: 'Open Amount' }));
    expect(within(amount).getByText('2026 onward')).toBeInTheDocument();
    expect(screen.getByText('Mixed dates')).toBeInTheDocument();
  });

  test("given the group's lists changed from one year then New value has Applies from once, and each list says when beside its boxes", async () => {
    // Given: current law drops n3 in 2029, so removing n1 from 2026 holds two lists
    const user = userEvent.setup();
    seedMetadata({
      countryId: 'us',
      parameters: {
        'gov.test.region.counties': {
          parameter: 'gov.test.region.counties',
          label: 'Counties',
          type: 'parameterNode',
        },
        [NORTH]: {
          ...listMetadata(NORTH, []),
          values: { '2020-01-01': ['n1', 'n2', 'n3'], '2029-01-01': ['n1', 'n2'] },
        },
        [SOUTH]: listMetadata(SOUTH, ['s1', 's2', 's3']),
      },
      regions: [],
      firstYear: 2025,
      lastYear: 2035,
    });
    setDraftProvisionIntervals('us', provision(NORTH)!, [
      { startDate: '2026-01-01', endDate: '2028-12-31', value: ['n2', 'n3'] },
      { startDate: '2029-01-01', endDate: FOREVER, value: ['n2'] },
    ]);
    setDraftProvisionIntervals('us', provision(SOUTH)!, []);
    render(<TableHarness />);

    // When
    await user.click(screen.getAllByRole('button', { name: /^Open / })[0]);

    // Then
    expect(screen.getByRole('tab', { name: 'New value' })).toHaveAttribute('data-state', 'active');
    expect(valueEditor().getAllByText('Applies from')).toHaveLength(1);
    const north = within(tableRow(valueEditor().getByRole('rowheader', { name: 'North' })));
    expect(north.getAllByRole('checkbox')).toHaveLength(3);
    expect(north.getByText('2026 onward')).toBeInTheDocument();
    const south = within(tableRow(valueEditor().getByRole('rowheader', { name: 'South' })));
    expect(south.queryByText(/onward/)).not.toBeInTheDocument();
  });

  test("given a list's changes in Custom dates then the table of changes says what each removes, as the row does", async () => {
    const user = userEvent.setup();
    render(<TableHarness />);

    await user.click(screen.getAllByRole('button', { name: /^Open / })[0]);

    const changes = screen
      .getByText('Changes for this parameter')
      .closest<HTMLElement>('[data-changes-card]')!;
    expect(
      [...changes.querySelectorAll('[data-bulleted-lists]')].map((change) => shownText(change))
    ).toEqual([`Removed from 2026\n${bullets('n3')}`, `Removed from 2028\n${bullets('s3')}`]);
  });

  test('given members changed from different years then the group opens on its dates, not one year', async () => {
    const user = userEvent.setup();
    render(<TableHarness />);

    await user.click(screen.getAllByRole('button', { name: /^Open / })[0]);

    // One year's checklist would show SOUTH's 2028 change as no change.
    expect(screen.getByRole('tab', { name: 'Custom dates' })).toHaveAttribute(
      'data-state',
      'active'
    );
  });
});
