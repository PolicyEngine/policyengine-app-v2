import { fireEvent, render, screen, userEvent } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import HouseholdBuilderForm, {
  PEOPLE_GRID_CLASSES,
  rankVariablesBySearch,
} from '@/components/household/HouseholdBuilderForm';
import { Household } from '@/models/Household';
import type { VariableInfo } from '@/utils/VariableResolver';

// The SPM choice needs the full model metadata; here only its place in the form matters.
vi.mock('@/components/household/SPMGeographyChoice', () => ({
  default: () => <div>Supplemental Poverty Measure geography</div>,
}));

const YEAR = '2026';

function renderForm(props: Partial<React.ComponentProps<typeof HouseholdBuilderForm>> = {}) {
  return render(
    <HouseholdBuilderForm
      household={Household.starter('us', YEAR).withSPM({ geography_kind: 'national' })}
      metadata={{ variables: {}, entities: {} }}
      year={YEAR}
      maritalStatus="single"
      numChildren={0}
      basicPersonFields={[]}
      basicNonPersonFields={[]}
      onChange={vi.fn()}
      onMaritalStatusChange={vi.fn()}
      onNumChildrenChange={vi.fn()}
      {...props}
    />
  );
}

describe('HouseholdBuilderForm', () => {
  test('given no layout props then the SPM choice and the stacked sections show, as before', () => {
    renderForm();

    expect(screen.getByText('Supplemental Poverty Measure geography')).toBeInTheDocument();
    expect(screen.getByRole('separator', { hidden: true })).toBeInTheDocument();
  });

  test('given a request to hide the SPM choice then there is no such option, and the choice shows', () => {
    // @ts-expect-error Every builder shows the SPM choice; it cannot be hidden.
    renderForm({ hideSpmGeography: true });

    expect(screen.getByText('Supplemental Poverty Measure geography')).toBeInTheDocument();
  });

  test('given the columns layout then the number of children is typed, any whole number to 10', () => {
    const onNumChildrenChange = vi.fn();
    renderForm({ layout: 'columns', onNumChildrenChange });

    const input = screen.getByLabelText('Number of children');
    fireEvent.change(input, { target: { value: '7' } });
    expect(onNumChildrenChange).toHaveBeenLastCalledWith(7);

    // A partial or out-of-range entry waits.
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.change(input, { target: { value: '12' } });
    expect(onNumChildrenChange).toHaveBeenCalledTimes(1);
  });

  test('given the columns layout then family and household share a row, the people follow as cards', () => {
    const { container } = renderForm({ layout: 'columns' });

    expect(container.firstElementChild).toHaveClass('tw:lg:flex-row');
    expect(screen.queryByRole('separator', { hidden: true })).not.toBeInTheDocument();
    expect(screen.getByText('Individuals')).toBeInTheDocument();
    // Under the report tab's own "Household" heading, the section names its details.
    expect(screen.getByText('Household details')).toBeInTheDocument();
  });

  test('given the columns layout then the people sit at most four to a row, fewer as the section narrows', () => {
    renderForm({ layout: 'columns' });

    const peopleGrid = screen.getByText('You').closest('[data-slot="accordion"]');
    expect(peopleGrid).toHaveClass(...PEOPLE_GRID_CLASSES.split(' '));
    expect(peopleGrid?.className).not.toContain('auto-fill');
    // The column counts follow the Individuals section's width, not the window's.
    const individualsSection = screen
      .getByText('Individuals')
      .closest('[data-slot="accordion-item"]');
    expect(individualsSection).toHaveClass('tw:@container');
  });

  test('given each width step of the people grid then it holds at most four cards of at least 260px', () => {
    const minimumCardWidthPx = 260;
    const gapPx = 12; // tw:gap-3
    expect(PEOPLE_GRID_CLASSES).toContain('tw:gap-3');

    const columnCounts = [...PEOPLE_GRID_CLASSES.matchAll(/grid-cols-(\d+)/g)].map((match) =>
      Number(match[1])
    );
    expect(Math.max(...columnCounts)).toBe(4);

    const widthSteps = [...PEOPLE_GRID_CLASSES.matchAll(/@min-\[(\d+)px\]:grid-cols-(\d+)/g)];
    expect(widthSteps.length).toBeGreaterThan(0);
    for (const [, sectionWidth, columnCount] of widthSteps) {
      const columns = Number(columnCount);
      const cardWidthPx = (Number(sectionWidth) - (columns - 1) * gapPx) / columns;
      expect(cardWidthPx).toBeGreaterThanOrEqual(minimumCardWidthPx);
    }
  });

  describe('input names', () => {
    const metadata = {
      entities: {
        person: { plural: 'people', label: 'Person', is_person: true },
        household: { plural: 'households', label: 'Household' },
      },
      variables: {
        employment_income: {
          name: 'employment_income',
          label: 'employment income',
          entity: 'person',
          isInputVariable: true,
          valueType: 'float',
          defaultValue: 0,
        },
        rent: {
          name: 'rent',
          label: 'rent',
          entity: 'household',
          isInputVariable: true,
          valueType: 'float',
          defaultValue: 0,
        },
      },
    };
    const props = {
      metadata,
      basicPersonFields: ['employment_income'],
      basicNonPersonFields: ['rent'],
    };

    test('given labelInputs then each input is named by its label, and whose it is', () => {
      renderForm({ ...props, labelInputs: true });

      expect(screen.getByRole('textbox', { name: 'Employment income, you' })).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Rent' })).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: 'Marital status' })).toBeInTheDocument();
    });

    test('given no labelInputs then the inputs have no names of their own, as before', () => {
      renderForm(props);

      for (const input of screen.getAllByRole('textbox')) {
        expect(input).not.toHaveAttribute('aria-label');
      }
    });
  });

  test('given personDisplayNameOf then a person shows by that name, and keeps their key', () => {
    const household = Household.starter('uk', YEAR).withBuilderChildCount(YEAR, 1);
    const onChange = vi.fn();
    renderForm({
      household,
      onChange,
      personDisplayNameOf: (key) => key.replace('dependent', 'child'),
    });

    expect(screen.getByText('Your first child')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add variable to your first child/ })).toBeVisible();
    expect(household.personNames).toContain('your first dependent');
  });

  test('given no personDisplayNameOf then a dependent keeps the name, as before', () => {
    renderForm({ household: Household.starter('uk', YEAR).withBuilderChildCount(YEAR, 1) });

    expect(screen.getByText('Your first dependent')).toBeInTheDocument();
  });

  test('given the stacked layout then the people are not laid out as a grid of cards', () => {
    renderForm();

    const peopleList = screen.getByText('You').closest('[data-slot="accordion"]');
    expect(peopleList?.className ?? '').not.toContain('tw:grid');
  });
});

