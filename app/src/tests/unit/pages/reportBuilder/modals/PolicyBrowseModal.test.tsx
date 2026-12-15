import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import { PolicyBrowseModal } from '@/pages/reportBuilder/modals/PolicyBrowseModal';
import { REMOVED_US_PARAMETER } from '@/tests/fixtures/libs/flagship/missingParametersMocks';
import { mockPoliciesWithRemovedParameter } from '@/tests/fixtures/pages/policiesMocks';
import { CORRECTED_REPORT_YEAR } from '@/tests/fixtures/pages/reportBuilder/useReportSubmissionMocks';

vi.mock('@/hooks/useUserPolicy', () => ({
  useUserPolicies: () => mockPoliciesWithRemovedParameter,
  useUpdatePolicyAssociation: () => ({ mutate: vi.fn() }),
}));

describe('PolicyBrowseModal', () => {
  test(
    'given a saved policy with a removed parameter then browsing names it and blocks selection',
    { timeout: 30_000 },
    async () => {
      const user = userEvent.setup();
      const onSelect = vi.fn();
      render(
        <PolicyBrowseModal
          isOpen
          onClose={vi.fn()}
          onSelect={onSelect}
          onCreateNew={vi.fn()}
          onEditPolicy={vi.fn()}
          reportYear={CORRECTED_REPORT_YEAR}
        />
      );

      await user.click(screen.getByRole('button', { name: /my policies/i }));
      const card = screen.getByRole('button', { name: /Saved tax reform/i });
      await user.click(card);

      expect(card).toHaveAttribute('aria-disabled', 'true');
      expect(
        screen.getByLabelText(`The model no longer has ${REMOVED_US_PARAMETER}`)
      ).toBeVisible();
      expect(screen.queryByText('Failed to load')).not.toBeInTheDocument();
      expect(onSelect).not.toHaveBeenCalled();
    }
  );
});
