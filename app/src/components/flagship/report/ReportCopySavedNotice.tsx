import { IconX } from '@tabler/icons-react';
import { RunLink } from '@/components/flagship/report/RunLink';
import { Button, Text } from '@/components/ui';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { dismissReportCopyNotice, useReportCopyNotice } from '@/libs/flagship/reportCopyNotice';

/**
 * Above the reader's copy of a shared report, right after "Save to my
 * reports" opened it: that it was saved, and where Your reforms lists it.
 */
export default function ReportCopySavedNotice({ link }: { link: string | undefined }) {
  const notice = useReportCopyNotice(link);
  const countryId = useCurrentCountry();
  const nav = useAppNavigate();
  if (!notice) {
    return null;
  }
  return (
    <div role="status" style={{ display: 'flex', alignItems: 'flex-start', gap: spacing.sm }}>
      <Text
        style={{
          margin: 0,
          flex: 1,
          fontSize: typography.fontSize.sm,
          color: colors.text.secondary,
        }}
      >
        Saved to your reports.
        {notice.reformLabel && (
          <>
            {' '}
            Find it under &ldquo;{notice.reformLabel}&rdquo; in{' '}
            <RunLink href={`/${countryId}/reforms?filter=yours`} onOpen={nav.push}>
              Your reforms
            </RunLink>
            .
          </>
        )}
      </Text>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={dismissReportCopyNotice}
        aria-label="Dismiss"
        className="tw:text-gray-400"
        style={{ flexShrink: 0 }}
      >
        <IconX size={16} />
      </Button>
    </div>
  );
}
