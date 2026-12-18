import { render, screen } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import ListChangeText, { ListText } from '@/components/flagship/ListChangeText';
import ProvisionList from '@/components/flagship/ProvisionList';
import ReportChanges from '@/components/flagship/report/ReportChanges';
import { FOREVER } from '@/constants';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { seedMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

const SNAP_PATH = 'gov.usda.snap.categorical_eligibility';
const SNAP_PROGRAMS = ['ssi', 'is_tanf_non_cash_eligible', 'tanf'];
const ITEMIZING_PATH = 'gov.irs.deductions.deductions_if_itemizing';
const ITEMIZING_2026 = ['qbid', 'wagering_losses_deduction', 'itemized', 'tip_income_deduction'];
const ITEMIZING_2029 = ['qbid', 'wagering_losses_deduction', 'itemized'];

const seedLists = () =>
  seedMetadata({
    countryId: 'us',
    parameters: {
      [SNAP_PATH]: {
        parameter: SNAP_PATH,
        label: 'Categorical eligibility',
        type: 'parameter',
        unit: null,
        values: { '2009-01-01': SNAP_PROGRAMS },
      },
      [ITEMIZING_PATH]: {
        parameter: ITEMIZING_PATH,
        label: 'Deductions if itemizing',
        type: 'parameter',
        unit: 'list',
        values: { '2026-01-01': ITEMIZING_2026, '2029-01-01': ITEMIZING_2029 },
      },
    },
    variables: {
      ssi: { label: 'SSI' },
      is_tanf_non_cash_eligible: { label: 'Eligibility for TANF non-cash benefit' },
      tanf: { label: 'TANF' },
      wagering_losses_deduction: { label: 'Wagering losses deduction' },
      tip_income_deduction: { label: 'Tip income deduction' },
    },
    regions: [],
    firstYear: 2025,
    lastYear: 2035,
  });

describe('ListChangeText', () => {
  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  test('given a name removed from 2026 then it says so by label, with no code', () => {
    seedLists();

    render(
      <ListChangeText
        path={SNAP_PATH}
        intervals={[{ startDate: '2026-01-01', endDate: FOREVER, value: ['ssi', 'tanf'] }]}
        baselineValue={SNAP_PROGRAMS}
      />
    );

    expect(
      screen.getByText('removes Eligibility for TANF non-cash benefit from 2026')
    ).toBeInTheDocument();
    expect(screen.queryByText(/is_tanf_non_cash_eligible/)).not.toBeInTheDocument();
  });

  test('given one list to 2100 through a change in the law then each period reads apart', () => {
    seedLists();
    const kept = ITEMIZING_2026.filter((name) => name !== 'wagering_losses_deduction');

    render(
      <ListChangeText
        path={ITEMIZING_PATH}
        intervals={[{ startDate: '2026-01-01', endDate: FOREVER, value: kept }]}
        baselineValue={ITEMIZING_2026}
      />
    );

    expect(screen.getByText('removes Wagering losses deduction, 2026 to 2028')).toBeInTheDocument();
    expect(
      screen.getByText('removes Wagering losses deduction; adds Tip income deduction from 2029')
    ).toBeInTheDocument();
  });

  test('given a change for one range then it reads with its dates', () => {
    seedLists();

    render(
      <ListChangeText
        path={SNAP_PATH}
        intervals={[{ startDate: '2027-01-01', endDate: '2028-12-31', value: ['ssi', 'tanf'] }]}
        baselineValue={SNAP_PROGRAMS}
      />
    );

    expect(
      screen.getByText('removes Eligibility for TANF non-cash benefit, 2027 to 2028')
    ).toBeInTheDocument();
  });

  test('given a list then ListText names it by label', () => {
    seedLists();

    render(<ListText path={SNAP_PATH} list={SNAP_PROGRAMS} />);

    expect(
      screen.getByText('SSI, Eligibility for TANF non-cash benefit, TANF')
    ).toBeInTheDocument();
  });
});

describe('A list in a bill already in law', () => {
  const PRIOR = ['qbid', 'itemized'];
  // Today's law includes the bill's tip income deduction.
  const TODAY = ['qbid', 'itemized', 'tip_income_deduction'];
  const ENACTED = {
    path: ITEMIZING_PATH,
    breadcrumb: 'IRS → Deductions → Deductions if itemizing',
    unit: 'list',
    baselineValue: PRIOR,
    value: TODAY,
  };

  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  const seedEnacted = () =>
    seedMetadata({
      countryId: 'us',
      parameters: {
        [ITEMIZING_PATH]: {
          parameter: ITEMIZING_PATH,
          label: 'Deductions if itemizing',
          type: 'parameter',
          unit: 'list',
          values: { '2018-01-01': PRIOR, '2025-01-01': TODAY },
        },
      },
      variables: { tip_income_deduction: { label: 'Tip income deduction' } },
      regions: [],
      firstYear: 2025,
      lastYear: 2035,
    });

  test('given the Reforms page lists it against prior law then it reads as what the bill adds', () => {
    seedEnacted();

    render(<ProvisionList provisions={[ENACTED]} sameValueNote="" priorLaw />);

    expect(screen.getByText(/adds Tip income deduction/)).toBeInTheDocument();
    expect(screen.queryByText(/no change/)).not.toBeInTheDocument();
  });

  test("given the bill's report compares with prior law then its policy changes say what it adds", () => {
    seedEnacted();

    render(<ReportChanges provisions={[ENACTED]} priorLawBaseline />);

    // The row reads in the table and in its narrow-screen card.
    expect(screen.getAllByText(/adds Tip income deduction/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/no change/)).not.toBeInTheDocument();
  });
});
