import { US_INCOME_ELASTICITY } from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import { SAVED_HOUSEHOLD_YEAR } from '@/tests/fixtures/api/savedHouseholdMocks';
import { EXEMPTION_PATH } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import type { Reform } from '@/types/ingredients/Reform';

/**
 * Fixtures for a run from a saved household's page, and for a saved
 * reform's run inputs. Current law is `seedDeductionMetadata`'s: the
 * exemption amount is $5,000 in 2026 and $5,100 in 2027.
 */

/** The saved family's own year, the only year its page runs. */
export const HOUSEHOLD_REPORT_YEAR = Number(SAVED_HOUSEHOLD_YEAR);

/** The exemption amount under current law in 2026 and in 2027. */
export const EXEMPTION_CURRENT_LAW = { 2026: 5000, 2027: 5100 } as const;

/** The exemption amount the saved reform sets, from 2026 on. */
export const LARGER_EXEMPTION_AMOUNT = 6000;

/** The saved reform's API v2 policy, which its save made. */
export const LARGER_EXEMPTION_POLICY_ID = '21212121-2121-4121-8121-212121212121';

/** A saved reform that raises the exemption amount from 2026 on. */
export const LARGER_EXEMPTION_REFORM: Reform & { id: string } = {
  id: '22222222-2222-4222-8222-222222222222',
  countryId: 'us',
  label: 'Larger exemption',
  parameters: [
    {
      name: EXEMPTION_PATH,
      values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: LARGER_EXEMPTION_AMOUNT }],
    },
  ],
  baseline: 'current-law',
  provenance: { source: 'manual' },
  v2PolicyId: LARGER_EXEMPTION_POLICY_ID,
};

/** The same reform, saved before dynamics had their own control: it also sets the income elasticity. */
export const LARGER_EXEMPTION_WITH_ELASTICITY: Reform & { id: string } = {
  ...LARGER_EXEMPTION_REFORM,
  parameters: [
    ...LARGER_EXEMPTION_REFORM.parameters,
    {
      name: US_INCOME_ELASTICITY,
      values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: -0.1 }],
    },
  ],
  // API v2's policy check lists a dynamic parameter as one the policy model lacks.
  missingParameters: [US_INCOME_ELASTICITY],
};

/** A saved reform whose one value, for 2026, is current law's: it changes nothing. */
export const EXEMPTION_AS_IT_IS_REFORM: Reform & { id: string } = {
  id: '23232323-2323-4323-8323-232323232323',
  countryId: 'us',
  label: 'Exemption as it is',
  parameters: [
    {
      name: EXEMPTION_PATH,
      values: [
        { startDate: '2026-01-01', endDate: '2026-12-31', value: EXEMPTION_CURRENT_LAW[2026] },
      ],
    },
  ],
  baseline: 'current-law',
  provenance: { source: 'manual' },
};

/** A parameter the reform's policy sets that the model no longer has. */
export const REMOVED_PARAMETER = 'gov.irs.credits.removed_credit.amount';

/** The larger exemption once its policy is found to set that parameter too. */
export const LARGER_EXEMPTION_WITH_REMOVED_PARAMETER: Reform & { id: string } = {
  ...LARGER_EXEMPTION_REFORM,
  missingParameters: [REMOVED_PARAMETER],
};

/** The larger exemption, archived by its owner: no list offers it. */
export const ARCHIVED_REFORM: Reform & { id: string } = {
  ...LARGER_EXEMPTION_REFORM,
  id: '24242424-2424-4424-8424-242424242424',
  label: 'Archived exemption',
  archived: true,
};

/** What the hook says when a report could not start. */
export const START_FAILED_MESSAGE = 'Could not start the report. Try again.';
