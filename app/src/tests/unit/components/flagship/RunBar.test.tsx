import { render, screen, within } from '@test-utils';
import { describe, expect, test } from 'vitest';
import RunBar from '@/components/flagship/RunBar';

const BAR_LABEL = 'Household actions';

/** A bar with one choice, one action and one note, locked or not. */
function renderBar({ locked = false }: { locked?: boolean } = {}) {
  render(
    <RunBar
      label={BAR_LABEL}
      locked={locked}
      choices={<button type="button">Year: 2026</button>}
      actions={<button type="button">Save household</button>}
    >
      <p>Could not save the household. Try again.</p>
    </RunBar>
  );
  return screen.getByRole('region', { name: BAR_LABEL });
}

describe('RunBar', () => {
  test('given choices, actions and a note then the bar shows each under its name, the note under its row', () => {
    // When
    const bar = renderBar();

    // Then
    const choice = within(bar).getByRole('button', { name: 'Year: 2026' });
    const action = within(bar).getByRole('button', { name: 'Save household' });
    const note = within(bar).getByText('Could not save the household. Try again.');
    expect(choice.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(action.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(choice.parentElement).not.toHaveAttribute('inert');
  });

  test('given a save under way then its choices take no input, and its actions stay', () => {
    // When
    const bar = renderBar({ locked: true });

    // Then
    expect(within(bar).getByRole('button', { name: 'Year: 2026' }).parentElement).toHaveAttribute(
      'inert'
    );
    expect(
      within(bar).getByRole('button', { name: 'Save household' }).parentElement
    ).not.toHaveAttribute('inert');
  });
});
