import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import DeleteConfirmationDialog from '@/components/flagship/DeleteConfirmationDialog';

const ITEM_NAME = 'Our family';
const CONFIRM_LABEL = 'Delete household';

function renderDialog(props: Partial<React.ComponentProps<typeof DeleteConfirmationDialog>> = {}) {
  const onConfirm = vi.fn();
  render(
    <DeleteConfirmationDialog
      name={ITEM_NAME}
      confirmLabel={CONFIRM_LABEL}
      onConfirm={onConfirm}
      {...props}
    />
  );
  return { onConfirm };
}

describe('DeleteConfirmationDialog', () => {
  test('given Delete then it asks first, naming what is deleted and saying nothing more', async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog();

    await user.click(screen.getByRole('button', { name: 'Delete' }));

    // Its description is the question itself, for the dialog's screen-reader checks.
    expect(
      screen.getByRole('alertdialog', { name: `Delete “${ITEM_NAME}”?` })
    ).toHaveAccessibleDescription(`Delete “${ITEM_NAME}”?`);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test('given the question opens then the dialog library logs no warning that it lacks a description or title', async () => {
    const user = userEvent.setup();
    const warnings = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderDialog();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await screen.findByRole('alertdialog');

    const logged = [...warnings.mock.calls, ...errors.mock.calls].map((call) => String(call[0]));
    warnings.mockRestore();
    errors.mockRestore();
    expect(
      logged.filter((message) => /Description|DialogTitle|AlertDialogTitle/.test(message))
    ).toEqual([]);
  });

  test('given the delete confirmed then it is done', async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: CONFIRM_LABEL }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test('given Cancel then nothing is deleted', async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  test('given a delete already under way then Delete cannot be pressed', () => {
    renderDialog({ disabled: true });

    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
  });
});
