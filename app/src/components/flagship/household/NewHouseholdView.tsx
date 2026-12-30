import { useMemo, useRef, useState } from 'react';
import { shallowEqual, useSelector, useStore } from 'react-redux';
import type { SavedHousehold } from '@/api/savedHouseholdStore';
import { isV2ApiError } from '@/api/v2UserClient';
import { HouseholdRunChoices } from '@/components/flagship/household/HouseholdRunBox';
import {
  HouseholdBuilderBox,
  HouseholdDescriptionSection,
} from '@/components/flagship/reform/HouseholdPanel';
import ReportRunButtons from '@/components/flagship/ReportRunButtons';
import RunBar from '@/components/flagship/RunBar';
import { Button } from '@/components/ui';
import { CURRENT_YEAR } from '@/constants';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useHouseholdRun } from '@/hooks/useHouseholdRun';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { savedHouseholdIfOpens } from '@/hooks/useRunHouseholdReport';
import {
  useRenameSavedHousehold,
  useSavedHouseholdStore,
  useSaveHousehold,
} from '@/hooks/useSavedHouseholds';
import { useV3Variables } from '@/hooks/useV3Variables';
import { cn } from '@/lib/utils';
import { copyHouseholdToYear } from '@/libs/flagship/copyHouseholdToYear';
import { newV3Household } from '@/libs/flagship/householdReport';
import { PHONE_QUERY } from '@/libs/flagship/viewport';
import { getTaxYears } from '@/libs/metadataUtils';
import type { Household } from '@/models/Household';
import { haveSameStoredContent } from '@/models/household/v2DocumentCodec';
import type { RootState } from '@/store';
import { householdAsSent } from '@/utils/householdAsSent';
import { HouseholdValidation } from '@/utils/HouseholdValidation';

/** What a save that fails says under the bar. */
export const SAVE_FAILED_MESSAGE = 'Could not save the household. Try again.';

/**
 * A new household's page (`/{country}/households/new`), from "New
 * household" on "Your households", in Build's own parts: the section Build
 * describes a household in ("Household: Untitled household", with the
 * household builder), over the bar Build runs from (RunBar), with the year,
 * the reform (current law or a saved reform), "Discard", "Save household"
 * and the report button.
 *
 * Both buttons first make Build's check that the household can run
 * (HouseholdValidation), and stay off, with Build's message under the bar,
 * until it passes. "Save household" saves it under its name, and the list
 * opens. The report button saves it, then runs it as a saved household's
 * page does (useHouseholdRun), and the report opens. Pressed again after a
 * start that failed, a household whose content is unchanged is the one
 * already saved, renamed if only its name changed, or saved again if that
 * one was deleted since. A
 * new year copies the household into it. "Discard", or leaving the page any
 * other way before a save, loses what was typed: Build's draft is left
 * alone.
 */
