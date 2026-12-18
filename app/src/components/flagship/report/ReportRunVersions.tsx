import { Text } from '@/components/ui';
import { colors, typography } from '@/designTokens';
import { runDetailsParts, type RunDetails } from '@/libs/flagship/reportRunVersions';

interface ReportRunVersionsProps {
  countryId: string;
  shownRun: RunDetails;
}

/**
 * Under a household report's heading: the .py version that calculated the
 * results shown, and the day, as an economy report's cover gives them after
 * its place and year ("policyengine.py v. 6.25.2 · Calculated Dec. 16,
 * 2026"). A report's other runs are listed in its "Run history" tab
 * (ReportRunHistory), which a report with more than one run has.
 */
export default function ReportRunVersions({ countryId, shownRun }: ReportRunVersionsProps) {
  return (
    <Text
      style={{
        margin: 0,
        color: colors.text.secondary,
        fontSize: typography.fontSize.xs,
      }}
    >
      {runDetailsParts(shownRun, countryId).join(' · ')}
    </Text>
  );
}
