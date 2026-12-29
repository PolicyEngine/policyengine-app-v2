import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import PopulationPicker, {
  nationalPopulationLabel,
  populationLabel,
} from '@/components/flagship/reform/PopulationPicker';
import { UK_REGIONS } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  CURRENT_UK_METADATA_REGIONS,
  NORTHERN_IRELAND_LABEL,
  NORTHERN_IRELAND_REGION_CODE,
} from '@/tests/fixtures/models/regionMocks';

const REGIONS = [
  { name: 'state/ar', label: 'Arkansas' },
  { name: 'congressional_district/AR-01', label: "Arkansas's 1st congressional district" },
];

describe('populationLabel', () => {
  test('given the whole country then it reads Nationwide', () => {
    expect(populationLabel('', REGIONS)).toBe('Nationwide');
  });

  test('given regions from metadata then a state and a district read by name', () => {
    expect(populationLabel('state/ar', REGIONS)).toBe('Arkansas');
    expect(populationLabel('congressional_district/AR-01', REGIONS)).toBe("Arkansas's 1st");
  });

  test('given metadata still loading then a state reads by name, a district by its code', () => {
    expect(populationLabel('state/ar', [])).toBe('Arkansas');
    expect(populationLabel('state/dc', [])).toBe('District of Columbia');
    expect(populationLabel('congressional_district/AR-01', [])).toBe('AR-01');
  });
});

describe('populationLabel for the UK', () => {
  test('given the whole UK then it reads UK-wide, and the US still reads Nationwide', () => {
    expect(populationLabel('', UK_REGIONS, 'uk')).toBe('UK-wide');
    expect(populationLabel('', REGIONS, 'us')).toBe('Nationwide');
    expect(nationalPopulationLabel('uk')).toBe('UK-wide');
    expect(nationalPopulationLabel()).toBe('Nationwide');
  });

  test('given a UK country then it reads by name', () => {
    expect(populationLabel('country/england', UK_REGIONS)).toBe('England');
  });

  test('given a constituency and a local authority with one name then each says which it is', () => {
    expect(populationLabel('constituency/Bedford', UK_REGIONS)).toBe('Bedford (constituency)');
    expect(populationLabel('local_authority/Bedford', UK_REGIONS)).toBe(
      'Bedford (local authority)'
    );
  });

  test('given metadata still loading then UK regions read by name, never by their prefix', () => {
    expect(populationLabel(NORTHERN_IRELAND_REGION_CODE, [])).toBe(NORTHERN_IRELAND_LABEL);
    expect(populationLabel('constituency/Aberdeen North', [])).toBe(
      'Aberdeen North (constituency)'
    );
  });
});

