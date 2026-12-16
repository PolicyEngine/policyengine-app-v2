import { useState } from 'react';
import { render, screen, userEvent, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import SPMGeographyChoice from '@/components/household/SPMGeographyChoice';
import SPMMethodologyFootnote from '@/components/household/SPMMethodologyFootnote';
import { Household } from '@/models/Household';
import {
  ALAMEDA_COUNTY,
  CALIFORNIA_COUNTY_COUNT,
  COUNTY_SPM,
  householdInState,
  LOS_ANGELES_COUNTY,
  NATIONAL_SPM,
  NEW_YORK_COUNTY,
  RESOLVED_CANONICAL_METADATA,
  RESOLVED_LEGACY_METADATA,
  SPM_GEOGRAPHY_DESCRIPTION,
  SPM_GEOGRAPHY_LABEL,
  SPM_RECEIPT,
  SPM_TEST_YEAR,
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

describe('SPM geography choice', () => {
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

  test('given a state-only household then national thresholds require a visible selection', async () => {
    const user = userEvent.setup();
    render(<Choice />);
    const select = screen.getByRole('combobox', { name: SPM_GEOGRAPHY_LABEL });
    expect(select).toHaveValue('');
    await user.selectOptions(select, 'national');
    expect(select).toHaveValue('national');
    expect(screen.queryByRole('combobox', { name: 'County' })).not.toBeInTheDocument();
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
    const county = screen.getByRole('combobox', { name: 'County' });

    // When
    await within(county).findByRole('option', { name: LOS_ANGELES_COUNTY.name });
    await user.selectOptions(county, LOS_ANGELES_COUNTY.name);

    // Then
    const options = within(county).getAllByRole('option');
    expect(options[0]).toHaveTextContent('Choose a county');
    expect(options).toHaveLength(CALIFORNIA_COUNTY_COUNT + 1);
    expect(options[1]).toHaveTextContent(ALAMEDA_COUNTY.name);
    expect(within(county).queryByRole('option', { name: NEW_YORK_COUNTY.name })).toBeNull();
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
    expect(screen.getByRole('combobox', { name: 'County' })).toHaveValue(LOS_ANGELES_COUNTY.fips);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  test("given another state then the county list holds that state's counties", async () => {
    // Given
    render(<Choice initial={householdInState(NEW_YORK_COUNTY.state).withSPM(COUNTY_SPM)} />);

    // Then
    const county = screen.getByRole('combobox', { name: 'County' });
    expect(await within(county).findByRole('option', { name: NEW_YORK_COUNTY.name })).toHaveValue(
      NEW_YORK_COUNTY.fips
    );
    expect(within(county).queryByRole('option', { name: LOS_ANGELES_COUNTY.name })).toBeNull();
  });

  test('given no state then the county list waits for one', () => {
    // Given
    render(<Choice initial={Household.starter('us', SPM_TEST_YEAR).withSPM(COUNTY_SPM)} />);

    // Then
    const county = screen.getByRole('combobox', { name: 'County' });
    expect(county).toBeDisabled();
    expect(
      within(county)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['Choose your state first']);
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

    // Then
    const county = screen.getByRole('combobox', { name: 'County' });
    await within(county).findByRole('option', { name: NEW_YORK_COUNTY.name });
    expect(county).toHaveValue('');
  });

  test('given the choice then its label, explanation and choices say what each threshold does', () => {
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

    expect(screen.getByText(SPM_GEOGRAPHY_LABEL)).toBeInTheDocument();
    expect(screen.getByText(SPM_GEOGRAPHY_DESCRIPTION)).toBeInTheDocument();
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Choose a threshold',
      'National threshold',
      'Local threshold for your county',
      `Local threshold for SPM area ${SPM_AREA_ID}`,
    ]);
  });

  test('given one household then the county list is named without its key', async () => {
    const user = userEvent.setup();
    render(<Choice />);
    await user.selectOptions(screen.getByRole('combobox'), 'county');

    expect(screen.getByRole('combobox', { name: 'County' })).toBeVisible();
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
    expect(screen.getByRole('combobox', { name: SPM_GEOGRAPHY_LABEL })).toBeDisabled();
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
});
