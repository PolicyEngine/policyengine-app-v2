import { useCalibrationMatches } from '@/components/flagship/CalibrationMatches';
import { trackRecordPrograms, useModelTrackRecord } from '@/components/flagship/ValidationPanel';
import type { LiveValidation } from '@/libs/flagship/reportValidation';

/** Stub: the checks as the report pages ran them before. */
export function useReportLiveValidation(
  changedPaths: string[] | null | undefined,
  region: string | null | undefined,
  countryId: string | undefined
) {
  const paths = changedPaths ?? [];
  const trackRecord = useModelTrackRecord(paths, countryId);
  const calibration = useCalibrationMatches(paths, region, countryId);
  const live: LiveValidation = { calibration, programs: trackRecordPrograms(trackRecord) };
  return { trackRecord, calibration, live };
}
