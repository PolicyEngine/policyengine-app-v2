import { vi } from 'vitest';
import type {
  FlagshipReportRecord,
  FlagshipReportStore,
  NewFlagshipReport,
} from '@/api/flagshipReportStore';
import type { NewReform, ReformStore } from '@/api/reformStore';
import type { ReportCopySource } from '@/libs/flagship/reportCopy';
import type { ReportValidationSnapshot } from '@/libs/flagship/reportValidation';
import type { Reform } from '@/types/ingredients/Reform';
import type { Parameter } from '@/types/subIngredients/parameter';

/** The user-report and user-policy associations a reader's copy involves. */
export const COPY_ASSOCIATION_IDS = {
  /** The owner's user-report association: the shared link's ID. */
  OWNER_REPORT: '44444444-4444-4444-8444-444444444444',
  /** The reader's new user-report association: the copy. */
  COPY: '77777777-7777-4777-8777-777777777777',
  /** A user-report association the reader saved earlier. */
  EARLIER_COPY: '7a7a7a7a-7a7a-4a7a-8a7a-7a7a7a7a7a7a',
  /** The reader's user-policy association for the reform. */
  READER_REFORM: '88888888-8888-4888-8888-888888888888',
  /** The reader's user-policy association for the baseline. */
  READER_BASELINE: '99999999-9999-4999-8999-999999999999',
  /** A user-policy association the reader archived. */
  ARCHIVED_READER_REFORM: '8a8a8a8a-8a8a-4a8a-8a8a-8a8a8a8a8a8a',
} as const;

/** The API v2 report the owner's user-report association names, and two of its runs. */
export const COPY_V2_REPORT = {
  REPORT_ID: 'b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1',
  RUN_ID: 'c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c2c2',
  OTHER_RUN_ID: 'd3d3d3d3-d3d3-4d3d-8d3d-d3d3d3d3d3d3',
  REFORM_POLICY_ID: 'e4e4e4e4-e4e4-4e4e-8e4e-e4e4e4e4e4e4',
  BASELINE_POLICY_ID: 'f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f5',
  /** Another `/v2/policies` record that sets the same parameters as the reform's. */
  SAME_PARAMETERS_POLICY_ID: 'a6a6a6a6-a6a6-4a6a-8a6a-a6a6a6a6a6a6',
} as const;

/** The API v1 report and policies the owner's user-report association names on the API v1 routes. */
export const COPY_V1_REPORT = {
  REPORT_NUMBER: '615',
  REFORM_POLICY_NUMBER: '98557',
  BASELINE_POLICY_NUMBER: '98558',
} as const;

export const SHARED_REPORT_TITLE = 'CTC to $3,600';
export const SHARED_SOURCE_NOTE = 'From the state legislative tracker';
export const OWNER_BASELINE_NAME = 'Current policy with the 2025 extension';

/** The reform's change: the Child Tax Credit's base amount raised to $3,600. */
export const REFORM_PARAMETERS: Parameter[] = [
  {
    name: 'gov.irs.credits.ctc.amount.base[0].amount',
    values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 3600 }],
  },
];

/** The baseline's change: the Child Tax Credit's base amount kept at $2,200. */
export const BASELINE_PARAMETERS: Parameter[] = [
  {
    name: 'gov.irs.credits.ctc.amount.base[0].amount',
    values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 2200 }],
  },
];

/** The validation the owner pinned to their user-report association. */
export const OWNER_VALIDATION_PIN: ReportValidationSnapshot = {
  matchedAt: '2026-12-01T10:00:00.000Z',
  mapModelVersion: '1.420.0',
  calibration: null,
  scorecard: { programs: ['ctc'] },
};

/** The owner's user-report association, as the shared read gives it. */
export function sharedRecord(overrides: Partial<FlagshipReportRecord> = {}): FlagshipReportRecord {
  return {
    id: COPY_ASSOCIATION_IDS.OWNER_REPORT,
    countryId: 'us',
    apiReportId: null,
    reportId: COPY_V2_REPORT.REPORT_ID,
    reportRunId: COPY_V2_REPORT.RUN_ID,
    title: SHARED_REPORT_TITLE,
    sourceNote: SHARED_SOURCE_NOTE,
    createdAt: '2026-12-01T09:00:00.000Z',
    reformId: null,
    baselineReformId: null,
    validation: null,
    budgetWindowYears: null,
    ...overrides,
  };
}

