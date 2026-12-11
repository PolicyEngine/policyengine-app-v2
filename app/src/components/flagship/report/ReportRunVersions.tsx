import type { V2ListedRun } from '@/api/v2ReportRuns';
import { TRIMMED_TO_LETTERS } from '@/components/flagship/report/coverText';
import { Text } from '@/components/ui';
import { colors, typography } from '@/designTokens';
import { runDateText, runVersionsText, type RunVersions } from '@/libs/flagship/reportRunVersions';

/** The run a report page shows, as its versions sentence reads it. */
export type ShownRun = RunVersions & {
  id: string;
  status: V2ListedRun['status'];
  created_at: string;
  completed_at: string | null;
};

interface ReportRunVersionsProps {
  countryId: string;
  shownRun: ShownRun;
  /**
   * What it is drawn on: an economy report's dark cover (the default), or
   * the page itself, under a household report's heading.
   */
  tone?: 'cover' | 'page';
}

/**
 * Under a report's heading: which versions of the model calculated the
 * results shown, and when. A report's other runs are listed in its "Run
 * history" tab (ReportRunHistory), which a report with more than one run has.
 */
export default function ReportRunVersions({
  countryId,
  shownRun,
  tone = 'cover',
}: ReportRunVersionsProps) {
  const versions = runVersionsText(shownRun, countryId);
  const calculatedOn = runDateText(shownRun.completed_at ?? shownRun.created_at, countryId);
  return (
    <Text
      style={{
        // Trimmed to its letters in a cover, as every line of a cover is.
        ...(tone === 'cover' ? TRIMMED_TO_LETTERS : {}),
        margin: 0,
        color: tone === 'cover' ? colors.primary[100] : colors.text.secondary,
        fontSize: typography.fontSize.xs,
      }}
    >
      {versions
        ? `Calculated with ${versions} on ${calculatedOn}`
        : `Calculated on ${calculatedOn}`}
    </Text>
  );
}
