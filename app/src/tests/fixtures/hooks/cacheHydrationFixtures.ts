import { CalcStatus } from '@/types/calculation';

/**
 * Test constants for cache hydration tests
 */
export const CACHE_HYDRATION_TEST_CONSTANTS = {
  REPORT_IDS: {
    WITH_OUTPUT: 'report-with-output-123',
    WITHOUT_OUTPUT: 'report-without-output-456',
    COMPUTING: 'report-computing-789',
  },
  COUNTRY_IDS: {
    US: 'us',
    UK: 'uk',
  },
} as const;

/**
 * Create mock CalcStatus for testing
 */
export const createMockCalcStatusComplete = (overrides?: Partial<CalcStatus>): CalcStatus => ({
  status: 'complete',
  result: {
    budget: {
      budgetary_impact: 1000,
    },
  } as any,
  metadata: {
    calcId: CACHE_HYDRATION_TEST_CONSTANTS.REPORT_IDS.WITH_OUTPUT,
    calcType: 'societyWide',
    targetType: 'report',
    startedAt: Date.now(),
  },
  ...overrides,
});

/**
 * Create mock CalcStatus computing
 */
export const createMockCalcStatusComputing = (overrides?: Partial<CalcStatus>): CalcStatus => ({
  status: 'pending',
  progress: 50,
  message: 'Computing...',
  metadata: {
    calcId: CACHE_HYDRATION_TEST_CONSTANTS.REPORT_IDS.COMPUTING,
    calcType: 'societyWide',
    targetType: 'report',
    startedAt: Date.now(),
  },
  ...overrides,
});
