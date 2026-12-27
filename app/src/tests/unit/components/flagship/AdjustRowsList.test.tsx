import { useState } from 'react';
import { render, screen, userEvent, within } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { AdjustRowList, useAdjustRows } from '@/components/flagship/AdjustRows';
import { clearDraftReform, getDraftReform, loadProvisionsIntoDraft } from '@/libs/draftReform';
import { provisionParameters, type RunReportProvision } from '@/libs/flagship/runReport';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { seedMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

/** SNAP's categorical eligibility programs, as current law lists them. */
const SNAP_PROGRAMS = ['ssi', 'is_tanf_non_cash_eligible', 'tanf'];

/** A report's reform that drops TANF non-cash eligibility, as USDA's proposed rule does. */
const NO_BBCE: RunReportProvision = {
  path: 'gov.usda.snap.categorical_eligibility',
  breadcrumb: 'USDA → SNAP → Categorical eligibility',
  unit: null,
  baselineValue: SNAP_PROGRAMS,
  value: ['ssi', 'tanf'],
  intervals: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: ['ssi', 'tanf'] }],
};

/** The Adjust panel's rows, with whether the row reads as edited and the value a run would send. */
function Harness() {
  const rows = useAdjustRows([NO_BBCE]);
  return (
    <>
      <AdjustRowList rows={rows} countryId="us" noun="provision" allRemoved="All removed" />
      <output data-testid="edited">{String(rows.edited(NO_BBCE))}</output>
      <output data-testid="adjusted">{JSON.stringify(rows.adjusted(2026, 'us')[0].value)}</output>
    </>
  );
}

/** A report's list holding a name current law doesn't list, in a panel that can close. */
const WITH_STATE_PROGRAM: RunReportProvision = {
  ...NO_BBCE,
  value: ['ssi', 'tanf', 'state_program'],
  intervals: [
    { startDate: '2026-01-01', endDate: '2100-12-31', value: ['ssi', 'tanf', 'state_program'] },
  ],
};

function ClosingHarness() {
  const rows = useAdjustRows([WITH_STATE_PROGRAM]);
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(!open)}>
        Toggle panel
      </button>
      {open && (
        <AdjustRowList rows={rows} countryId="us" noun="provision" allRemoved="All removed" />
      )}
      <output data-testid="adjusted">{JSON.stringify(rows.adjusted(2026, 'us')[0].value)}</output>
      {/* As the panel's Edit in Build loads the reform as adjusted. */}
      <button
        type="button"
        onClick={() => loadProvisionsIntoDraft('us', rows.adjusted(2026, 'us'), { year: 2026 })}
      >
        Edit in Build
      </button>
    </>
  );
}

/** A UK report's change to a date: Housing Benefit's pension-age cutoff moved two years on. */
const PENSION_AGE_CUTOFF: RunReportProvision = {
  path: 'gov.dwp.housing_benefit.allowances.pension_age_cutoff',
  breadcrumb: 'DWP → Housing Benefit → Allowances → Pension-age cutoff',
  unit: 'date',
  baselineValue: 20210401,
  value: 20230401,
  intervals: [{ startDate: '2026-04-06', endDate: '2100-12-31', value: 20230401 }],
};

function DateHarness() {
  const rows = useAdjustRows([PENSION_AGE_CUTOFF]);
  return <AdjustRowList rows={rows} countryId="uk" noun="provision" allRemoved="All removed" />;
}

/** A list of credits a report set for two periods, the later one holding heat_pump twice. */
const CREDITS: RunReportProvision = {
  path: 'gov.example.credits',
  breadcrumb: 'Example → Credits',
  unit: null,
  baselineValue: ['door', 'window'],
  value: ['door', 'heat_pump'],
  intervals: [
    { startDate: '2026-01-01', endDate: '2026-12-31', value: ['door', 'heat_pump'] },
    { startDate: '2027-01-01', endDate: '2100-12-31', value: ['door', 'heat_pump', 'heat_pump'] },
  ],
};

function PeriodsHarness({ provision = CREDITS }: { provision?: RunReportProvision }) {
  const rows = useAdjustRows([provision]);
  return (
    <>
      <AdjustRowList rows={rows} countryId="us" noun="provision" allRemoved="All removed" />
      <output data-testid="edited">{String(rows.edited(provision))}</output>
      <output data-testid="periods">
        {JSON.stringify(rows.adjusted(2026, 'us')[0].intervals?.map((interval) => interval.value))}
      </output>
    </>
  );
}

