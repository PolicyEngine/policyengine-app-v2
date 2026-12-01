import type { ReactNode } from 'react';
import { renderWithCountry, screen, userEvent, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useAppLocation } from '@/contexts/LocationContext';
import { clearDraftReform, getDraftReform } from '@/libs/draftReform';
import { setExploreEnabled } from '@/libs/featureFlags';
import ExplorePage from '@/pages/flagship/Explore.page';
import { BASELINE_FIXTURE } from '@/tests/fixtures/libs/flagship/explore/baselineFixtures';

const ready = <T,>(data: T) => ({ data, error: null, refetch: vi.fn() });

vi.mock('@/hooks/useExploreData', () => ({
  useExploreData: () => ({
    baseline: ready(BASELINE_FIXTURE),
    states: ready([]),
    districts: ready([]),
  }),
}));

// The map draws on a canvas; its stand-in offers the same choices as buttons.
vi.mock('@/components/flagship/explore/PlaceMap', () => ({
  default: ({
    onSelect,
    onSelectDistrict,
    rows,
    legend,
    allDistricts,
    controls,
  }: {
    onSelect: (code: string | null) => void;
    onSelectDistrict: (id: string) => void;
    rows: unknown[];
    legend?: { low: string; high: string };
    allDistricts: boolean;
    controls?: ReactNode;
  }) => (
    <>
      <button type="button" onClick={() => onSelect('OH')}>
        {rows.length === 0 ? 'Map: no values' : 'Map: Ohio'}
      </button>
      <button type="button" onClick={() => onSelectDistrict('OH-09')}>
        Map: OH-09
      </button>
      {legend && <output aria-label="Legend">{`${legend.low} to ${legend.high}`}</output>}
      <output aria-label="Map shows">{allDistricts ? 'every district' : 'states'}</output>
      {controls}
    </>
  ),
}));

function Where() {
  const { pathname, search } = useAppLocation();
  return <output aria-label="Location">{`${pathname}${search}`}</output>;
}

function renderPage(path = '/us/explore') {
  return renderWithCountry(
    <>
      <ExplorePage />
      <Where />
    </>,
    'us',
    path
  );
}

