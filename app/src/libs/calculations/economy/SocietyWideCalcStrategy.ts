import { Query } from '@tanstack/react-query';
import {
  EconomyCalculationError,
  failedCalculationOf,
  fetchSocietyWideCalculation,
  SocietyWideCalculationParams,
  SocietyWideCalculationResponse,
} from '@/api/societyWideCalculation';
import { getDurationForCountry, getDurationForRegion } from '@/constants/calculationDurations';
import { CalcMetadata, CalcParams, CalcStatus, RunStage } from '@/types/calculation';
import { MAX_FAILED_POLLS } from '../polledRun';
import {
  hasServerTime,
  highestProgressAtPoll,
  isLaterJob,
  runProgressStateOf,
  runStageAtPoll,
  serverRunTimingOf,
} from '../runProgress';
import { CalcExecutionStrategy, RefetchConfig } from '../strategies/types';

/** How often a society-wide run that is still computing is polled. */
export const SOCIETY_WIDE_POLL_INTERVAL_MS = 1000;

/** How a caller wants the run's duration estimated. */
export interface DurationEstimateOptions {
  /** Estimate from the region (v3). Off by default: the country estimate applies. */
  estimateByRegion?: boolean;
  /** The region as sent to the API, e.g. 'state/ca'; read only with estimateByRegion. */
  region?: string;
}

/**
 * Whether an economy request's error is a failed request, which a computing
 * run outlasts because its job may still run on the server: a network
 * error, or a 5xx that is not a calculation the Public API reports as failed
 * (failedCalculationOf), such as a gateway's 502 page or the 502 and 504 the
 * calculator's route writes when the Public API cannot be reached or does
 * not answer in time. A failed calculation, and a refusal such as a 404 or a
 * 422, are the run's answer instead.
 */
function isFailedRequest(error: unknown): boolean {
  if (failedCalculationOf(error)) {
    return false;
  }
  return !(error instanceof EconomyCalculationError) || error.status >= 500;
}

/**
 * Strategy for executing society-wide calculations
 * Uses server-side polling with checkpointed state
 */
export class SocietyWideCalcStrategy implements CalcExecutionStrategy {
  /**
   * Execute a society-wide calculation
   * Makes direct API call - server manages state and queuing
   *
   * A computing run outlasts MAX_FAILED_POLLS failed requests in a row
   * (isFailedRequest), as pollRun's runs do: it keeps `previous`, its last
   * computing status, and fails on the next failed request after these. A
   * first request that fails, with no `previous`, fails at once.
   *
   * @param previous - The run's status from its last poll, as the query
   *   cache holds it; none for a run's first request.
   */
  async execute(
    params: CalcParams,
    metadata: CalcMetadata,
    previous?: CalcStatus
  ): Promise<CalcStatus> {
    try {
      // Pass the region value AS-IS to the API (NO prefix stripping)
      // For UK: includes prefix like "constituency/Sheffield Central" or "country/england"
      // For US: includes prefix like "state/ca" for state-level reports
      // For National: just country code like "uk" or "us"
      const apiRegion = params.region || params.countryId;

      // Build API parameters - use year from params
      const apiParams: SocietyWideCalculationParams = {
        region: apiRegion,
        time_period: params.year,
      };

      // Call society-wide calculation API
      const response = await fetchSocietyWideCalculation(
        params.countryId,
        params.policyIds.reform || params.policyIds.baseline,
        params.policyIds.baseline,
        apiParams
      );

      // Transform to unified status with provided metadata
      return this.transformResponseWithMetadata(
        response,
        metadata,
        params.countryId,
        { estimateByRegion: params.estimateByRegion, region: apiRegion },
        previous
      );
    } catch (error) {
      const failedPolls = (previous?.failedPolls ?? 0) + 1;
      if (
        previous?.status === 'pending' &&
        failedPolls <= MAX_FAILED_POLLS &&
        isFailedRequest(error)
      ) {
        console.warn(
          `[SocietyWideCalcStrategy.execute] Poll failed (${failedPolls} of ${MAX_FAILED_POLLS} in a row); polling again:`,
          error
        );
        return { ...previous, failedPolls };
      }
      console.error('[SocietyWideCalcStrategy.execute] Calculation failed:', error);
      const errorMessage =
        error instanceof Error ? error.message : 'Society-wide calculation failed';
      return {
        status: 'error',
        error: {
          code: 'SOCIETY_WIDE_CALC_FAILED',
          message: errorMessage,
          retryable: true,
        },
        metadata,
      };
    }
  }

  /**
   * Get refetch configuration for society-wide calculations
   * Polls every 1 second while computing, including after a failed poll
   * that execute outlasts, and stops when complete/error
   */
  getRefetchConfig(): RefetchConfig {
    return {
      refetchInterval: (query: Query) => {
        const data = query.state.data as CalcStatus | undefined;

        // Continue polling only if status is computing
        return data?.status === 'pending' ? SOCIETY_WIDE_POLL_INTERVAL_MS : false;
      },
      staleTime: Infinity, // Results don't go stale
    };
  }

