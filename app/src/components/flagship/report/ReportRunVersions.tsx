import type { V2ListedRun } from '@/api/v2ReportRuns';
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
}

/**
 * A link to a run's page path: opened in this tab through the app's
 * router (`onOpen`), or, with a modifier key, wherever the browser opens it.
 */
export function RunLink({
  href,
  onOpen,
  children,
}: {
  href: string;
  onOpen: ((href: string) => void) | undefined;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      onClick={(event) => {
        if (onOpen && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
          event.preventDefault();
          onOpen(href);
        }
      }}
      style={{ color: 'inherit', textDecoration: 'underline' }}
    >
      {children}
    </a>
  );
}

/**
 * Under a report's heading: which versions of the model calculated the
 * results shown, and when. A report's other runs are listed in its "Run
 * history" tab (ReportRunHistory), which a report with more than one run has.
 */
export default function ReportRunVersions({ countryId, shownRun }: ReportRunVersionsProps) {
  const versions = runVersionsText(shownRun, countryId);
  const calculatedOn = runDateText(shownRun.completed_at ?? shownRun.created_at, countryId);
  return (
    <Text style={{ margin: 0, color: colors.primary[100], fontSize: typography.fontSize.xs }}>
      {versions
        ? `Calculated with ${versions} on ${calculatedOn}`
        : `Calculated on ${calculatedOn}`}
    </Text>
  );
}
