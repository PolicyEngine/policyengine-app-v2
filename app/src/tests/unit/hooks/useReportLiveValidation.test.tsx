import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { useReportLiveValidation } from '@/hooks/useReportLiveValidation';
import type { CalibrationMatches } from '@/libs/flagship/calibrationMatching';
import type { ScorecardMatches } from '@/libs/flagship/modelValidation';
import { isLiveValidationSettled, type LiveValidation } from '@/libs/flagship/reportValidation';

const mockCalibrationMatchesForPaths = vi.fn();
vi.mock('@/libs/flagship/calibrationMatching', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/calibrationMatching')>()),
  calibrationMatchesForPaths: (...args: unknown[]) => mockCalibrationMatchesForPaths(...args),
}));

const mockScorecardMatchesForPaths = vi.fn();
vi.mock('@/libs/flagship/modelValidation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/modelValidation')>()),
  scorecardMatchesForPaths: (...args: unknown[]) => mockScorecardMatchesForPaths(...args),
}));

const CTC_AMOUNT = 'gov.irs.credits.ctc.amount.base[0].amount';
const RELEASE_ID = 'release-2026-11';
const MODEL_VERSION = '1.500.0';

/** What the calibration check finds for the CTC change. */
const CTC_CALIBRATION = {
  releaseId: RELEASE_ID,
  geography: 'us',
  modelVersion: MODEL_VERSION,
  reachedCount: 1,
  matches: [],
} as unknown as CalibrationMatches;

/** What the scorecard finds for the CTC change. */
const CTC_TRACK_RECORD = {
  modelVersion: MODEL_VERSION,
  reachedCount: 1,
  programs: [{ program: 'ctc' }],
  rows: [],
} as unknown as ScorecardMatches;

describe('useReportLiveValidation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCalibrationMatchesForPaths.mockResolvedValue(CTC_CALIBRATION);
    mockScorecardMatchesForPaths.mockResolvedValue(CTC_TRACK_RECORD);
  });

  test('given the changes are still loading then neither check settles', async () => {
    // When: the reform policy has not answered.
    const { result } = renderHook(() => useReportLiveValidation(undefined, null, 'us'));

    // Then: nothing for the pin to keep.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(isLiveValidationSettled(result.current.live)).toBe(false);
  });

  test('given the changes arrive then the checks settle on them, never on no changes', async () => {
    // Given: every validation the page would hand the pin, render by render.
    const seen: LiveValidation[] = [];
    const { result, rerender } = renderHook(
      ({ changedPaths }: { changedPaths: string[] | undefined }) => {
        const validation = useReportLiveValidation(changedPaths, null, 'us');
        seen.push(validation.live);
        return validation;
      },
      { initialProps: { changedPaths: undefined as string[] | undefined } }
    );
    await new Promise((resolve) => setTimeout(resolve, 20));

    // When: the reform policy answers.
    rerender({ changedPaths: [CTC_AMOUNT] });

    // Then
    await waitFor(() => expect(isLiveValidationSettled(result.current.live)).toBe(true));
    const settled = seen.filter(isLiveValidationSettled);
    expect(settled.map((live) => live.calibration?.releaseId)).toEqual(
      settled.map(() => RELEASE_ID)
    );
    expect(settled.map((live) => live.programs)).toEqual(settled.map(() => ['ctc']));
  });

  test('given the changes cannot be read then the checks show none but never settle', async () => {
    // When: the reform policy failed to load.
    const { result } = renderHook(() => useReportLiveValidation(null, null, 'us'));

    // Then: the panel has its empty result; the pin has nothing to keep.
    await waitFor(() => expect(result.current.calibration).toBeTruthy());
    expect(result.current.calibration?.matches).toEqual([]);
    expect(isLiveValidationSettled(result.current.live)).toBe(false);
  });
});
