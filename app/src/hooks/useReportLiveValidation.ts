import { useCalibrationMatches } from '@/components/flagship/CalibrationMatches';
import { trackRecordPrograms, useModelTrackRecord } from '@/components/flagship/ValidationPanel';
import type { LiveValidation } from '@/libs/flagship/reportValidation';

/** Neither check has an answer: the pin waits. */
const UNSETTLED: LiveValidation = { calibration: undefined, programs: undefined };

/**
 * A report's live validation: the scorecard's track record and the
 * calibration matches for the parameters its reform changes, as the
 * validation panel shows them and the validation pin keeps them.
 *
 * The changes come from the reform policy, so they can arrive after the
 * report. `changedPaths` is undefined until they are known: both checks
 * then wait, as for an unknown country, so neither answers for no changes
 * (an answer the pin would keep, and one each check would hold until the
 * real paths' answer replaced it). When the changes cannot be read
 * (`null`), the panel shows the checks for none, but `live` never settles,
 * so nothing is pinned.
 */
export function useReportLiveValidation(
  changedPaths: string[] | null | undefined,
  region: string | null | undefined,
  countryId: string | undefined
) {
  const paths = changedPaths ?? [];
  const checkedCountry = changedPaths === undefined ? undefined : countryId;
  const trackRecord = useModelTrackRecord(paths, checkedCountry);
  const calibration = useCalibrationMatches(paths, region, checkedCountry);
  const live: LiveValidation =
    changedPaths === null ? UNSETTLED : { calibration, programs: trackRecordPrograms(trackRecord) };
  return { trackRecord, calibration, live };
}
