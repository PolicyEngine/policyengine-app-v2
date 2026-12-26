import type { Query } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  UK_REGION_SOCIETY_WIDE_DURATION_MS,
  US_DISTRICT_SOCIETY_WIDE_DURATION_MS,
  US_SOCIETY_WIDE_DURATION_MS,
  US_STATE_SOCIETY_WIDE_DURATION_MS,
} from '@/constants/calculationDurations';
import { SocietyWideCalcStrategy } from '@/libs/calculations/economy/SocietyWideCalcStrategy';
import { MAX_FAILED_POLLS } from '@/libs/calculations/polledRun';
import {
  DEFAULT_PLAN_SIMULATING_RESPONSE_FIELDS,
  MEASURED_QUEUED_PROGRESS_AFTER_2_S,
  MEASURED_QUEUED_RESPONSE_FIELDS,
  MEASURED_RUN_EXPECTED_MS,
  MEASURED_RUN_P90_MS,
  MEASURED_SIMULATING_RESPONSE_FIELDS,
  MEASURED_STAGE_EXPECTED_MS,
  MEASURED_STAGE_FLOOR,
  MEASURED_STAGE_MAX,
  MEASURED_STAGE_PROGRESS_AT_ITS_LENGTH,
} from '@/tests/fixtures/libs/calculations/runProgressFixtures';
import {
  FAILED_CALCULATION_ERROR,
  FAILED_REQUEST_ERRORS,
  mockComputingSocietyWideStatus,
  mockSocietyWideCompleteResponse,
  mockSocietyWideComputingResponse,
  mockSocietyWideErrorResponse,
  NETWORK_ERROR_MESSAGE,
  REFUSED_REQUEST_ERRORS,
  STRATEGY_TEST_CONSTANTS,
} from '@/tests/fixtures/libs/calculations/strategyFixtures';
import { mockSocietyWideCalcParams } from '@/tests/fixtures/types/calculationFixtures';
import type { CalcParams, CalcStatus } from '@/types/calculation';

/** The highest value a queued run's bar can reach. */
const QUEUED_STAGE_MAX = 24;

// The country estimates that legacy (v2) progress bars use
const THREE_MINUTES_MS = 3 * 60 * 1000;
const SIX_MINUTES_MS = 6 * 60 * 1000;

// The bar's clock reaches 85% at the typical time, so half of it is 42.5%.
const CLOCK_PROGRESS_AT_HALF_THE_TYPICAL_TIME = 42.5;

/** Metadata for a society-wide report run that started `elapsedMs` ago. */
const startedAgo = (elapsedMs: number) => ({
  calcId: 'test-report',
  calcType: 'societyWide' as const,
  targetType: 'report' as const,
  startedAt: Date.now() - elapsedMs,
});

// Mock the societyWide API's request; its error class and readers stay real
vi.mock('@/api/societyWideCalculation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/societyWideCalculation')>()),
  fetchSocietyWideCalculation: vi.fn(),
}));