/** A copy of an API v2 report compared with current law, as its page describes it. */
export function v2CopySource(overrides: Partial<ReportCopySource> = {}): ReportCopySource {
  return {
    countryId: 'us',
    target: {
      apiReportId: null,
      reportId: COPY_V2_REPORT.REPORT_ID,
      reportRunId: COPY_V2_REPORT.RUN_ID,
      budgetWindowYears: null,
    },
    shared: sharedRecord(),
    reform: {
      policyId: COPY_V2_REPORT.REFORM_POLICY_ID,
      parameters: REFORM_PARAMETERS,
      label: SHARED_REPORT_TITLE,
    },
    baseline: null,
    ...overrides,
  };
}

/** A copy of an API v1 report compared with current law, as its page describes it. */
export function v1CopySource(overrides: Partial<ReportCopySource> = {}): ReportCopySource {
  return {
    countryId: 'us',
    target: {
      apiReportId: COPY_V1_REPORT.REPORT_NUMBER,
      reportId: null,
      reportRunId: null,
      budgetWindowYears: null,
    },
    shared: sharedRecord({
      apiReportId: COPY_V1_REPORT.REPORT_NUMBER,
      reportId: null,
      reportRunId: null,
    }),
    reform: {
      policyId: COPY_V1_REPORT.REFORM_POLICY_NUMBER,
      parameters: REFORM_PARAMETERS,
      label: SHARED_REPORT_TITLE,
    },
    baseline: null,
    ...overrides,
  };
}

/** One of the reader's user-policy associations. */
export function readerReform(overrides: Partial<Reform> = {}): Reform {
  return {
    id: COPY_ASSOCIATION_IDS.READER_REFORM,
    countryId: 'us',
    label: 'My CTC reform',
    policyId: null,
    v2PolicyId: COPY_V2_REPORT.REFORM_POLICY_ID,
    parameters: REFORM_PARAMETERS,
    baseline: 'current-law',
    provenance: { source: 'manual' },
    createdAt: '2026-11-20T09:00:00.000Z',
    updatedAt: '2026-11-20T09:00:00.000Z',
    ...overrides,
  };
}

/** One of the reader's user-report associations. */
export function readerReportRecord(
  overrides: Partial<FlagshipReportRecord> = {}
): FlagshipReportRecord {
  return sharedRecord({
    id: COPY_ASSOCIATION_IDS.EARLIER_COPY,
    reformId: COPY_ASSOCIATION_IDS.READER_REFORM,
    ...overrides,
  });
}

/**
 * A report store holding the reader's user-report associations; `create`
 * answers the new one as COPY, and `saveValidation` answers it pinned.
 */
export function fakeReportStore(records: FlagshipReportRecord[] = []) {
  let createdRecord: FlagshipReportRecord | null = null;
  const create = vi.fn(async (report: NewFlagshipReport): Promise<FlagshipReportRecord> => {
    createdRecord = {
      ...report,
      id: COPY_ASSOCIATION_IDS.COPY,
      createdAt: '2026-12-09T12:00:00.000Z',
      validation: null,
    };
    return createdRecord;
  });
  const saveValidation = vi.fn(
    async (id: string, snapshot: ReportValidationSnapshot): Promise<FlagshipReportRecord> => ({
      ...createdRecord!,
      id,
      validation: snapshot,
    })
  );
  const store: FlagshipReportStore = {
    create,
    findMine: vi.fn(async () => records),
    findIncludingHousehold: vi.fn(async () => []),
    findById: vi.fn(async () => null),
    findByApiReportId: vi.fn(async () => null),
    findByReportId: vi.fn(async () => null),
    saveValidation,
    update: vi.fn(),
  };
  return { store, create, saveValidation };
}

/**
 * A reform store holding the reader's user-policy associations; `create`
 * answers a new one with the ID `createdIds` gives in turn.
 */
export function fakeReformStore(
  reforms: Reform[] = [],
  createdIds: string[] = [COPY_ASSOCIATION_IDS.READER_REFORM, COPY_ASSOCIATION_IDS.READER_BASELINE]
) {
  let created = 0;
  const create = vi.fn(async (reform: NewReform): Promise<Reform> => {
    const id = createdIds[created];
    created += 1;
    return { ...reform, id };
  });
  const findMine = vi.fn(async () => reforms);
  const store: ReformStore = {
    create,
    findMine,
    findById: vi.fn(async () => null),
    isArchived: vi.fn(async () => false),
    update: vi.fn(),
  };
  return { store, create, findMine };
}
