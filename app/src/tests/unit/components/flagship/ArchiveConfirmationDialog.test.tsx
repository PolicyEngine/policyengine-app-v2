import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import ArchiveConfirmationDialog from '@/components/flagship/ArchiveConfirmationDialog';
import { answerArchiveQuestion } from '@/tests/fixtures/components/flagship/archiveQuestion';
import { ARCHIVE_TEXT } from '@/tests/fixtures/hooks/useArchiveReportMocks';

function renderDialog(props: Partial<React.ComponentProps<typeof ArchiveConfirmationDialog>> = {}) {
  const onConfirm = vi.fn();
  render(<ArchiveConfirmationDialog ingredient="reform" onConfirm={onConfirm} {...props} />);
  return { onConfirm };
}

describe('ArchiveConfirmationDialog', () => {
  test.each(['reform', 'dynamic'] as const)(
    'given Archive on a %s then it asks first, saying it cannot be accessed again',
    async (ingredient) => {
      const user = userEvent.setup();
      const { onConfirm } = renderDialog({ ingredient });

      await user.click(screen.getByRole('button', { name: 'Archive' }));

      const question = screen.getByRole('alertdialog', { name: `Archive this ${ingredient}?` });
      expect(question).toHaveAccessibleDescription(
        `You will not be able to access this ${ingredient} again.`
      );
      expect(onConfirm).not.toHaveBeenCalled();
    }
  );

  test('given Archive on a report then it asks first, saying it is removed from the library and its link stays shareable', async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog({ ingredient: 'report' });

    await user.click(screen.getByRole('button', { name: 'Archive' }));

    const question = screen.getByRole('alertdialog', { name: ARCHIVE_TEXT.QUESTION });
    expect(question).toHaveAccessibleDescription(ARCHIVE_TEXT.QUESTION_DETAIL);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test('given the archive confirmed then it is done once', async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog();

    await user.click(screen.getByRole('button', { name: 'Archive' }));
    await answerArchiveQuestion(user, 'Archive');

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  test('given Cancel then nothing is archived', async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog();

    await user.click(screen.getByRole('button', { name: 'Archive' }));
    await answerArchiveQuestion(user, 'Cancel');

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  test('given Escape then nothing is archived', async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog();

    await user.click(screen.getByRole('button', { name: 'Archive' }));
    await user.keyboard('{Escape}');

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  test.each([
    ['a page of its own', {}, 'outline', 'default'],
    ["a list's row", { compact: true }, 'ghost', 'sm'],
    ["a report's row of actions", { actionRow: true }, 'secondary', 'sm'],
  ] as const)('given %s then Archive has that look', (_place, props, variant, size) => {
    // When
    renderDialog(props);

    // Then
    const trigger = screen.getByRole('button', { name: 'Archive' });
    expect(trigger).toHaveAttribute('data-variant', variant);
    expect(trigger).toHaveAttribute('data-size', size);
  });

  test('given an archive already under way then Archive cannot be pressed', () => {
    renderDialog({ disabled: true });

    expect(screen.getByRole('button', { name: 'Archive' })).toBeDisabled();
  });
});
