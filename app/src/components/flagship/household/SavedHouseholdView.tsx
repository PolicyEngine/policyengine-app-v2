import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { SavedHouseholdUnavailableError, type SavedHousehold } from '@/api/savedHouseholdStore';
import { isAccountId } from '@/api/v2Associations';
import BackToListLink from '@/components/flagship/BackToListLink';
import DeleteConfirmationDialog from '@/components/flagship/DeleteConfirmationDialog';
import HouseholdInputsTable from '@/components/flagship/household/HouseholdInputsTable';
import HouseholdRunBox from '@/components/flagship/household/HouseholdRunBox';
import {
  SAVED_HOUSEHOLDS_UNAVAILABLE,
  savedHouseholdDescription,
  savedHouseholdName,
} from '@/components/flagship/household/savedHouseholdDisplay';
import { savedReformName } from '@/components/flagship/reform/BaselinePicker';
import ReformReports from '@/components/flagship/ReformReports';
import { SavedItemHeading, savedOn } from '@/components/flagship/SavedReformView';
import { ErrorState } from '@/components/flagship/states';
import { Spinner, Stack, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useArchiveReport } from '@/hooks/useArchiveReport';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useReformStore, useV3SavedWork } from '@/hooks/useFlagshipStores';
import { useReportsIncludingHousehold } from '@/hooks/useReportsIncludingHousehold';
import {
  useDeleteSavedHousehold,
  useSavedHousehold,
  useSavedHouseholdStore,
} from '@/hooks/useSavedHouseholds';
import type { RootState } from '@/store';

const quietText = {
  margin: 0,
  fontSize: typography.fontSize.sm,
  color: colors.text.secondary,
};

/**
 * A saved household's own page (`/{country}/households/{id}`, the ID of
 * its user-household association), laid out as a saved reform's page is:
 * the way back to the list, its name with who it describes and when it
 * was saved, its inputs, its run box ("Create a report for this
 * household") while it has no reports, the reports that include it, and
 * "Delete this household" last, at the left.
 * Deleted, the list's address takes the page's place. At an address no
 * saved household has, or one that cannot open here, it says so.
 */
export default function SavedHouseholdView({
  savedHouseholdId,
  onBack,
  onDeleted,
}: {
  savedHouseholdId: string;
  /** "All households": the list of saved households. */
  onBack: () => void;
  /** Once deleted: the list, in this page's place. */
  onDeleted: () => void;
}) {
  const { store } = useSavedHouseholdStore();
  // Only a user-household association's ID (a UUID) can name a saved household.
  const savedHouseholdIdOrNone = isAccountId(savedHouseholdId) ? savedHouseholdId : undefined;
  const query = useSavedHousehold(savedHouseholdIdOrNone);
  const deleteHousehold = useDeleteSavedHousehold();
  // A delete reads the household again, and finds none, before the list
  // takes this page's place: the household stays on screen until then.
  const [loaded, setLoaded] = useState<SavedHousehold | null>(null);
  if (query.data && query.data !== loaded) {
    setLoaded(query.data);
  }
  const leaving = deleteHousehold.isPending || deleteHousehold.isSuccess;
  const saved = query.data ?? (leaving ? loaded : null);

  const back = <BackToListLink onClick={onBack}>All households</BackToListLink>;
  if (saved) {
    return (
      <Stack style={{ gap: spacing.xl }}>
        {back}
        <SavedHouseholdContent
          saved={saved}
          deleting={deleteHousehold.isPending}
          onDelete={() => deleteHousehold.mutate(saved.id, { onSuccess: onDeleted })}
          deleteError={deleteHousehold.isError ? deleteHousehold.error.message : null}
        />
      </Stack>
    );
  }

  let notice: ReactNode;
  if (!store) {
    notice = <Text style={quietText}>{SAVED_HOUSEHOLDS_UNAVAILABLE}</Text>;
  } else if (!savedHouseholdIdOrNone) {
    notice = <Text style={quietText}>This household is not among your saved households.</Text>;
  } else if (query.isPending) {
    notice = (
      <div role="status" style={{ display: 'flex', alignItems: 'center', gap: spacing.sm }}>
        <Spinner size="sm" />
        <Text style={quietText}>Loading the household...</Text>
      </div>
    );
  } else if (query.error instanceof SavedHouseholdUnavailableError) {
    notice = <Text style={quietText}>This household cannot be opened here.</Text>;
  } else if (query.error) {
    notice = (
      <Text role="alert" style={{ ...quietText, color: colors.error }}>
        This household could not be loaded. {query.error.message}
      </Text>
    );
  } else {
    notice = <Text style={quietText}>This household is not among your saved households.</Text>;
  }
  return (
    <Stack style={{ gap: spacing.xl }}>
      {back}
      {notice}
    </Stack>
  );
}

