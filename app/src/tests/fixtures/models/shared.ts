import type { CountryId } from '@/libs/countries';
import type { AppHouseholdInputData } from '@/models/household/appTypes';

export const TEST_COUNTRY_ID: CountryId = 'us';
export const TEST_HOUSEHOLD_ID = 'hh-id-001' as const;
export const TEST_HOUSEHOLD_LABEL = 'My test household';
export const TEST_UPDATED_TIMESTAMP = '2026-01-15T12:00:00Z' as const;

export const TEST_POLICY_IDS = {
  POLICY_A: 'policy-aaa-111',
  POLICY_B: 'policy-bbb-222',
} as const;

export const TEST_HOUSEHOLD_IDS = {
  HOUSEHOLD_A: 'hh-aaa-111',
  HOUSEHOLD_B: 'hh-bbb-222',
} as const;

export const TEST_PARAMETER_NAMES = {
  INCOME_TAX_RATE: 'income_tax.rate',
  STANDARD_DEDUCTION: 'standard_deduction.amount',
  CHILD_BENEFIT: 'child_benefit.amount',
} as const;

// ============================================================================
// PolicyData factory
// ============================================================================

export interface PolicyDataShape {
  id: string;
  countryId: CountryId;
  label: string | null;
  apiVersion: string;
  isCreated: boolean;
  parameters: {
    parameterName: string;
    parameterId?: string;
    value: number | string | boolean | Record<string, unknown>;
    startDate: string;
    endDate: string | null;
  }[];
}

// ============================================================================
// HouseholdData factory
// ============================================================================

export interface HouseholdDataShape {
  id: string;
  countryId: CountryId;
  year: number | null;
  label: string | null;
  data: AppHouseholdInputData;
}

export const createMockHouseholdData = (
  overrides?: Partial<HouseholdDataShape>
): HouseholdDataShape => ({
  id: TEST_HOUSEHOLD_ID,
  countryId: TEST_COUNTRY_ID,
  year: 2026,
  label: TEST_HOUSEHOLD_LABEL,
  data: {
    people: {
      adult: { age: { 2026: 35 }, employment_income: { 2026: 50000 } },
      child: { age: { 2026: 8 } },
    },
    taxUnits: { taxUnit1: { members: ['adult', 'child'] } },
    families: { family1: { members: ['adult', 'child'] } },
    spmUnits: { spmUnit1: { members: ['adult', 'child'] } },
    households: { household1: { members: ['adult', 'child'] } },
  },
  ...overrides,
});

export const createMockEmptyHouseholdData = (
  overrides?: Partial<HouseholdDataShape>
): HouseholdDataShape =>
  createMockHouseholdData({
    data: { people: {} },
    ...overrides,
  });
