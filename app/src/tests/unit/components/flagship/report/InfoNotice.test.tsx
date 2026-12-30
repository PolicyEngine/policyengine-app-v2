import { render, screen, userEvent, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import InfoNotice from '@/components/flagship/report/InfoNotice';

const NOTICE_TITLE = 'A new model version is available';
const ACTION_LABEL = 'Refresh results';

describe('InfoNotice', () => {
  test('given a title and an action then the region named by its title holds the information icon and the button, which calls the action', async () => {
    // Given
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<InfoNotice title={NOTICE_TITLE} action={{ label: ACTION_LABEL, onClick: onAction }} />);
    const notice = screen.getByRole('region', { name: NOTICE_TITLE });

    // When
    await user.click(within(notice).getByRole('button', { name: ACTION_LABEL }));

    // Then
    expect(notice.querySelector('.tabler-icon-info-circle')).toBeInTheDocument();
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  test('given a label then the region is named by the label', () => {
    // When
    render(
      <InfoNotice title="This reform changes nothing in 2026" label="No change in this year">
        Every result matches current law.
      </InfoNotice>
    );

    // Then
    const notice = screen.getByRole('region', { name: 'No change in this year' });
    expect(notice).toHaveTextContent('This reform changes nothing in 2026');
    expect(notice).toHaveTextContent('Every result matches current law.');
  });

  test('given no action then it holds no button', () => {
    // When
    render(<InfoNotice title={NOTICE_TITLE} />);

    // Then
    const notice = screen.getByRole('region', { name: NOTICE_TITLE });
    expect(within(notice).queryByRole('button')).not.toBeInTheDocument();
  });
});