/**
 * The household's heading, its inputs, its run box while it has no
 * reports (or none could be read), the reports that include it, and
 * "Delete this household".
 */
function SavedHouseholdContent({
  saved,
  deleting,
  onDelete,
  deleteError,
}: {
  saved: SavedHousehold;
  deleting: boolean;
  onDelete: () => void;
  /** Why the last delete failed, or null. */
  deleteError: string | null;
}) {
  const countryId = useCurrentCountry();
  const variables = useSelector((state: RootState) => state.metadata?.variables);
  const name = savedHouseholdName(saved);
  const summary = `${savedHouseholdDescription(saved, variables)} · saved ${savedOn(saved.createdAt, countryId)}`;
  const reportsQuery = useReportsIncludingHousehold(saved.id);
  const archive = useArchiveReport();
  // An archived report is in no list, as on a saved reform's page.
  const reports = (reportsQuery.data ?? []).filter((report) => !report.archived);
  // The answer read last stays on the page while a later read fails.
  const answered = reportsQuery.data !== undefined;
  // As on a saved reform's page, a household with a report opens it from
  // its list, so it offers no run of its own. While its reports load it
  // offers none yet, so a box never shows only to go.
  const offersRun = answered ? reports.length === 0 : reportsQuery.isError;
  // This session's saved reforms, under the key Your library reads them by:
  // a row names the saved reform its report was compared with.
  const reformStore = useReformStore();
  const { scope } = useV3SavedWork();
  const { data: savedReforms } = useQuery({
    queryKey: ['reforms', scope, countryId],
    queryFn: () => reformStore.findMine(countryId),
  });
  const reformName = (reformId: string) => {
    const reform = savedReforms?.find((savedReform) => savedReform.id === reformId);
    return reform ? savedReformName(reform) : undefined;
  };
  let notice: ReactNode;
  if (reportsQuery.isPending) {
    notice = <Spinner size="sm" aria-label="Loading the reports" />;
  } else if (!answered) {
    notice = (
      <ErrorState
        compact
        title="Could not load the reports"
        onRetry={() => reportsQuery.refetch()}
      />
    );
  }
  return (
    <>
      <SavedItemHeading name={name} summary={summary} />
      <HouseholdInputsTable household={saved.household} variables={variables} />
      {offersRun && <HouseholdRunBox savedHousehold={saved} />}
      <ReformReports
        countryId={countryId}
        reports={reports}
        heading="Reports that include this household"
        showReportNames
        reformName={reformName}
        archive={archive}
        notice={notice}
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.sm }}>
        <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
          <DeleteConfirmationDialog
            name={name}
            confirmLabel="Delete household"
            triggerLabel="Delete this household"
            disabled={deleting}
            onConfirm={onDelete}
          />
        </div>
        {deleteError !== null && (
          <Text role="alert" style={{ fontSize: typography.fontSize.sm, color: colors.error }}>
            “{name}” could not be deleted. {deleteError}
          </Text>
        )}
      </div>
    </>
  );
}
