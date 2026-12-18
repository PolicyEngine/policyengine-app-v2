import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import HouseholdAdvancedFeatures from '@/components/household/HouseholdAdvancedFeatures';
import { Household } from '@/models/Household';
import {
  NATIONAL_SPM,
  NATIONAL_THRESHOLD,
  RESOLVED_CANONICAL_METADATA,
  RESOLVED_LEGACY_METADATA,
  SELECT_PLACEHOLDER,
  SPM_TEST_YEAR,
  SPM_THRESHOLD_LIST_LABEL,
  stateOnlyHousehold,
} from '@/tests/fixtures/spm/spmMocks';
import type { MetadataState } from '@/types/metadata';

const ADVANCED_FEATURES = { name: 'Advanced features' };

function renderSection(
  household: Household,
  metadata: MetadataState = RESOLVED_CANONICAL_METADATA
) {
  return render(
    <HouseholdAdvancedFeatures
      household={household}
      year={SPM_TEST_YEAR}
      metadata={metadata}
      onChange={vi.fn()}
    />
  );
}

describe('HouseholdAdvancedFeatures', () => {
  test('given a US household on national thresholds then the section starts closed, and opening it shows the SPM geography choice', async () => {
    // Given
    const user = userEvent.setup();
    renderSection(stateOnlyHousehold().withSPM(NATIONAL_SPM));
    const toggle = screen.getByRole('button', ADVANCED_FEATURES);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('combobox', { name: SPM_THRESHOLD_LIST_LABEL })
    ).not.toBeInTheDocument();

    // When
    await user.click(toggle);

    // Then
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('combobox', { name: SPM_THRESHOLD_LIST_LABEL })).toHaveTextContent(
      NATIONAL_THRESHOLD
    );
  });

  test('given a household with no threshold chosen then the section starts open, at the choice', () => {
    // Given
    renderSection(stateOnlyHousehold());

    // Then
    expect(screen.getByRole('button', ADVANCED_FEATURES)).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('combobox', { name: SPM_THRESHOLD_LIST_LABEL })).toHaveTextContent(
      SELECT_PLACEHOLDER
    );
  });

  test('given the threshold is cleared while the section is closed then the section opens', () => {
    // Given
    const { rerender } = renderSection(stateOnlyHousehold().withSPM(NATIONAL_SPM));
    expect(screen.getByRole('button', ADVANCED_FEATURES)).toHaveAttribute('aria-expanded', 'false');

    // When
    rerender(
      <HouseholdAdvancedFeatures
        household={stateOnlyHousehold()}
        year={SPM_TEST_YEAR}
        metadata={RESOLVED_CANONICAL_METADATA}
        onChange={vi.fn()}
      />
    );

    // Then
    expect(screen.getByRole('button', ADVANCED_FEATURES)).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('combobox', { name: SPM_THRESHOLD_LIST_LABEL })).toBeVisible();
  });

  test.each([
    [
      'a UK household',
      Household.starter('uk', SPM_TEST_YEAR),
      { ...RESOLVED_CANONICAL_METADATA, currentCountry: 'uk' },
    ],
    ['a model without the thresholds', stateOnlyHousehold(), RESOLVED_LEGACY_METADATA],
    [
      'model information still loading',
      stateOnlyHousehold(),
      { ...RESOLVED_CANONICAL_METADATA, loading: true },
    ],
  ] as const)(
    'given %s then there is no Advanced features section',
    (_name, household, metadata) => {
      // Given
      renderSection(household, metadata as MetadataState);

      // Then
      expect(screen.queryByRole('button', ADVANCED_FEATURES)).not.toBeInTheDocument();
    }
  );
});
