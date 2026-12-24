import { useId, useState } from 'react';
import { IconChevronDown, IconChevronRight } from '@tabler/icons-react';
import { reportPath, type FlagshipReportRecord } from '@/api/flagshipReportStore';
import { ReportRow } from '@/components/flagship/ReformReports';
import { Stack, Text, Title } from '@/components/ui';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { colors, spacing, typography } from '@/designTokens';
import { archiveFailureMessage, type ArchiveReport } from '@/hooks/useArchiveReport';
import type { CountryId } from '@/libs/countries';

const secondaryText = {
  margin: 0,
  fontSize: typography.fontSize.sm,
  color: colors.text.secondary,
} as const;

/**
 * The bottom of Your library: what its owner archived, closed at first,
 * and not there when nothing is archived. Its one group, "Reports", lists
 * archived reports, newest first, by title, as a reform's list of reports
 * draws them, each with Open and, when its reform is still saved, "Bring
 * back", which puts it back in that reform's list. A report whose reform
 * was deleted, or that was run without one, has no "Bring back": reports
 * are listed only under their reform. `query` is the page's search, which
 * matches titles.
 */
export default function ArchivedSection({
  countryId,
  query,
  reports,
  reformName,
  archive,
}: {
  countryId: CountryId;
  /** The page's search text. */
  query: string;
  /** The reader's archived reports. */
  reports: FlagshipReportRecord[];
  /** A saved reform's name, by its ID; none for a reform that isn't saved. */
  reformName: (reformId: string) => string | undefined;
  archive: ArchiveReport;
}) {
  const [open, setOpen] = useState(false);
  const nav = useAppNavigate();
  const headingId = useId();
  const contentId = useId();
  const reportsHeadingId = useId();
  if (reports.length === 0) {
    return null;
  }

  const searched = query.trim().toLowerCase();
  const visible = reports
    .filter((report) => !searched || (report.title ?? '').toLowerCase().includes(searched))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const failed =
    archive.failed && reports.some((report) => report.id === archive.failed?.recordId)
      ? archive.failed
      : null;
  const savedReform = (report: FlagshipReportRecord) =>
    !!report.reformId && reformName(report.reformId) !== undefined;

  return (
    <section
      aria-labelledby={headingId}
      style={{ display: 'flex', flexDirection: 'column', gap: spacing.sm }}
    >
      <Title id={headingId} order={2} style={{ margin: 0 }}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen((shown) => !shown)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: spacing.xs,
            padding: 0,
            border: 'none',
            background: 'transparent',
            font: 'inherit',
            color: 'inherit',
            cursor: 'pointer',
          }}
        >
          {open ? (
            <IconChevronDown size={18} aria-hidden />
          ) : (
            <IconChevronRight size={18} aria-hidden />
          )}
          Archived
        </button>
      </Title>
      {open && (
        <div id={contentId} style={{ display: 'flex', flexDirection: 'column', gap: spacing.sm }}>
          <Text style={secondaryText}>
            What you archived is kept here, off your other lists. Links to it still open.
          </Text>
          <section
            aria-labelledby={reportsHeadingId}
            style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}
          >
            <Text
              id={reportsHeadingId}
              style={{
                margin: 0,
                fontSize: typography.fontSize.sm,
                fontWeight: typography.fontWeight.semibold,
                color: colors.text.primary,
              }}
            >
              Reports
            </Text>
            {failed && (
              <Text role="alert" style={{ ...secondaryText, color: colors.error }}>
                {archiveFailureMessage(failed.archived)}
              </Text>
            )}
            {visible.length === 0 ? (
              <Text style={secondaryText}>No archived reports match.</Text>
            ) : (
              <Stack style={{ gap: 0 }}>
                {visible.map((report, index) => (
                  <ReportRow
                    key={report.id}
                    countryId={countryId}
                    report={report}
                    first={index === 0}
                    opening={{
                      kind: 'thisTab',
                      open: () => nav.push(reportPath(countryId, report)),
                    }}
                    rerunning={false}
                    reformName={reformName}
                    showTitle
                    markArchived={false}
                    onBringBack={
                      savedReform(report) ? () => archive.setArchived(report, false) : undefined
                    }
                    archivePending={archive.pendingRecordIds.includes(report.id)}
                    archiveColumn
                  />
                ))}
              </Stack>
            )}
          </section>
        </div>
      )}
    </section>
  );
}
