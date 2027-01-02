import { render, screen, userEvent } from '@test-utils';
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import AddParameterBar from '@/components/flagship/reform/AddParameterBar';
import { typography } from '@/designTokens';
import { clearDraftReform } from '@/libs/draftReform';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  DEDUCTION_PARAMETERS,
  seedDeductionMetadata,
  seedMetadata,
} from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import { mockScreenWidth, SCREEN_WIDTHS } from '@/tests/fixtures/hooks/useMediaQueryMocks';
import { subscribeToEvents } from '@/utils/analytics';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

const search = () => screen.getByRole('combobox', { name: 'Search parameters' });

describe('AddParameterBar placeholder', () => {
  beforeEach(() => {
    clearDraftReform();
    seedDeductionMetadata();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    store.dispatch(clearMetadata());
  });

  test('given a wide screen then the bar asks with an example', () => {
    // Given
    mockScreenWidth(SCREEN_WIDTHS.DESKTOP);

    // When
    render(<AddParameterBar onPick={vi.fn()} />);

    // Then — the default, as before
    expect(search()).toHaveAttribute(
      'placeholder',
      'Add a parameter — search by name, e.g. child tax credit'
    );
  });

  test('given a phone then the bar asks with the same words', () => {
    // Given
    mockScreenWidth(SCREEN_WIDTHS.PHONE);

    // When
    render(<AddParameterBar onPick={vi.fn()} />);

    // Then
    expect(search()).toHaveAttribute(
      'placeholder',
      'Add a parameter — search by name, e.g. child tax credit'
    );
    // Where they don't fit, they end with "…".
    expect(search()).toHaveClass('tw:text-ellipsis');
  });

  test('given a phone and the bar at the foot of the reform then it asks for another with the same words', () => {
    // Given
    mockScreenWidth(SCREEN_WIDTHS.PHONE);

    // When
    render(<AddParameterBar onPick={vi.fn()} inTable />);

    // Then
    expect(search()).toHaveAttribute(
      'placeholder',
      'Add another parameter — search by name, e.g. earned income tax credit'
    );
  });
});

