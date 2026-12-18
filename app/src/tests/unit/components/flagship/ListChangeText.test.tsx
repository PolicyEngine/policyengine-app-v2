import { render, screen } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import ListChangeText, { ListText } from '@/components/flagship/ListChangeText';
import { FOREVER } from '@/constants';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { bullets, shownText } from '@/tests/fixtures/components/flagship/bulletedLists';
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

/** Each bulleted list shown, as text, under its heading. */
const shownLists = (container: HTMLElement) =>
  [...container.querySelectorAll('[role="list"]')].map((list) => shownText(list.parentElement!));

describe('ListChangeText', () => {
  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  test('given a name removed from 2026 then it says so by label, with no code', () => {
    seedLists();

    const { container } = render(
      <ListChangeText
        path={SNAP_PATH}
        intervals={[{ startDate: '2026-01-01', endDate: FOREVER, value: ['ssi', 'tanf'] }]}
        baselineValue={SNAP_PROGRAMS}
      />
    );

    expect(shownLists(container)).toEqual([
      `Removes from 2026\n${bullets('Eligibility for TANF non-cash benefit')}`,
    ]);
    expect(screen.queryByText(/is_tanf_non_cash_eligible/)).not.toBeInTheDocument();
  });

  test('given one list to 2100 through a change in the law then each period reads apart', () => {
    seedLists();
    const kept = ITEMIZING_2026.filter((name) => name !== 'wagering_losses_deduction');

    const { container } = render(
      <ListChangeText
        path={ITEMIZING_PATH}
        intervals={[{ startDate: '2026-01-01', endDate: FOREVER, value: kept }]}
        baselineValue={ITEMIZING_2026}
      />
    );

    expect(shownLists(container)).toEqual([
      `Removes from 2026 to 2028\n${bullets('Wagering losses deduction')}`,
      `Removes from 2029\n${bullets('Wagering losses deduction')}`,
      `Adds from 2029\n${bullets('Tip income deduction')}`,
    ]);
  });

  test('given a change for one range then it reads with its dates', () => {
    seedLists();

    const { container } = render(
      <ListChangeText
        path={SNAP_PATH}
        intervals={[{ startDate: '2027-01-01', endDate: '2028-12-31', value: ['ssi', 'tanf'] }]}
        baselineValue={SNAP_PROGRAMS}
      />
    );

    expect(shownLists(container)).toEqual([
      `Removes from 2027 to 2028\n${bullets('Eligibility for TANF non-cash benefit')}`,
    ]);
  });

  test('given a change for one year then it reads in that year', () => {
    seedLists();

    const { container } = render(
      <ListChangeText
        path={SNAP_PATH}
        intervals={[{ startDate: '2027-01-01', endDate: '2027-12-31', value: ['ssi', 'tanf'] }]}
        baselineValue={SNAP_PROGRAMS}
      />
    );

    expect(shownLists(container)).toEqual([
      `Removes in 2027\n${bullets('Eligibility for TANF non-cash benefit')}`,
    ]);
  });

  test('given a list then ListText shows an option a row, by label, after a dot', () => {
    seedLists();

    const { container } = render(<ListText path={SNAP_PATH} list={SNAP_PROGRAMS} />);

    expect(shownText(container)).toBe(
      bullets('SSI', 'Eligibility for TANF non-cash benefit', 'TANF')
    );
    expect(screen.getByRole('list')).toBeInTheDocument();
  });

  test('given an empty list then ListText says None', () => {
    seedLists();

    const { container } = render(<ListText path={SNAP_PATH} list={[]} />);

    expect(container).toHaveTextContent(/^None$/);
  });

  test('given the same list as it is compared with then ListText says No change', () => {
    seedLists();

    const { container } = render(
      <ListText path={SNAP_PATH} list={SNAP_PROGRAMS} comparedWith={SNAP_PROGRAMS} />
    );

    expect(container).toHaveTextContent(/^No change$/);
  });

  test('given a long list where a button cannot go then it says how many more it holds', () => {
    seedLists();
    const counties = Array.from({ length: 12 }, (_, index) => `COUNTY_${index + 1}`);

    const { container } = render(<ListText path={SNAP_PATH} list={counties} rest="text" />);

    expect(shownText(container)).toBe(`${bullets(...counties.slice(0, 8))}\nand 4 more`);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('given one or two options past the first eight then they all show', () => {
    seedLists();
    const counties = Array.from({ length: 10 }, (_, index) => `COUNTY_${index + 1}`);

    const { container } = render(<ListText path={SNAP_PATH} list={counties} />);

    expect(shownText(container)).toBe(bullets(...counties));
  });
});
