import { useState } from 'react';
import { render, screen, userEvent } from '@test-utils';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import {
  SearchableSelect,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { allowSharedSelectPointerEvents } from '@/tests/fixtures/spm/spmChoiceActions';

const COUNTIES = [
  { value: '06001', label: 'Alameda County' },
  { value: '06003', label: 'Alpine County' },
  { value: '06037', label: 'Los Angeles County' },
];
const SEARCH = 'Search counties';

function Chooser({ onValueChange = vi.fn() }: { onValueChange?: (value: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <SearchableSelect
      aria-label="County"
      value={value}
      onValueChange={(chosen) => {
        setValue(chosen);
        onValueChange(chosen);
      }}
      options={COUNTIES}
      searchPlaceholder={SEARCH}
      emptyMessage="No matching county"
    />
  );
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

  test('given disabled then it does not open', async () => {
    // Given
    const user = userEvent.setup();
    render(
      <SearchableSelect
        aria-label="County"
        value=""
        onValueChange={vi.fn()}
        options={COUNTIES}
        searchPlaceholder={SEARCH}
        emptyMessage="No matching county"
        disabled
      />
    );

    // When
    await user.click(screen.getByRole('combobox', { name: 'County' }));

    // Then
    expect(screen.getByRole('combobox', { name: 'County' })).toBeDisabled();
    expect(screen.queryByPlaceholderText(SEARCH)).not.toBeInTheDocument();
  });
});