describe('AddParameterBar analytics', () => {
  beforeEach(() => {
    clearDraftReform();
    seedDeductionMetadata();
    mockScreenWidth(SCREEN_WIDTHS.DESKTOP);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    store.dispatch(clearMetadata());
  });

  test('given a search result picked then one event sends its rank and the query length, not the query', async () => {
    const user = userEvent.setup();
    const listener = vi.fn();
    onTestFinished(subscribeToEvents(listener));
    const onPick = vi.fn();
    render(<AddParameterBar onPick={onPick} autoFocus />);

    await user.type(search(), 'personal exemption');
    const options = await screen.findAllByRole('option');
    await user.click(options[0]);

    expect(onPick).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls).toEqual([
      [
        'event',
        'parameter_search_selected',
        { country_id: 'us', rank: 1, is_breakdown: false, in_folder: false, query_length: 18 },
      ],
    ]);
    expect(JSON.stringify(listener.mock.calls)).not.toContain('exemption');
  });

  test('given a yes/no parameter found then its value reads as its switch does', async () => {
    // Given
    const user = userEvent.setup();
    const path = 'gov.irs.credits.ctc.adult_ssn_requirement_applies';
    seedMetadata({
      countryId: 'us',
      parameters: {
        [path]: {
          parameter: path,
          label: 'Adult identification requirement applies',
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
    render(<AddParameterBar onPick={vi.fn()} autoFocus />);

    // When
    await user.type(search(), 'adult identification');

    // Then
    const [found] = await screen.findAllByRole('option');
    expect(found).toHaveTextContent('True');
  });
});

describe('AddParameterBar policy tree', () => {
  beforeEach(() => {
    clearDraftReform();
    seedDeductionMetadata();
    mockScreenWidth(SCREEN_WIDTHS.DESKTOP);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    store.dispatch(clearMetadata());
  });

  test('given a phone then the button that opens the policy tree is as wide as its row', () => {
    // Given / When
    render(<AddParameterBar onPick={vi.fn()} />);

    // Then
    expect(screen.getByRole('button', { name: /browse the policy tree/i })).toHaveClass(
      'tw:max-sm:w-full',
      'tw:max-sm:justify-center'
    );
  });

  test('given the policy tree is open then typing a query closes it and shows the results', async () => {
    const user = userEvent.setup();
    render(<AddParameterBar onPick={vi.fn()} autoFocus />);

    await user.click(screen.getByRole('button', { name: /browse the policy tree/i }));
    expect(screen.getByRole('button', { name: 'Close the policy tree' })).toBeInTheDocument();

    await user.type(search(), 'personal exemption');

    // Every letter stays, the first one too.
    expect(search()).toHaveValue('personal exemption');
    expect(screen.queryByRole('button', { name: 'Close the policy tree' })).not.toBeInTheDocument();
    expect((await screen.findAllByRole('option')).length).toBeGreaterThan(0);
  });

  test('given the policy tree opened then the button that opened it says it closes it, and does (visual review)', async () => {
    // Given
    const user = userEvent.setup();
    render(<AddParameterBar onPick={vi.fn()} autoFocus />);

    // When
    await user.click(screen.getByRole('button', { name: 'Browse the policy tree' }));

    // Then: the only close button, as the top level has none of its own
    const close = screen.getByRole('button', { name: 'Close the policy tree' });
    expect(close).toHaveTextContent('Close the policy tree');
    expect(close).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.queryByRole('button', { name: 'Browse the policy tree' })
    ).not.toBeInTheDocument();

    // When
    await user.click(close);

    // Then
    expect(screen.getByRole('button', { name: 'Browse the policy tree' })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
    expect(
      screen.queryByRole('region', { name: 'Browse the policy tree' })
    ).not.toBeInTheDocument();
  });
});

describe('AddParameterBar with a list of names', () => {
  /** Lists of one name and of none, beside the fixture's list of two. */
  const LIST_PARAMETERS = {
    ...DEDUCTION_PARAMETERS,
    'gov.states.ar.tax.income.credits.refundable': {
      parameter: 'gov.states.ar.tax.income.credits.refundable',
      label: 'Arkansas refundable income tax credits',
      type: 'parameter',
      unit: 'list',
      economy: true,
      household: true,
      values: { '2021-01-01': [] },
    },
    'gov.states.ar.tax.income.credits.non_refundable': {
      parameter: 'gov.states.ar.tax.income.credits.non_refundable',
      label: 'Arkansas non-refundable income tax credits',
      type: 'parameter',
      unit: 'list',
      economy: true,
      household: true,
      values: { '2021-01-01': ['ar_cdcc'] },
    },
  };

  beforeEach(() => {
    clearDraftReform();
    seedMetadata({
      countryId: 'us',
      parameters: LIST_PARAMETERS,
      regions: [],
      firstYear: 2025,
      lastYear: 2027,
    });
    mockScreenWidth(SCREEN_WIDTHS.DESKTOP);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    store.dispatch(clearMetadata());
  });

  test("then the three filters under the bar are as tall as the run bar's controls, 44px, in its text size, on every screen (audit 16)", () => {
    // Given / When
    render(<AddParameterBar onPick={vi.fn()} />);

    // Then: the jurisdiction menu and the contributed filter
    const jurisdictions = screen.getByRole('button', { name: /^State scope: All jurisdictions/ });
    const contributed = screen.getByLabelText('Include contributed parameters').closest('label')!
      .parentElement as HTMLElement;
    for (const control of [jurisdictions, contributed]) {
      expect(control).toHaveClass('tw:h-11', 'tw:max-sm:min-h-11');
      expect(control).toHaveStyle({ fontSize: typography.fontSize.sm });
      expect(control.className).not.toMatch(/max-sm:(min-)?h-10/);
    }
    // And the policy tree's button
    const browse = screen.getByRole('button', { name: /browse the policy tree/i });
    expect(browse).toHaveClass('tw:h-11');
    expect(browse.className).not.toMatch(/h-\[30px\]|max-sm:h-10/);
    expect(browse).toHaveStyle({ fontSize: typography.fontSize.sm });
  });

  test('given a phone and a place name longer than two lines then its row grows, both halves alike, rather than the name spilling past the border (review)', () => {
    // When
    render(<AddParameterBar onPick={vi.fn()} />);

    // Then: on a phone the filters keep 44px as their least height, not a fixed one
    const jurisdictions = screen.getByRole('button', { name: /^State scope: All jurisdictions/ });
    const contributed = screen.getByLabelText('Include contributed parameters').closest('label')!
      .parentElement as HTMLElement;
    for (const control of [jurisdictions, contributed]) {
      expect(control).toHaveClass('tw:max-sm:h-auto', 'tw:max-sm:min-h-11');
      expect(control.style.height).toBe('');
    }
    // And the two halves of a row stretch to the taller one
    expect(jurisdictions.parentElement).toHaveClass('tw:max-sm:items-stretch');
  });

  test('given a phone then "Include contributed" wraps within its half of the row, as "Add model assumptions" does in the run bar, rather than running past its border (visual review)', () => {
    // When
    render(<AddParameterBar onPick={vi.fn()} />);

    // Then
    const label = screen.getByLabelText('Include contributed parameters').closest('label')!;
    expect(label).toHaveClass(
      'tw:whitespace-nowrap',
      'tw:max-sm:whitespace-normal',
      'tw:max-sm:leading-tight'
    );
    expect(label.style.whiteSpace).toBe('');
    expect(label).toHaveStyle({ minWidth: '0' });
    expect(label.parentElement).toHaveStyle({ minWidth: '0' });
  });

  test('given a list in the results then its value says how many options it holds', async () => {
    const user = userEvent.setup();
    render(<AddParameterBar onPick={vi.fn()} autoFocus />);

    await user.type(search(), 'added social security');

    expect(await screen.findByText('2 options')).toBeInTheDocument();
    expect(screen.queryByText(/\bnames?$/)).not.toBeInTheDocument();
  });

  test('given a list of one option and one current law leaves empty then they say "1 option" and "No options"', async () => {
    const user = userEvent.setup();
    render(<AddParameterBar onPick={vi.fn()} autoFocus />);

    await user.type(search(), 'arkansas income tax credits');

    expect(await screen.findByText('1 option')).toBeInTheDocument();
    expect(screen.getByText('No options')).toBeInTheDocument();
    expect(screen.queryByText(/\bnames?$/)).not.toBeInTheDocument();
  });
});
