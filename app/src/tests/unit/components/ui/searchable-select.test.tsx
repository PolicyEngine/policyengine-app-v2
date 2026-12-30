import { useState } from 'react';
import { fireEvent, render, screen, userEvent } from '@test-utils';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import {
  SearchableSelect,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  type SearchableSelectOption,
} from '@/components/ui';
import {
  allowSharedSelectPointerEvents,
  CALIFORNIA_COUNTY_OPTIONS,
  COUNTIES_WITH_STATES,
  NO_MATCHING_COUNTY,
  COUNTY_SEARCH as SEARCH,
} from '@/tests/fixtures/components/ui/searchableSelectMocks';

function Chooser({
  onValueChange = vi.fn(),
  options = CALIFORNIA_COUNTY_OPTIONS,
}: {
  onValueChange?: (value: string) => void;
  options?: SearchableSelectOption[];
}) {
  const [value, setValue] = useState('');
  return (
    <SearchableSelect
      aria-label="County"
      value={value}
      onValueChange={(chosen) => {
        setValue(chosen);
        onValueChange(chosen);
      }}
      options={options}
      searchPlaceholder={SEARCH}
      emptyMessage={NO_MATCHING_COUNTY}
    />
  );
}

/** Opens the list, types the search in one go, and gives the options it shows. */
async function optionsFor(user: ReturnType<typeof userEvent.setup>, search: string) {
  await user.click(screen.getByRole('combobox', { name: 'County' }));
  fireEvent.change(screen.getByPlaceholderText(SEARCH), { target: { value: search } });
  return screen.queryAllByRole('option').map((option) => option.textContent);
}