describe('PopulationPicker', () => {
  test('given the picker opened then its list is no higher than the room beside its button, less the search field (review round 7)', async () => {
    // Given
    const user = userEvent.setup();
    render(<PopulationPicker value="" onChange={vi.fn()} regions={REGIONS} />);

    // When
    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));

    // Then
    expect(await screen.findByRole('listbox')).toHaveClass(
      'tw:max-h-[min(300px,calc(var(--radix-popover-content-available-height)-44px))]'
    );
  });

  test('given states in the order of their codes, as the model catalog sends them, then the picker lists them by name, after the whole country and the two household choices', async () => {
    // Given
    const user = userEvent.setup();
    const statesByCode = [
      { name: 'state/ak', label: 'Alaska' },
      { name: 'state/al', label: 'Alabama' },
      { name: 'state/ar', label: 'Arkansas' },
      { name: 'state/az', label: 'Arizona' },
    ];
    render(
      <PopulationPicker
        value=""
        onChange={vi.fn()}
        regions={statesByCode}
        household={{ chosen: null, onChooseNew: vi.fn(), savedHouseholds: () => null }}
      />
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));

    // Then
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Nationwide',
      'My saved households',
      'A new household',
      'Alabama',
      'Alaska',
      'Arizona',
      'Arkansas',
    ]);
  });

  test('given a household can be chosen then "A new household" calls onChooseNew, not onChange', async () => {
    // Given
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onChooseNew = vi.fn();
    render(
      <PopulationPicker
        value=""
        onChange={onChange}
        regions={REGIONS}
        household={{ chosen: null, onChooseNew, savedHouseholds: () => null }}
      />
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));
    await user.click(screen.getByRole('option', { name: 'A new household' }));

    // Then
    expect(onChooseNew).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('option', { name: 'A new household' })).not.toBeInTheDocument();
  });

  test('given "My saved households" is clicked then a submenu opens beside the list, and a choice in it closes both', async () => {
    // Given
    const user = userEvent.setup();
    const onChooseNew = vi.fn();
    render(
      <PopulationPicker
        value=""
        onChange={vi.fn()}
        regions={REGIONS}
        household={{
          chosen: null,
          onChooseNew,
          savedHouseholds: (close) => (
            <button type="button" onClick={close}>
              Our family
            </button>
          ),
        }}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));
    expect(screen.queryByRole('dialog', { name: 'My saved households' })).not.toBeInTheDocument();

    // When
    await user.click(screen.getByRole('option', { name: 'My saved households' }));

    // Then
    const submenu = await screen.findByRole('dialog', { name: 'My saved households' });
    expect(screen.getByRole('option', { name: 'A new household' })).toBeInTheDocument();

    // When
    await user.click(within(submenu).getByRole('button', { name: 'Our family' }));

    // Then
    expect(screen.queryByRole('dialog', { name: 'My saved households' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Nationwide' })).not.toBeInTheDocument();
    expect(onChooseNew).not.toHaveBeenCalled();
  });

  test('given the keyboard then the right arrow opens the submenu, and Enter in it does not choose from the list behind it', async () => {
    // Given
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onChooseNew = vi.fn();
    render(
      <PopulationPicker
        value=""
        onChange={onChange}
        regions={REGIONS}
        household={{
          chosen: null,
          onChooseNew,
          savedHouseholds: () => <input aria-label="Find a household" />,
        }}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));

    // When
    await user.keyboard('{ArrowDown}{ArrowRight}');
    await user.click(await screen.findByRole('textbox', { name: 'Find a household' }));
    await user.keyboard('{ArrowDown}{Enter}');

    // Then
    expect(screen.getByRole('textbox', { name: 'Find a household' })).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    expect(onChooseNew).not.toHaveBeenCalled();
  });

  test.each([
    { keyName: 'Escape', key: '{Escape}' },
    { keyName: 'the left arrow', key: '{ArrowLeft}' },
  ])(
    'given the submenu is open then $keyName closes only it, and the search has the focus again',
    async ({ key }) => {
      // Given
      const user = userEvent.setup();
      render(
        <PopulationPicker
          value=""
          onChange={vi.fn()}
          regions={REGIONS}
          household={{
            chosen: null,
            onChooseNew: vi.fn(),
            savedHouseholds: () => <button type="button">Our family</button>,
          }}
        />
      );
      await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));
      await user.keyboard('{ArrowDown}{ArrowRight}');
      await screen.findByRole('dialog', { name: 'My saved households' });

      // When
      await user.keyboard(key);

      // Then
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: 'My saved households' })
        ).not.toBeInTheDocument()
      );
      expect(screen.getByRole('option', { name: 'My saved households' })).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Find a state or district…')).toHaveFocus();
    }
  );

  test('given a household is chosen then the trigger names it, and only its choice is marked', async () => {
    // Given
    const user = userEvent.setup();
    render(
      <PopulationPicker
        value=""
        onChange={vi.fn()}
        regions={REGIONS}
        household={{
          chosen: { kind: 'saved', label: 'Our family' },
          onChooseNew: vi.fn(),
          savedHouseholds: () => null,
        }}
      />
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Population: Our family' }));

    // Then
    const checkShown = (name: string) =>
      screen.getByRole('option', { name }).querySelector('svg')?.style.visibility;
    expect(checkShown('My saved households')).toBe('visible');
    expect(checkShown('A new household')).toBe('hidden');
    expect(checkShown('Nationwide')).toBe('hidden');
  });

  test("given a household's long name then the trigger keeps it on one line and says it in full on hover, once to a screen reader, and a place's name is not shortened", () => {
    // Given
    const longName = 'Our family of five with two earners and a grandparent';
    const household = { onChooseNew: vi.fn(), savedHouseholds: () => null };
    const { rerender } = render(
      <PopulationPicker
        value="state/ca"
        onChange={vi.fn()}
        regions={REGIONS}
        household={{ ...household, chosen: { kind: 'saved', label: longName } }}
      />
    );

    // Then
    expect(
      screen.getByRole('button', { name: `Population: ${longName}` })
    ).not.toHaveAccessibleDescription();
    expect(screen.getByText(longName)).toHaveAttribute('title', longName);
    expect(screen.getByText(longName)).toHaveClass('tw:truncate');
    expect(screen.getByText(longName)).toHaveStyle({ maxWidth: '192px' });

    // When
    rerender(
      <PopulationPicker
        value="state/ca"
        onChange={vi.fn()}
        regions={REGIONS}
        household={{ ...household, chosen: null }}
      />
    );

    // Then
    expect(screen.getByRole('button', { name: 'Population: California' })).toBeInTheDocument();
    expect(screen.getByText('California')).not.toHaveAttribute('title');
    expect(screen.getByText('California')).not.toHaveClass('tw:truncate');
  });

  test('given no household property, as in the Adjust panel, then no household is listed', async () => {
    // Given
    const user = userEvent.setup();
    render(<PopulationPicker value="" onChange={vi.fn()} regions={REGIONS} />);

    // When
    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));

    // Then
    expect(screen.getByRole('option', { name: 'Nationwide' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /household/i })).not.toBeInTheDocument();
  });

  test('given UK regions then the four nations list, and the picker asks for UK places', async () => {
    const user = userEvent.setup();
    render(<PopulationPicker value="" onChange={vi.fn()} regions={UK_REGIONS} />, 'uk');

    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));

    expect(screen.getByRole('option', { name: 'England' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Scotland' })).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText('Find a country, constituency or local authority…')
    ).toBeInTheDocument();
    // 650 constituencies and 360 local authorities would swamp the list.
    expect(screen.queryByRole('option', { name: 'Aberdeen North' })).not.toBeInTheDocument();
  });

  test('given a search then constituencies and local authorities join the list, each in its group', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<PopulationPicker value="" onChange={onChange} regions={UK_REGIONS} />, 'uk');
    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));

    await user.type(
      screen.getByPlaceholderText('Find a country, constituency or local authority…'),
      'Bedford'
    );
    const constituencies = screen.getByRole('group', { name: 'Constituencies' });
    expect(screen.getByRole('group', { name: 'Local authorities' })).toHaveTextContent('Bedford');
    await user.click(within(constituencies).getByRole('option', { name: 'Bedford' }));

    expect(onChange).toHaveBeenCalledWith('constituency/Bedford');
  });

  test('given a phone then its caption stands over the choice, as on a computer', () => {
    // When
    render(<PopulationPicker value="" onChange={vi.fn()} regions={REGIONS} countryId="us" />);

    // Then
    expect(screen.getByText('Population').className).not.toMatch(/hidden|sm:/);
  });

  test('given the UK then the trigger and the whole-country choice read UK-wide', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <PopulationPicker value="" onChange={onChange} regions={UK_REGIONS} countryId="uk" />,
      'uk'
    );

    await user.click(screen.getByRole('button', { name: 'Population: UK-wide' }));
    await user.click(screen.getByRole('option', { name: 'UK-wide' }));

    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  test('given metadata listing country/northern_ireland then choosing Northern Ireland picks country/northern_ireland', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <PopulationPicker value="" onChange={onChange} regions={CURRENT_UK_METADATA_REGIONS} />,
      'uk'
    );
    await user.click(screen.getByRole('button', { name: 'Population: Nationwide' }));

    await user.click(screen.getByRole('option', { name: NORTHERN_IRELAND_LABEL }));

    expect(onChange).toHaveBeenCalledWith(NORTHERN_IRELAND_REGION_CODE);
  });

  test('given Northern Ireland chosen then the trigger names it', () => {
    render(
      <PopulationPicker
        value={NORTHERN_IRELAND_REGION_CODE}
        onChange={vi.fn()}
        regions={CURRENT_UK_METADATA_REGIONS}
      />,
      'uk'
    );

    expect(
      screen.getByRole('button', { name: `Population: ${NORTHERN_IRELAND_LABEL}` })
    ).toBeInTheDocument();
  });
});
