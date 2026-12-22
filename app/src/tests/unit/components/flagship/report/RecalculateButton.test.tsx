import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import RecalculateButton from '@/components/flagship/report/RecalculateButton';
import type { ReportRerunState } from '@/hooks/useV2PageRerun';
import type { RerunOffer } from '@/libs/flagship/reportRunVersions';
import { currentVersions } from '@/tests/fixtures/api/publicApi/v2ReportRunMocks';

const RECALCULATE = 'Recalculate on the same version';
const IDLE: ReportRerunState = { status: 'idle' };

describe('RecalculateButton', () => {
  test('given an admin who may run the report again on the current versions then it recalculates, forced', async () => {
    // Given
    const user = userEvent.setup();
    const onRerun = vi.fn();
    render(
      <RecalculateButton
        canRerun
        offer={{ kind: 'recalculate' }}
        rerun={IDLE}
        onRerun={onRerun}
      />
    );

    // When
    await user.click(screen.getByRole('button', { name: RECALCULATE }));

    // Then
    expect(onRerun).toHaveBeenCalledWith({ force: true });
  });

  test.each<[string, boolean, RerunOffer, ReportRerunState]>([
    ['a reader who may not run it again', false, { kind: 'recalculate' }, IDLE],
    ['an out-of-date run', true, { kind: 'out_of_date', currentVersions: currentVersions() }, IDLE],
    ['nothing to offer', true, { kind: 'none' }, IDLE],
    [
      'a re-run that is calculating',
      true,
      { kind: 'recalculate' },
      { status: 'running', force: true },
    ],
    [
      'a re-run that failed',
      true,
      { kind: 'recalculate' },
      { status: 'failed', force: true, message: 'The simulation service is unavailable.' },
    ],
  ])('given %s then nothing shows', (_case, canRerun, offer, rerun) => {
    // When
    const { container } = render(
      <RecalculateButton canRerun={canRerun} offer={offer} rerun={rerun} onRerun={vi.fn()} />
    );

    // Then
    expect(container).toBeEmptyDOMElement();
  });
});
