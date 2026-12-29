import { describe, expect, test } from 'vitest';
import { isApiReportId } from '@/hooks/useFlagshipReport';
import { provisionsFromPolicy } from '@/libs/flagship/reportProvenance';
import { provisionPeriods } from '@/libs/flagship/runReport';
import {
  CPI_GROWTH_SETTINGS,
  HELD_IN_2028,
  INDEXED_CHANGE,
  INDEXED_CHANGE_BY_YEAR,
  INDEXED_POLICY_METADATA,
  RESUMED_CHANGE,
  STANDARD_DEDUCTION_PATH,
} from '@/tests/fixtures/libs/flagship/storedPolicyValueMocks';
import {
  EXEMPTION_METADATA,
  EXEMPTION_SCHEDULE_PERIODS,
  EXEMPTION_SCHEDULE_POLICY,
  REPORT_YEAR_2028,
} from '@/tests/fixtures/pages/flagship/sharedReportMocks';
import type { Policy } from '@/types/ingredients/Policy';
import type { ValueInterval } from '@/types/subIngredients/valueInterval';
import { allSimulationsLoaded } from '@/utils/reportSimulations';

const CTC_BASE_PATH = 'gov.irs.credits.ctc.amount.base[0].amount';

const reformPolicy: Policy = {
  id: '9001',
  countryId: 'us',
  label: 'CTC to $2,500',
  parameters: [
    {
      name: CTC_BASE_PATH,
      values: [
        { startDate: '2024-01-01', endDate: '2025-12-31', value: 2200 },
        { startDate: '2026-01-01', endDate: '2100-12-31', value: 2500 },
      ],
    },
  ],
};

const metadataParameters = {
  [CTC_BASE_PATH]: {
    parameter: CTC_BASE_PATH,
    label: 'Amount',
    unit: 'currency-USD',
    values: { '2025-01-01': 2000, '2026-01-01': 2200 },
  },
};

describe('isApiReportId', () => {
  test('given a numeric id then it is the durable API form', () => {
    expect(isApiReportId('3721')).toBe(true);
  });

  test('given a local association id then it is not', () => {
    expect(isApiReportId('sur-mtqcsp78hwc7')).toBe(false);
  });
});

describe('provisionsFromPolicy', () => {
  test('given a policy and metadata then provisions carry path, value, baseline, and unit', () => {
    const [provision] = provisionsFromPolicy(reformPolicy, metadataParameters, '2026');

    expect(provision).toMatchObject({
      path: CTC_BASE_PATH,
      value: 2500,
      unit: 'currency-USD',
    });
    expect(provision.baselineValue).toBe(2200);
    expect(provision.breadcrumb).not.toBe(CTC_BASE_PATH);
  });

  test('given dated values then the provision reads the one in the report year', () => {
    expect(provisionsFromPolicy(reformPolicy, metadataParameters, '2025')[0].value).toBe(2200);
    expect(provisionsFromPolicy(reformPolicy, metadataParameters, '2026')[0].value).toBe(2500);
  });

  test('given a later report year then current law is read in that year', () => {
    const [provision] = provisionsFromPolicy(
      EXEMPTION_SCHEDULE_POLICY,
      EXEMPTION_METADATA,
      REPORT_YEAR_2028
    );

    expect(provision.value).toBe(8000);
    expect(provision.baselineValue).toBe(5200);
  });

  test('given dated values then the provision keeps every one, as the report ran them', () => {
    const [provision] = provisionsFromPolicy(
      EXEMPTION_SCHEDULE_POLICY,
      EXEMPTION_METADATA,
      REPORT_YEAR_2028
    );

    expect(provisionPeriods(provision)).toEqual(EXEMPTION_SCHEDULE_PERIODS);
  });

  test('given a year the policy does not reach then current law stands as the value', () => {
    const [provision] = provisionsFromPolicy(reformPolicy, metadataParameters, '2010');

    expect(provision.value).toBe(provision.baselineValue);
  });

  test('given a path missing from metadata then the path itself is the breadcrumb', () => {
    const [provision] = provisionsFromPolicy(reformPolicy, {}, '2026');

    expect(provision.breadcrumb).toBe(CTC_BASE_PATH);
    expect(provision.unit).toBeNull();
    expect(provision.baselineValue).toBeUndefined();
  });
});

