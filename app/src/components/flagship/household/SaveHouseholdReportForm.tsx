import { useId, useState } from 'react';
import { IconDeviceFloppy, IconLink } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { saveV2HouseholdReport } from '@/api/v2HouseholdReports';
import { Button, Input, Label, Stack, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useFlagshipReportStore } from '@/hooks/useFlagshipStores';
import type { CountryId } from '@/libs/countries';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';

/**
 * A name field and a Save button that keep a household report app v3 has
 * calculated, at the run it calculated, so its link shows these results
 * without calculating them again: in the account as a saved report, whose
 * ID is the link anyone can open, or, without an account, in this browser,
 * linked by the report and its run (saveV2HouseholdReport).
 */
export default function SaveHouseholdReportForm({
  countryId,
  year,
  report,
  reformId = null,
  baselineReformId = null,
}: {
  countryId: string;
  /** The year the report calculated. */
  year: string;
  /** The API v2 household report and the run of it the page shows. */
  report: { reportId: string; runId: string };
  /** The saved reform the report ran, when it ran one: the report list shows the report under it. */
  reformId?: string | null;
  /** The saved reform the report was compared with; none for current law. */
  baselineReformId?: string | null;
}) {
  const nameId = useId();
  const { store } = useFlagshipReportStore();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedPath, setSavedPath] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const quietText = { margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary };

  const save = async () => {
    setSaving(true);
    setErrorMessage(null);
    try {
      const saved = await saveV2HouseholdReport(store, {
        countryId: countryId as CountryId,
        year,
        report,
        name,
        reformId,
        baselineReformId,
      });
      setSavedPath(saved.path);
      // The report's reform lists it at once, not when its cache goes stale.
      void queryClient.invalidateQueries({ queryKey: flagshipReportQueryKeys.all });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  if (savedPath) {
    return (
      <Text role="status" style={quietText}>
        Saved.{' '}
        <a href={savedPath}>
          <IconLink size={14} aria-hidden /> Open the saved report
        </a>
      </Text>
    );
  }

  return (
    <Stack style={{ gap: spacing.sm }}>
      <Label htmlFor={nameId}>Report name</Label>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
        <Input
          id={nameId}
          value={name}
          placeholder="For example, our family under the reform"
          maxLength={255}
          onChange={(event) => setName(event.target.value)}
          className="tw:max-w-xs"
        />
        <Button size="sm" onClick={save} disabled={saving}>
          <IconDeviceFloppy size={16} aria-hidden />
          Save report
        </Button>
      </div>
      {errorMessage && (
        <Text
          role="alert"
          style={{ ...quietText, fontSize: typography.fontSize.xs, color: colors.error }}
        >
          {errorMessage}
        </Text>
      )}
    </Stack>
  );
}