describe('rankVariablesBySearch', () => {
  const variable = (name: string, label: string) => ({ name, label }) as VariableInfo;
  const VARIABLES = [
    variable('has_esi', 'Person currently has ESI'),
    variable('is_parent', 'Is a parent'),
    variable('rent', 'Rent'),
    variable('pre_subsidy_rent', 'Pre-subsidy rent'),
    variable('childcare_expenses', 'Childcare expenses'),
  ];
  const names = (list: VariableInfo[]) => list.map((entry) => entry.name);

  test('given searchByEntity then a person lists person inputs and the household the rest', async () => {
    const variable = (name: string, label: string, entity: string) => ({
      name,
      label,
      entity,
      isInputVariable: true,
      valueType: 'float',
      moduleName: 'household.income.person.misc',
    });
    const metadata = {
      entities: {
        person: { plural: 'people', label: 'Person', is_person: true },
        tax_unit: { plural: 'tax_units', label: 'Tax unit' },
        household: { plural: 'households', label: 'Household' },
      },
      variables: {
        tip_income: variable('tip_income', 'Tip income', 'person'),
        rent: variable('rent', 'Rent', 'household'),
        tax_unit_childcare: variable('tax_unit_childcare', 'Childcare', 'tax_unit'),
      },
    };
    const groupOf = () => 'Income';
    const optionsIn = () =>
      screen
        .getAllByRole('option')
        .filter((option) => option.hasAttribute('data-option'))
        .map((option) => option.textContent);
    const { unmount } = renderForm({ metadata, searchByEntity: true, variableGroupOf: groupOf });

    fireEvent.click(screen.getByRole('button', { name: /Add variable to you$/ }));
    fireEvent.mouseDown(screen.getAllByRole('button', { name: 'Income' })[0]);
    expect(optionsIn()).toEqual(['Tip income']);
    unmount();

    renderForm({ metadata, searchByEntity: true, variableGroupOf: groupOf });
    fireEvent.click(screen.getByRole('button', { name: 'Add variable to your household' }));
    fireEvent.mouseDown(screen.getAllByRole('button', { name: 'Income' })[0]);
    expect(optionsIn().sort()).toEqual(['Childcare', 'Rent']);
  });

  test('given a picker opened and an input added then it says so once, by entity and source', () => {
    const variable = (name: string, label: string, entity: string) => ({
      name,
      label,
      entity,
      isInputVariable: true,
      valueType: 'float',
      defaultValue: 0,
      moduleName: 'household.income.person.misc',
    });
    const metadata = {
      entities: {
        person: { plural: 'people', label: 'Person', is_person: true },
        household: { plural: 'households', label: 'Household' },
      },
      variables: {
        tip_income: variable('tip_income', 'Tip income', 'person'),
        rent: variable('rent', 'Rent', 'household'),
      },
    };
    const onVariablePickerOpen = vi.fn();
    const onVariableAdd = vi.fn();
    renderForm({
      metadata,
      searchByEntity: true,
      variableGroupOf: () => 'Income',
      onVariablePickerOpen,
      onVariableAdd,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Add variable to your household' }));
    fireEvent.mouseDown(screen.getAllByRole('button', { name: 'Income' })[0]);
    fireEvent.mouseDown(screen.getByRole('option', { name: 'Rent' }));

    expect(onVariablePickerOpen.mock.calls).toEqual([['group']]);
    expect(onVariableAdd.mock.calls).toEqual([
      [{ variable: 'rent', source: 'topic', entity: 'group' }],
    ]);
  });

  test('given the columns layout then the number of children steps up and down and takes no decimals', () => {
    const onNumChildrenChange = vi.fn();
    renderForm({ layout: 'columns', numChildren: 2, onNumChildrenChange });

    fireEvent.click(screen.getByRole('button', { name: 'Increase number of children' }));
    expect(onNumChildrenChange).toHaveBeenLastCalledWith(3);
    fireEvent.click(screen.getByRole('button', { name: 'Decrease number of children' }));
    expect(onNumChildrenChange).toHaveBeenLastCalledWith(1);

    const input = screen.getByLabelText('Number of children');
    fireEvent.change(input, { target: { value: '2.5' } });
    expect(input).toHaveValue('25');
  });

  test('given the columns layout then a whole-number input steps and drops a decimal point', () => {
    const onChange = vi.fn();
    const metadata = {
      entities: {
        person: { plural: 'people', label: 'Person', is_person: true },
        household: { plural: 'households', label: 'Household' },
      },
      variables: {
        num_bedrooms: {
          name: 'num_bedrooms',
          label: 'Number of bedrooms',
          entity: 'household',
          isInputVariable: true,
          valueType: 'int',
          defaultValue: 0,
        },
      },
    };
    const household = Household.starter('us', YEAR).withSPM({ geography_kind: 'national' });
    renderForm({
      layout: 'columns',
      metadata,
      household,
      basicNonPersonFields: ['num_bedrooms'],
      onChange,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Increase Number of bedrooms' }));
    expect(onChange).toHaveBeenCalledTimes(1);

    const input = screen.getByPlaceholderText(/^Enter/);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '3.7' } });
    expect(input).toHaveValue('37');
  });

  test.each([
    ['columns', '45,000'],
    ['stacked', '45,000.00'],
  ] as const)('given the %s layout then a whole amount of money shows as %s', (layout, shown) => {
    const metadata = {
      entities: {
        person: { plural: 'people', label: 'Person', is_person: true },
        household: { plural: 'households', label: 'Household' },
      },
      variables: {
        rent: {
          name: 'rent',
          label: 'Rent',
          entity: 'household',
          isInputVariable: true,
          valueType: 'float',
          unit: 'currency-USD',
          defaultValue: 0,
        },
      },
    };
    const household = Household.starter('us', YEAR)
      .withSPM({ geography_kind: 'national' })
      .setEntityVariableAtYear('households', 'your household', 'rent', YEAR, 45000);
    renderForm({ layout, metadata, household, basicNonPersonFields: ['rent'] });

    expect(screen.getByPlaceholderText(/^Enter/)).toHaveValue(shown);
  });

  test.each([
    ['columns', 1],
    ['stacked', 0],
  ] as const)('given the %s layout then a described field has %i tip', async (layout, tips) => {
    const metadata = {
      entities: { household: { plural: 'households', label: 'Household' } },
      variables: {
        rent: {
          name: 'rent',
          label: 'Rent',
          entity: 'household',
          isInputVariable: true,
          valueType: 'float',
          unit: 'currency-USD',
          defaultValue: 0,
          // Defined per month in the model, but entered, like every amount, for the year.
          definition_period: 'month',
          description: 'Rent paid for the home.',
        },
      },
    };
    renderForm({ layout, metadata, basicNonPersonFields: ['rent'] });

    const tip = screen.queryAllByRole('button', { name: 'About Rent' });
    expect(tip).toHaveLength(tips);
    if (tips) {
      await userEvent.setup().click(tip[0]);
      expect(screen.getByRole('tooltip')).toHaveTextContent(
        'Per year: enter the total for the yearRent paid for the home.'
      );
    }
  });

  test('given the stacked layout then whole-number inputs keep no step buttons, as before', () => {
    renderForm();
    expect(screen.queryByRole('button', { name: /^Increase / })).not.toBeInTheDocument();
  });

  test('given a word then whole words lead, and parts of words follow', () => {
    expect(names(rankVariablesBySearch(VARIABLES, 'rent'))).toEqual([
      'rent',
      'pre_subsidy_rent',
      'is_parent',
      'has_esi',
    ]);
  });

  test('given two words then a variable must match both', () => {
    expect(names(rankVariablesBySearch(VARIABLES, 'subsidy rent'))).toEqual(['pre_subsidy_rent']);
  });

  test('given no match then the list is empty', () => {
    expect(rankVariablesBySearch(VARIABLES, 'pension')).toEqual([]);
  });

  test('adding null-initialized state_fips and typing 06 commits California and clears NY ZIP', () => {
    const onChange = vi.fn();
    const metadata = {
      entities: {
        person: { plural: 'people', label: 'Person', is_person: true },
        household: { plural: 'households', label: 'Household' },
      },
      variables: {
        state_fips: {
          name: 'state_fips',
          label: 'State FIPS code',
          entity: 'household',
          isInputVariable: false,
          valueType: 'int',
          defaultValue: 6,
        },
        zip_code: {
          name: 'zip_code',
          label: 'ZIP code',
          entity: 'household',
          isInputVariable: false,
          valueType: 'str',
          defaultValue: '',
        },
        in_nyc: {
          name: 'in_nyc',
          label: 'Is in NYC',
          entity: 'household',
          isInputVariable: false,
          valueType: 'bool',
          defaultValue: false,
        },
      },
    };
    const nyHh = Household.starter('us', YEAR)
      .withSPM({ geography_kind: 'national' })
      .setGroupVariableAtYear('households', 'your household', 'zip_code', YEAR, '10001')
      .addEntityVariableIfMissingAtYear('households', 'your household', 'state_fips', YEAR, null);

    renderForm({
      layout: 'columns',
      labelInputs: true,
      metadata,
      household: nyHh,
      basicNonPersonFields: ['state_fips'],
      onChange,
    });

    const input = screen.getByLabelText('State FIPS code');
    expect(input).toHaveValue('');

    // Focus and blur without typing keeps state_fips unset (no spurious 0 write)
    fireEvent.focus(input);
    fireEvent.blur(input);
    expect(onChange).not.toHaveBeenCalled();

    // Typing "06" and blurring commits state_fips=6 even though defaultValue is 6
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '06' } });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledTimes(1);
    const updated: Household = onChange.mock.calls[0][0];
    expect(updated.householdData.households?.['your household'].state_fips).toEqual({
      [YEAR]: 6,
    });
    expect(updated.householdData.households?.['your household'].zip_code).toBeUndefined();
  });

  test('clearing numeric state_fips writes null (not 0) preserving ZIP, and boolean geo flag distinguishes null from false', () => {
    const onChange = vi.fn();
    const metadata = {
      entities: {
        person: { plural: 'people', label: 'Person', is_person: true },
        household: { plural: 'households', label: 'Household' },
      },
      variables: {
        state_fips: {
          name: 'state_fips',
          label: 'State FIPS code',
          entity: 'household',
          isInputVariable: false,
          valueType: 'int',
          defaultValue: 6,
        },
        zip_code: {
          name: 'zip_code',
          label: 'ZIP code',
          entity: 'household',
          isInputVariable: false,
          valueType: 'str',
          defaultValue: '',
        },
        in_nyc: {
          name: 'in_nyc',
          label: 'Is in NYC',
          entity: 'household',
          isInputVariable: false,
          valueType: 'bool',
          defaultValue: false,
        },
      },
    };
    const nyHh = Household.starter('us', YEAR)
      .withSPM({ geography_kind: 'national' })
      .setGroupVariableAtYear('households', 'your household', 'zip_code', YEAR, '10001')
      .setGroupVariableAtYear('households', 'your household', 'state_fips', YEAR, 36)
      .addEntityVariableIfMissingAtYear('households', 'your household', 'in_nyc', YEAR, null);

    renderForm({
      layout: 'columns',
      labelInputs: true,
      metadata,
      household: nyHh,
      basicNonPersonFields: ['state_fips', 'in_nyc'],
      onChange,
    });

    // Null in_nyc displays "Auto (unset)" rather than "False"
    const nycSelect = screen.getByLabelText('Is in NYC');
    expect(nycSelect).toHaveTextContent('Auto (unset)');
    expect(nycSelect).not.toHaveTextContent('False');

    // Deleting digits from state_fips=36 and blurring sets null and keeps NY ZIP 10001
    const stateInput = screen.getByLabelText('State FIPS code');
    expect(stateInput).toHaveValue('36');
    fireEvent.focus(stateInput);
    fireEvent.change(stateInput, { target: { value: '' } });
    fireEvent.blur(stateInput);
    expect(onChange).toHaveBeenCalledTimes(1);
    const cleared: Household = onChange.mock.calls[0][0];
    expect(cleared.householdData.households?.['your household'].state_fips).toEqual({
      [YEAR]: null,
    });
    expect(cleared.householdData.households?.['your household'].zip_code).toEqual({
      [YEAR]: '10001',
    });
  });

  test('blurring 4-digit county_fips 2013 in generic picker normalizes to 02013 and clears conflicting ZIP 10001', () => {
    const onChange = vi.fn();
    const metadata = {
      entities: {
        person: { plural: 'people', label: 'Person', is_person: true },
        household: { plural: 'households', label: 'Household' },
      },
      variables: {
        county_fips: {
          name: 'county_fips',
          label: 'County FIPS',
          entity: 'household',
          isInputVariable: false,
          valueType: 'str',
          defaultValue: '',
        },
        zip_code: {
          name: 'zip_code',
          label: 'ZIP code',
          entity: 'household',
          isInputVariable: false,
          valueType: 'str',
          defaultValue: '',
        },
      },
    };
    const nyHh = Household.starter('us', YEAR)
      .withSPM({ geography_kind: 'national' })
      .setGroupVariableAtYear('households', 'your household', 'zip_code', YEAR, '10001')
      .addEntityVariableIfMissingAtYear('households', 'your household', 'county_fips', YEAR, null);

    renderForm({
      layout: 'columns',
      labelInputs: true,
      metadata,
      household: nyHh,
      basicNonPersonFields: ['county_fips'],
      onChange,
    });

    const countyInput = screen.getByLabelText('County FIPS');
    fireEvent.focus(countyInput);
    fireEvent.change(countyInput, { target: { value: '2013' } });
    fireEvent.blur(countyInput);
    expect(onChange).toHaveBeenCalledTimes(1);
    const updated: Household = onChange.mock.calls[0][0];
    expect(updated.householdData.households?.['your household'].county_fips).toEqual({
      [YEAR]: '02013',
    });
    expect(updated.householdData.households?.['your household'].zip_code).toBeUndefined();
  });

  test('rejects malformed fractional numeric geography IDs (628.49, 6.01) with an error instead of rounding', () => {
    const onChange = vi.fn();
    const metadata = {
      entities: {
        person: { plural: 'people', label: 'Person', is_person: true },
        household: { plural: 'households', label: 'Household' },
      },
      variables: {
        congressional_district_geoid: {
          name: 'congressional_district_geoid',
          label: 'Congressional district GEOID',
          entity: 'household',
          isInputVariable: false,
          valueType: 'int',
          defaultValue: 0,
        },
        state_fips: {
          name: 'state_fips',
          label: 'State FIPS code',
          entity: 'household',
          isInputVariable: false,
          valueType: 'int',
          defaultValue: 0,
        },
      },
    };
    const hh = Household.starter('us', YEAR)
      .withSPM({ geography_kind: 'national' })
      .addEntityVariableIfMissingAtYear(
        'households',
        'your household',
        'congressional_district_geoid',
        YEAR,
        null
      )
      .addEntityVariableIfMissingAtYear('households', 'your household', 'state_fips', YEAR, null);

    renderForm({
      layout: 'columns',
      labelInputs: true,
      metadata,
      household: hh,
      basicNonPersonFields: ['congressional_district_geoid', 'state_fips'],
      onChange,
    });

    const cdInput = screen.getByLabelText('Congressional district GEOID');
    fireEvent.focus(cdInput);
    fireEvent.change(cdInput, { target: { value: '628.49' } });
    fireEvent.blur(cdInput);
    expect(onChange).toHaveBeenCalledTimes(1);
    const invalidCdHh: Household = onChange.mock.calls[0][0];
    expect(invalidCdHh.hasInvalidGeoDraft()).toBe(true);
    expect(
      invalidCdHh.householdData.households?.['your household'].congressional_district_geoid
    ).toEqual({ [YEAR]: null });
    expect(cdInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(/whole-number geography identifier/i);

    const stateInput = screen.getByLabelText('State FIPS code');
    fireEvent.focus(stateInput);
    fireEvent.change(stateInput, { target: { value: '6.01' } });
    fireEvent.blur(stateInput);
    expect(onChange).toHaveBeenCalledTimes(2);
    const invalidStateHh: Household = onChange.mock.calls[1][0];
    expect(invalidStateHh.hasInvalidGeoDraft()).toBe(true);
    expect(invalidStateHh.householdData.households?.['your household'].state_fips).toEqual({
      [YEAR]: null,
    });
    expect(stateInput).toHaveAttribute('aria-invalid', 'true');

    // Valid integer commits cleanly and clears error
    fireEvent.focus(cdInput);
    fireEvent.change(cdInput, { target: { value: '628' } });
    fireEvent.blur(cdInput);
    expect(onChange).toHaveBeenCalledTimes(3);
    const updated: Household = onChange.mock.calls[2][0];
    expect(
      updated.householdData.households?.['your household'].congressional_district_geoid
    ).toEqual({ [YEAR]: 628 });
  });

  test('comma does not clear integer geo input and saved numeric string state_fips="36" displays 36 and allows editing to 06', () => {
    const onChange = vi.fn();
    const metadata = {
      entities: {
        person: { plural: 'people', label: 'Person', is_person: true },
        household: { plural: 'households', label: 'Household' },
      },
      variables: {
        state_fips: {
          name: 'state_fips',
          label: 'State FIPS code',
          entity: 'household',
          isInputVariable: false,
          valueType: 'int',
          defaultValue: 6,
        },
      },
    };
    const hh = Household.starter('us', YEAR)
      .withSPM({ geography_kind: 'national' })
      .setGroupVariableAtYear('households', 'your household', 'state_fips', YEAR, '36');

    renderForm({
      layout: 'columns',
      labelInputs: true,
      metadata,
      household: hh,
      basicNonPersonFields: ['state_fips'],
      onChange,
    });

    // Round-60 (P1 #9): Saved numeric string "36" displays 36 (not default 6)
    const stateInput = screen.getByLabelText('State FIPS code');
    expect(stateInput).toHaveValue('36');

    // Round-60 (P1 #8): Entering "," shows an alert, marks invalid geo draft, and does NOT clear to null
    fireEvent.focus(stateInput);
    fireEvent.change(stateInput, { target: { value: ',' } });
    fireEvent.blur(stateInput);
    expect(onChange).toHaveBeenCalledTimes(1);
    const invalidCommaHh: Household = onChange.mock.calls[0][0];
    expect(invalidCommaHh.hasInvalidGeoDraft()).toBe(true);
    expect(invalidCommaHh.householdData.households?.['your household'].state_fips).toEqual({
      [YEAR]: '36',
    });
    expect(stateInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(/whole-number geography identifier/i);

    // Round-60 (P1 #9): Editing to "06" emits state_fips=6 even though metadata default is 6
    fireEvent.focus(stateInput);
    fireEvent.change(stateInput, { target: { value: '06' } });
    fireEvent.blur(stateInput);
    expect(onChange).toHaveBeenCalledTimes(2);
    const updated: Household = onChange.mock.calls[1][0];
    expect(updated.hasInvalidGeoDraft()).toBe(false);
    expect(updated.householdData.households?.['your household'].state_fips).toEqual({
      [YEAR]: 6,
    });
  });

  test('displays saved text-encoded bool flag "true" as True and rejects invalid state_fips 63 without erasing in_yonkers', () => {
    const onChange = vi.fn();
    const metadata = {
      entities: {
        person: { plural: 'people', label: 'Person', is_person: true },
        household: { plural: 'households', label: 'Household' },
      },
      variables: {
        state_fips: {
          name: 'state_fips',
          label: 'State FIPS code',
          entity: 'household',
          isInputVariable: false,
          valueType: 'int',
          defaultValue: 6,
        },
        in_yonkers: {
          name: 'in_yonkers',
          label: 'Is in Yonkers',
          entity: 'household',
          isInputVariable: false,
          valueType: 'bool',
          defaultValue: false,
        },
      },
    };
    const hh = Household.starter('us', YEAR)
      .withSPM({ geography_kind: 'national' })
      .setGroupVariableAtYear('households', 'your household', 'state_fips', YEAR, 36)
      .setGroupVariableAtYear('households', 'your household', 'in_yonkers', YEAR, 'true');

    renderForm({
      layout: 'columns',
      labelInputs: true,
      metadata,
      household: hh,
      basicNonPersonFields: ['state_fips', 'in_yonkers'],
      onChange,
    });

    // Round-61 (P1 #12): Saved string "true" displays "True" instead of "Auto (unset)"
    const yonkersSelect = screen.getByLabelText('Is in Yonkers');
    expect(yonkersSelect).toHaveTextContent('True');

    // Round-61 (P1 #13): Invalid FIPS 63 shows alert, marks invalid geo draft, and does NOT commit or clear in_yonkers
    const stateInput = screen.getByLabelText('State FIPS code');
    fireEvent.focus(stateInput);
    fireEvent.change(stateInput, { target: { value: '63' } });
    fireEvent.blur(stateInput);
    expect(onChange).toHaveBeenCalledTimes(1);
    const invalid63Hh: Household = onChange.mock.calls[0][0];
    expect(invalid63Hh.hasInvalidGeoDraft()).toBe(true);
    expect(invalid63Hh.householdData.households?.['your household'].state_fips).toEqual({
      [YEAR]: 36,
    });
    expect(invalid63Hh.householdData.households?.['your household'].in_yonkers).toEqual({
      [YEAR]: 'true',
    });
    expect(stateInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(/valid US state or territory FIPS/i);

    // Round-62 (P1 #9): state_fips=0 without military postal context also shows alert, marks invalid geo draft, and does NOT clear in_yonkers
    fireEvent.focus(stateInput);
    fireEvent.change(stateInput, { target: { value: '0' } });
    fireEvent.blur(stateInput);
    expect(onChange).toHaveBeenCalledTimes(2);
    const invalid0Hh: Household = onChange.mock.calls[1][0];
    expect(invalid0Hh.hasInvalidGeoDraft()).toBe(true);
    expect(invalid0Hh.householdData.households?.['your household'].in_yonkers).toEqual({
      [YEAR]: 'true',
    });
    expect(stateInput).toHaveAttribute('aria-invalid', 'true');
  });

  test('rejects unknown county_fips 99999 with an alert without erasing in_yonkers=false', () => {
    const onChange = vi.fn();
    const metadata = {
      entities: {
        person: { plural: 'people', label: 'Person', is_person: true },
        household: { plural: 'households', label: 'Household' },
      },
      variables: {
        county_fips: {
          name: 'county_fips',
          label: 'County FIPS',
          entity: 'household',
          isInputVariable: false,
          valueType: 'str',
          defaultValue: '',
        },
        in_yonkers: {
          name: 'in_yonkers',
          label: 'Is in Yonkers',
          entity: 'household',
          isInputVariable: false,
          valueType: 'bool',
          defaultValue: false,
        },
      },
    };
    const hh = Household.starter('us', YEAR)
      .withSPM({ geography_kind: 'national' })
      .setGroupVariableAtYear('households', 'your household', 'county_fips', YEAR, '36119')
      .setGroupVariableAtYear('households', 'your household', 'in_yonkers', YEAR, false);

    renderForm({
      layout: 'columns',
      labelInputs: true,
      metadata,
      household: hh,
      basicNonPersonFields: ['county_fips', 'in_yonkers'],
      onChange,
    });

    const countyInput = screen.getByLabelText('County FIPS');
    fireEvent.focus(countyInput);
    fireEvent.change(countyInput, { target: { value: '99999' } });
    fireEvent.blur(countyInput);
    expect(onChange).toHaveBeenCalledTimes(1);
    const invalidCountyHh: Household = onChange.mock.calls[0][0];
    expect(invalidCountyHh.hasInvalidGeoDraft()).toBe(true);
    expect(invalidCountyHh.householdData.households?.['your household'].county_fips).toEqual({
      [YEAR]: '36119',
    });
    expect(invalidCountyHh.householdData.households?.['your household'].in_yonkers).toEqual({
      [YEAR]: false,
    });
    expect(countyInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(/valid US county FIPS/i);
  });

  test('Round 63 P1 #13 & #14: county_fips accepts short 081 with ZIP/in_nyc/state_name/ordinal state_code and rejects UNKNOWN', () => {
    const metadata = {
      entities: {
        person: { plural: 'people', label: 'Person', is_person: true },
        household: { plural: 'households', label: 'Household' },
      },
      variables: {
        county_fips: {
          name: 'county_fips',
          label: 'County FIPS',
          entity: 'household',
          isInputVariable: false,
          valueType: 'str',
          defaultValue: '',
        },
      },
    };

    const validSiblings: Array<[string, string | number]> = [
      ['zip_code', '11362'],
      ['in_nyc', 'true'],
      ['state_name', 'New York'],
      ['state_code', 31],
    ];
    for (const [sibKey, sibVal] of validSiblings) {
      const onChange = vi.fn();
      const hh = Household.starter('us', YEAR)
        .withSPM({ geography_kind: 'national' })
        .setGroupVariableAtYear('households', 'your household', sibKey, YEAR, sibVal);
      const { unmount } = renderForm({
        layout: 'columns',
        labelInputs: true,
        metadata,
        household: hh,
        basicNonPersonFields: ['county_fips'],
        onChange,
      });
      const countyInput = screen.getByLabelText('County FIPS');
      fireEvent.focus(countyInput);
      fireEvent.change(countyInput, { target: { value: '081' } });
      fireEvent.blur(countyInput);
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      unmount();
    }

    const onChangeUnk = vi.fn();
    const hhUnk = Household.starter('us', YEAR)
      .withSPM({ geography_kind: 'national' })
      .setGroupVariableAtYear('households', 'your household', 'county_fips', YEAR, '36119');
    renderForm({
      layout: 'columns',
      labelInputs: true,
      metadata,
      household: hhUnk,
      basicNonPersonFields: ['county_fips'],
      onChange: onChangeUnk,
    });
    const countyInputUnk = screen.getByLabelText('County FIPS');
    fireEvent.focus(countyInputUnk);
    fireEvent.change(countyInputUnk, { target: { value: 'UNKNOWN' } });
    fireEvent.blur(countyInputUnk);
    expect(onChangeUnk).toHaveBeenCalledTimes(1);
    const invalidUnkHh: Household = onChangeUnk.mock.calls[0][0];
    expect(invalidUnkHh.hasInvalidGeoDraft()).toBe(true);
    expect(invalidUnkHh.householdData.households?.['your household'].county_fips).toEqual({
      [YEAR]: '36119',
    });
    expect(countyInputUnk).toHaveAttribute('aria-invalid', 'true');
  });

  test('Round 69 P1 #10 & #11: persisted geo draft syncs on remount/household switch and malformed zcta ABCDE is rejected', () => {
    const metadata = {
      entities: {
        person: { plural: 'people', label: 'Person', is_person: true },
        household: { plural: 'households', label: 'Household' },
      },
      variables: {
        state_fips: {
          name: 'state_fips',
          label: 'State FIPS code',
          entity: 'household',
          isInputVariable: false,
          valueType: 'int',
          defaultValue: 6,
        },
        zcta: {
          name: 'zcta',
          label: 'ZCTA',
          entity: 'household',
          isInputVariable: false,
          valueType: 'str',
          defaultValue: '',
        },
      },
    };

    const committedHh = Household.starter('us', YEAR)
      .withSPM({ geography_kind: 'national' })
      .setGroupVariableAtYear('households', 'your household', 'state_fips', YEAR, 36);
    const onChange = vi.fn();
    const { unmount } = renderForm({
      layout: 'columns',
      labelInputs: true,
      metadata,
      household: committedHh,
      basicNonPersonFields: ['state_fips', 'zcta'],
      onChange,
    });

    const stateInput = screen.getByLabelText('State FIPS code');
    fireEvent.focus(stateInput);
    fireEvent.change(stateInput, { target: { value: '3' } });
    fireEvent.blur(stateInput);
    const invalidDraftHh: Household = onChange.mock.calls[0][0];
    expect(invalidDraftHh.hasInvalidGeoDraft()).toBe(true);
    unmount();

    // Remounting with the invalid draft household shows "3" and alert immediately.
    const { rerender } = renderForm({
      layout: 'columns',
      labelInputs: true,
      metadata,
      household: invalidDraftHh,
      basicNonPersonFields: ['state_fips', 'zcta'],
      onChange,
    });
    expect(screen.getByLabelText('State FIPS code')).toHaveValue('3');
    expect(screen.getByRole('alert')).toHaveTextContent(/valid US state or territory FIPS/i);

    // Switching to a clean same-year household with committed state_fips=36 clears "3" and error.
    const cleanSameYearHh = Household.starter('us', YEAR)
      .withSPM({ geography_kind: 'national' })
      .setGroupVariableAtYear('households', 'your household', 'state_fips', YEAR, 36);
    rerender(
      <HouseholdBuilderForm
        household={cleanSameYearHh}
        metadata={metadata}
        year={YEAR}
        onChange={onChange}
        layout="columns"
        labelInputs
        maritalStatus="single"
        numChildren={0}
        onMaritalStatusChange={vi.fn()}
        onNumChildrenChange={vi.fn()}
        basicPersonFields={[]}
        basicNonPersonFields={['state_fips', 'zcta']}
      />
    );
    expect(screen.getByLabelText('State FIPS code')).toHaveValue('36');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Round 69 P1 #11: Malformed ZCTA "ABCDE" triggers alert and sets invalid geo draft.
    const zctaInput = screen.getByLabelText('ZCTA');
    fireEvent.focus(zctaInput);
    fireEvent.change(zctaInput, { target: { value: 'ABCDE' } });
    fireEvent.blur(zctaInput);
    const invalidZctaHh: Household = onChange.mock.calls[onChange.mock.calls.length - 1][0];
    expect(invalidZctaHh.hasInvalidGeoDraft()).toBe(true);
    expect(invalidZctaHh.householdData.households?.['your household'].zcta).toBeUndefined();
    expect(zctaInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(/valid US 5-digit ZIP or ZCTA/i);
  });

  test('Round 70 P1 #9 & #10: tabbing through UNKNOWN zip_code stays valid and state_fips=0 draft auto-commits when military ZIP 09012 is entered', () => {
    const metadata = {
      entities: {
        person: { plural: 'people', label: 'Person', is_person: true },
        household: { plural: 'households', label: 'Household' },
      },
      variables: {
        state_fips: {
          name: 'state_fips',
          label: 'State FIPS code',
          entity: 'household',
          isInputVariable: false,
          valueType: 'int',
          defaultValue: 6,
        },
        zip_code: {
          name: 'zip_code',
          label: 'ZIP code',
          entity: 'household',
          isInputVariable: false,
          valueType: 'str',
          defaultValue: '',
        },
      },
    };

    // Round 70 P1 #9: Focusing and blurring saved zip_code="UNKNOWN" does NOT mark an invalid draft.
    const unknownZipHh = Household.starter('us', YEAR)
      .withSPM({ geography_kind: 'national' })
      .setGroupVariableAtYear('households', 'your household', 'zip_code', YEAR, 'UNKNOWN');
    const onUnknownChange = vi.fn();
    const { unmount } = renderForm({
      layout: 'columns',
      labelInputs: true,
      metadata,
      household: unknownZipHh,
      basicNonPersonFields: ['zip_code'],
      onChange: onUnknownChange,
    });
    const zipUnkInput = screen.getByLabelText('ZIP code');
    fireEvent.focus(zipUnkInput);
    fireEvent.blur(zipUnkInput);
    expect(onUnknownChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    unmount();

    // Round 70 P1 #10: state_fips=0 draft auto-commits and clears invalid draft once military ZIP 09012 is added.
    let latestHh = Household.starter('us', YEAR)
      .withSPM({ geography_kind: 'national' })
      .setGroupVariableAtYear('households', 'your household', 'state_fips', YEAR, 36);
    const { rerender } = renderForm({
      layout: 'columns',
      labelInputs: true,
      metadata,
      household: latestHh,
      basicNonPersonFields: ['state_fips', 'zip_code'],
      onChange: (next) => {
        latestHh = next;
      },
    });
    const syncRerender = () =>
      rerender(
        <HouseholdBuilderForm
          household={latestHh}
          metadata={metadata}
          year={YEAR}
          onChange={(next) => {
            latestHh = next;
          }}
          layout="columns"
          labelInputs
          maritalStatus="single"
          numChildren={0}
          onMaritalStatusChange={vi.fn()}
          onNumChildrenChange={vi.fn()}
          basicPersonFields={[]}
          basicNonPersonFields={['state_fips', 'zip_code']}
        />
      );

    const stateInput = screen.getByLabelText('State FIPS code');
    fireEvent.focus(stateInput);
    fireEvent.change(stateInput, { target: { value: '0' } });
    fireEvent.blur(stateInput);
    syncRerender();
    expect(latestHh.hasInvalidGeoDraft()).toBe(true);

    const zipInput = screen.getByLabelText('ZIP code');
    fireEvent.focus(zipInput);
    fireEvent.change(zipInput, { target: { value: '09012' } });
    fireEvent.blur(zipInput);
    syncRerender();
    syncRerender();
    expect(latestHh.hasInvalidGeoDraft()).toBe(false);
    expect(latestHh.householdData.households?.['your household'].state_fips).toEqual({
      [YEAR]: 0,
    });
    expect(latestHh.householdData.households?.['your household'].zip_code).toEqual({
      [YEAR]: '09012',
    });
  });
});