describe('provisionsFromPolicy with an indexed change', () => {
  const provisionOf = (...values: ValueInterval[]) =>
    provisionsFromPolicy(
      { parameters: [{ name: STANDARD_DEDUCTION_PATH, values }] },
      INDEXED_POLICY_METADATA,
      '2028'
    )[0];

  test('given one from 1 January with no end then Build can open it as indexed', () => {
    expect(provisionOf(INDEXED_CHANGE)).toMatchObject({
      intervals: INDEXED_CHANGE_BY_YEAR,
      value: 19050,
      baselineValue: 16950,
      ...CPI_GROWTH_SETTINGS,
    });
  });

  test("given one then the report's change also keeps it as the policy stores it, for the table of changes", () => {
    expect(provisionOf(INDEXED_CHANGE).storedIntervals).toEqual([INDEXED_CHANGE]);
  });

  test('given no indexed value then the change keeps its dated values once', () => {
    expect(provisionOf(HELD_IN_2028)).not.toHaveProperty('storedIntervals');
  });

  test.each([
    ['ends', [{ ...INDEXED_CHANGE, endDate: '2028-12-31' }]],
    ['starts within a year', [{ ...INDEXED_CHANGE, startDate: '2026-07-01' }]],
    [
      'follows another change',
      [{ startDate: '2025-01-01', endDate: '2025-12-31', value: 17000 }, INDEXED_CHANGE],
    ],
    ['has grown before it starts', [{ ...RESUMED_CHANGE, startDate: '2028-01-01' }]],
  ])(
    'given one that %s then it is a dated change, with the same yearly values',
    (_form, values) => {
      const provision = provisionOf(...values);

      expect(provision.growth).toBeUndefined();
      expect(provision.value).toBe(19050);
      expect(provision.intervals?.some((interval) => interval.indexing)).toBe(false);
    }
  );
});

describe('provisionsFromPolicy in the UK', () => {
  test('given a UK report then current law is the rate of its tax year, uprated in April', () => {
    const path = 'gov.dwp.universal_credit.standard_allowance.amount.SINGLE_OLD';
    const policy: Policy = {
      id: '98850',
      countryId: 'uk',
      label: 'UC freeze',
      parameters: [
        { name: path, values: [{ startDate: '2027-01-01', endDate: '2100-12-31', value: 424.9 }] },
      ],
    };
    const parameters = {
      [path]: {
        parameter: path,
        label: 'Single, 25 or over',
        unit: 'currency-GBP',
        values: { '2026-04-01': 424.9, '2027-04-01': 434.67 },
      },
    };

    const [provision] = provisionsFromPolicy(policy, parameters, '2027', 'uk');

    expect(provision.baselineValue).toBe(434.67);
    expect(provision.value).toBe(424.9);
  });
});

describe('allSimulationsLoaded', () => {
  const report = { id: '3723', simulationIds: ['71', '2307'] } as any;
  const baseline = { id: '71', policyId: '2' } as any;
  const reform = { id: '2307', policyId: '98370' } as any;

  test('given only the baseline simulation so far then the run must wait', () => {
    expect(allSimulationsLoaded(report, [baseline])).toBe(false);
  });

  test('given both simulations then the run may start', () => {
    expect(allSimulationsLoaded(report, [reform, baseline])).toBe(true);
  });

  test('given no report or no simulation ids then it never starts', () => {
    expect(allSimulationsLoaded(undefined, [baseline])).toBe(false);
    expect(allSimulationsLoaded({ id: 'x', simulationIds: [] } as any, [])).toBe(false);
  });
});

describe('provisionsFromPolicy with current law left to a formula', () => {
  const PROTECTED = 'gov.dwp.universal_credit.rebalancing.protected_health_element';
  const freeze: Policy = {
    id: '98851',
    countryId: 'uk',
    label: 'Freeze the protected LCWRA element',
    parameters: [
      {
        name: PROTECTED,
        values: [{ startDate: '2027-01-01', endDate: '2100-12-31', value: 429.8 }],
      },
    ],
  };
  const parameters = {
    [PROTECTED]: {
      parameter: PROTECTED,
      label: 'Universal Credit protected LCWRA element amount',
      unit: 'currency-GBP',
      values: { '2015-01-01': 429.8, '2026-04-01': 429.8, '2027-04-01': null },
    },
  };

  test('given a year current law leaves to a formula then current law is null, not the last set value', () => {
    const [provision] = provisionsFromPolicy(freeze, parameters, '2027');

    expect(provision.baselineValue).toBeNull();
    expect(provision.value).toBe(429.8);
  });
});
