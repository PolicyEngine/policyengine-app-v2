import { act, renderWithCountry, screen } from '@test-utils';
import { afterEach, describe, expect, test } from 'vitest';
import ReportCopySavedNotice from '@/components/flagship/report/ReportCopySavedNotice';
import { announceReportCopy, dismissReportCopyNotice } from '@/libs/flagship/reportCopyNotice';

const COPY_ID = 'reader-copy-of-shared-report';

afterEach(() => {
  act(() => dismissReportCopyNotice());
});

describe('ReportCopySavedNotice', () => {
  test('given the notice then its Dismiss button leaves its colour to a class, so its hover colour shows', () => {
    // Given
    announceReportCopy({ copyId: COPY_ID, reformLabel: null });

    // When
    renderWithCountry(<ReportCopySavedNotice link={COPY_ID} />, 'us');

    // Then: an inline colour would override the ghost button's hover colour
    const dismiss = screen.getByRole('button', { name: 'Dismiss' });
    expect(dismiss).toHaveClass('tw:text-gray-400', 'tw:hover:text-accent-foreground');
    expect(dismiss.style.color).toBe('');
  });
});
