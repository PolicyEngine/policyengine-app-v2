import { render, screen, userEvent, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import InfoNotice from '@/components/flagship/report/InfoNotice';

const NOTICE_TITLE = 'A newer model version, policyengine.py v. 4.20.0, is available';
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

  test('given a title then it is written in the regular weight, not bold', () => {
    // When
    render(<InfoNotice title={NOTICE_TITLE} />);

    // Then
    expect(screen.getByText(NOTICE_TITLE)).toHaveStyle({ fontWeight: '400' });
  });

  test('given an action then its button follows the text in one row that wraps, so it sits to the right of the text', () => {
    // When
    render(<InfoNotice title={NOTICE_TITLE} action={{ label: ACTION_LABEL, onClick: vi.fn() }} />);

    // Then
    const notice = screen.getByRole('region', { name: NOTICE_TITLE });
    const button = within(notice).getByRole('button', { name: ACTION_LABEL });
    expect(notice).toHaveStyle({ display: 'flex', flexWrap: 'wrap', alignItems: 'center' });
    expect(notice.firstElementChild).toHaveTextContent(NOTICE_TITLE);
    expect(notice.lastElementChild).toBe(button);
  });

  test('given no action then it holds no button', () => {
    // When
    render(<InfoNotice title={NOTICE_TITLE} />);

    // Then
    const notice = screen.getByRole('region', { name: NOTICE_TITLE });
    expect(within(notice).queryByRole('button')).not.toBeInTheDocument();
  });
});
