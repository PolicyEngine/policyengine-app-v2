import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import { DownloadMenu } from '@/components/DownloadMenu';

describe('DownloadMenu', () => {
  test('given two downloads then one button opens a menu of both, and each starts its own', async () => {
    // Given
    const user = userEvent.setup();
    const downloadCsv = vi.fn();
    const downloadSvg = vi.fn();
    render(
      <DownloadMenu
        label="Download"
        downloads={[
          { label: 'Download CSV', onDownload: downloadCsv },
          { label: 'Download SVG', onDownload: downloadSvg },
        ]}
      />
    );
    expect(screen.getAllByRole('button')).toHaveLength(1);

    // When
    await user.click(screen.getByRole('button', { name: 'Download' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Download CSV',
      'Download SVG',
    ]);
    await user.click(screen.getByRole('menuitem', { name: 'Download SVG' }));

    // Then
    expect(downloadSvg).toHaveBeenCalledTimes(1);
    expect(downloadCsv).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  test("given the button's tooltip then it is above it, not over the buttons to its left", async () => {
    // Given
    const user = userEvent.setup();
    render(<DownloadMenu label="Download" downloads={[]} />);

    // When
    await user.hover(screen.getByRole('button', { name: 'Download' }));

    // Then
    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip.closest('[data-slot="tooltip-content"]')).toHaveAttribute('data-side', 'top');
  });

  test('given a download that is not ready then its item says why, and starts nothing', async () => {
    // Given
    const user = userEvent.setup();
    const downloadCsv = vi.fn();
    render(
      <DownloadMenu
        label="Download"
        downloads={[
          {
            label: 'Download CSV',
            onDownload: downloadCsv,
            unavailableReason: 'Loading programme names',
          },
        ]}
      />
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Download' }));
    const item = screen.getByRole('menuitem', { name: 'Download CSV' });
    await user.hover(item);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Loading programme names');
    await user.click(item);

    // Then
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(item).toHaveAccessibleDescription('Loading programme names');
    expect(downloadCsv).not.toHaveBeenCalled();
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  test('given a download becomes ready while the menu is open then its item keeps the focus and starts it', async () => {
    // Given
    const user = userEvent.setup();
    const downloadCsv = vi.fn();
    const menu = (unavailableReason?: string) => (
      <DownloadMenu
        label="Download"
        downloads={[{ label: 'Download CSV', onDownload: downloadCsv, unavailableReason }]}
      />
    );
    const { rerender } = render(menu('Loading programme names'));
    await user.click(screen.getByRole('button', { name: 'Download' }));
    await user.keyboard('{ArrowDown}');
    const item = screen.getByRole('menuitem', { name: 'Download CSV' });
    expect(item).toHaveFocus();

    // When
    rerender(menu());

    // Then
    expect(item).toHaveFocus();
    expect(item).not.toHaveAttribute('aria-disabled');
    await user.keyboard('{Enter}');
    expect(downloadCsv).toHaveBeenCalledTimes(1);
  });
});