describe('SocietyWideCalcStrategy', () => {
  let strategy: SocietyWideCalcStrategy;
  let mockFetchSocietyWideCalculation: any;

  beforeEach(async () => {
    strategy = new SocietyWideCalcStrategy();
    const societyWideModule = await import('@/api/societyWideCalculation');
    mockFetchSocietyWideCalculation = societyWideModule.fetchSocietyWideCalculation as any;
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('execute', () => {
    it('given valid params then calls API with correct parameters', async () => {
      // Given
      const params = mockSocietyWideCalcParams();
      mockFetchSocietyWideCalculation.mockResolvedValue(mockSocietyWideComputingResponse());

      // When
      await strategy.execute(params, {
        calcId: 'test',
        calcType: 'household',
        targetType: 'simulation',
        startedAt: Date.now(),
      });

      // Then
      expect(mockFetchSocietyWideCalculation).toHaveBeenCalledWith(
        params.countryId,
        params.policyIds.reform,
        params.policyIds.baseline,
        expect.objectContaining({
          region: params.region,
          time_period: expect.any(String),
        })
      );
    });

    it('given computing response then returns computing status', async () => {
      // Given
      const params = mockSocietyWideCalcParams();
      const apiResponse = mockSocietyWideComputingResponse();
      mockFetchSocietyWideCalculation.mockResolvedValue(apiResponse);

      // When
      const result = await strategy.execute(params, {
        calcId: 'test',
        calcType: 'household',
        targetType: 'simulation',
        startedAt: Date.now(),
      });

      // Then
      expect(result.status).toBe('pending');
      expect(result.queuePosition).toBe(STRATEGY_TEST_CONSTANTS.TEST_QUEUE_POSITION);
      expect(result.message).toContain(`position ${STRATEGY_TEST_CONSTANTS.TEST_QUEUE_POSITION}`);
    });

    it('given complete response then returns complete status', async () => {
      // Given
      const params = mockSocietyWideCalcParams();
      const apiResponse = mockSocietyWideCompleteResponse();
      mockFetchSocietyWideCalculation.mockResolvedValue(apiResponse);

      // When
      const result = await strategy.execute(params, {
        calcId: 'test',
        calcType: 'household',
        targetType: 'simulation',
        startedAt: Date.now(),
      });

      // Then
      expect(result.status).toBe('complete');
      expect(result.result).toBeDefined();
      expect(result.error).toBeUndefined();
    });

    it('given error response then returns error status', async () => {
      // Given
      const params = mockSocietyWideCalcParams();
      const apiResponse = mockSocietyWideErrorResponse();
      mockFetchSocietyWideCalculation.mockResolvedValue(apiResponse);

      // When
      const result = await strategy.execute(params, {
        calcId: 'test',
        calcType: 'household',
        targetType: 'simulation',
        startedAt: Date.now(),
      });

      // Then
      expect(result.status).toBe('error');
      expect(result.error).toBeDefined();
      expect(result.error?.code).toBe('SOCIETY_WIDE_CALC_ERROR');
      expect(result.error?.retryable).toBe(true);
    });

    it('given no region then uses countryId as region', async () => {
      // Given
      const params = mockSocietyWideCalcParams({ region: undefined });
      mockFetchSocietyWideCalculation.mockResolvedValue(mockSocietyWideComputingResponse());

      // When
      await strategy.execute(params, {
        calcId: 'test',
        calcType: 'household',
        targetType: 'simulation',
        startedAt: Date.now(),
      });

      // Then
      expect(mockFetchSocietyWideCalculation).toHaveBeenCalledWith(
        params.countryId,
        expect.any(String),
        expect.any(String),
        expect.objectContaining({
          region: params.countryId,
        })
      );
    });

    it('given UK constituency with prefix then passes prefixed value to API', async () => {
      // Given
      const params = mockSocietyWideCalcParams({
        countryId: 'uk',
        region: 'constituency/Sheffield Central',
      });
      mockFetchSocietyWideCalculation.mockResolvedValue(mockSocietyWideComputingResponse());

      // When
      await strategy.execute(params, {
        calcId: 'test',
        calcType: 'societyWide',
        targetType: 'report',
        startedAt: Date.now(),
      });

      // Then
      expect(mockFetchSocietyWideCalculation).toHaveBeenCalledWith(
        'uk',
        expect.any(String),
        expect.any(String),
        expect.objectContaining({
          region: 'constituency/Sheffield Central', // Passes PREFIXED value
        })
      );
    });

    it('given UK country with prefix then passes prefixed value to API', async () => {
      // Given
      const params = mockSocietyWideCalcParams({
        countryId: 'uk',
        region: 'country/england',
      });
      mockFetchSocietyWideCalculation.mockResolvedValue(mockSocietyWideComputingResponse());

      // When
      await strategy.execute(params, {
        calcId: 'test',
        calcType: 'societyWide',
        targetType: 'report',
        startedAt: Date.now(),
      });

      // Then
      expect(mockFetchSocietyWideCalculation).toHaveBeenCalledWith(
        'uk',
        expect.any(String),
        expect.any(String),
        expect.objectContaining({
          region: 'country/england', // Passes PREFIXED value
        })
      );
    });

    it('given US state without prefix then passes value as-is to API', async () => {
      // Given
      const params = mockSocietyWideCalcParams({
        countryId: 'us',
        region: 'ca',
      });
      mockFetchSocietyWideCalculation.mockResolvedValue(mockSocietyWideComputingResponse());

      // When
      await strategy.execute(params, {
        calcId: 'test',
        calcType: 'societyWide',
        targetType: 'report',
        startedAt: Date.now(),
      });

      // Then
      expect(mockFetchSocietyWideCalculation).toHaveBeenCalledWith(
        'us',
        expect.any(String),
        expect.any(String),
        expect.objectContaining({
          region: 'ca', // No prefix for US
        })
      );
    });
  });

  describe('failed polls', () => {
    const metadata = startedAgo(STRATEGY_TEST_CONSTANTS.TEST_PROGRESS_TIME_MS);

    /** Whether the report's query polls again after this status. */
    const pollsAgain = (status: CalcStatus) =>
      (strategy.getRefetchConfig().refetchInterval as (query: Query) => number | false)({
        state: { data: status },
      } as Query) !== false;

    it.each(FAILED_REQUEST_ERRORS)(
      'given %s after a computing response then keeps the computing status and polls again',
      async (_kind, error) => {
        // Given
        const previous = mockComputingSocietyWideStatus();
        mockFetchSocietyWideCalculation.mockRejectedValue(error);

        // When
        const status = await strategy.execute(mockSocietyWideCalcParams(), metadata, previous);

        // Then
        expect(status).toEqual({ ...previous, failedPolls: 1 });
        expect(pollsAgain(status)).toBe(true);
      }
    );

    it('given failed polls in a row then the one after MAX_FAILED_POLLS ends with an error', async () => {
      // Given
      mockFetchSocietyWideCalculation.mockRejectedValue(new TypeError(NETWORK_ERROR_MESSAGE));
      let status: CalcStatus = mockComputingSocietyWideStatus();
      const statuses: CalcStatus['status'][] = [];

      // When
      for (let poll = 0; poll <= MAX_FAILED_POLLS; poll++) {
        status = await strategy.execute(mockSocietyWideCalcParams(), metadata, status);
        statuses.push(status.status);
      }

      // Then
      expect(statuses).toEqual(['pending', 'pending', 'pending', 'error']);
      expect(status.error?.message).toBe(NETWORK_ERROR_MESSAGE);
      expect(pollsAgain(status)).toBe(false);
    });

    it('given a computing response after failed polls then the count starts again', async () => {
      // Given
      const previous = mockComputingSocietyWideStatus({ failedPolls: MAX_FAILED_POLLS });
      mockFetchSocietyWideCalculation
        .mockResolvedValueOnce(mockSocietyWideComputingResponse())
        .mockRejectedValueOnce(new TypeError(NETWORK_ERROR_MESSAGE));

      // When
      const computing = await strategy.execute(mockSocietyWideCalcParams(), metadata, previous);
      const afterFailure = await strategy.execute(mockSocietyWideCalcParams(), metadata, computing);

      // Then
      expect(computing.failedPolls).toBeUndefined();
      expect(afterFailure.status).toBe('pending');
      expect(afterFailure.failedPolls).toBe(1);
    });

    it('given the first request fails then ends with an error at once', async () => {
      // Given
      mockFetchSocietyWideCalculation.mockRejectedValue(new TypeError(NETWORK_ERROR_MESSAGE));

      // When
      const status = await strategy.execute(mockSocietyWideCalcParams(), metadata);

      // Then
      expect(status.status).toBe('error');
      expect(status.error?.message).toBe(NETWORK_ERROR_MESSAGE);
    });

    it('given the API reports the calculation failed then ends with an error at once', async () => {
      // Given
      mockFetchSocietyWideCalculation.mockRejectedValue(FAILED_CALCULATION_ERROR);

      // When
      const status = await strategy.execute(
        mockSocietyWideCalcParams(),
        metadata,
        mockComputingSocietyWideStatus()
      );

      // Then
      expect(status.status).toBe('error');
      expect(status.error?.message).toBe(FAILED_CALCULATION_ERROR.message);
    });

    it.each(REFUSED_REQUEST_ERRORS)(
      'given the API answers %s then ends with an error at once',
      async (_kind, error) => {
        // Given
        mockFetchSocietyWideCalculation.mockRejectedValue(error);

        // When
        const status = await strategy.execute(
          mockSocietyWideCalcParams(),
          metadata,
          mockComputingSocietyWideStatus()
        );

        // Then
        expect(status.status).toBe('error');
        expect(status.error?.message).toBe(error.message);
      }
    );
  });

  describe('duration estimate', () => {
    it.each<[CalcParams['countryId'], string, number]>([
      ['uk', 'uk', THREE_MINUTES_MS],
      ['uk', 'country/england', THREE_MINUTES_MS],
      ['us', 'us', SIX_MINUTES_MS],
      ['us', 'state/ca', SIX_MINUTES_MS],
      ['us', 'congressional_district/CA-46', SIX_MINUTES_MS],
    ])(
      'given the default and a %s run on %s then progress follows the clock for the %i ms country estimate',
      async (countryId, region, countryEstimateMs) => {
        // Given - half of the country estimate has passed
        const params = mockSocietyWideCalcParams({ countryId, region, populationId: region });
        mockFetchSocietyWideCalculation.mockResolvedValue(mockSocietyWideComputingResponse());

        // When
        const result = await strategy.execute(params, startedAgo(countryEstimateMs / 2));

        // Then - no estimate attached
        expect(result.status).toBe('pending');
        expect(result.progress).toBeCloseTo(CLOCK_PROGRESS_AT_HALF_THE_TYPICAL_TIME, 1);
        expect(result).not.toHaveProperty('estimatedDurationMs');
      }
    );

    it.each<[CalcParams['countryId'], string, number]>([
      ['uk', 'uk', UK_REGION_SOCIETY_WIDE_DURATION_MS],
      ['uk', 'constituency/Sheffield Central', UK_REGION_SOCIETY_WIDE_DURATION_MS],
      ['us', 'us', US_SOCIETY_WIDE_DURATION_MS],
      ['us', 'state/ca', US_STATE_SOCIETY_WIDE_DURATION_MS],
      ['us', 'congressional_district/CA-46', US_DISTRICT_SOCIETY_WIDE_DURATION_MS],
    ])(
      'given estimateByRegion and a %s run on %s then progress follows the server’s clock for the %i ms region estimate',
      async (countryId, region, regionEstimateMs) => {
        // Given - the server submitted the job half of the region estimate ago; this
        // browser's saved start time is a whole estimate ago
        const params = mockSocietyWideCalcParams({
          countryId,
          region,
          populationId: region,
          estimateByRegion: true,
        });
        mockFetchSocietyWideCalculation.mockResolvedValue({
          ...mockSocietyWideComputingResponse(),
          elapsed_seconds: regionEstimateMs / 2 / 1000,
        });

        // When
        const result = await strategy.execute(params, startedAgo(regionEstimateMs));

        // Then
        expect(result.status).toBe('pending');
        expect(result.progress).toBeCloseTo(CLOCK_PROGRESS_AT_HALF_THE_TYPICAL_TIME, 1);
        expect(result.estimatedDurationMs).toBe(regionEstimateMs);
      }
    );

    it('given estimateByRegion and no region then estimates a nationwide run', async () => {
      // Given
      const params = mockSocietyWideCalcParams({ region: undefined, estimateByRegion: true });
      mockFetchSocietyWideCalculation.mockResolvedValue(mockSocietyWideComputingResponse());

      // When
      const result = await strategy.execute(params, startedAgo(0));

      // Then
      expect(result.estimatedDurationMs).toBe(US_SOCIETY_WIDE_DURATION_MS);
    });

    it('given a region without estimateByRegion then the transform ignores the region', () => {
      // When
      const result = strategy.transformResponseWithMetadata(
        mockSocietyWideComputingResponse(),
        startedAgo(SIX_MINUTES_MS / 2),
        'us',
        { region: 'state/ca' }
      );

      // Then
      expect(result.progress).toBeCloseTo(CLOCK_PROGRESS_AT_HALF_THE_TYPICAL_TIME, 1);
      expect(result).not.toHaveProperty('estimatedDurationMs');
    });

    it('given estimateByRegion and API stage fields then passes the run stage on', () => {
      // When
      const result = strategy.transformResponseWithMetadata(
        {
          ...mockSocietyWideComputingResponse(),
          stage: 'simulating',
          progress: 5,
          progress_max: 96,
          segments: { completed: 19, total: 20 },
        },
        startedAgo(1000),
        'us',
        { estimateByRegion: true }
      );

      // Then
      expect(result.runStage).toEqual({
        stage: 'simulating',
        floor: 5,
        max: 96,
        segments: { completed: 19, total: 20 },
      });
    });

    it('given API stage fields without estimateByRegion then the v2 status is unchanged', () => {
      // When
      const result = strategy.transformResponseWithMetadata(
        { ...mockSocietyWideComputingResponse(), stage: 'reform', progress: 67, progress_max: 96 },
        startedAgo(1000),
        'us'
      );

      // Then
      expect(result).not.toHaveProperty('runStage');
    });

    it('given the last poll went past the new stage then progress keeps the value shown', async () => {
      // Given - a US nationwide run held at the queued stage's 24% ceiling, a minute in
      const params = mockSocietyWideCalcParams({ estimateByRegion: true });
      const metadata = startedAgo(60_000);
      const previous = mockComputingSocietyWideStatus({
        progress: QUEUED_STAGE_MAX,
        runStage: {
          stage: 'queued',
          floor: 0,
          max: QUEUED_STAGE_MAX,
          submittedAt: metadata.startedAt,
        },
        metadata,
      });
      mockFetchSocietyWideCalculation.mockResolvedValue({
        ...mockSocietyWideComputingResponse(),
        stage: 'loading_data',
        progress: 3,
        progress_max: 4,
      });

      // When - this poll reports the data loading, at 3–4%
      const result = await strategy.execute(params, metadata, previous);

      // Then
      expect(result.progress).toBe(QUEUED_STAGE_MAX);
    });

    it('given the last poll is of another run then its progress does not carry over', async () => {
      // Given - the run failed and was tried again a second ago
      const params = mockSocietyWideCalcParams({ estimateByRegion: true });
      const previous = mockComputingSocietyWideStatus({
        progress: 80,
        metadata: startedAgo(60_000),
      });
      mockFetchSocietyWideCalculation.mockResolvedValue(mockSocietyWideComputingResponse());

      // When
      const result = await strategy.execute(params, startedAgo(1_000), previous);

      // Then
      expect(result.progress).toBeLessThan(1);
    });

    it('given estimateByRegion and no API stage fields then there is no run stage', () => {
      // When
      const result = strategy.transformResponseWithMetadata(
        mockSocietyWideComputingResponse(),
        startedAgo(1000),
        'us',
        { estimateByRegion: true }
      );

      // Then
      expect(result).not.toHaveProperty('runStage');
    });
  });

  describe('getRefetchConfig', () => {
    it('given config requested then returns valid refetch configuration', () => {
      // When
      const config = strategy.getRefetchConfig();

      // Then
      expect(config).toHaveProperty('refetchInterval');
      expect(config).toHaveProperty('staleTime');
      expect(config.staleTime).toBe(Infinity);
    });

    it('given computing status then refetch interval is 1000ms', () => {
      // Given
      const config = strategy.getRefetchConfig();
      const mockQuery = {
        state: {
          data: { status: 'pending' },
        },
      } as any;

      // When
      const interval =
        typeof config.refetchInterval === 'function'
          ? config.refetchInterval(mockQuery)
          : config.refetchInterval;

      // Then
      expect(interval).toBe(STRATEGY_TEST_CONSTANTS.SOCIETY_WIDE_REFETCH_INTERVAL_MS);
    });

    it('given complete status then refetch interval is false', () => {
      // Given
      const config = strategy.getRefetchConfig();
      const mockQuery = {
        state: {
          data: { status: 'complete' },
        },
      } as any;

      // When
      const interval =
        typeof config.refetchInterval === 'function'
          ? config.refetchInterval(mockQuery)
          : config.refetchInterval;

      // Then
      expect(interval).toBe(false);
    });
  });

  describe('transformResponse', () => {
    it('given computing response then transforms to CalcStatus correctly', () => {
      // Given
      const apiResponse = mockSocietyWideComputingResponse();

      // When
      const result = strategy.transformResponse(apiResponse);

      // Then
      expect(result.status).toBe('pending');
      expect(result.queuePosition).toBe(apiResponse.queue_position);
      expect(result.metadata.calcType).toBe('societyWide');
    });

    it('given complete response then transforms to CalcStatus correctly', () => {
      // Given
      const apiResponse = mockSocietyWideCompleteResponse();

      // When
      const result = strategy.transformResponse(apiResponse);

      // Then
      expect(result.status).toBe('complete');
      expect(result.result).toBeDefined();
    });

    it('given error response then transforms to CalcStatus correctly', () => {
      // Given
      const apiResponse = mockSocietyWideErrorResponse();

      // When
      const result = strategy.transformResponse(apiResponse);

      // Then
      expect(result.status).toBe('error');
      expect(result.error).toBeDefined();
    });
  });

  describe('transformResponseWithMetadata', () => {
    it('given computing response with US country then progress follows the clock', () => {
      // Given
      const apiResponse = mockSocietyWideComputingResponse();
      const metadata = {
        calcId: 'test-report',
        calcType: 'societyWide' as const,
        targetType: 'report' as const,
        startedAt: Date.now() - 60000, // Started 1 minute ago
      };

      // When
      const result = strategy.transformResponseWithMetadata(apiResponse, metadata, 'us');

      // Then
      expect(result.status).toBe('pending');
      expect(result.progress).toBeDefined();
      expect(result.progress).toBeGreaterThan(0);
      // 1 minute of a 6-minute estimate: a sixth of 85%
      expect(result.progress).toBeCloseTo(14.17, 1);
    });

    it('given computing response with UK country then uses UK duration estimate', () => {
      // Given
      const apiResponse = mockSocietyWideComputingResponse();
      const metadata = {
        calcId: 'test-report',
        calcType: 'societyWide' as const,
        targetType: 'report' as const,
        startedAt: Date.now() - 90000, // Started 1.5 minutes ago
      };

      // When
      const result = strategy.transformResponseWithMetadata(apiResponse, metadata, 'uk');

      // Then
      expect(result.status).toBe('pending');
      expect(result.progress).toBeDefined();
      // 1.5 minutes of a 3-minute estimate: half of 85%
      expect(result.progress).toBeCloseTo(CLOCK_PROGRESS_AT_HALF_THE_TYPICAL_TIME, 1);
    });

    it('given computing response with unknown country then uses default duration', () => {
      // Given
      const apiResponse = mockSocietyWideComputingResponse();
      const metadata = {
        calcId: 'test-report',
        calcType: 'societyWide' as const,
        targetType: 'report' as const,
        startedAt: Date.now() - 60000, // Started 1 minute ago
      };

      // When
      const result = strategy.transformResponseWithMetadata(apiResponse, metadata, 'ca');

      // Then
      expect(result.status).toBe('pending');
      expect(result.progress).toBeDefined();
      // Uses default (6 minutes for US): a sixth of 85%
      expect(result.progress).toBeCloseTo(14.17, 1);
    });

    it('given computing response with no country then uses default duration', () => {
      // Given
      const apiResponse = mockSocietyWideComputingResponse();
      const metadata = {
        calcId: 'test-report',
        calcType: 'societyWide' as const,
        targetType: 'report' as const,
        startedAt: Date.now() - 150000, // Started 2.5 minutes ago
      };

      // When
      const result = strategy.transformResponseWithMetadata(apiResponse, metadata);

      // Then
      expect(result.status).toBe('pending');
      expect(result.progress).toBeDefined();
      // Uses default (6 minutes for US): 2.5 minutes of 6 is 35.42% on the clock
      expect(result.progress).toBeCloseTo(35.42, 1);
    });

    it('given long-running calculation then progress slows toward 95% without reaching it', () => {
      // Given
      const apiResponse = mockSocietyWideComputingResponse();
      const metadata = {
        calcId: 'test-report',
        calcType: 'societyWide' as const,
        targetType: 'report' as const,
        startedAt: Date.now() - 600000, // Started 10 minutes ago (longer than estimate)
      };

      // When
      const result = strategy.transformResponseWithMetadata(apiResponse, metadata, 'us');

      // Then - 85% at 6 minutes, then easing toward 95%
      expect(result.status).toBe('pending');
      expect(result.progress).toBeCloseTo(89.87, 1);
    });

    it('given just-started calculation then shows low progress', () => {
      // Given
      const apiResponse = mockSocietyWideComputingResponse();
      const metadata = {
        calcId: 'test-report',
        calcType: 'societyWide' as const,
        targetType: 'report' as const,
        startedAt: Date.now() - 1000, // Started 1 second ago
      };

      // When
      const result = strategy.transformResponseWithMetadata(apiResponse, metadata, 'us');

      // Then
      expect(result.status).toBe('pending');
      expect(result.progress).toBeDefined();
      expect(result.progress).toBeLessThan(1);
    });

    it('given complete response then returns complete status without progress', () => {
      // Given
      const apiResponse = mockSocietyWideCompleteResponse();
      const metadata = {
        calcId: 'test-report',
        calcType: 'societyWide' as const,
        targetType: 'report' as const,
        startedAt: Date.now() - 60000,
      };

      // When
      const result = strategy.transformResponseWithMetadata(apiResponse, metadata, 'us');

      // Then
      expect(result.status).toBe('complete');
      expect(result.progress).toBeUndefined();
      expect(result.result).toBeDefined();
    });
  });

  describe('the server’s measured times', () => {
    /** When the browser receives the tests' answers. */
    const ANSWER_RECEIVED_AT = Date.UTC(2026, 11, 1, 12, 0, 0);

    /** A run first requested from this browser `elapsedMs` before the answer. */
    const requestedBeforeAnswer = (elapsedMs: number) => ({
      calcId: 'test-report',
      calcType: 'societyWide' as const,
      targetType: 'report' as const,
      startedAt: ANSWER_RECEIVED_AT - elapsedMs,
    });

    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(ANSWER_RECEIVED_AT);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('given estimateByRegion and no server time yet then progress counts nothing from the browser’s clock', () => {
      // Given - the report's saved request time is an hour old, but the job was just submitted
      const staleStart = requestedBeforeAnswer(60 * 60_000);

      // When - the answer that submits the job carries no server times
      const result = strategy.transformResponseWithMetadata(
        mockSocietyWideComputingResponse(),
        staleStart,
        'us',
        { estimateByRegion: true }
      );

      // Then
      expect(result.progress).toBe(0);
    });

    it('given a stale start then the first poll with the server’s time starts inside its stage', () => {
      // Given - a saved request time an hour old; the answer that submitted the job had no server times
      const staleStart = requestedBeforeAnswer(60 * 60_000);
      const submittingPoll = strategy.transformResponseWithMetadata(
        mockSocietyWideComputingResponse(),
        staleStart,
        'us',
        { estimateByRegion: true }
      );
      vi.setSystemTime(ANSWER_RECEIVED_AT + 2_000);

      // When - the next answer has a measured queued stage, 2 s in
      const result = strategy.transformResponseWithMetadata(
        { ...mockSocietyWideComputingResponse(), ...MEASURED_QUEUED_RESPONSE_FIELDS },
        staleStart,
        'us',
        { estimateByRegion: true },
        submittingPoll
      );

      // Then - not the hour's 95% by the browser's clock
      expect(result.progress).toBeCloseTo(MEASURED_QUEUED_PROGRESS_AFTER_2_S, 1);
    });

    it('given the server replaced the job then the bar and elapsed time follow the new job', () => {
      // Given - 600 s into a measured run, its bar at 86%
      const metadata = requestedBeforeAnswer(600_000);
      const previous = mockComputingSocietyWideStatus({
        progress: 86,
        runStage: {
          stage: 'simulating',
          floor: MEASURED_STAGE_FLOOR,
          max: MEASURED_STAGE_MAX,
          submittedAt: ANSWER_RECEIVED_AT - 600_000,
          stageStartedAt: ANSWER_RECEIVED_AT - 300_000,
          stageExpectedMs: MEASURED_STAGE_EXPECTED_MS,
          expectedDurationMs: MEASURED_RUN_EXPECTED_MS,
        },
        metadata,
      });

      // When - API v1 submitted a new job, queued for 1 s
      const result = strategy.transformResponseWithMetadata(
        {
          ...mockSocietyWideComputingResponse(),
          stage: 'queued',
          progress: 0,
          progress_max: 1,
          elapsed_seconds: 1,
          stage_elapsed_seconds: 1,
        },
        metadata,
        'us',
        { estimateByRegion: true },
        previous
      );

      // Then
      expect(result.runStage?.submittedAt).toBe(ANSWER_RECEIVED_AT - 1_000);
      expect(result.progress).toBeLessThanOrEqual(1);
    });

    it('given a second tab’s first poll without the stage fields then the bar keeps to the next poll’s stage', () => {
      // Given - 400 s into a run that typically takes 300 s, stuck loading its data;
      // this tab's first poll lost the stage fields on the way
      const metadata = requestedBeforeAnswer(1_000);
      const firstPoll = strategy.transformResponseWithMetadata(
        {
          ...mockSocietyWideComputingResponse(),
          elapsed_seconds: 400,
          stage_elapsed_seconds: 380,
          stage_expected_seconds: 40,
          expected_duration_seconds: MEASURED_RUN_EXPECTED_MS / 1000,
          expected_duration_p90_seconds: MEASURED_RUN_P90_MS / 1000,
        },
        metadata,
        'us',
        { estimateByRegion: true }
      );
      vi.setSystemTime(ANSWER_RECEIVED_AT + 2_000);

      // When - the next poll reports loading the data, 2–9%
      const result = strategy.transformResponseWithMetadata(
        {
          ...mockSocietyWideComputingResponse(),
          stage: 'loading_data',
          progress: 2,
          progress_max: 9,
          elapsed_seconds: 402,
          stage_elapsed_seconds: 382,
          stage_expected_seconds: 40,
          expected_duration_seconds: MEASURED_RUN_EXPECTED_MS / 1000,
          expected_duration_p90_seconds: MEASURED_RUN_P90_MS / 1000,
        },
        metadata,
        'us',
        { estimateByRegion: true },
        firstPoll
      );

      // Then - inside the stage, not held at the whole run's 88%
      expect(result.progress).toBeLessThanOrEqual(9);
    });

    it('given estimateByRegion and a measured plan then the run stage carries its times by the browser clock', () => {
      // When
      const result = strategy.transformResponseWithMetadata(
        { ...mockSocietyWideComputingResponse(), ...MEASURED_SIMULATING_RESPONSE_FIELDS },
        requestedBeforeAnswer(1_000),
        'us',
        { estimateByRegion: true }
      );

      // Then
      expect(result.runStage).toEqual({
        stage: 'simulating',
        floor: MEASURED_STAGE_FLOOR,
        max: MEASURED_STAGE_MAX,
        submittedAt: ANSWER_RECEIVED_AT - 150_000,
        stageStartedAt: ANSWER_RECEIVED_AT - 120_000,
        stageExpectedMs: MEASURED_STAGE_EXPECTED_MS,
        expectedDurationMs: MEASURED_RUN_EXPECTED_MS,
        expectedDurationP90Ms: MEASURED_RUN_P90_MS,
      });
    });

    it('given a measured stage then progress at the poll follows the stage’s typical length', () => {
      // Given - the stage has run for its typical length; this browser asked a second ago
      const response = {
        ...mockSocietyWideComputingResponse(),
        ...MEASURED_SIMULATING_RESPONSE_FIELDS,
        stage_elapsed_seconds: MEASURED_STAGE_EXPECTED_MS / 1000,
      };

      // When
      const result = strategy.transformResponseWithMetadata(
        response,
        requestedBeforeAnswer(1_000),
        'us',
        { estimateByRegion: true }
      );

      // Then
      expect(result.progress).toBeCloseTo(MEASURED_STAGE_PROGRESS_AT_ITS_LENGTH, 1);
    });

    it('given an earlier poll of the run measured an earlier submission then it is kept', () => {
      // Given - the last poll's answer arrived sooner after the server sent it
      const metadata = requestedBeforeAnswer(1_000);
      const previous = mockComputingSocietyWideStatus({
        progress: MEASURED_STAGE_FLOOR,
        runStage: { stage: 'simulating', submittedAt: ANSWER_RECEIVED_AT - 150_400 },
        metadata,
      });

      // When
      const result = strategy.transformResponseWithMetadata(
        { ...mockSocietyWideComputingResponse(), ...DEFAULT_PLAN_SIMULATING_RESPONSE_FIELDS },
        metadata,
        'us',
        { estimateByRegion: true },
        previous
      );

      // Then
      expect(result.runStage?.submittedAt).toBe(ANSWER_RECEIVED_AT - 150_400);
    });

    it('given a poll without the server’s elapsed time then the run keeps its submission time', () => {
      // Given
      const metadata = requestedBeforeAnswer(1_000);
      const previous = mockComputingSocietyWideStatus({
        progress: MEASURED_STAGE_FLOOR,
        runStage: { stage: 'simulating', submittedAt: ANSWER_RECEIVED_AT - 150_000 },
        metadata,
      });

      // When - this answer carries the stage alone
      const result = strategy.transformResponseWithMetadata(
        {
          ...mockSocietyWideComputingResponse(),
          stage: 'simulating',
          progress: 5,
          progress_max: 96,
        },
        metadata,
        'us',
        { estimateByRegion: true },
        previous
      );

      // Then
      expect(result.runStage?.submittedAt).toBe(ANSWER_RECEIVED_AT - 150_000);
    });

    it('given a poll that reports no stage then the bar stays on the run’s last measured stage', () => {
      // Given - a poll 200 s into the measured stage; this browser asked a second ago
      const metadata = requestedBeforeAnswer(1_000);
      const measuredPoll = strategy.transformResponseWithMetadata(
        {
          ...mockSocietyWideComputingResponse(),
          ...MEASURED_SIMULATING_RESPONSE_FIELDS,
          elapsed_seconds: 280,
          stage_elapsed_seconds: 200,
        },
        metadata,
        'us',
        { estimateByRegion: true }
      );
      vi.setSystemTime(ANSWER_RECEIVED_AT + 2_000);

      // When - the next answer has the server's times but not the stage or its range
      const result = strategy.transformResponseWithMetadata(
        {
          ...mockSocietyWideComputingResponse(),
          elapsed_seconds: 282,
          stage_elapsed_seconds: 202,
          stage_expected_seconds: MEASURED_STAGE_EXPECTED_MS / 1000,
          expected_duration_seconds: MEASURED_RUN_EXPECTED_MS / 1000,
          expected_duration_p90_seconds: MEASURED_RUN_P90_MS / 1000,
        },
        metadata,
        'us',
        { estimateByRegion: true },
        measuredPoll
      );

      // Then - 10 + 79 × (202 / 240 × 85) / 95 ≈ 69.5, not the whole run's clock
      // (282 of 300 s, about 80%)
      expect(result.progress).toBeCloseTo(69.49, 1);
    });

    it('given a poll without the plan’s figures then the run keeps its 90th percentile', () => {
      // Given - a poll in the measured stage
      const metadata = requestedBeforeAnswer(1_000);
      const measuredPoll = strategy.transformResponseWithMetadata(
        { ...mockSocietyWideComputingResponse(), ...MEASURED_SIMULATING_RESPONSE_FIELDS },
        metadata,
        'us',
        { estimateByRegion: true }
      );
      vi.setSystemTime(ANSWER_RECEIVED_AT + 2_000);

      // When - the worker reports a stage the plan lacks: the stage and elapsed times alone
      const result = strategy.transformResponseWithMetadata(
        {
          ...mockSocietyWideComputingResponse(),
          stage: 'outputs',
          elapsed_seconds: 152,
          stage_elapsed_seconds: 1,
        },
        metadata,
        'us',
        { estimateByRegion: true },
        measuredPoll
      );

      // Then
      expect(result.runStage?.expectedDurationP90Ms).toBe(MEASURED_RUN_P90_MS);
    });

    it('given the last poll is of another run then its submission time does not carry over', () => {
      // Given - the run failed and was tried again
      const previous = mockComputingSocietyWideStatus({
        progress: 80,
        runStage: { stage: 'simulating', submittedAt: ANSWER_RECEIVED_AT - 600_000 },
        metadata: requestedBeforeAnswer(700_000),
      });

      // When
      const result = strategy.transformResponseWithMetadata(
        { ...mockSocietyWideComputingResponse(), ...DEFAULT_PLAN_SIMULATING_RESPONSE_FIELDS },
        requestedBeforeAnswer(1_000),
        'us',
        { estimateByRegion: true },
        previous
      );

      // Then
      expect(result.runStage?.submittedAt).toBe(ANSWER_RECEIVED_AT - 150_000);
    });
  });
});