describe('ExplorePage', () => {
  beforeEach(() => {
    setExploreEnabled(true);
  });

  afterEach(() => {
    setExploreEnabled(false);
    clearDraftReform();
  });

  test('given the nation then the statement shows the states combined, beside the Census rate', async () => {
    renderPage();

    expect(
      await screen.findByRole('heading', {
        name: 'In the United States, 14.3% of people are in poverty (SPM)',
        level: 1,
      })
    ).toBeInTheDocument();
    // Ohio 10.6% of 11.8M people and California 15.4% of 39M.
    expect(screen.getByText('14.3%')).toBeInTheDocument();
    expect(screen.getByText(/all states combined/)).toBeInTheDocument();
    // No ranking of the states.
    expect(screen.queryByText(/Highest in|Lowest in/)).not.toBeInTheDocument();
    expect(screen.queryByText('The country today')).not.toBeInTheDocument();
    // The header is the small line and one sentence: no other text.
    expect(screen.getByText('Current law · 2026')).toBeInTheDocument();
    expect(screen.getByRole('banner')).not.toHaveTextContent(/Supplemental Poverty Measure\./);
    // The cautions are in "How we measure this".
    expect(screen.getByText(/Before you quote this/)).toBeInTheDocument();
    // The Census figure is there too, not in the place card.
    expect(
      screen.getByText(/The Census Bureau measures 12.9% for the United States/)
    ).toBeInTheDocument();
    expect(screen.getByText(/placeholders, not model output/)).toBeInTheDocument();
  });

  test('given a state picked on the map then the link and the heading name it, with no rank', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Map: Ohio' }));

    expect(
      screen.getByRole('heading', { name: /^In Ohio, 10.6% of people/, level: 1 })
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Location')).toHaveTextContent('/us/explore?region=state/oh');
    expect(screen.getByText('10.6%', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.queryByText(/highest of 2 states/)).not.toBeInTheDocument();
  });

  test('given a district picked on the map then the page goes to it, and again goes back to the state', async () => {
    const user = userEvent.setup();
    renderPage('/us/explore?region=state/oh');

    await user.click(await screen.findByRole('button', { name: 'Map: OH-09' }));
    expect(screen.getByLabelText('Location')).toHaveTextContent(
      '/us/explore?region=congressional_district/OH-09'
    );

    await user.click(screen.getByRole('button', { name: 'Map: OH-09' }));
    expect(screen.getByLabelText('Location')).toHaveTextContent('/us/explore?region=state/oh');
  });

  test('given the states then the map gets the two ends of the color scale', async () => {
    renderPage();

    // Ohio is the lowest state in the fixture and California the highest.
    expect(await screen.findByLabelText('Legend')).toHaveTextContent('10.6% to 15.4%');
  });

  test('given a state picked in the row of states then the page goes to it', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'California: 15.4%' }));

    expect(screen.getByLabelText('Location')).toHaveTextContent('/us/explore?region=state/ca');
  });

  test('given a district link then the page shows the district, with a caution', async () => {
    renderPage('/us/explore?region=congressional_district/OH-09');

    expect(
      await screen.findByRole('heading', { name: /^In OH-09, /, level: 1 })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ohio' })).toBeInTheDocument();
    expect(screen.getByText(/A district estimate, from a small sample/)).toBeInTheDocument();
    // The state's value stands beside the district's; no rank is given.
    expect(screen.getByText('Ohio: 10.6%')).toBeInTheDocument();
    expect(screen.queryByText(/highest of/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'microcosm#1673' })[0]).toHaveAttribute(
      'href',
      'https://github.com/PolicyEngine/microcosm/issues/1673'
    );
  });

  test('given a state then its districts are listed, and one opens on a click', async () => {
    const user = userEvent.setup();
    renderPage('/us/explore?region=state/oh');

    const list = await screen.findByRole('region', { name: 'Congressional districts' });
    await user.click(within(list).getByRole('button', { name: /OH-09/ }));

    expect(screen.getByLabelText('Location')).toHaveTextContent(
      '/us/explore?region=congressional_district/OH-09'
    );
  });

  test('given another measure from the menu then the statement and the link follow it', async () => {
    const user = userEvent.setup();
    renderPage('/us/explore?region=state/oh');

    await user.click(await screen.findByRole('radio', { name: 'Children' }));

    expect(
      screen.getByRole('heading', { name: /of children are in poverty \(SPM\)$/, level: 1 })
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Children' })).toBeChecked();
    expect(screen.getByLabelText('Location')).toHaveTextContent(
      '/us/explore?metric=child_poverty&region=state/oh'
    );
    expect(screen.getByText(/of children are in poverty/)).toBeInTheDocument();
  });

  test('given the topic tabs then each topic shows its measures as chips, with short names', async () => {
    const user = userEvent.setup();
    renderPage();

    expect((await screen.findAllByRole('tab')).map((tab) => tab.textContent)).toEqual([
      'Poverty',
      'Income',
      'Inequality',
      'Benefits',
      'Taxes',
    ]);
    expect(screen.getByRole('tab', { name: 'Poverty' })).toHaveAttribute('aria-selected', 'true');
    const chips = () =>
      within(screen.getByRole('radiogroup', { name: /measures$/ }))
        .getAllByRole('radio')
        .map((chip) => chip.textContent);
    expect(chips()).toEqual(['All people', 'Children', 'Seniors', 'Deep poverty']);

    // A topic opens on its first measure.
    await user.click(screen.getByRole('tab', { name: 'Benefits' }));
    expect(screen.getByLabelText('Location')).toHaveTextContent('metric=receipt_snap');
    expect(chips()).toEqual([
      'SNAP',
      'Medicaid',
      'EITC',
      'Child Tax Credit',
      'ACA premium tax credit',
      'SSI',
      'School meals',
      'WIC',
      'TANF',
      'Social Security',
    ]);

    await user.click(screen.getByRole('tab', { name: 'Inequality' }));
    expect(chips()).toEqual(['Gini index', 'Top 10% share', 'Top 1% share']);
    // The headline's measure is plain text: no menu opens from it.
    expect(screen.queryByTitle('Change the measure')).not.toBeInTheDocument();
  });

  test('given the arrow keys on the chips then the next measure is chosen', async () => {
    const user = userEvent.setup();
    renderPage();

    (await screen.findByRole('radio', { name: 'All people' })).focus();
    await user.keyboard('{ArrowRight}');

    expect(screen.getByRole('radio', { name: 'Children' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Children' })).toHaveFocus();
    expect(screen.getByLabelText('Location')).toHaveTextContent('metric=child_poverty');
  });

  test('given the Districts switch then the map shows every district, with the same link', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByLabelText('Map shows')).toHaveTextContent('states');
    await user.click(screen.getByRole('radio', { name: 'Districts' }));

    expect(screen.getByLabelText('Map shows')).toHaveTextContent('every district');
    expect(screen.getByRole('radio', { name: 'Districts' })).toBeChecked();
    expect(screen.getByLabelText('Location')).toHaveTextContent('/us/explore');

    await user.click(screen.getByRole('radio', { name: 'States' }));
    expect(screen.getByLabelText('Map shows')).toHaveTextContent('states');
  });

  test('given a measure with no district figures then Districts is off and says why', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('radio', { name: 'Districts' }));
    // SNAP has no district value in the fixture.
    await user.click(screen.getByRole('tab', { name: 'Benefits' }));

    const districts = screen.getByRole('radio', { name: 'Districts' });
    expect(districts).toHaveAttribute('aria-disabled', 'true');
    expect(districts).toHaveAttribute('title', 'No district figures for this measure');
    expect(screen.getByRole('radio', { name: 'States' })).toBeChecked();
    expect(screen.getByLabelText('Map shows')).toHaveTextContent('states');
  });

  test('given a measure with a known gap then the state shows its value and the note links the issue', async () => {
    renderPage('/us/explore?metric=receipt_ssi&region=state/oh');

    expect(
      await screen.findByRole('heading', { name: /^In Ohio, /, level: 1 })
    ).toBeInTheDocument();
    expect(screen.getByText('2.0%', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'microcosm#509' })).toHaveAttribute(
      'href',
      'https://github.com/PolicyEngine/microcosm/pull/509'
    );
  });

  test('given build a reform then Build opens with the place in the draft', async () => {
    const user = userEvent.setup();
    renderPage('/us/explore?region=state/oh');

    await user.click(await screen.findByRole('button', { name: 'Build a reform for Ohio' }));

    expect(screen.getByLabelText('Location')).toHaveTextContent('/us/build');
    expect(getDraftReform()?.population).toEqual({ scope: 'national', region: 'state/oh' });
  });

  test('given a rule that changes the measure then Build opens at that rule, for the place', async () => {
    const user = userEvent.setup();
    renderPage('/us/explore?region=state/oh');

    await user.click(await screen.findByRole('button', { name: /Raise the SNAP maximum benefit/ }));

    expect(screen.getByLabelText('Location')).toHaveTextContent(
      '/us/build?q=snap%20maximum%20allotment'
    );
    expect(getDraftReform()?.population).toEqual({ scope: 'national', region: 'state/oh' });
  });

  test('given a program from the menu then the card shows the reach of each program', async () => {
    const user = userEvent.setup();
    renderPage('/us/explore?region=state/oh');

    await user.click(await screen.findByRole('tab', { name: 'Benefits' }));

    expect(screen.getByLabelText('Location')).toHaveTextContent('metric=receipt_snap');
    expect(screen.getByRole('region', { name: 'Reach of each program' })).toBeInTheDocument();
  });

  test('given the flag off then the page sends the user to Build', async () => {
    setExploreEnabled(false);
    renderPage();

    expect(await screen.findByLabelText('Location')).toHaveTextContent('/us/build');
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });
});
