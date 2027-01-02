import { useState } from 'react';
import { fireEvent, render, screen, userEvent, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import HouseholdBuilderForm, {
  PEOPLE_GRID_CLASSES,
  rankVariablesBySearch,
} from '@/components/household/HouseholdBuilderForm';
import { newV3Household } from '@/libs/flagship/householdReport';
import { Household } from '@/models/Household';
import {
  haveSameStoredContent,
  householdToV2CreateBody,
  wouldStoreSameContent,
} from '@/models/household/v2DocumentCodec';
import {
  LOADED_US_BUILDER_METADATA,
  SPM_CHOICE_STAND_IN,
  UK_BUILDER_METADATA_WITH_PLACES,
  US_BUILDER_METADATA_WITH_STATES,
} from '@/tests/fixtures/components/household/householdBuilderFormMocks';
import { allowSharedSelectPointerEvents } from '@/tests/fixtures/spm/spmChoiceActions';
import {
  COUNTY_SPM,
  householdInState,
  LOS_ANGELES_COUNTY,
  NATIONAL_SPM,
  NEW_YORK_COUNTY,
} from '@/tests/fixtures/spm/spmMocks';
import type { VariableInfo } from '@/utils/VariableResolver';

// The SPM choice needs the full model metadata; here only its place in the form matters.
vi.mock('@/components/household/SPMGeographyChoice', async () => {
  const { SPM_CHOICE_STAND_IN: standIn } =
    await import('@/tests/fixtures/components/household/householdBuilderFormMocks');
  return { default: () => <div>{standIn}</div> };
});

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
  test('given a request to hide the SPM choice then there is no such option, and the choice shows', async () => {
    // @ts-expect-error Every builder shows the SPM choice; it cannot be hidden.
    renderForm({ hideSpmGeography: true, metadata: LOADED_US_BUILDER_METADATA });

    await userEvent.setup().click(screen.getByRole('button', { name: 'Advanced features' }));
    expect(screen.getByText(SPM_CHOICE_STAND_IN)).toBeInTheDocument();
  });

  test("given the form then the SPM choice is in Advanced features, closed at the start, after the household's fields", async () => {
    // Given
    const user = userEvent.setup();
    renderForm({ metadata: LOADED_US_BUILDER_METADATA });
    const advanced = screen.getByRole('button', { name: 'Advanced features' });
    const addToHousehold = screen.getByRole('button', { name: 'Add variable to your household' });

    // Then
    expect(advanced).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(SPM_CHOICE_STAND_IN)).not.toBeInTheDocument();
    expect(
      addToHousehold.compareDocumentPosition(advanced) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    // When
    await user.click(advanced);

    // Then
    expect(advanced).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(SPM_CHOICE_STAND_IN)).toBeVisible();
  });

  test('given model information still loading then the builder says so, with no Advanced features', () => {
    renderForm({ metadata: { ...LOADED_US_BUILDER_METADATA, loading: true } });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Wait for model information to load before saving or calculating.'
    );
    expect(screen.queryByRole('button', { name: 'Advanced features' })).not.toBeInTheDocument();
  });

  test("given local thresholds then the county code is not listed again among the household's fields", () => {
    // Given
    const withCounty = (spm: typeof COUNTY_SPM) =>
      Household.starter('us', YEAR)
        .withSPM(spm)
        .setGroupVariableAtYear(
          'households',
          'your household',
          'county_fips',
          YEAR,
          LOS_ANGELES_COUNTY.fips
        );

    // When the SPM choice sets it
    const { unmount } = renderForm({
      household: withCounty(COUNTY_SPM),
      metadata: LOADED_US_BUILDER_METADATA,
    });

    // Then
    expect(screen.queryByText(/county fips code/i)).not.toBeInTheDocument();
    unmount();

    // When national thresholds leave it an added field, it is listed, and keeps its capitals
    renderForm({ household: withCounty(NATIONAL_SPM), metadata: LOADED_US_BUILDER_METADATA });

    // Then
    expect(screen.getByText('County FIPS code')).toBeInTheDocument();
  });

  test('given a county in New York when the state changes to California then the county goes', async () => {
    // Given
    allowSharedSelectPointerEvents();
    const user = userEvent.setup();
    const onChange = vi.fn();
    const props = {
      metadata: US_BUILDER_METADATA_WITH_STATES,
      basicNonPersonFields: ['state_name'],
      labelInputs: true,
      onChange,
    };
    const household = householdInState(NEW_YORK_COUNTY.state)
      .withSPM(NATIONAL_SPM)
      .setGroupVariableAtYear(
        'households',
        'your household',
        'county_fips',
        YEAR,
        NEW_YORK_COUNTY.fips
      );
    const { unmount } = renderForm({ ...props, household });
    expect(screen.getByRole('textbox', { name: 'County FIPS code' })).toHaveValue(
      NEW_YORK_COUNTY.fips
    );

    // When
    await user.click(screen.getByRole('combobox', { name: 'State' }));
    await user.click(await screen.findByRole('option', { name: 'California' }));

    // Then
    unmount();
    renderForm({ ...props, household: onChange.mock.lastCall?.[0] as Household });
    expect(screen.getByRole('combobox', { name: 'State' })).toHaveTextContent('California');
    expect(screen.queryByRole('textbox', { name: 'County FIPS code' })).not.toBeInTheDocument();
  });

  test('given a household in Scotland when its region changes to Wales then its local authority and rental area are empty', async () => {
    // Given
    allowSharedSelectPointerEvents();
    const user = userEvent.setup();
    const onChange = vi.fn();
    const props = {
      metadata: UK_BUILDER_METADATA_WITH_PLACES,
      basicNonPersonFields: ['brma', 'local_authority', 'region'],
      labelInputs: true,
      onChange,
    };
    const { unmount } = renderForm({
      ...props,
      household: newV3Household('uk', YEAR, 'country/scotland'),
    });
    const list = (name: string) => screen.getByRole('combobox', { name });
    expect(list('Local authority')).toHaveTextContent('City of Edinburgh');
    expect(list('Broad Rental Market Area')).toHaveTextContent('Lothian');

    // When
    await user.click(list('Region'));
    await user.click(await screen.findByRole('option', { name: 'Wales' }));

    // Then
    unmount();
    renderForm({ ...props, household: onChange.mock.lastCall?.[0] as Household });
    expect(list('Region')).toHaveTextContent('Wales');
    expect(list('Local authority')).toHaveTextContent(/^Select$/);
    expect(list('Broad Rental Market Area')).toHaveTextContent(/^Select$/);
  });

  test('given two households with a ZIP code when the first moves then the search offers it a ZIP code again', async () => {
    // Given
    allowSharedSelectPointerEvents();
    const user = userEvent.setup();
    const onChange = vi.fn();
    const props = {
      metadata: {
        ...US_BUILDER_METADATA_WITH_STATES,
        variables: {
          ...US_BUILDER_METADATA_WITH_STATES.variables,
          zip_code: {
            name: 'zip_code',
            label: 'ZIP code',
            entity: 'household',
            isInputVariable: true,
            valueType: 'str',
            defaultValue: 'UNKNOWN',
          },
        },
      },
      basicNonPersonFields: ['state_name'],
      labelInputs: true,
      searchByEntity: true,
      variableGroupOf: () => 'Income',
      onChange,
    };
    const places = { state_name: { [YEAR]: 'NY' }, zip_code: { [YEAR]: '10001' } };
    const household = Household.fromAppInput({
      countryId: 'us',
      spm: NATIONAL_SPM,
      householdData: {
        people: { you: { age: { [YEAR]: 30 } }, other: { age: { [YEAR]: 30 } } },
        households: {
          'household 1': { members: ['you'], ...places },
          'household 2': { members: ['other'], ...places },
        },
      },
    });
    const { unmount } = renderForm({ ...props, household });

    // When the first moves
    await user.click(screen.getByRole('combobox', { name: 'State' }));
    await user.click(await screen.findByRole('option', { name: 'California' }));
    unmount();
    renderForm({ ...props, household: onChange.mock.lastCall?.[0] as Household });
    fireEvent.click(screen.getByRole('button', { name: 'Add variable to your household' }));
    fireEvent.mouseDown(screen.getAllByRole('button', { name: 'Income' })[0]);
    fireEvent.mouseDown(screen.getByRole('option', { name: 'ZIP code' }));

    // Then
    const added = onChange.mock.lastCall?.[0] as Household;
    const zipCodeOf = (key: string) =>
      added.getGroupVariableAtYear('households', key, 'zip_code', YEAR);
    expect(zipCodeOf('household 1')).toBe('UNKNOWN');
    expect(zipCodeOf('household 2')).toBe('10001');
  });

  test('given the form then the number of children is typed, any whole number to 10', () => {
    const onNumChildrenChange = vi.fn();
    renderForm({ onNumChildrenChange });

    const input = screen.getByLabelText('Number of children');
    fireEvent.change(input, { target: { value: '7' } });
    expect(onNumChildrenChange).toHaveBeenLastCalledWith(7);

    // A partial or out-of-range entry waits.
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.change(input, { target: { value: '12' } });
    expect(onNumChildrenChange).toHaveBeenCalledTimes(1);
  });

  describe('given the form with added inputs', () => {
    const variable = (name: string, label: string, entity: string) => ({
      name,
      label,
      entity,
      isInputVariable: true,
      valueType: 'float',
      defaultValue: 0,
    });
    const metadata = {
      ...LOADED_US_BUILDER_METADATA,
      variables: {
        age: variable('age', 'Age', 'person'),
        tip_income: variable('tip_income', 'Tip income', 'person'),
        state_code: variable('state_code', 'State', 'household'),
        rent: variable('rent', 'Rent', 'household'),
      },
    };
    // A parent and a child, with one input added to the parent and one to the household.
    const household = Household.starter('us', YEAR)
      .withSPM({ geography_kind: 'national' })
      .withBuilderChildCount(YEAR, 1)
      .setPersonVariableAtYear('you', 'tip_income', YEAR, 500)
      .setGroupVariableAtYear('households', 'your household', 'rent', YEAR, 12000);

    function renderFormWithAddedInputs() {
      return renderForm({
        labelInputs: true,
        metadata,
        household,
        numChildren: 1,
        basicPersonFields: ['age'],
        basicNonPersonFields: ['state_code'],
      });
    }

    test('then the Household details region holds what applies to everyone', () => {
      renderFormWithAddedInputs();

      const householdDetails = within(screen.getByRole('region', { name: 'Household details' }));
      // No note: the fields sit straight under the heading, as People's cards do.
      expect(householdDetails.queryByText('These apply to everyone in the household')).toBeNull();
      const childCount = householdDetails.getByRole('textbox', { name: 'Number of children' });
      const rent = householdDetails.getByRole('textbox', { name: 'Rent' });
      let fieldRow = childCount.parentElement;
      while (fieldRow && !fieldRow.contains(rent)) {
        fieldRow = fieldRow.parentElement;
      }
      expect(fieldRow?.parentElement?.firstElementChild).toBe(fieldRow);
      expect(householdDetails.getByRole('combobox', { name: 'Marital status' })).toBeVisible();
      for (const field of ['Number of children', 'State', 'Rent']) {
        expect(householdDetails.getByRole('textbox', { name: field })).toBeVisible();
      }
      expect(
        householdDetails.getByRole('button', { name: 'Add variable to your household' })
      ).toBeVisible();
      expect(householdDetails.queryByRole('button', { name: 'Advanced features' })).toBeNull();
      for (const personField of [/^Age/, /^Tip income/]) {
        expect(householdDetails.queryByRole('textbox', { name: personField })).toBeNull();
      }
    });

    test("then the People region holds each person's card", () => {
      renderFormWithAddedInputs();

      const people = within(screen.getByRole('region', { name: 'People' }));
      // No note: the cards sit straight under the heading.
      expect(people.queryByText('These apply to one person')).toBeNull();
      for (const field of ['Age, you', 'Tip income, you', 'Age, your first dependent']) {
        expect(people.getByRole('textbox', { name: field })).toBeVisible();
      }
      for (const person of ['you', 'your first dependent']) {
        expect(people.getByRole('button', { name: `Add variable to ${person}` })).toBeVisible();
      }
      for (const householdField of ['Number of children', 'State', 'Rent']) {
        expect(people.queryByRole('textbox', { name: householdField })).toBeNull();
      }
      expect(people.queryByRole('button', { name: 'Advanced features' })).toBeNull();
    });

    test("then the rows of Household details sit 12 px apart, as a person's fields do", () => {
      renderFormWithAddedInputs();

      const householdDetails = within(screen.getByRole('region', { name: 'Household details' }));
      // The row that holds the family's fields and the household's.
      const childCount = householdDetails.getByRole('textbox', { name: 'Number of children' });
      const rent = householdDetails.getByRole('textbox', { name: 'Rent' });
      let fieldRow = childCount.parentElement;
      while (fieldRow && !fieldRow.contains(rent)) {
        fieldRow = fieldRow.parentElement;
      }
      // The fields and the add button: 12 px (gap-3) between them.
      expect(fieldRow?.parentElement).toHaveClass('tw:gap-3');
      // The fields wrap onto new rows as the section narrows; those rows are 12 px apart too.
      // Side by side, the family's fields and the household's are all 16 px apart.
      expect(fieldRow).toHaveClass('tw:gap-x-4', 'tw:gap-y-3');
      expect(fieldRow).not.toHaveClass('tw:gap-4');
    });

    test('then Household details, People and Advanced features follow in that order at every width, each under its heading', () => {
      renderFormWithAddedInputs();

      const householdHeading = screen.getByRole('heading', { name: 'Household details' });
      const peopleHeading = screen.getByRole('heading', { name: 'People' });
      const advancedHeading = screen.getByRole('heading', { name: 'Advanced features' });
      for (const [earlier, later] of [
        [householdHeading, peopleHeading],
        [peopleHeading, advancedHeading],
      ]) {
        expect(
          earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
      }
      // The headings alone part the sections: no separator.
      expect(screen.queryByRole('separator', { hidden: true })).not.toBeInTheDocument();
      // Each heading opens and closes its section, and none is hidden or moved on a wide screen.
      for (const [heading, openAtStart] of [
        [householdHeading, 'true'],
        [peopleHeading, 'true'],
        [advancedHeading, 'false'],
      ] as const) {
        const toggle = within(heading).getByRole('button');
        expect(toggle).toHaveAttribute('aria-expanded', openAtStart);
        const section = heading.closest('[data-slot="accordion-item"]');
        for (const element of [toggle, heading, section, section?.parentElement]) {
          expect(element?.className).not.toMatch(/tw:lg:(\[[^\]]*\]:)?(hidden|contents|order-)/);
        }
      }
    });
  });

  test.each([
    ['Advanced features follows', LOADED_US_BUILDER_METADATA, true],
    ['nothing follows', { variables: {}, entities: {} }, false],
  ] as const)(
    'given the form and %s People then the gap above each heading is the same',
    (_name, metadata, followed) => {
      // Given
      renderForm({ metadata });
      const peopleContent = screen
        .getByText('You')
        .closest('[data-slot="accordion"]')?.parentElement;

      // Then: the sections are 16 px apart. Household details' card ends at its border, so the
      // people's cards are as far from "Advanced features" only without People's own 16 px
      // bottom padding.
      expect(peopleContent).toHaveClass(followed ? 'tw:pb-0' : 'tw:pb-4');
      expect(peopleContent).not.toHaveClass(followed ? 'tw:pb-4' : 'tw:pb-0');
    }
  );

  test('given the form then the people sit at most four to a row, fewer as the section narrows', () => {
    renderForm();

    const peopleGrid = screen.getByText('You').closest('[data-slot="accordion"]');
    expect(peopleGrid).toHaveClass(...PEOPLE_GRID_CLASSES.split(' '));
    expect(peopleGrid?.className).not.toContain('auto-fill');
    // The column counts follow the People section's width, not the window's.
    const peopleSection = screen.getByText('People').closest('[data-slot="accordion-item"]');
    expect(peopleSection).toHaveClass('tw:@container');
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

  test('given local thresholds then the household search does not offer the county code', () => {
    // Given
    const metadata = {
      ...LOADED_US_BUILDER_METADATA,
      variables: {
        ...LOADED_US_BUILDER_METADATA.variables,
        rent: {
          name: 'rent',
          label: 'Rent',
          entity: 'household',
          isInputVariable: true,
          valueType: 'float',
          defaultValue: 0,
        },
      },
    };
    const optionsIn = () =>
      screen
        .getAllByRole('option')
        .filter((option) => option.hasAttribute('data-option'))
        .map((option) => option.textContent);
    const openSearch = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add variable to your household' }));
      fireEvent.mouseDown(screen.getAllByRole('button', { name: 'Income' })[0]);
    };

    // When the SPM choice's county list sets the county code
    const { unmount } = renderForm({
      household: Household.starter('us', YEAR).withSPM(COUNTY_SPM),
      metadata,
      searchByEntity: true,
      variableGroupOf: () => 'Income',
    });
    openSearch();

    // Then
    expect(optionsIn()).toEqual(['Rent']);
    unmount();

    // When national thresholds leave it an ordinary input
    renderForm({
      household: Household.starter('us', YEAR).withSPM(NATIONAL_SPM),
      metadata,
      searchByEntity: true,
      variableGroupOf: () => 'Income',
    });
    openSearch();

    // Then
    expect(optionsIn().sort()).toEqual(['County FIPS code', 'Rent']);
  });

  test('given local thresholds then a person search that lists household inputs does not offer the county code either', () => {
    // Given a search not limited to the person's own inputs (no searchByEntity)
    const metadata = {
      ...LOADED_US_BUILDER_METADATA,
      variables: {
        ...LOADED_US_BUILDER_METADATA.variables,
        rent: {
          name: 'rent',
          label: 'Rent',
          entity: 'household',
          isInputVariable: true,
          valueType: 'float',
          defaultValue: 0,
        },
      },
    };
    const personOptions = () => {
      fireEvent.click(screen.getByRole('button', { name: /Add variable to you$/ }));
      fireEvent.mouseDown(screen.getAllByRole('button', { name: 'Income' })[0]);
      return screen
        .getAllByRole('option')
        .filter((option) => option.hasAttribute('data-option'))
        .map((option) => option.textContent);
    };

    // When the SPM choice's county list sets the county code
    const { unmount } = renderForm({
      household: Household.starter('us', YEAR).withSPM(COUNTY_SPM),
      metadata,
      variableGroupOf: () => 'Income',
    });
    const underLocalThresholds = personOptions();
    unmount();

    // When national thresholds leave it an ordinary input
    renderForm({
      household: Household.starter('us', YEAR).withSPM(NATIONAL_SPM),
      metadata,
      variableGroupOf: () => 'Income',
    });
    const underNationalThresholds = personOptions();

    // Then
    expect(underLocalThresholds).toContain('Rent');
    expect(underLocalThresholds).not.toContain('County FIPS code');
    expect(underNationalThresholds).toContain('County FIPS code');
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

  test('given the form then the number of children steps up and down and takes no decimals', () => {
    const onNumChildrenChange = vi.fn();
    renderForm({ numChildren: 2, onNumChildrenChange });

    fireEvent.click(screen.getByRole('button', { name: 'Increase number of children' }));
    expect(onNumChildrenChange).toHaveBeenLastCalledWith(3);
    fireEvent.click(screen.getByRole('button', { name: 'Decrease number of children' }));
    expect(onNumChildrenChange).toHaveBeenLastCalledWith(1);

    const input = screen.getByLabelText('Number of children');
    fireEvent.change(input, { target: { value: '2.5' } });
    expect(input).toHaveValue('25');
  });

  test('given the form then a whole-number input steps and drops a decimal point', () => {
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

  test('given the form then a whole amount of money shows with no decimals', () => {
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
    renderForm({ metadata, household, basicNonPersonFields: ['rent'] });

    expect(screen.getByPlaceholderText(/^Enter/)).toHaveValue('45,000');
  });

  test('given the form then a described field has a tip', async () => {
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
    renderForm({ metadata, basicNonPersonFields: ['rent'] });

    await userEvent.setup().click(screen.getByRole('button', { name: 'About Rent' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent(
      'Per year: enter the total for the yearRent paid for the home.'
    );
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
});

describe('free text household inputs', () => {
  function setup(country: 'us' | 'uk' = 'us') {
    const initial =
      country === 'us'
        ? householdInState(NEW_YORK_COUNTY.state).withSPM(NATIONAL_SPM)
        : Household.starter('uk', YEAR);
    const base =
      country === 'us' ? US_BUILDER_METADATA_WITH_STATES : UK_BUILDER_METADATA_WITH_PLACES;
    const text = { valueType: 'str', isInputVariable: true };
    const metadata = {
      ...base,
      variables: {
        ...base.variables,
        zip_code: {
          ...text,
          name: 'zip_code',
          label: 'ZIP code',
          entity: 'household',
          defaultValue: null,
        },
        reference: { ...text, name: 'reference', label: 'Reference', entity: 'person' },
      },
    };
    const changed = vi.fn();
    function Builder() {
      const [household, setHousehold] = useState(initial);
      return (
        <HouseholdBuilderForm
          household={household}
          metadata={metadata}
          year={YEAR}
          maritalStatus="single"
          numChildren={0}
          basicPersonFields={['age', 'employment_income']}
          basicNonPersonFields={country === 'us' ? ['state_name'] : ['region']}
          labelInputs
          searchByEntity
          onChange={(next) => {
            changed(next);
            setHousehold(next);
          }}
          onMaritalStatusChange={vi.fn()}
          onNumChildrenChange={vi.fn()}
        />
      );
    }
    render(<Builder />);
    const user = userEvent.setup();
    const search = async () => {
      const name = country === 'us' ? 'Add variable to your household' : 'Add variable to you';
      await user.click(screen.getByRole('button', { name }));
      await user.type(
        screen.getByPlaceholderText(/Search for a variable/),
        country === 'us' ? 'zip' : 'ref'
      );
    };
    return { initial, user, search, current: () => changed.mock.lastCall?.[0] as Household };
  }

  test('a null default opens an empty row and only entered text is sent or saved', async () => {
    const { initial, user, search, current } = setup();
    await search();
    await user.click(screen.getByRole('option', { name: /ZIP code/i }));
    expect(screen.queryByPlaceholderText(/Search for a variable/)).toBeNull();
    const zip = screen.getByRole('textbox', { name: /ZIP code/i });
    expect(zip).toHaveValue('');
    expect(current().toV1CreationPayload()).toEqual(initial.toV1CreationPayload());
    expect(householdToV2CreateBody(current())).toEqual(householdToV2CreateBody(initial));
    expect(haveSameStoredContent(current(), initial)).toBe(true);
    expect(wouldStoreSameContent(current(), initial)).toBe(true);
    expect(current().toPythonPackage()).toEqual(initial.toPythonPackage());

    await user.type(zip, '02139{Enter}');
    expect(current().toV1CreationPayload().data.households?.['your household'].zip_code).toEqual({
      [YEAR]: '02139',
    });
    expect(wouldStoreSameContent(current(), initial)).toBe(false);
    await user.clear(zip);
    await user.tab();
    expect(householdToV2CreateBody(current())).toEqual(householdToV2CreateBody(initial));
    await search();
    expect(screen.queryByRole('option', { name: /ZIP code/i })).toBeNull();
  });

  test('moving removes even an empty ZIP code and makes it available again', async () => {
    allowSharedSelectPointerEvents();
    const { user, search } = setup();
    await search();
    await user.click(screen.getByRole('option', { name: /ZIP code/i }));
    await user.click(screen.getByRole('combobox', { name: 'State' }));
    await user.click(await screen.findByRole('option', { name: 'California' }));
    expect(screen.queryByRole('textbox', { name: /ZIP code/i })).toBeNull();
    await search();
    expect(screen.getByRole('option', { name: /ZIP code/i })).toBeVisible();
  });

  test('a UK person input without a default can be left empty, edited and removed', async () => {
    const { initial, user, search, current } = setup('uk');
    await search();
    await user.click(screen.getByRole('option', { name: /Reference/ }));
    const input = screen.getByRole('textbox', { name: /Reference, you/i });
    expect(input).toHaveValue('');
    expect(current().toPythonPackage()).toEqual(initial.toPythonPackage());
    expect(householdToV2CreateBody(current())).toEqual(householdToV2CreateBody(initial));
    await user.type(input, 'AB12{Enter}');
    expect(current().toPythonPackage().people.you.reference).toEqual({ [YEAR]: 'AB12' });
    await user.clear(input);
    await user.tab();
    await user.click(
      within(screen.getByRole('region', { name: 'People' })).getByRole('button', { name: '' })
    );
    expect(current().getPersonLevelVariables('you')).not.toContain('reference');
  });
});