describe('SearchableSelect', () => {
  beforeAll(allowSharedSelectPointerEvents);

  test('given nothing chosen then it looks like the shared drop-down list, with the same placeholder and arrow', () => {
    // Given
    render(
      <>
        <Chooser />
        <Select value="">
          <SelectTrigger aria-label="State">
            <SelectValue placeholder="Select" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="CA">California</SelectItem>
          </SelectContent>
        </Select>
      </>
    );
    const county = screen.getByRole('combobox', { name: 'County' });
    const state = screen.getByRole('combobox', { name: 'State' });

    // Then
    expect(county).toHaveTextContent('Select');
    expect(county).toHaveAttribute('data-placeholder');
    expect(county.className).toBe(state.className);
    expect(county.querySelector('svg')?.getAttribute('class')).toBe(
      state.querySelector('svg')?.getAttribute('class')
    );
  });

  test('given a search then only the matching options show, and choosing one closes the list and shows it', async () => {
    // Given
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Chooser onValueChange={onValueChange} />);
    const county = screen.getByRole('combobox', { name: 'County' });

    // When
    await user.click(county);
    await user.type(screen.getByPlaceholderText(SEARCH), 'Al');

    // Then
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Alameda County',
      'Alpine County',
    ]);

    // When
    await user.click(screen.getByRole('option', { name: 'Alpine County' }));

    // Then
    expect(onValueChange).toHaveBeenCalledWith('06003');
    expect(screen.queryByPlaceholderText(SEARCH)).not.toBeInTheDocument();
    expect(county).toHaveTextContent('Alpine County');
    expect(county).not.toHaveAttribute('data-placeholder');
  });

  test.each([
    ['Los Angeles, California', 'Los Angeles County, California'],
    ['Cook, Illinois', 'Cook County, Illinois'],
    ['Harris County, TX', 'Harris County, Texas'],
    ['Kings NY', 'Kings County, New York'],
    ['miami dade', 'Miami-Dade County, Florida'],
  ])(
    'given the search %j then it finds %j, whatever its commas, hyphens or state code',
    async (search, county) => {
      // Given
      const user = userEvent.setup();
      render(<Chooser options={COUNTIES_WITH_STATES} />);

      // When
      const options = await optionsFor(user, search);

      // Then
      expect(options[0]).toBe(county);
    }
  );

  test.each([
    ['prince georges', "Prince George's County, Maryland"],
    ['obrien', "O'Brien County, Iowa"],
    ['o brien', "O'Brien County, Iowa"],
    ['dona ana', 'Doña Ana County, New Mexico'],
    ['dona', 'Doña Ana County, New Mexico'],
  ])(
    'given the search %j, typed without an apostrophe or accent or with a space for it, then it finds %j',
    async (search, county) => {
      // Given
      const user = userEvent.setup();
      render(<Chooser options={COUNTIES_WITH_STATES} />);

      // When
      const options = await optionsFor(user, search);

      // Then
      expect(options[0]).toBe(county);
    }
  );

  test("given one word that is a county's whole name then that county comes before longer names that start with it", async () => {
    // Given
    const user = userEvent.setup();
    render(<Chooser options={COUNTIES_WITH_STATES} />);

    // When
    const options = await optionsFor(user, 'king');

    // Then
    expect(options).toEqual([
      'King County, Washington',
      'King George County, Virginia',
      'Kings County, New York',
    ]);
  });

  test("given one word that names a county in a state with a two-word name then that county still comes first: the state's words don't count", async () => {
    // Given
    const user = userEvent.setup();
    render(<Chooser options={COUNTIES_WITH_STATES} />);

    // When
    const options = await optionsFor(user, 'jefferson');

    // Then
    expect(options).toEqual(['Jefferson County, New York', 'Jefferson Davis Parish, Louisiana']);
  });

  test("given a search changed after another then equal matches keep the list's order", async () => {
    // Given
    const user = userEvent.setup();
    render(<Chooser options={COUNTIES_WITH_STATES} />);
    await optionsFor(user, 'missouri');

    // When
    fireEvent.change(screen.getByPlaceholderText(SEARCH), { target: { value: 'st louis' } });

    // Then
    expect(
      screen
        .getAllByRole('option')
        .slice(0, 2)
        .map((option) => option.textContent)
    ).toEqual(['St. Louis County, Minnesota', 'St. Louis County, Missouri']);
  });

  test('given the list scrolled down then a new search shows its best match at the top', async () => {
    // Given
    const user = userEvent.setup();
    render(<Chooser options={COUNTIES_WITH_STATES} />);
    await user.click(screen.getByRole('combobox', { name: 'County' }));
    const list = screen.getByRole('listbox');
    list.scrollTop = 400;

    // When
    fireEvent.change(screen.getByPlaceholderText(SEARCH), { target: { value: 'jefferson' } });

    // Then
    expect(list.scrollTop).toBe(0);
  });

  test('given the list closed or an option chosen then it opens again with an empty search and every option', async () => {
    // Given
    const user = userEvent.setup();
    render(<Chooser />);
    const county = screen.getByRole('combobox', { name: 'County' });
    await optionsFor(user, 'alp');

    // When: closed with Escape, then opened again
    await user.keyboard('{Escape}');
    await user.click(county);

    // Then
    expect(screen.getByPlaceholderText(SEARCH)).toHaveValue('');
    expect(screen.getAllByRole('option')).toHaveLength(CALIFORNIA_COUNTY_OPTIONS.length);

    // When: an option chosen after a search, then opened again
    fireEvent.change(screen.getByPlaceholderText(SEARCH), { target: { value: 'alp' } });
    await user.click(screen.getByRole('option', { name: 'Alpine County' }));
    await user.click(county);

    // Then
    expect(screen.getByPlaceholderText(SEARCH)).toHaveValue('');
    expect(screen.getAllByRole('option')).toHaveLength(CALIFORNIA_COUNTY_OPTIONS.length);
  });

  test('given a search of whole words then counties named by them come before names that only start with them', async () => {
    // Given
    const user = userEvent.setup();
    render(<Chooser options={COUNTIES_WITH_STATES} />);

    // When
    const options = await optionsFor(user, 'st louis');

    // Then
    expect(options.slice(0, 2)).toEqual([
      'St. Louis County, Minnesota',
      'St. Louis County, Missouri',
    ]);
  });

  test('given a phone then the search box text is 16 px, so the browser does not zoom in to type', async () => {
    // Given
    const user = userEvent.setup();
    render(<Chooser />);

    // When
    await user.click(screen.getByRole('combobox', { name: 'County' }));

    // Then
    expect(screen.getByPlaceholderText(SEARCH)).toHaveClass('tw:max-sm:text-base');
  });

  test('given the keyboard then it opens, searches, chooses with Enter and gives focus back', async () => {
    // Given
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Chooser onValueChange={onValueChange} />);
    const county = screen.getByRole('combobox', { name: 'County' });
    county.focus();

    // When
    await user.keyboard('{Enter}');
    await user.keyboard('Alp');
    await user.keyboard('{Enter}');

    // Then
    expect(onValueChange).toHaveBeenCalledWith('06003');
    expect(screen.queryByPlaceholderText(SEARCH)).not.toBeInTheDocument();
    expect(county).toHaveFocus();
  });

  test('given disabled then it does not open', async () => {
    // Given
    const user = userEvent.setup();
    render(
      <SearchableSelect
        aria-label="County"
        value=""
        onValueChange={vi.fn()}
        options={CALIFORNIA_COUNTY_OPTIONS}
        searchPlaceholder={SEARCH}
        emptyMessage={NO_MATCHING_COUNTY}
        disabled
      />
    );

    // When
    await user.click(screen.getByRole('combobox', { name: 'County' }));

    // Then
    expect(screen.getByRole('combobox', { name: 'County' })).toBeDisabled();
    expect(screen.queryByPlaceholderText(SEARCH)).not.toBeInTheDocument();
  });

  test('given two matches then ArrowDown highlights the second and Enter chooses it', async () => {
    // Given
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Chooser onValueChange={onValueChange} />);
    expect(await optionsFor(user, 'al')).toEqual(['Alameda County', 'Alpine County']);

    // When
    await user.keyboard('{ArrowDown}');

    // Then
    const alpine = screen.getByRole('option', { name: 'Alpine County', selected: true });
    expect(screen.getByPlaceholderText(SEARCH)).toHaveAttribute('aria-activedescendant', alpine.id);
    await user.keyboard('{Enter}');
    expect(onValueChange).toHaveBeenCalledWith('06003');
  });
});
