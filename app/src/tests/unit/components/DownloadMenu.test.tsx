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
    await user.click(item);

    // Then
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(item).toHaveAccessibleDescription('Loading programme names');
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Loading programme names');
    expect(downloadCsv).not.toHaveBeenCalled();
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });
});