describe('Adjust panel rows for a list of names', () => {
  test("given a report's list then it is Build's checklist, not a number box", () => {
    render(<Harness />);

    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    expect(screen.getByRole('checkbox', { name: 'ssi' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'is_tanf_non_cash_eligible' })).not.toBeChecked();
    expect(screen.getByTestId('edited')).toHaveTextContent('false');
  });

  test('given a name is unticked then the row is edited and the run sends the shorter list', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    // For SNAP categorical eligibility, tanf stays locked when it is the only
    // non-SSI program left (leaving ["ssi"] alone crashes the model).
    expect(screen.getByRole('checkbox', { name: 'tanf' })).toBeDisabled();

    await user.click(screen.getByRole('checkbox', { name: 'ssi' }));

    expect(screen.getByTestId('edited')).toHaveTextContent('true');
    expect(screen.getByTestId('adjusted')).toHaveTextContent('["tanf"]');
  });

  test("given a name is ticked back to the report's list then the row reads as unedited", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const ssi = screen.getByRole('checkbox', { name: 'ssi' });
    await user.click(ssi);
    await user.click(ssi);

    // A new array with the same names: compared by content, not identity.
    expect(screen.getByTestId('edited')).toHaveTextContent('false');
    expect(screen.getByTestId('adjusted')).toHaveTextContent('["ssi","tanf"]');
  });

  test("given the report's own name is unticked then the reopened panel still offers it", async () => {
    const user = userEvent.setup();
    render(<ClosingHarness />);

    await user.click(screen.getByRole('checkbox', { name: 'state_program' }));
    expect(screen.getByTestId('adjusted')).toHaveTextContent('["ssi","tanf"]');
    await user.click(screen.getByRole('button', { name: 'Toggle panel' }));
    await user.click(screen.getByRole('button', { name: 'Toggle panel' }));

    const restored = screen.getByRole('checkbox', { name: 'state_program' });
    expect(restored).not.toBeChecked();
    await user.click(restored);
    expect(screen.getByTestId('adjusted')).toHaveTextContent('["ssi","tanf","state_program"]');
  });

  test("given the report's own name is unticked then Build still offers it after Edit in Build", async () => {
    clearDraftReform();
    const user = userEvent.setup();
    render(<ClosingHarness />);

    await user.click(screen.getByRole('checkbox', { name: 'state_program' }));
    await user.click(screen.getByRole('button', { name: 'Edit in Build' }));

    const [list] = getDraftReform()!.provisions;
    expect(list.value).toEqual(['ssi', 'tanf']);
    // The report's list, which Build's checklist gives back.
    expect(list.listOrigin).toEqual(WITH_STATE_PROGRAM.intervals);
    clearDraftReform();
  });

  test('given a list held a name more often in a later period then ticking it again gives the first period its own count', async () => {
    const user = userEvent.setup();
    render(<PeriodsHarness />);

    const [firstPeriod] = screen.getAllByRole('checkbox', { name: 'heat_pump' });
    await user.click(firstPeriod);
    expect(screen.getByTestId('periods')).toHaveTextContent(
      '[["door"],["door","heat_pump","heat_pump"]]'
    );
    await user.click(screen.getAllByRole('checkbox', { name: 'heat_pump' })[0]);

    expect(screen.getByTestId('periods')).toHaveTextContent(
      '[["door","heat_pump"],["door","heat_pump","heat_pump"]]'
    );
    expect(screen.getByTestId('edited')).toHaveTextContent('false');
  });

  test("given a one-period list with a saved name between others then ticking it again leaves the report's list and dates as they were", async () => {
    const user = userEvent.setup();
    const saved = ['door', 'heat_pump', 'fan', 'heat_pump'];
    const oneYear: RunReportProvision = {
      ...CREDITS,
      value: saved,
      intervals: [{ startDate: '2026-01-01', endDate: '2026-12-31', value: saved }],
    };
    render(<PeriodsHarness provision={oneYear} />);

    await user.click(screen.getByRole('checkbox', { name: 'heat_pump' }));
    expect(screen.getByTestId('edited')).toHaveTextContent('true');
    await user.click(screen.getByRole('checkbox', { name: 'heat_pump' }));

    expect(screen.getByTestId('edited')).toHaveTextContent('false');
    expect(screen.getByTestId('periods')).toHaveTextContent(JSON.stringify([saved]));
  });

  test('given a recompute dropped a name from the first period then ticking it again there gives that period the count it came in with', async () => {
    const user = userEvent.setup();
    const recomputed: RunReportProvision = {
      ...CREDITS,
      value: ['door'],
      intervals: [
        { startDate: '2026-01-01', endDate: '2026-12-31', value: ['door'] },
        CREDITS.intervals![1],
      ],
      listOrigin: CREDITS.intervals,
    };
    render(<PeriodsHarness provision={recomputed} />);

    await user.click(screen.getAllByRole('checkbox', { name: 'heat_pump' })[0]);

    expect(screen.getByTestId('periods')).toHaveTextContent(
      '[["door","heat_pump"],["door","heat_pump","heat_pump"]]'
    );
  });
});

