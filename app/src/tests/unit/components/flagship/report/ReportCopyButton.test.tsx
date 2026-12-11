import { render, screen } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import ReportCopyButton from '@/components/flagship/report/ReportCopyButton';
import type { ReportCopyState } from '@/hooks/useReportCopy';
import { currentRecord } from '@/tests/fixtures/libs/flagship/reportSchemaMocks';

/** A shown button offering "Save to my reports", with any state overridden. */
function reportCopyState(overrides: Partial<ReportCopyState> = {}): ReportCopyState {
  return {
    offered: true,
    shown: true,
    existingCopy: null,
    checking: false,
    checkFailed: false,
    checkAgain: vi.fn(),
    saving: false,
    savePending: false,
    failed: false,
    save: vi.fn(),
    openExisting: vi.fn(),
    ...overrides,
  };
}

describe('ReportCopyButton', () => {
  test.each([
    ['the reader’s reports could not be read', { checkFailed: true }],
    ['the save failed', { failed: true }],
  ])(
    'given %s then the message under the button is trimmed to its letters, as every line of the cover is',
    (_state, overrides) => {
      // When
      render(<ReportCopyButton reportCopy={reportCopyState(overrides)} />);

      // Then
      expect(screen.getByRole('alert').style.getPropertyValue('text-box')).toBe(
        'trim-both cap alphabetic'
      );
    }
  );

  test.each([
    ['Save to my reports', {}],
    ['Saving…', { saving: true, savePending: true }],
    ['In your reports', { existingCopy: currentRecord }],
    ['Try again', { checkFailed: true }],
  ])(
    'given the button reads %s then it is a small button, 32px tall, the least height the cover keeps for its actions',
    (label, overrides) => {
      // When
      render(<ReportCopyButton reportCopy={reportCopyState(overrides)} />);

      // Then
      expect(screen.getByRole('button', { name: label })).toHaveClass('tw:h-8');
    }
  );
});
