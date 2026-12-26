import type { HouseholdCalculationResult } from '@/api/householdCalculation';
import { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { CalcError } from './CalcError';
import { CalcMetadata } from './CalcMetadata';
import type { HouseholdCalculationData } from './household';

/**
 * Union type for all possible calculation results
 */
export type CalcResult =
  | SocietyWideReportOutput
  | HouseholdCalculationData
  | HouseholdCalculationResult;

/**
 * Calculation status values
 *
 * State lifecycle and purposes:
 *
 * 1. **initializing**: We don't know the calculation state yet
 *    - Purpose: Prevent premature "No output found" UI while determining actual state
 *    - When: Cache hasn't hydrated yet, or query is fetching for the first time
 *    - Why needed: Avoids race condition where hook renders before cache hydration completes,
 *      which would incorrectly show "No output found" for completed reports
 *    - UI: Show loading spinner (not "No output found")
 *    - Transitions to: Any other state once data is available
 *    - Example: User loads /report/123/overview → hook renders → cache hydrates → transitions to 'complete'
 *
 * 2. **idle**: We know for certain that no calculation has been started
 *    - Purpose: Indicate a calculation truly hasn't been initiated (not just "we don't know yet")
 *    - When: Page has loaded, data is available, but CalcOrchestrator was never called
 *    - Why different from initializing: This is a KNOWN state (we checked and found nothing),
 *      whereas initializing means we haven't checked yet
 *    - UI: Show "No output found" or "Start calculation" button
 *    - Transitions to: pending (when calculation starts)
 *    - Example: User creates a new report but doesn't trigger calculation yet
 *
 * 3. **pending**: Calculation is actively running or queued
 *    - Purpose: Show progress and prevent duplicate calculation requests
 *    - When: API is processing the calculation
 *    - UI: Show progress bar, queue position, estimated time
 *    - Transitions to: complete, error
 *    - Note: Matches Simulation.status='pending' and API status values
 *
 * 4. **complete**: Calculation finished successfully
 *    - Purpose: Display results to user
 *    - When: API returns results, or results are loaded from cache
 *    - UI: Show charts, tables, analysis
 *    - Transitions to: (terminal state - no further transitions)
 *
 * 5. **error**: Calculation failed
 *    - Purpose: Show error message and allow retry
 *    - When: API returns error, network failure, validation error
 *    - UI: Show error message, retry button
 *    - Transitions to: pending (on retry)
 */
export type CalcStatusValue = 'initializing' | 'idle' | 'pending' | 'complete' | 'error';

/**
 * Unified calculation status interface
 * Works for both economy and household calculations
 */
/**
 * A computing run's stage from the API. `floor` and `max` bound its
 * progress: the percent at which the stage starts, and the highest
 * percent before the next stage starts.
 *
 * It also carries the server's measured times, when the API sends them.
 * Times are by the browser's clock: when the poll's answer arrived, less
 * the server's elapsed time, so the browser's clock is never compared
 * with the server's.
 */
export interface RunStage {
  /** e.g. 'queued', 'loading_data', 'reform'; later API versions may add stages */
  stage?: string;
  floor?: number;
  max?: number;
  segments?: { completed: number; total: number };
  /** When the run's job was submitted (epoch ms, by the browser's clock). */
  submittedAt?: number;
  /** When the current stage started (epoch ms, by the browser's clock). */
  stageStartedAt?: number;
  /** The current stage's typical length (ms), when the run's plan was measured. */
  stageExpectedMs?: number;
  /** A run's typical length from submission (ms), when the run's plan was measured. */
  expectedDurationMs?: number;
  /** The 90th percentile of a run's length from submission (ms), when measured. */
  expectedDurationP90Ms?: number;
}

export interface CalcStatus {
  /**
   * Current status of the calculation
   * See CalcStatusValue type documentation for detailed state descriptions
   */
  status: CalcStatusValue;

  /** The terminal result/error has been saved to its backend resource. */
  persisted?: boolean;

  /**
   * Progress percentage (0-100)
   * For household: synthetic progress based on elapsed time
   * For economy: may be provided by server or undefined
   */
  progress?: number;

  /**
   * Human-readable status message
   */
  message?: string;

  /**
   * Queue position for economy calculations
   */
  queuePosition?: number;

  /**
   * Typical duration of this calculation in milliseconds, for time-based
   * progress. Set only for pending society-wide calculations whose caller
   * opted into the region estimate (CalcParams.estimateByRegion, v3).
   */
  estimatedDurationMs?: number;

  /**
   * The run's stage as the API reports it while computing, for v3 bars
   * (CalcParams.estimateByRegion). Absent when the API reports no stages.
   */
  runStage?: RunStage;

  /**
   * The calculation result (only present when status is 'complete')
   */
  result?: CalcResult;

  /**
   * Error information (only present when status is 'error')
   */
  error?: CalcError;

  /**
   * Failed polls in a row that a computing society-wide run has outlasted,
   * up to MAX_FAILED_POLLS; the status is otherwise the last computing one.
   * Absent once a poll is answered.
   */
  failedPolls?: number;

  /**
   * Metadata about this calculation
   */
  metadata: CalcMetadata;
}
