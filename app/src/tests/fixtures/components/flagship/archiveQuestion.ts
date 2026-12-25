import { screen, within } from '@test-utils';
import type { UserEvent } from '@testing-library/user-event';

/** Answers the question "Archive" asks, once it shows. */
export async function answerArchiveQuestion(user: UserEvent, answer: 'Archive' | 'Cancel') {
  const question = await screen.findByRole('alertdialog');
  await user.click(within(question).getByRole('button', { name: answer }));
}
