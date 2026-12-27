import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import ReportCalculationError from '@/components/flagship/report/ReportCalculationError';

const SERVER_FAILURE =
  'Society-wide calculation failed (502): {"status": "error", "message": "Simulation failed (correlation_id=abc123)", "result": null}';

describe('ReportCalculationError', () => {
  test('given a server failure then it reads plainly, with the reference to hand on', () => {
    render(<ReportCalculationError message={SERVER_FAILURE} />);

    expect(
      screen.getByRole('heading', { name: 'The simulation did not finish' })
    ).toBeInTheDocument();
    expect(screen.getByText('abc123')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back to Build' })).toBeInTheDocument();
  });

  test("given a plain message about the report's inputs then it shows as it is, with no technical details", () => {
    // Given
    const reason = 'The model has no input named eitc_bonus.';

    // When
    render(<ReportCalculationError message={reason} messageIsPlain />);

    // Then
    expect(screen.getByText(reason)).toBeInTheDocument();
    expect(screen.queryByText('Technical details')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  test("given a plain message with a number that reads as a server's answer then trying again is still offered, and a long name in it breaks", () => {
    // Given
    const reason = `The household could not be calculated (422): no parameter ${'gov.irs.credits.'.repeat(6)}ctc.`;

    // When
    render(<ReportCalculationError message={reason} messageIsPlain onRetry={vi.fn()} />);

    // Then
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText('The reform could not be run')).not.toBeInTheDocument();
    expect(screen.getByText(reason)).toHaveStyle({ overflowWrap: 'anywhere' });
  });

  test('given a retry of its own then Try again runs it rather than reloading the page', async () => {
    // Given
    const user = userEvent.setup();
    const retry = vi.fn();
    render(<ReportCalculationError message={SERVER_FAILURE} onRetry={retry} />);

    // When
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    expect(retry).toHaveBeenCalledTimes(1);
  });

  test('given the reform can come back then editing restores it first', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(<ReportCalculationError message={SERVER_FAILURE} onEdit={onEdit} />);

    await user.click(screen.getByRole('button', { name: 'Edit the reform' }));

    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  test('given a reference then its copy button has its resting background as a class, so its hover background shows (found by E9 · 3)', () => {
    // When
    render(<ReportCalculationError message={SERVER_FAILURE} />);

    // Then
    const copy = screen.getByRole('button', { name: 'Copy reference' });
    // An inline background would override the hover class.
    expect(copy).toHaveClass('tw:bg-transparent', 'tw:hover:bg-gray-100');
    expect(copy.style.background).toBe('');
  });
});
