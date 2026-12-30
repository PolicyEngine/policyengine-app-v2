import { describe, expect, test } from 'vitest';
import { householdReproductions } from '@/libs/flagship/householdReproductions';
import { householdRunFromV2Report } from '@/libs/flagship/v2HouseholdRun';
import { householdFromV2Item } from '@/models/household/v2DocumentCodec';
import {
  V2_CALCULATION_COUNTRY_PACKAGE_VERSION,
  V2_CALCULATION_POLICYENGINE_VERSION,
} from '@/tests/fixtures/api/v2HouseholdCalculationMocks';
import { householdReportItem } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import {
  storedV2Household,
  US_SINGLE_PARENT_V2_BODY,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';
import {
  CTC_REFORM_POLICY,
  INCOME_ELASTICITY_DYNAMIC,
} from '@/tests/fixtures/utils/reproducibilityCodeMocks';

/** The order the stored household lists its people in (synthetic), dependent first. */
const STORED_PERSON_ORDER = ['your first dependent', 'you'];

/** A succeeded US household report's run, and the household it calculated. */
function openedReport() {
  const stored = storedV2Household('us', US_SINGLE_PARENT_V2_BODY.household_data);
  return {
    run: householdRunFromV2Report(householdReportItem(), stored),
    household: householdFromV2Item(stored),
  };
}

/** The versions the report's run recorded, which each block pins. */
const RUN_VERSIONS = {
  policyengineVersion: V2_CALCULATION_POLICYENGINE_VERSION,
  modelVersion: V2_CALCULATION_COUNTRY_PACKAGE_VERSION,
};

describe('householdReproductions', () => {
  test("given read side values whose reform has a policy and a dynamic then each block has its side's values, the run's versions and SPM settings, and the stored order of people", () => {
    const { run, household } = openedReport();

    const reproductions = householdReproductions({
      countryId: 'us',
      run,
      household,
      sides: {
        status: 'ready',
        baseline: { policy: {}, dynamic: {} },
        reform: { policy: CTC_REFORM_POLICY, dynamic: INCOME_ELASTICITY_DYNAMIC },
      },
      hasReform: true,
      personOrder: STORED_PERSON_ORDER,
    });

    expect(reproductions).toEqual([
      {
        role: 'baseline',
        household,
        policy: {},
        dynamic: {},
        spmConfig: run.provenance.baseline.spmConfig,
        spmProvenance: run.provenance.baseline.spmProvenance,
        personOrder: STORED_PERSON_ORDER,
        ...RUN_VERSIONS,
      },
      {
        role: 'reform',
        household,
        policy: CTC_REFORM_POLICY,
        dynamic: INCOME_ELASTICITY_DYNAMIC,
        spmConfig: run.provenance.reform.spmConfig,
        spmProvenance: run.provenance.reform.spmProvenance,
        personOrder: STORED_PERSON_ORDER,
        ...RUN_VERSIONS,
      },
    ]);
    // Each side's SPM settings, as the run recorded them.
    expect(reproductions[0].spmConfig).toBeDefined();
  });

  test('given side values still loading then each block has no policy yet, so it gives the reason in place of code', () => {
    const { run, household } = openedReport();

    const reproductions = householdReproductions({
      countryId: 'us',
      run,
      household,
      sides: { status: 'loading' },
      hasReform: true,
      personOrder: STORED_PERSON_ORDER,
    });

    expect(reproductions.map(({ role, policy, dynamic }) => ({ role, policy, dynamic }))).toEqual([
      { role: 'baseline', policy: null, dynamic: undefined },
      { role: 'reform', policy: null, dynamic: undefined },
    ]);
  });

  test('given a report with no reform then there is one block, for the baseline', () => {
    const { run, household } = openedReport();

    const reproductions = householdReproductions({
      countryId: 'us',
      run,
      household,
      sides: {
        status: 'ready',
        baseline: { policy: {}, dynamic: INCOME_ELASTICITY_DYNAMIC },
        reform: { policy: {}, dynamic: {} },
      },
      hasReform: false,
      personOrder: STORED_PERSON_ORDER,
    });

    expect(reproductions.map(({ role, dynamic }) => ({ role, dynamic }))).toEqual([
      { role: 'baseline', dynamic: INCOME_ELASTICITY_DYNAMIC },
    ]);
  });
});

test('recorded bundle follows each household side into its Python block', () => {
  const stored = storedV2Household('us', US_SINGLE_PARENT_V2_BODY.household_data);
  const item = householdReportItem();
  const baseline = { ...item.result!.baseline, policyengine_bundle: { data_version: '1' } };
  const report = {
    ...item,
    result: { ...item.result!, baseline },
    policyengine_bundle: { data_version: '2' },
  };
  const blocks = householdReproductions({
    countryId: 'us',
    run: householdRunFromV2Report(report, stored),
    household: householdFromV2Item(stored),
    sides: {
      status: 'ready',
      baseline: { policy: {}, dynamic: {} },
      reform: { policy: {}, dynamic: {} },
    },
    hasReform: true,
    personOrder: STORED_PERSON_ORDER,
  });
  expect(blocks.map((block) => block.policyengineBundle?.data_version)).toEqual(['1', '2']);
});