describe('Adjust panel rows for a list of names, by label', () => {
  /** The report's run, as the panel would send it: its dated lists. */
  function IntervalsHarness() {
    const rows = useAdjustRows([NO_BBCE]);
    return (
      <>
        <AdjustRowList
          rows={rows}
          countryId="us"
          noun="provision"
          allRemoved="All removed"
          runYear={2026}
        />
        <output data-testid="intervals">
          {JSON.stringify(rows.adjusted(2026, 'us')[0].intervals)}
        </output>
      </>
    );
  }

  const seedSnap = (values: Record<string, string[]>) =>
    seedMetadata({
      countryId: 'us',
      parameters: {
        [NO_BBCE.path]: {
          parameter: NO_BBCE.path,
          label: 'Categorical eligibility',
          type: 'parameter',
          unit: null,
          values,
        },
      },
      variables: {
        ssi: { label: 'SSI' },
        is_tanf_non_cash_eligible: { label: 'Eligibility for TANF non-cash benefit' },
        tanf: { label: 'TANF' },
        state_program: { label: 'State program' },
      },
      regions: [],
      firstYear: 2025,
      lastYear: 2035,
    });

  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  test("given the model's labels then a row's checklist reads by label, with no code", () => {
    seedSnap({ '2009-01-01': SNAP_PROGRAMS });

    render(<Harness />);

    expect(
      screen.getByRole('checkbox', { name: 'Eligibility for TANF non-cash benefit' })
    ).not.toBeChecked();
    expect(screen.queryByText(/is_tanf_non_cash_eligible/)).not.toBeInTheDocument();
  });

  test("given a list row then current law's options stand beside its checklist, for one value and for each period", () => {
    seedSnap({ '2009-01-01': SNAP_PROGRAMS });

    // One value, and a list changed period by period.
    render(
      <>
        <Harness />
        <PeriodsHarness />
      </>
    );

    expect(screen.getAllByRole('group')).toHaveLength(3);
    const currentLaw = screen.getAllByRole('list', { name: 'Current law' });
    expect(
      currentLaw.map((list) =>
        within(list)
          .getAllByRole('listitem')
          .map((item) => item.textContent)
      )
    ).toEqual([
      ['SSI', 'Eligibility for TANF non-cash benefit', 'TANF'],
      ['door', 'window'],
      ['door', 'window'],
    ]);
  });

  /** The dated values a run sends for a provision, as the panel has it. */
  function SentHarness({ provision }: { provision: RunReportProvision }) {
    const rows = useAdjustRows([provision]);
    return (
      <>
        <AdjustRowList
          rows={rows}
          countryId="us"
          noun="provision"
          allRemoved="All removed"
          runYear={2026}
        />
        <output data-testid="sent">
          {JSON.stringify(provisionParameters(rows.adjusted(2026, 'us'))[0].values)}
        </output>
      </>
    );
  }
  const SNAP_WITH_STATE_PROGRAM = [...SNAP_PROGRAMS, 'state_program'];

  test("given every period ticked back to current law then the run sends current law, not the report's list", async () => {
    const user = userEvent.setup();
    seedSnap({ '2009-01-01': SNAP_PROGRAMS, '2028-01-01': SNAP_WITH_STATE_PROGRAM });
    // Build's removal of TANF non-cash eligibility from 2026, over each list current law takes.
    const removedFrom2026: RunReportProvision = {
      ...NO_BBCE,
      intervals: [
        { startDate: '2026-01-01', endDate: '2027-12-31', value: ['ssi', 'tanf'] },
        { startDate: '2028-01-01', endDate: '2100-12-31', value: ['ssi', 'tanf', 'state_program'] },
      ],
    };
    render(<SentHarness provision={removedFrom2026} />);

    for (const box of screen.getAllByRole('checkbox', {
      name: 'Eligibility for TANF non-cash benefit',
    })) {
      await user.click(box);
    }

    expect(JSON.parse(screen.getByTestId('sent').textContent!)).toEqual([
      { startDate: '2026-01-01', endDate: '2027-12-31', value: SNAP_PROGRAMS },
      { startDate: '2028-01-01', endDate: '2100-12-31', value: SNAP_WITH_STATE_PROGRAM },
    ]);
  });

  test("given a one-period list ticked back to current law then the run sends current law's later changes too", async () => {
    const user = userEvent.setup();
    seedSnap({ '2009-01-01': SNAP_PROGRAMS, '2028-01-01': SNAP_WITH_STATE_PROGRAM });
    render(<SentHarness provision={NO_BBCE} />);

    await user.click(
      screen.getByRole('checkbox', { name: 'Eligibility for TANF non-cash benefit' })
    );

    expect(JSON.parse(screen.getByTestId('sent').textContent!)).toEqual([
      { startDate: '2026-01-01', endDate: '2027-12-31', value: SNAP_PROGRAMS },
      { startDate: '2028-01-01', endDate: '2100-12-31', value: SNAP_WITH_STATE_PROGRAM },
    ]);
  });

  test.each([
    ['another order', ['tanf', 'is_tanf_non_cash_eligible', 'ssi']],
    ['a name twice', [...SNAP_PROGRAMS, 'ssi']],
  ])(
    "given the report's only list starts after its year, with %s, then a name unticked and ticked again leaves that list as it was",
    async (_difference, laterList) => {
      const user = userEvent.setup();
      seedSnap({ '2009-01-01': SNAP_PROGRAMS });
      // In 2026, the report's year, the list is still current law's.
      const from2027: RunReportProvision = {
        ...NO_BBCE,
        value: SNAP_PROGRAMS,
        intervals: [{ startDate: '2027-01-01', endDate: '2100-12-31', value: laterList }],
      };
      render(<SentHarness provision={from2027} />);

      const ssi = screen.getByRole('checkbox', { name: 'SSI' });
      await user.click(ssi);
      await user.click(ssi);

      expect(JSON.parse(screen.getByTestId('sent').textContent!)).toEqual(from2027.intervals);
    }
  );

  test('given a name unticked then the run removes it from each list current law takes from the report year', async () => {
    const user = userEvent.setup();
    // Current law gains a state program in 2028.
    seedSnap({ '2009-01-01': SNAP_PROGRAMS, '2028-01-01': [...SNAP_PROGRAMS, 'state_program'] });
    render(<IntervalsHarness />);

    await user.click(screen.getByRole('checkbox', { name: 'SSI' }));

    expect(JSON.parse(screen.getByTestId('intervals').textContent!)).toEqual([
      { startDate: '2026-01-01', endDate: '2027-12-31', value: ['tanf'] },
      { startDate: '2028-01-01', endDate: '2100-12-31', value: ['tanf', 'state_program'] },
    ]);
  });
});

