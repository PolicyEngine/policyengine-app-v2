import { render, screen, userEvent, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import SavedItemRunBox from '@/components/flagship/SavedItemRunBox';

const TITLE = 'Create a report for this household';
const CHOICE = 'Year: 2026';
const RUN_LABEL = 'Create new report';
const DISABLED_REASON = 'Adjust at least one value from current law to create a report';

describe('SavedItemRunBox', () => {
  test('given a title and its choices then the box shows them, the run button and no sentence', async () => {
    // Given
    const user = userEvent.setup();
    const onRun = vi.fn();
    render(
      <SavedItemRunBox title={TITLE} runLabel={RUN_LABEL} running={false} onRun={onRun}>
        <button type="button">{CHOICE}</button>
      </SavedItemRunBox>
    );
    const box = screen.getByRole('region', { name: TITLE });

    // When
    await user.click(within(box).getByRole('button', { name: RUN_LABEL }));

    // Then: the title, the choice and the button, and no other words
    expect(within(box).getByRole('button', { name: CHOICE })).toBeInTheDocument();
    expect(box).toHaveTextContent(new RegExp(`^${TITLE}${CHOICE}${RUN_LABEL}$`));
    expect(onRun).toHaveBeenCalledTimes(1);
  });

  test("given a run that can't start then the button is off and says why", async () => {
    // Given
    const user = userEvent.setup();
    const onRun = vi.fn();

    // When
    render(
      <SavedItemRunBox
        title={TITLE}
        runLabel={RUN_LABEL}
        running={false}
        disabled
        disabledReason={DISABLED_REASON}
        onRun={onRun}
      >
        <button type="button">{CHOICE}</button>
      </SavedItemRunBox>
    );
    const run = screen.getByRole('button', { name: RUN_LABEL });
    await user.click(run);

    // Then
    expect(run).toBeDisabled();
    expect(run).toHaveAttribute('title', DISABLED_REASON);
    expect(onRun).not.toHaveBeenCalled();
  });
});
