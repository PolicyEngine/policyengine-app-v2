import type { ReactNode } from 'react';
import {
  CalibrationMatchSection,
  hasCalibrationDiagnostics,
  type CalibrationPin,
} from '@/components/flagship/CalibrationMatches';
import {
  RelatedReformEstimates,
  ScorecardCoverage,
  splitScorecardRows,
  useScorecardComparisons,
  type ScorecardComparisonsState,
} from '@/components/flagship/ScorecardComparisons';
import {
  NotComparable,
  ValidationCard,
  ValidationLoading,
  ValidationNote,
} from '@/components/flagship/ValidationDisplay';
import {
  BaselineComparisons,
  useReformReaders,
  type ModelTrackRecord,
} from '@/components/flagship/ValidationPanel';
import { Stack } from '@/components/ui';
import { spacing } from '@/designTokens';
import type { CalibrationMatches } from '@/libs/flagship/calibrationMatching';

export interface ReportValidationProps {
  countryId: string;
  /** The reform's parameter paths, to match against the scorecard. */
  paths: string[];
  /** The report's region ("us", "state/md"): baseline comparisons keep to its jurisdiction. */
  region?: string | null;
  calibration: CalibrationMatches | null | undefined;
  calibrationPin?: CalibrationPin;
  trackRecord: ModelTrackRecord;
  /** The report's own external estimates, e.g. a bill's fiscal note and third-party scores. */
  externalEstimates?: ReactNode;
  /** A line under the external estimates, e.g. where the bill's estimate came from. */
  externalEstimatesNote?: ReactNode;
  /**
   * What the report compares with, when not current law. External scores
   * assume current law, so the scorecard is marked not comparable.
   */
  baselineLabel?: string | null;
  /** The report runs current law alone: its cards speak of the report, not of a reform. */
  currentLawAlone?: boolean;
}

/**
 * How this reform's estimate compares with outside scores: the report's
 * own (a bill's fiscal note), then published scores of related reforms.
 * Without either, one plain line says so.
 */
function ExternalEstimates({
  estimates,
  note,
  scorecard,
  baselineLabel,
  currentLawAlone,
}: {
  estimates?: ReactNode;
  note?: ReactNode;
  scorecard: ScorecardComparisonsState;
  baselineLabel?: string | null;
  currentLawAlone: boolean;
}) {
  if (baselineLabel) {
    return (
      <ValidationCard id="external-estimates" title="External estimates">
        <NotComparable>
          External estimates assume current law. This report compares with {baselineLabel}.
        </NotComparable>
      </ValidationCard>
    );
  }
  const { reforms } = splitScorecardRows(scorecard);
  let fallback: ReactNode = null;
  if (!estimates && reforms.length === 0) {
    fallback =
      scorecard === undefined ? (
        <ValidationLoading label="Loading external estimates" />
      ) : scorecard === null ? (
        <ValidationNote>External estimates are temporarily unavailable.</ValidationNote>
      ) : (
        <ValidationNote>
          {`No external estimate is available for this ${currentLawAlone ? 'report' : 'reform'}.`}
        </ValidationNote>
      );
  }
  return (
    <ValidationCard id="external-estimates" title="External estimates">
      {estimates}
      {fallback}
      {note}
      {reforms.length > 0 && <RelatedReformEstimates rows={reforms} />}
      {scorecard && (scorecard.built || scorecard.unmappedCount > 0) && (
        <ScorecardCoverage result={scorecard} />
      )}
    </ValidationCard>
  );
}

const NO_PATHS: string[] = [];

/**
 * A report's validation, the same for every report: its estimate
 * against outside scores, then the model's baseline against the
 * official totals it is calibrated to and the published measures the
 * scorecard tracks.
 */
export default function ReportValidation({
  countryId,
  paths,
  region,
  calibration,
  calibrationPin,
  trackRecord,
  externalEstimates,
  externalEstimatesNote,
  baselineLabel,
  currentLawAlone = false,
}: ReportValidationProps) {
  // Against another baseline the scorecard is not shown, so it is not asked.
  const scorecardPaths = baselineLabel ? NO_PATHS : paths;
  const scorecard = useScorecardComparisons(countryId, scorecardPaths);
  const { baseline } = splitScorecardRows(scorecard);
  const readers = useReformReaders(countryId, scorecardPaths);
  return (
    <Stack style={{ gap: spacing.xl }}>
      <ExternalEstimates
        estimates={externalEstimates}
        note={externalEstimatesNote}
        scorecard={scorecard}
        baselineLabel={baselineLabel}
        currentLawAlone={currentLawAlone}
      />
      {hasCalibrationDiagnostics(countryId) ? (
        <CalibrationMatchSection
          matches={calibration}
          pin={calibrationPin}
          currentLawAlone={currentLawAlone}
        />
      ) : (
        // Calibration diagnostics cover the US and the UK only.
        <ValidationCard id="data-calibration" title="Data calibration">
          <ValidationNote>
            Calibration diagnostics are available for US and UK reports for now.
          </ValidationNote>
        </ValidationCard>
      )}
      <BaselineComparisons
        trackRecord={trackRecord}
        scorecardRows={scorecard === undefined ? undefined : scorecard === null ? null : baseline}
        baselineLabel={baselineLabel}
        reform={readers && { countryId, paths, readers, region }}
        countryId={countryId}
        currentLawAlone={currentLawAlone}
      />
    </Stack>
  );
}
