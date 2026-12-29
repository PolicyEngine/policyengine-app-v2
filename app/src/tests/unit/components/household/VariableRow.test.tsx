import { render, screen } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import VariableRow from '@/components/household/VariableRow';
import { Household } from '@/models/Household';
import { LOADED_US_BUILDER_METADATA } from '@/tests/fixtures/components/household/householdBuilderFormMocks';
import type { VariableInfo } from '@/utils/VariableResolver';

const YEAR = '2026';

function renderRow(label: string) {
  const variable = {
    name: 'county_fips',
    label,
    entity: 'household',
    valueType: 'str',
    documentation: null,
  } as unknown as VariableInfo;
  return render(
    <VariableRow
      variable={variable}
      household={Household.starter('us', YEAR)}
      metadata={LOADED_US_BUILDER_METADATA}
      year={YEAR}
      entityName="your household"
      onChange={vi.fn()}
    />
  );
}

describe('VariableRow', () => {
  test.each([
    ['County FIPS code', 'County FIPS code'],
    ['SNAP utility region (SUA)', 'SNAP utility region (SUA)'],
    ['census tract GEOID', 'Census tract GEOID'],
    ['State Name', 'State name'],
  ])('given the label "%s" then the row shows "%s"', (label, shown) => {
    // Given
    renderRow(label);

    // Then
    expect(screen.getByText(shown)).toHaveAttribute('title', shown);
  });
});
