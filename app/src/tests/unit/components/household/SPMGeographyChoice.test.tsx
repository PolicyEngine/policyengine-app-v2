import { useState } from 'react';
import { fireEvent, render, screen, userEvent, waitFor } from '@test-utils';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import HouseholdBuilderForm from '@/components/household/HouseholdBuilderForm';
import SPMGeographyChoice from '@/components/household/SPMGeographyChoice';
import SPMMethodologyFootnote from '@/components/household/SPMMethodologyFootnote';
import { Household } from '@/models/Household';
import { US_BUILDER_METADATA_WITH_STATES } from '@/tests/fixtures/components/household/householdBuilderFormMocks';
import {
  allowSharedSelectPointerEvents,
  chooseCounty,
  chooseThreshold,
} from '@/tests/fixtures/spm/spmChoiceActions';
import {
  ALAMEDA_COUNTY,
  CALIFORNIA_COUNTY_COUNT,
  COUNTIES_IN_MODEL_STATES,
  COUNTY_SEARCH_PLACEHOLDER,
  COUNTY_SPM,
  FIRST_COUNTY_WITHOUT_STATE,
  householdInState,
  LOCAL_THRESHOLD,
  LOS_ANGELES_COUNTY,
  NATIONAL_SPM,
  NATIONAL_THRESHOLD,
  NEW_YORK_COUNTY,
  RESOLVED_CANONICAL_METADATA,
  RESOLVED_LEGACY_METADATA,
  SELECT_PLACEHOLDER,
  SPM_GEOGRAPHY_DESCRIPTION,
  SPM_GEOGRAPHY_LABEL,
  SPM_RECEIPT,
  SPM_TEST_YEAR,
  SPM_THRESHOLD_LIST_LABEL,
  stateOnlyHousehold,
} from '@/tests/fixtures/spm/spmMocks';

const SPM_AREA_ID = '31080';
const SECOND_HOUSEHOLD_KEY = 'second household';

function Choice({ initial = stateOnlyHousehold() }: { initial?: Household }) {
  const [household, setHousehold] = useState(initial);
  return (
    <SPMGeographyChoice
      household={household}
      year={SPM_TEST_YEAR}
      metadata={RESOLVED_CANONICAL_METADATA}
      onChange={setHousehold}
    />
  );
}

/** The whole builder, with the State list and the real County list. */
function Builder({ initial, onChange }: { initial: Household; onChange?: (h: Household) => void }) {
  const [household, setHousehold] = useState(initial);
  return (
    <HouseholdBuilderForm
      household={household}
      metadata={US_BUILDER_METADATA_WITH_STATES}
      year={SPM_TEST_YEAR}
      maritalStatus="single"
      numChildren={0}
      basicPersonFields={[]}
      basicNonPersonFields={['state_name']}
      onChange={(next) => {
        setHousehold(next);
        onChange?.(next);
      }}
      onMaritalStatusChange={vi.fn()}
      onNumChildrenChange={vi.fn()}
      labelInputs
    />
  );
}

/** Opens a county list once its counties have loaded, and gives the options it shows. */
async function countyOptions(user: ReturnType<typeof userEvent.setup>, list: string = 'County') {
  const trigger = screen.getByRole('combobox', { name: list });
  await waitFor(() => expect(trigger).toBeEnabled());
  await user.click(trigger);
  return screen.getAllByRole('option').map((option) => option.textContent);
}

