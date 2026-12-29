import type { ComponentProps, ReactNode } from 'react';
import { CURRENT_LAW_LABEL } from '@/components/flagship/reform/BaselinePicker';
import ReformReports from '@/components/flagship/ReformReports';
import { SavedItemHeading } from '@/components/flagship/SavedReformView';
import { Stack } from '@/components/ui';
import { spacing } from '@/designTokens';

/**
 * The person's reports that name no saved reform, as Your library's
 * "Current law" opens them: household reports of current law alone, and
 * reports whose saved reform was deleted (useReportsWithoutReform). It is
 * laid out as a saved reform is (SavedReformView), without what only a
 * reform has: its changes, a run, a re-run, a name to change and an archive.
 */
export default function CurrentLawReportsView({
  lead,
  ...reports
}: {
  /** Above the heading: the way back to the list. */
  lead: ReactNode;
} & Pick<
  ComponentProps<typeof ReformReports>,
  'countryId' | 'reports' | 'reformName' | 'archive'
>) {
  return (
    <Stack style={{ gap: spacing.xl }}>
      {lead}
      <SavedItemHeading name={CURRENT_LAW_LABEL} />
      <ReformReports {...reports} currentLawList />
    </Stack>
  );
}
