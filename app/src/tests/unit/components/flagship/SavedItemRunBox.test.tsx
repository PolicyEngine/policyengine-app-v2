import { render, screen, userEvent, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import SavedItemRunBox from '@/components/flagship/SavedItemRunBox';

const TITLE = 'Create a report for this household';
const CHOICE = 'Year: 2026';
const RUN_LABEL = 'Create new report';
const CURRENT_LAW_RUN_LABEL = 'Create current-law report';
const CURRENT_LAW_RUNNING_LABEL = 'Creating current-law report…';
const DISABLED_REASON = 'Adjust at least one value from current law to create a report';

describe('SavedItemRunBox', () => {
  test('given a title and its choices then the box shows them, the run button and no sentence', async () => {
    // Given
    const user = userEvent.setup();
    const onRun = vi.fn();
    render(
      <SavedItemRunBox title={TITLE} running={false} onRun={onRun}>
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

  test("given a run that can't start then the button is off, and what holds it says why", async () => {
    // Given
    const user = userEvent.setup();
    const onRun = vi.fn();

    // When
    render(
      <SavedItemRunBox
        title={TITLE}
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

    // Then: a disabled button takes no pointer, so the reason is on what holds it
    expect(run).toBeDisabled();
    expect(run).not.toHaveAttribute('title');
    expect(screen.getByTitle(DISABLED_REASON)).toContainElement(run);
    expect(onRun).not.toHaveBeenCalled();
  });

  test('given a run of current law alone then the button says so, also while it starts', () => {
    // Given
    const box = (running: boolean) => (
      <SavedItemRunBox title={TITLE} currentLawAlone running={running} onRun={vi.fn()}>
        <button type="button">{CHOICE}</button>
      </SavedItemRunBox>
    );
    const { rerender } = render(box(false));
    expect(screen.getByRole('button', { name: CURRENT_LAW_RUN_LABEL })).toBeInTheDocument();

    // When
    rerender(box(true));

    // Then
    expect(screen.getByRole('button', { name: CURRENT_LAW_RUNNING_LABEL })).toBeInTheDocument();
  });
});