  /**
   * Transform society-wide API response with provided metadata
   *
   * A computing run's progress is the highest value its bar has reached by
   * this poll (highestProgressAtPoll): its stage's progress over the
   * stage's typical length when the server measured it, else the clock
   * since the run started, held inside the stage the API reports; never
   * below the value `previous` kept for the same run. With
   * estimateByRegion (app v3), it is 0 until the server's time arrives.
   *
   * @param estimate - Opt-in (v3): with estimateByRegion, progress follows the
   *   region estimate and pending statuses carry estimatedDurationMs. Without
   *   it, the country estimate applies and no estimatedDurationMs is set.
   * @param previous - The run's status from its last poll, as the query
   *   cache holds it; none for a run's first request.
   */
  transformResponseWithMetadata(
    apiResponse: unknown,
    metadata: CalcMetadata,
    countryId?: string,
    estimate: DurationEstimateOptions = {},
    previous?: CalcStatus
  ): CalcStatus {
    const response = apiResponse as SocietyWideCalculationResponse;

    // Map computing status from API to pending status in CalcStatus
    if (response.status === 'computing') {
      const receivedAt = Date.now();
      const estimatedDuration = this.getEstimatedDuration(countryId, estimate);
      const previousRun = runProgressStateOf(previous);
      // The stage this poll reports, completed from the same run's last poll.
      const runStage = estimate.estimateByRegion
        ? runStageAtPoll(
            this.getRunStage(response, receivedAt),
            previousRun?.startedAt === metadata.startedAt ? previousRun.runStage : undefined
          )
        : undefined;
      // App v3's bars (v3 is estimateByRegion's caller) wait for the server's
      // time. Before it, nothing counts from the browser's clock, whose start,
      // such as a report's saved request time, can be stale: the progress is
      // 0. The last poll counts toward the highest value only for the same
      // job: not one from before the server's time, nor an earlier job the
      // server replaced (isLaterJob).
      const waitsForServerTime = estimate.estimateByRegion === true;
      const previousOfThisJob =
        (waitsForServerTime && !hasServerTime(previousRun?.runStage)) ||
        isLaterJob(runStage?.submittedAt, previousRun?.runStage?.submittedAt)
          ? undefined
          : previousRun;
      const progress =
        waitsForServerTime && !hasServerTime(runStage)
          ? 0
          : highestProgressAtPoll(
              { startedAt: metadata.startedAt, runStage },
              previousOfThisJob,
              receivedAt,
              { expectedMs: estimatedDuration }
            );

      return {
        status: 'pending',
        progress,
        ...(estimate.estimateByRegion && { estimatedDurationMs: estimatedDuration }),
        ...(runStage && { runStage }),
        queuePosition: response.queue_position,
        message: this.getComputingMessage(response.queue_position),
        metadata,
      };
    }

    // Map complete status
    if (response.status === 'ok' && response.result) {
      return {
        status: 'complete',
        result: response.result,
        metadata,
      };
    }

    // Map error status
    return {
      status: 'error',
      error: {
        code: 'SOCIETY_WIDE_CALC_ERROR',
        message: response.error || 'Society-wide calculation failed',
        retryable: true,
      },
      metadata,
    };
  }

  /**
   * Transform society-wide API response to unified CalcStatus (legacy - uses default metadata)
   */
  transformResponse(apiResponse: unknown): CalcStatus {
    const metadata: CalcMetadata = {
      calcId: '',
      calcType: 'societyWide' as const,
      targetType: 'report' as const,
      startedAt: Date.now(),
    };
    return this.transformResponseWithMetadata(apiResponse, metadata);
  }

  /**
   * The API's stage fields and the server's measured times, when it reports
   * any, for an answer that arrived at `receivedAt`
   */
  private getRunStage(
    response: SocietyWideCalculationResponse,
    receivedAt: number
  ): RunStage | undefined {
    const runStage: RunStage = serverRunTimingOf(response, receivedAt);
    if (typeof response.stage === 'string') {
      runStage.stage = response.stage;
    }
    if (typeof response.progress === 'number' && typeof response.progress_max === 'number') {
      runStage.floor = response.progress;
      runStage.max = Math.max(response.progress, response.progress_max);
    }
    if (response.segments) {
      runStage.segments = response.segments;
    }
    return Object.keys(runStage).length > 0 ? runStage : undefined;
  }

  /**
   * Get human-readable message for computing state
   */
  private getComputingMessage(queuePosition?: number): string {
    if (queuePosition !== undefined && queuePosition > 0) {
      return `In queue (position ${queuePosition})...`;
    }
    return 'Running society-wide calculation...';
  }

  /**
   * Get estimated duration for society-wide calculations based on country,
   * or on country and region when the caller opts in
   * Uses shared constants from calculationDurations
   */
  private getEstimatedDuration(countryId?: string, estimate: DurationEstimateOptions = {}): number {
    return estimate.estimateByRegion
      ? getDurationForRegion(countryId || 'us', estimate.region)
      : getDurationForCountry(countryId || 'us');
  }
}
