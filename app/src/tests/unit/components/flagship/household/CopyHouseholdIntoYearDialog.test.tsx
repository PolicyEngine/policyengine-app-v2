import { render, screen, userEvent, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import CopyHouseholdIntoYearDialog from '@/components/flagship/household/CopyHouseholdIntoYearDialog';
import {
  FAMILY_LABEL,
  LATER_REPORT_YEAR,
  SAVED_HOUSEHOLD_YEAR,
} from '@/tests/fixtures/api/savedHouseholdMocks';

/** The dialog's text, word for word, for the family saved in one year and a report in the next. */
const TITLE = `Use this household in ${LATER_REPORT_YEAR}?`;
const BODY = `"${FAMILY_LABEL}" is set up for ${SAVED_HOUSEHOLD_YEAR}. This report calculates ${LATER_REPORT_YEAR}, so PolicyEngine will create a duplicate household, copying the household's values from ${SAVED_HOUSEHOLD_YEAR} to ${LATER_REPORT_YEAR}.`;
const CONFIRM_LABEL = `Add a copy for ${LATER_REPORT_YEAR}`;

function renderDialog(overrides: Partial<Parameters<typeof CopyHouseholdIntoYearDialog>[0]> = {}) {
  const props = {
    open: true,
    householdName: FAMILY_LABEL,
    householdYear: SAVED_HOUSEHOLD_YEAR,
    reportYear: LATER_REPORT_YEAR,
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };
  render(<CopyHouseholdIntoYearDialog {...props} />);
  return props;
}

describe('CopyHouseholdIntoYearDialog', () => {
  test('given a household of another year then it asks to use the household in the report year', () => {
    // When
    renderDialog();

    // Then
    expect(screen.getByRole('dialog', { name: TITLE })).toHaveAccessibleDescription(BODY);
  });

  test('given the dialog then it offers Cancel and a copy for the report year', () => {
    // When
    renderDialog();

    // Then
    expect(
      within(screen.getByRole('dialog'))
        .getAllByRole('button')
        .map((button) => button.textContent)
    ).toEqual(['Cancel', CONFIRM_LABEL]);
  });

  test('given the copy confirmed then it asks for the copy', async () => {
    // Given
    const user = userEvent.setup();
    const props = renderDialog();

    // When
    await user.click(screen.getByRole('button', { name: CONFIRM_LABEL }));

    // Then
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
    expect(props.onCancel).not.toHaveBeenCalled();
  });

  test('given Cancel clicked then it cancels without a copy', async () => {
    // Given
    const user = userEvent.setup();
    const props = renderDialog();

    // When
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    // Then
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onConfirm).not.toHaveBeenCalled();
  });

  test('given the copy being added then neither button can be clicked', () => {
    // When
    renderDialog({ isAdding: true });

    // Then
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: CONFIRM_LABEL })).toBeDisabled();
  });

  test('given Escape pressed then it cancels without a copy', async () => {
    // Given
    const user = userEvent.setup();
    const props = renderDialog();

    // When
    await user.keyboard('{Escape}');

    // Then
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onConfirm).not.toHaveBeenCalled();
  });

  test('given Escape pressed while the copy is being added then it does not cancel', async () => {
    // Given
    const user = userEvent.setup();
    const props = renderDialog({ isAdding: true });

    // When
    await user.keyboard('{Escape}');

    // Then
    expect(props.onCancel).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: TITLE })).toBeInTheDocument();
  });
});