describe('Adjust panel rows for a date', () => {
  test("given a UK report's change to a date then current law beside it is written as the UK writes dates", () => {
    // When
    render(<DateHarness />, 'uk');

    // Then
    expect(screen.getByText(/1 April 2021/)).toBeInTheDocument();
    expect(screen.queryByText(/2021-04-01/)).not.toBeInTheDocument();
  });
});

describe("Adjust panel rows as Build's", () => {
  function RowsHarness({
    provision,
    noun = 'provision',
  }: {
    provision: RunReportProvision;
    noun?: 'provision' | 'assumption';
  }) {
    const rows = useAdjustRows([provision]);
    return (
      <>
        <AdjustRowList
          rows={rows}
          countryId="us"
          noun={noun}
          allRemoved="All removed"
          runYear={2026}
        />
        <output data-testid="adjusted">
          {JSON.stringify(rows.adjusted(2026, 'us')[0]?.intervals)}
        </output>
      </>
    );
  }
  const headings = () => screen.getAllByRole('columnheader').map((heading) => heading.textContent);
  const rowOf = (element: HTMLElement) => element.closest('[role="row"]') as HTMLElement;
  const AMOUNT: RunReportProvision = {
    path: 'gov.example.amount',
    breadcrumb: 'Example → Amount',
    unit: 'currency-USD',
    baselineValue: 2000,
    value: 2500,
  };

  test("given a change the report set from a later year then Effective gives that year, as Build does, until the value is edited here, from the report's year (review round 4)", async () => {
    // Given: a 2026 report whose reform raises an amount from 2028
    const user = userEvent.setup();

    // When
    render(
      <RowsHarness
        provision={{
          ...AMOUNT,
          intervals: [{ startDate: '2028-01-01', endDate: '2100-12-31', value: 2500 }],
        }}
      />
    );

    // Then
    expect(screen.getByText('2028 onward')).toBeInTheDocument();
    expect(screen.queryByText('2026 onward')).not.toBeInTheDocument();

    // When: edited here
    const box = screen.getByLabelText(/^New value for /);
    await user.clear(box);
    await user.type(box, '3000');
    await user.tab();

    // Then
    expect(screen.getByText('2026 onward')).toBeInTheDocument();
    expect(screen.queryByText('2028 onward')).not.toBeInTheDocument();
  });

  test('given a list then its name stands over its two boxes, with when it applies beside them, under the headings every row has', () => {
    // When
    render(<RowsHarness provision={NO_BBCE} />);

    // Then
    expect(headings()).toEqual(['Parameter']);
    expect(screen.getByRole('rowheader')).toHaveTextContent('Categorical eligibility');
    const checklist = rowOf(screen.getByRole('checkbox', { name: 'ssi' }));
    for (const heading of ['Current law', 'New value', 'Effective']) {
      expect(within(checklist).getByText(heading)).toBeInTheDocument();
    }
    expect(within(checklist).getByText('2026 onward')).toBeInTheDocument();
  });

  test('given a value over several periods then its name stands over a row for each, with current law then', async () => {
    // Given: current law rises in 2027
    seedMetadata({
      countryId: 'us',
      parameters: {
        [AMOUNT.path]: {
          parameter: AMOUNT.path,
          label: 'Amount',
          type: 'parameter',
          unit: 'currency-USD',
          values: { '2020-01-01': 2000, '2027-01-01': 2100 },
        },
      },
      regions: [],
      firstYear: 2025,
      lastYear: 2035,
    });
    const user = userEvent.setup();
    render(
      <RowsHarness
        provision={{
          ...AMOUNT,
          intervals: [
            { startDate: '2026-01-01', endDate: '2026-12-31', value: 2500 },
            { startDate: '2027-01-01', endDate: '2100-12-31', value: 2600 },
          ],
        }}
      />
    );

    // Then
    expect(headings()).toEqual(['Parameter', 'Current law', 'New value', 'Effective']);
    expect(screen.getAllByRole('rowheader').map((name) => name.textContent)).toEqual([
      'Amount',
      '2026 only',
      '2027 onward',
    ]);
    const later = screen.getByLabelText('Amount, 2027 onward');
    expect(within(rowOf(later)).getByText('$2,100')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Remove Amount' })).toHaveLength(1);

    // When
    await user.clear(later);
    await user.type(later, '3600');

    // Then
    expect(JSON.parse(screen.getByTestId('adjusted').textContent!)).toEqual([
      { startDate: '2026-01-01', endDate: '2026-12-31', value: 2500 },
      { startDate: '2027-01-01', endDate: '2100-12-31', value: 3600 },
    ]);
    store.dispatch(clearMetadata());
  });

  test("given a yes/no value then it is Build's switch, True or False, beside its current law", async () => {
    // Given
    const user = userEvent.setup();
    render(
      <RowsHarness provision={{ ...AMOUNT, unit: 'bool', baselineValue: true, value: false }} />
    );
    const toggle = screen.getByRole('switch', { name: 'New value for Amount' });
    expect(toggle).not.toBeChecked();
    expect(within(rowOf(toggle)).getAllByRole('cell')[0]).toHaveTextContent(/^True$/);

    // When
    await user.click(toggle);

    // Then
    expect(JSON.parse(screen.getByTestId('adjusted').textContent!)).toEqual([
      expect.objectContaining({ startDate: '2026-01-01', value: true }),
    ]);
  });

  test("given a model assumption then its headings are the assumptions' words, and its boxes are as tall as the panel's", () => {
    // When
    render(<RowsHarness provision={AMOUNT} noun="assumption" />);

    // Then
    expect(headings()).toEqual(['Assumption', 'Default value', 'New value', 'Effective']);
    expect(
      screen.getByRole('table', { name: 'Assumptions' }).closest('[class~="tw:@container"]')
    ).toHaveClass('tw:[&_[data-slot=input]]:h-11');
  });
});