export default function NewHouseholdView({
  onDiscard,
  onSaved,
}: {
  /** "Discard": back to the list, saving nothing. */
  onDiscard: () => void;
  /** "Save household" saved it. */
  onSaved: (saved: SavedHousehold) => void;
}) {
  const countryId = useCurrentCountry();
  const reduxStore = useStore<RootState>();
  const phone = useMediaQuery(PHONE_QUERY);
  const taxYears = useSelector(getTaxYears);
  // What the household builder's check reads of the model, as Build picks it.
  const checkMetadata = useSelector(
    (state: RootState) => ({
      currentCountry: state.metadata.currentCountry,
      loading: state.metadata.loading,
      error: state.metadata.error,
      version: state.metadata.version,
      spm: state.metadata.spm,
    }),
    shallowEqual
  );
  const variables = useV3Variables();
  const saveHousehold = useSaveHousehold();
  const renameHousehold = useRenameSavedHousehold();
  const { store: savedHouseholdStore } = useSavedHouseholdStore();

  const [name, setName] = useState('');
  const [open, setOpen] = useState(true);
  const [year, setYear] = useState(() => Number(CURRENT_YEAR));
  const [household, setHousehold] = useState<Household>(() =>
    newV3Household(countryId, CURRENT_YEAR)
  );
  const [failure, setFailure] = useState<string | null>(null);
  // From the report button's press until its run has started or failed.
  const [reportPressed, setReportPressed] = useState(false);
  // The last save, which a household with the same content uses again.
  const lastSave = useRef<{ label: string; saved: SavedHousehold } | null>(null);

  const householdRun = useHouseholdRun({ countryId, household, year });
  const yearOptions = taxYears.length > 0 ? taxYears.map(({ value }) => Number(value)) : [year];
  // Why the household can't run yet, as Build's household builder checks it.
  const householdCheck = useMemo(
    () =>
      HouseholdValidation.isReadyForSimulation(household, countryId, String(year), checkMetadata),
    [household, countryId, year, checkMetadata]
  );
  const householdReady = variables.status === 'ready' && householdCheck.isValid;
  const saving = saveHousehold.isPending || renameHousehold.isPending;
  const busy = saving || reportPressed || householdRun.isRunning;

  /** Saves the household as it stands, or answers null when the save failed. */
  const save = async (): Promise<SavedHousehold | null> => {
    setFailure(null);
    try {
      // Sent as every app v3 household is, as Build's run saves one.
      const sent = householdAsSent(household, reduxStore.getState().metadata, String(year));
      const label = name.trim();
      const last = lastSave.current;
      // Unchanged since a start that failed, and still saved: the household
      // is used again, renamed if only its name changed. It is read again
      // first, as Build's run reads its own, so that one deleted since (as
      // from another tab) is saved again below.
      const reusable =
        last &&
        haveSameStoredContent(sent, last.saved.household) &&
        (!savedHouseholdStore ||
          (await savedHouseholdIfOpens(savedHouseholdStore, last.saved.id)) !== null)
          ? last
          : null;
      if (reusable) {
        if (reusable.label === label) {
          return reusable.saved;
        }
        try {
          await renameHousehold.mutateAsync({ savedHouseholdId: reusable.saved.id, label });
          const renamed = { ...reusable.saved, label };
          lastSave.current = { label, saved: renamed };
          return renamed;
        } catch (error) {
          // Deleted between the read and the rename: saved again below.
          if (!isV2ApiError(error, 404)) {
            throw error;
          }
        }
      }
      const saved = await saveHousehold.mutateAsync({ household: sent, label });
      lastSave.current = { label, saved };
      return saved;
    } catch {
      setFailure(SAVE_FAILED_MESSAGE);
      return null;
    }
  };

  const saveAndClose = async () => {
    const saved = await save();
    if (saved) {
      onSaved(saved);
    }
  };

  // The reform and year are this press's: what is chosen while it saves
  // doesn't change the run.
  const run = householdRun.run;
  const createReport = async () => {
    setReportPressed(true);
    try {
      const saved = await save();
      if (saved) {
        await run(saved);
      }
    } finally {
      setReportPressed(false);
    }
  };

  const changeYear = (next: number) => {
    try {
      setHousehold(copyHouseholdToYear(household, String(next)));
      setYear(next);
      setFailure(null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : String(error));
    }
  };

  const failureMessage = failure ?? householdRun.error;
  return (
    // Laid out as Build is with a draft in it.
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.xl,
        width: '100%',
        paddingTop: spacing.lg,
        paddingBottom: spacing['4xl'],
      }}
    >
      {/* As in Build, a save or a run's start locks what describes the household. */}
      <div inert={busy} className={cn(busy && 'tw:opacity-50')}>
        <HouseholdDescriptionSection
          name={name}
          onRename={setName}
          open={open}
          onToggle={() => setOpen((current) => !current)}
        >
          {open && (
            <HouseholdBuilderBox
              household={household}
              countryId={countryId}
              year={String(year)}
              onChange={setHousehold}
            />
          )}
        </HouseholdDescriptionSection>
      </div>
      <RunBar
        label="Household actions"
        locked={busy}
        choices={
          <HouseholdRunChoices
            year={year}
            yearOptions={yearOptions}
            onYearChange={changeYear}
            householdRun={householdRun}
          />
        }
        actions={
          <>
            {/* On a phone, boxed like Save beside it; wider, a text button, as in Build. */}
            <Button variant={phone ? 'outline' : 'ghost'} onClick={onDiscard} disabled={busy}>
              Discard
            </Button>
            <Button
              variant="outline"
              onClick={() => void saveAndClose()}
              disabled={busy || !householdReady}
            >
              {saving && !reportPressed ? 'Saving…' : 'Save household'}
            </Button>
            <ReportRunButtons
              layout="bar"
              countryId={countryId}
              reportId={null}
              working={reportPressed || householdRun.isRunning ? 'create' : null}
              onUpdate={() => undefined}
              onCreate={() => void createReport()}
              currentLawAlone={!householdRun.reform}
              disabled={busy || !householdReady || householdRun.disabled}
              title={householdRun.disabledReason}
            />
          </>
        }
      >
        {variables.status === 'ready' && !householdCheck.isValid && (
          <p
            style={{
              margin: 0,
              textAlign: 'right',
              fontSize: typography.fontSize.xs,
              color: colors.error,
            }}
          >
            {householdCheck.errors[0]?.message}
          </p>
        )}
        {/* A disabled button shows no tooltip, so the reform's reason is said here, as Build's notes are. */}
        {householdRun.disabledReason && (
          <p
            style={{
              margin: 0,
              textAlign: 'right',
              fontSize: typography.fontSize.xs,
              color: colors.text.tertiary,
            }}
          >
            {householdRun.disabledReason}
          </p>
        )}
        {failureMessage && (
          <p
            role="alert"
            style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.error }}
          >
            {failureMessage}
          </p>
        )}
      </RunBar>
    </div>
  );
}
