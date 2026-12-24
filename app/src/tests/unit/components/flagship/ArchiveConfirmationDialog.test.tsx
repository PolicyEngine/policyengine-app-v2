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

  test('given Archive on a report then it asks first, saying it leaves the library and its link still opens', async () => {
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

  test('given an archive already under way then Archive cannot be pressed', () => {
    renderDialog({ disabled: true });

    expect(screen.getByRole('button', { name: 'Archive' })).toBeDisabled();
  });
});