describe('SPM geography choice', () => {
  beforeAll(allowSharedSelectPointerEvents);

  test.each([
    ['pending', { ...RESOLVED_CANONICAL_METADATA, loading: true }, /Wait for model information/],
    ['failed', { ...RESOLVED_CANONICAL_METADATA, error: 'Network error' }, /Reload the page/],
    [
      'different country',
      { ...RESOLVED_CANONICAL_METADATA, currentCountry: 'uk' },
      /Wait for model information/,
    ],
  ] as const)(
    'given %s metadata then stale choices cannot be edited',
    (_name, metadata, message) => {
      render(
        <SPMGeographyChoice
          household={stateOnlyHousehold().withSPM(NATIONAL_SPM)}
          year={SPM_TEST_YEAR}
          metadata={metadata}
          onChange={vi.fn()}
        />
      );
      expect(screen.getByRole('status')).toHaveTextContent(message);
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    }
  );

  test('given a state-only household then the threshold list shows Select, as the State list does, until one is chosen', async () => {
    // Given
    const user = userEvent.setup();
    render(<Choice />);
    const threshold = screen.getByRole('combobox', { name: SPM_THRESHOLD_LIST_LABEL });
    expect(threshold).toHaveTextContent(SELECT_PLACEHOLDER);
    expect(threshold).toHaveAttribute('data-placeholder');

    // When
    await chooseThreshold(user, NATIONAL_THRESHOLD);

    // Then
    expect(threshold).toHaveTextContent(NATIONAL_THRESHOLD);
    expect(screen.queryByRole('combobox', { name: 'County' })).not.toBeInTheDocument();
  });

  test('given the choice then its lists are the shared drop-down list, 320 px wide or the width there is', () => {
    // Given
    render(<Choice initial={stateOnlyHousehold().withSPM(COUNTY_SPM)} />);

    // Then
    for (const list of [SPM_THRESHOLD_LIST_LABEL, 'County']) {
      const trigger = screen.getByRole('combobox', { name: list });
      expect(trigger).toHaveAttribute('data-slot', 'select-trigger');
      expect(trigger).toHaveClass('tw:w-full', 'tw:px-3');
      expect(trigger.closest('.tw\\:w-80')).toHaveClass('tw:max-w-full');
    }
  });

  test('given the choice then the threshold list is labelled Selection above it, as County is, and the heading names both', () => {
    // Given
    render(<Choice initial={stateOnlyHousehold().withSPM(COUNTY_SPM)} />);

    // When
    const threshold = screen.getByRole('combobox', { name: SPM_THRESHOLD_LIST_LABEL });
    const county = screen.getByRole('combobox', { name: 'County' });

    // Then: each list's label is a label element just above it, in a box of
    // the same kind, so the two boxes stay level side by side.
    for (const [list, label] of [
      [threshold, SPM_THRESHOLD_LIST_LABEL],
      [county, 'County'],
    ] as const) {
      const labelElement = screen.getByText(label, { selector: 'label' });
      expect(labelElement).toHaveAttribute('for', list.id);
      expect(labelElement.parentElement).toBe(list.parentElement);
      expect(labelElement.parentElement).toHaveClass('tw:w-80', 'tw:max-w-full');
      expect(
        labelElement.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    }
    const group = screen.getByRole('group', { name: SPM_GEOGRAPHY_LABEL });
    expect(group).toContainElement(threshold);
    expect(group).toContainElement(county);
  });

  test('given local thresholds then the threshold list and the County list sit side by side, and stack where they do not fit', () => {
    // Given
    render(<Choice initial={stateOnlyHousehold().withSPM(COUNTY_SPM)} />);
    const threshold = screen.getByRole('combobox', { name: SPM_THRESHOLD_LIST_LABEL });
    const county = screen.getByRole('combobox', { name: 'County' });

    // When
    let row = threshold.parentElement;
    while (row && !row.contains(county)) {
      row = row.parentElement;
    }

    // Then: one row that wraps, its lists' boxes level at the bottom, under
    // the County label's height.
    expect(row).toHaveClass('tw:flex', 'tw:flex-wrap', 'tw:items-end', 'tw:gap-x-4');
    expect(row).not.toHaveClass('tw:flex-col');
  });

  test("given local thresholds then the county list holds the household's state's counties, by name, and keeps the chosen one's code", async () => {
    // Given
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(
      <SPMGeographyChoice
        household={stateOnlyHousehold().withSPM(COUNTY_SPM)}
        year={SPM_TEST_YEAR}
        metadata={RESOLVED_CANONICAL_METADATA}
        onChange={onChange}
      />
    );

    // When
    const options = await countyOptions(user);

    // Then
    expect(options).toHaveLength(CALIFORNIA_COUNTY_COUNT);
    expect(options[0]).toBe(ALAMEDA_COUNTY.name);
    expect(options).not.toContain(NEW_YORK_COUNTY.name);

    // When
    await user.click(screen.getByRole('option', { name: LOS_ANGELES_COUNTY.name }));

    // Then
    const chosen = onChange.mock.lastCall?.[0] as Household;
    expect(
      chosen.getGroupVariableAtYear('households', 'your household', 'county_fips', SPM_TEST_YEAR)
    ).toBe(LOS_ANGELES_COUNTY.fips);

    // When the household comes back with that county
    rerender(
      <SPMGeographyChoice
        household={chosen}
        year={SPM_TEST_YEAR}
        metadata={RESOLVED_CANONICAL_METADATA}
        onChange={onChange}
      />
    );

    // Then
    expect(screen.getByRole('combobox', { name: 'County' })).toHaveTextContent(
      LOS_ANGELES_COUNTY.name
    );
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  test('given a county chosen first when the state changes then a new county is chosen, and the thresholds keep it', async () => {
    // Given the whole builder, with no state
    const user = userEvent.setup();
    render(<Builder initial={Household.starter('us', SPM_TEST_YEAR).withSPM(COUNTY_SPM)} />);
    const list = (name: string) => screen.getByRole('combobox', { name });
    const countyCode = () => screen.queryByRole('textbox', { name: 'County FIPS code' });
    const chooseState = async (state: string) => {
      await user.click(list('State'));
      await user.click(await screen.findByRole('option', { name: state }));
    };
    const searchForCounty = async (search: string, option: string) => {
      await waitFor(() => expect(list('County')).toBeEnabled());
      await user.click(list('County'));
      fireEvent.change(screen.getByPlaceholderText(COUNTY_SEARCH_PLACEHOLDER), {
        target: { value: search },
      });
      await user.click(await screen.findByRole('option', { name: option }));
    };

    // When a county is chosen first, then it sets the state and stays
    await searchForCounty(NEW_YORK_COUNTY.name, NEW_YORK_COUNTY.withState);
    expect(list('State')).toHaveTextContent('New York');
    expect(list('County')).toHaveTextContent(NEW_YORK_COUNTY.name);

    // When the state changes, then the county goes and one in the new state can be chosen
    await chooseState('California');
    expect(list('County')).toHaveTextContent(SELECT_PLACEHOLDER);
    await searchForCounty(LOS_ANGELES_COUNTY.name, LOS_ANGELES_COUNTY.name);
    expect(list('County')).toHaveTextContent(LOS_ANGELES_COUNTY.name);

    // When the thresholds switch to national and back, then the county stays
    await chooseThreshold(user, NATIONAL_THRESHOLD);
    expect(countyCode()).toHaveValue(LOS_ANGELES_COUNTY.fips);
    await chooseThreshold(user, LOCAL_THRESHOLD);
    expect(list('County')).toHaveTextContent(LOS_ANGELES_COUNTY.name);

    // When the state changes back, then the first county isn't there again
    await chooseState('New York');
    expect(list('County')).toHaveTextContent(SELECT_PLACEHOLDER);
    await chooseThreshold(user, NATIONAL_THRESHOLD);
    expect(countyCode()).not.toBeInTheDocument();
  }, 20000);

  test("given another state then the county list holds that state's counties", async () => {
    // Given
    const user = userEvent.setup();
    render(<Choice initial={householdInState(NEW_YORK_COUNTY.state).withSPM(COUNTY_SPM)} />);

    // When
    const options = await countyOptions(user);

    // Then
    expect(options).toContain(NEW_YORK_COUNTY.name);
    expect(options).not.toContain(LOS_ANGELES_COUNTY.name);
  });

  test('given the county list then it can be searched', async () => {
    // Given
    const user = userEvent.setup();
    render(<Choice initial={stateOnlyHousehold().withSPM(COUNTY_SPM)} />);
    await countyOptions(user);

    // When
    await user.type(screen.getByPlaceholderText(COUNTY_SEARCH_PLACEHOLDER), 'Alam');

    // Then
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      ALAMEDA_COUNTY.name,
    ]);
  });

  test('given no state then every county is listed with its state, and choosing one sets the state too', async () => {
    // Given
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SPMGeographyChoice
        household={Household.starter('us', SPM_TEST_YEAR).withSPM(COUNTY_SPM)}
        year={SPM_TEST_YEAR}
        metadata={RESOLVED_CANONICAL_METADATA}
        onChange={onChange}
      />
    );

    // When
    const options = await countyOptions(user);

    // Then
    expect(options).toHaveLength(COUNTIES_IN_MODEL_STATES);
    expect(options[0]).toBe(FIRST_COUNTY_WITHOUT_STATE);
    expect(options).toContain(NEW_YORK_COUNTY.withState);

    // When
    await user.type(screen.getByPlaceholderText(COUNTY_SEARCH_PLACEHOLDER), 'Los Angeles');
    await user.click(screen.getByRole('option', { name: LOS_ANGELES_COUNTY.withState }));

    // Then
    const chosen = onChange.mock.lastCall?.[0] as Household;
    expect(
      chosen.getGroupVariableAtYear('households', 'your household', 'county_fips', SPM_TEST_YEAR)
    ).toBe(LOS_ANGELES_COUNTY.fips);
    expect(
      chosen.getGroupVariableAtYear('households', 'your household', 'state_name', SPM_TEST_YEAR)
    ).toBe(LOS_ANGELES_COUNTY.state);
    // Listing every county (3,229) in jsdom takes a few seconds.
  }, 20_000);

  test('given no state then the county list can be searched by county and state code', async () => {
    // Given
    const user = userEvent.setup();
    render(<Choice initial={Household.starter('us', SPM_TEST_YEAR).withSPM(COUNTY_SPM)} />);
    const county = screen.getByRole('combobox', { name: 'County' });
    await waitFor(() => expect(county).toBeEnabled());

    // When
    await user.click(county);
    fireEvent.change(screen.getByPlaceholderText(COUNTY_SEARCH_PLACEHOLDER), {
      target: { value: 'Los Angeles, CA' },
    });

    // Then
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      LOS_ANGELES_COUNTY.withState,
    ]);
    // Listing every county takes seconds in jsdom.
  }, 20_000);

  test('given a state with no counties then the open list says so', async () => {
    // Given
    const user = userEvent.setup();
    render(<Choice initial={householdInState('AA').withSPM(COUNTY_SPM)} />);
    const county = screen.getByRole('combobox', { name: 'County' });
    await waitFor(() => expect(county).toBeEnabled());

    // When
    await user.click(county);

    // Then
    expect(county).toHaveTextContent(SELECT_PLACEHOLDER);
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByText('No counties listed for this state')).toBeVisible();
  });

  test('given the county list with nothing chosen then it shows Select, as the State list does, and no other words', async () => {
    // Given
    render(<Choice initial={Household.starter('us', SPM_TEST_YEAR).withSPM(COUNTY_SPM)} />);
    const county = screen.getByRole('combobox', { name: 'County' });

    // Then
    await waitFor(() => expect(county).toBeEnabled());
    expect(county).toHaveTextContent(SELECT_PLACEHOLDER);
    expect(county).toHaveAttribute('data-placeholder');
    expect(screen.queryByText(/Choose/)).not.toBeInTheDocument();
  });

  test("given a county outside the household's state then no county is chosen", async () => {
    // Given
    const household = householdInState(NEW_YORK_COUNTY.state)
      .withSPM(COUNTY_SPM)
      .setGroupVariableAtYear(
        'households',
        'your household',
        'county_fips',
        SPM_TEST_YEAR,
        LOS_ANGELES_COUNTY.fips
      );
    render(<Choice initial={household} />);
    const county = screen.getByRole('combobox', { name: 'County' });

    // Then
    await waitFor(() => expect(county).toBeEnabled());
    expect(county).toHaveTextContent(SELECT_PLACEHOLDER);
  });

  test('given a county chosen with no state then the list shows it with its state', async () => {
    // Given
    const household = Household.starter('us', SPM_TEST_YEAR)
      .withSPM(COUNTY_SPM)
      .setGroupVariableAtYear(
        'households',
        'your household',
        'county_fips',
        SPM_TEST_YEAR,
        LOS_ANGELES_COUNTY.fips
      );
    render(<Choice initial={household} />);

    // Then
    const county = screen.getByRole('combobox', { name: 'County' });
    await waitFor(() => expect(county).toHaveTextContent(LOS_ANGELES_COUNTY.withState));
  });

  test('given the choice then its label, explanation and choices say what each threshold does', async () => {
    // Given
    const user = userEvent.setup();
    const areaHousehold = stateOnlyHousehold().withSPM({
      geography_kind: 'metro',
      geography_id: SPM_AREA_ID,
    });
    render(
      <SPMGeographyChoice
        household={areaHousehold}
        year={SPM_TEST_YEAR}
        metadata={RESOLVED_CANONICAL_METADATA}
        onChange={vi.fn()}
      />
    );

    // When
    await user.click(screen.getByRole('combobox', { name: SPM_THRESHOLD_LIST_LABEL }));

    // Then
    expect(screen.getByText(SPM_GEOGRAPHY_LABEL)).toBeInTheDocument();
    expect(screen.getByText(SPM_GEOGRAPHY_DESCRIPTION)).toBeInTheDocument();
    expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual([
      NATIONAL_THRESHOLD,
      LOCAL_THRESHOLD,
      `Local threshold for SPM area ${SPM_AREA_ID}`,
    ]);
  });

  test('given one household then the county list is named without its key', async () => {
    const user = userEvent.setup();
    render(<Choice />);
    await chooseThreshold(user, LOCAL_THRESHOLD);

    expect(screen.getByRole('combobox', { name: 'County' })).toBeVisible();
  });

  test('given local thresholds chosen then a county can be chosen from the list', async () => {
    // Given
    const user = userEvent.setup();
    render(<Choice />);

    // When
    await chooseThreshold(user, LOCAL_THRESHOLD);
    await chooseCounty(user, LOS_ANGELES_COUNTY.name);

    // Then
    expect(screen.getByRole('combobox', { name: 'County' })).toHaveTextContent(
      LOS_ANGELES_COUNTY.name
    );
  });

  test('given two households then each county list is named with its key', () => {
    const household = stateOnlyHousehold()
      .withSPM(COUNTY_SPM)
      .addEntityVariableIfMissingAtYear(
        'households',
        SECOND_HOUSEHOLD_KEY,
        'state_name',
        SPM_TEST_YEAR,
        'CA'
      );
    render(
      <SPMGeographyChoice
        household={household}
        year={SPM_TEST_YEAR}
        metadata={RESOLVED_CANONICAL_METADATA}
        onChange={vi.fn()}
      />
    );

    for (const key of ['your household', SECOND_HOUSEHOLD_KEY]) {
      expect(screen.getByRole('combobox', { name: `County (${key})` })).toBeVisible();
    }
  });

  test('given settings the model version cannot apply then the choice says so', () => {
    render(
      <SPMGeographyChoice
        household={stateOnlyHousehold().withSPM(NATIONAL_SPM)}
        year={SPM_TEST_YEAR}
        metadata={RESOLVED_LEGACY_METADATA}
        onChange={vi.fn()}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      "This version of the model can't use these thresholds."
    );
    expect(screen.getByRole('combobox', { name: SPM_THRESHOLD_LIST_LABEL })).toBeDisabled();
  });

  test('given legacy metadata or UK then canonical selection is not offered', () => {
    const { rerender } = render(
      <SPMGeographyChoice
        household={stateOnlyHousehold()}
        year={SPM_TEST_YEAR}
        metadata={RESOLVED_LEGACY_METADATA}
        onChange={vi.fn()}
      />
    );
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    rerender(
      <SPMGeographyChoice
        household={Household.starter('uk', SPM_TEST_YEAR)}
        year={SPM_TEST_YEAR}
        metadata={{ ...RESOLVED_CANONICAL_METADATA, currentCountry: 'uk' }}
        onChange={vi.fn()}
      />
    );
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  test('given a receipt then methodology shows the returned provenance', () => {
    render(
      <SPMMethodologyFootnote
        output={[
          {
            countryId: 'us',
            householdData: { people: {} },
            spmConfig: NATIONAL_SPM,
            spmProvenance: SPM_RECEIPT,
          },
        ]}
      />
    );
    expect(screen.getByText('Supplemental Poverty Measure methodology')).toBeInTheDocument();
    expect(screen.getByText(/Forecast: test-canonical-forecast/)).toBeInTheDocument();
    expect(screen.getByText(/"forecast_sha256"/)).toHaveTextContent(SPM_RECEIPT.forecast_sha256);
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
  });

  test.each(['NY', ' ny '])(
    'given plain state "%s" then local thresholds keep the state and ZIP when choosing a county',
    async (state) => {
      const user = userEvent.setup();
      let current = Household.fromAppInput({
        id: 'household-1',
        countryId: 'us',
        year: Number(SPM_TEST_YEAR),
        householdData: {
          people: { adult: { age: { [SPM_TEST_YEAR]: 35 } } },
          households: {
            home: { members: ['adult'], state_name: state, zip_code: '10001' },
          },
        },
      }).withSPM(NATIONAL_SPM);
      render(<Builder initial={current} onChange={(next) => (current = next)} />);

      await user.click(screen.getByRole('button', { name: 'Advanced features' }));
      await chooseThreshold(user, LOCAL_THRESHOLD);
      const options = await countyOptions(user);
      expect(options).toHaveLength(62);
      expect(options).toContain(NEW_YORK_COUNTY.name);
      expect(options).not.toContain(LOS_ANGELES_COUNTY.name);
      await user.click(screen.getByRole('option', { name: NEW_YORK_COUNTY.name }));

      expect(current.householdData.households?.home).toMatchObject({
        state_name: state,
        zip_code: '10001',
      });
      expect(current.toV1CreationPayload().data.households?.home).toMatchObject({
        state_name: { [SPM_TEST_YEAR]: state },
        zip_code: { [SPM_TEST_YEAR]: '10001' },
        county_fips: { [SPM_TEST_YEAR]: NEW_YORK_COUNTY.fips },
      });
    }
  );
});
