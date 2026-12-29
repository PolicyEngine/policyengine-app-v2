import { useLayoutEffect, useMemo, useState } from 'react';
import { IconCalendarEvent } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { shallowEqual, useSelector } from 'react-redux';
import { ReformNotFoundError } from '@/api/reformStore';
import type { SavedHousehold } from '@/api/savedHouseholdStore';
import { BrowserOnlyIdError } from '@/api/v2Associations';
import { isV2ApiError } from '@/api/v2UserClient';
import { savedHouseholdName } from '@/components/flagship/household/savedHouseholdDisplay';
import SavedHouseholdOptions from '@/components/flagship/household/SavedHouseholdOptions';
import MissingParametersNotice from '@/components/flagship/MissingParametersNotice';
import ReportRunButtons from '@/components/flagship/ReportRunButtons';
import { ErrorState } from '@/components/flagship/states';
import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SegmentedControl,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { colors, spacing, typography } from '@/designTokens';
import { useReformStore } from '@/hooks/useFlagshipStores';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useRecomputeReport } from '@/hooks/useRecomputeReport';
import { useRunFlagshipReport } from '@/hooks/useRunFlagshipReport';
import { useRunHouseholdReport } from '@/hooks/useRunHouseholdReport';
import { DynamicSaveError, useSaveDynamics, type DynamicSave } from '@/hooks/useSaveDynamics';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { useV3Variables } from '@/hooks/useV3Variables';
import { cn } from '@/lib/utils';
import {
  clearDraftReform,
  clearDraftStartedAt,
  draftHousehold,
  DraftReform,
  draftToReform,
  draftYear,
  getDraftReform,
  provisionAdjusts,
  provisionsToRun,
  setDraftBaseline,
  setDraftEditingReform,
  setDraftHousehold,
  setDraftPopulation,
  setDraftSavedDynamic,
  setDraftWindowYears,
  setDraftYear,
} from '@/libs/draftReform';
import { householdMatchesReportYear } from '@/libs/flagship/copyHouseholdToYear';
import { unnamedReportTitle, UNTITLED_HOUSEHOLD } from '@/libs/flagship/draftLabels';
import { dynamicValues, holdsDynamicValues } from '@/libs/flagship/dynamicMatch';
import { newV3Household } from '@/libs/flagship/householdReport';
import {
  catalogMissingNamesForRoutes,
  pathsMissingFromModel,
} from '@/libs/flagship/missingParameters';
import { isDynamicParameter } from '@/libs/flagship/modelAssumptionCatalog';
import { findMatchingReform, sameReformChanges } from '@/libs/flagship/reformMatch';
import { dynamicsFromPolicy } from '@/libs/flagship/reportProvenance';
import { populationDiffers, type ReportToChange } from '@/libs/flagship/reportToChange';
import type { RunReportBaseline } from '@/libs/flagship/runReport';
import { windowSizeChoices, windowSizeWithin } from '@/libs/flagship/supportedYears';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { PHONE_QUERY } from '@/libs/flagship/viewport';
import { getLastSupportedYear, getTaxYears } from '@/libs/metadataUtils';
import { RootState } from '@/store';
import type { Reform } from '@/types/ingredients/Reform';
import type { SavedDynamic } from '@/types/ingredients/SavedDynamic';
import type { AssociationCountryId } from '@/types/v2User';
import { regionKindOf, trackReportRunStarted } from '@/utils/analytics';
import { HouseholdValidation } from '@/utils/HouseholdValidation';
import AddAssumptionsButton from './AddAssumptionsButton';
import BaselinePicker, { savedReformName, useDraftBaseline } from './BaselinePicker';
import PickerButton from './PickerButton';
import PopulationPicker, { NEW_HOUSEHOLD_LABEL } from './PopulationPicker';

/**
 * Sent also while the browser counts itself offline, where it fails and
 * says so. Held until the connection is back, as TanStack Query does by
 * default, a save would keep the page locked without a word.
 */
const SAVE_NETWORK_MODE = 'always';

/** The reform the draft edits is not in this session's store. */
function isMissingFromStore(error: unknown): boolean {
  return (
    error instanceof BrowserOnlyIdError ||
    error instanceof ReformNotFoundError ||
    isV2ApiError(error, 404)
  );
}

/**
 * How the draft came about, for the report's own record. This is
 * provenance the report carries, not a label the page needs to wear.
 */
const SOURCE_NOTES: Record<string, string> = {
  manual: 'Hand-built',
  chat: 'Drafted from your question',
  bill: 'Drafted from a bill',
  tool: 'Drafted from a tool',
};

/** Budget spans offered: the year alone, or the common scoring windows. */
export const WINDOW_YEARS = [1, 3, 5, 10];

/** "2026", or "2026–2035" for a window of years. */
export function yearsLabel(year: number, windowYears: number): string {
  return windowYears > 1 ? `${year}–${year + windowYears - 1}` : String(year);
}

const fieldLabel: React.CSSProperties = {
  fontSize: typography.fontSize.xs,
  fontWeight: typography.fontWeight.medium,
  color: colors.text.secondary,
};

/**
 * The run's years in one control: the year the report scores in full,
 * and how many years of budget it adds from there. It reads "Year 2026",
 * or "Years 2026–2035" with a window; a click opens both choices, and a
 * window keeps its length when the year moves, up to the last year the
 * model covers. A report's Modify reform panel keeps the report's year, so
 * it gives no years to choose from, and a click opens the window alone.
 */
export function YearsPicker({
  year,
  windowYears,
  yearOptions,
  windowOptions,
  onYearChange,
  onWindowChange,
  windowChoice = true,
}: {
  year: number;
  windowYears: number;
  /** The years to choose from; without them, or without `onYearChange`, `year` stands. */
  yearOptions?: number[];
  /** The window lengths offered from `year`, none past the last year the model covers. */
  windowOptions: number[];
  onYearChange?: (year: number) => void;
  onWindowChange: (windowYears: number) => void;
  /**
   * Whether a window of several years is offered: not for a report of a
   * household, or of current law alone, which covers one year.
   */
  windowChoice?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const label = windowYears > 1 ? 'Years' : 'Year';
  const span = yearsLabel(year, windowYears);
  const yearLabel = windowYears > 1 ? 'Start year' : 'Report year';

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <PickerButton
          icon={<IconCalendarEvent size={16} />}
          label={label}
          choice={span}
          open={open}
        />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="Report years"
        style={{ width: 320, padding: spacing.lg, fontFamily: typography.fontFamily.primary }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
          {yearOptions && onYearChange && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
              {/* The report's year, or with a window the year it starts. */}
              <span style={fieldLabel}>{yearLabel}</span>
              <Select value={String(year)} onValueChange={(next) => onYearChange(Number(next))}>
                <SelectTrigger
                  aria-label={yearLabel}
                  className="tw:w-full tw:cursor-pointer tw:bg-white tw:hover:border-primary-500 tw:max-sm:min-h-10"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" align="start">
                  {yearOptions.map((option) => (
                    <SelectItem
                      key={option}
                      value={String(option)}
                      className="tw:cursor-pointer tw:max-sm:min-h-10"
                    >
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {windowChoice && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
              <span style={fieldLabel}>View budgetary impacts over:</span>
              <SegmentedControl
                animated
                value={String(windowYears)}
                onValueChange={(next) => onWindowChange(Number(next))}
                options={windowOptions.map((years) => ({
                  value: String(years),
                  label: years === 1 ? '1 year' : `${years} years`,
                }))}
                // A fingertip tall on a phone. The popover portals out of the
                // shell, so the shell's own phone sizes do not reach it.
                className="tw:max-sm:h-12"
              />
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * The last step, under the reform: the run's year, who it runs on and
 * what it is compared with on the left; throwing the draft away, saving
 * it and running it on the right. It stays at the bottom of the window
 * while the reform is longer than the screen, so the run is never a
 * scroll away, and settles in place under the table once the table ends.
 */
/** What "Create new report", or "Create current-law report", saves and runs, fixed when it is pressed. */
interface DraftRunRequest {
  runDraft: DraftReform;
  runBaseline: RunReportBaseline | undefined;
  /**
   * The model's parameters when the button was pressed, which the save
   * compares with current law (the store types values with the latest).
   */
  runParameters: RootState['metadata']['parameters'];
  /** Whether it runs a household report, on the draft's household, rather than a place's. */
  runOnHousehold: boolean;
  /** Whether it runs current law alone, which saves no reform. */
  runCurrentLawAlone: boolean;
}

/** A household chosen in the Population menu: one of the saved ones, or a new one. */
type HouseholdChoice = SavedHousehold | 'new';

/** The draft a save or a run saves for, fixed when the button is pressed. */
interface SaveRequest {
  /** The saved assumptions the draft names. */
  startedWith: DraftReform['savedDynamic'];
  /** When the draft was started: which draft it is. */
  startedAt: DraftReform['startedAt'];
}

export function DraftRunBar({
  draft,
  currentLawUnavailable = false,
  onAddAssumptions,
  onHouseholdChosen,
  onSavingChange,
}: {
  draft: DraftReform;
  /**
   * Told whether a save, or a run's save and start, is under way: the page
   * locks everything else that changes the draft meanwhile, as the save
   * took the draft as it stood. False once the bar leaves the page.
   */
  onSavingChange: (saving: boolean) => void;
  /**
   * Opens Build's model assumptions panel. Given while it is closed, the
   * bar offers "Add model assumptions" while the draft has none (on the
   * API v2 routes, which keep them apart from the reform).
   */
  onAddAssumptions?: () => void;
  /** Told each time a household is chosen in the Population menu and put in the draft. */
  onHouseholdChosen?: () => void;
  /**
   * The draft's current-law values are still loading, or failed to (on the
   * v2 routes), or those of a parameter just picked for it are. Saving keeps
   * only the values that differ from current law, so neither save can run
   * until they are in.
   */
  currentLawUnavailable?: boolean;
}) {
  const nav = useAppNavigate();
  const queryClient = useQueryClient();
  const phone = useMediaQuery(PHONE_QUERY);
  const runReport = useRunFlagshipReport();
  const runHouseholdReport = useRunHouseholdReport();
  // Whether the run last started here was a household report's: null before
  // one, and after a press that starts from the draft's own report
  // (reportCalculation), which keeps its own error.
  const [lastRunOnHousehold, setLastRunOnHousehold] = useState<boolean | null>(null);
  const variables = useV3Variables();
  // For a draft opened from the person's own report: that report again
  // with the draft's settings, or another one of them.
  const reportCalculation = useRecomputeReport();
  const reformStore = useReformStore();
  const saveDynamics = useSaveDynamics();
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  // What the household builder's check reads of the model: whether its
  // information has loaded, and its SPM thresholds. Picked, so the bar
  // doesn't draw again on every other change to the model's metadata.
  const spmMetadata = useSelector(
    (state: RootState) => ({
      currentCountry: state.metadata.currentCountry,
      loading: state.metadata.loading,
      error: state.metadata.error,
      version: state.metadata.version,
      spm: state.metadata.spm,
    }),
    shallowEqual
  );
  const catalogMissingNames = useSelector(
    (state: RootState) => state.metadata.v2MissingParameterNames
  );
  const regions = useSelector((state: RootState) => state.metadata.economyOptions.region);
  const taxYears = useSelector(getTaxYears);
  // On the API v2 routes a draft kept from before dynamics had their own
  // control can hold one among its changes until the category loads and
  // Build moves it: until then the draft is neither saved nor run, so no
  // saved reform keeps a dynamic parameter. (On v1 it is always ready.)
  const modelAssumptions = useV3ModelAssumptions();
  const dynamicsLoading = modelAssumptions.status === 'loading';
  // Saving keeps what the run models: the values that differ from current law.
  const currentLawValues = (path: string) => parameters?.[path]?.values;
  const year = draftYear(draft);
  const yearOptions = taxYears.length > 0 ? taxYears.map((t) => Number(t.value)) : [year];
  // The budget's span from the report's year: the year alone, or a window
  // scored a year at a time alongside the report. No window runs past the
  // last year the model and data cover (from the country metadata): a
  // longer one ends on that year, and the draft keeps the length chosen.
  const lastSupportedYear = useSelector(getLastSupportedYear);
  // A household report runs on API v2's routes, which app v3 offers in the
  // US and UK, the countries whose household reports it shows; on API v1's
  // routes the population picker offers none.
  const householdOffered = V3_API_ROUTES === 'v2';
  const forHousehold = householdOffered && draft.population?.scope === 'household';

  // What the report compares the reform with: current law, or a saved reform.
  const baseline = useDraftBaseline(draft);
  // The report models what the reform changes: a parameter added but
  // left at current law stays in the draft, out of the run.
  const adjusted = draft.provisions.filter((provision) =>
    provisionAdjusts(provision, parameters?.[provision.path]?.values)
  );
  const updatesSavedReform = !!draft.editingReformId && !baseline.editsArchivedReform;
  // On API v2's routes a draft that changes nothing runs current law alone.
  // One that edits a saved reform doesn't: Save can take that reform back to
  // current law. Nor does one compared with a saved reform, which would be a
  // report of current law against that reform.
  const currentLawRun =
    V3_API_ROUTES === 'v2' &&
    adjusted.length === 0 &&
    !updatesSavedReform &&
    !baseline.reform &&
    !baseline.pending;
  // A report of a household, or of current law alone, covers one year: the
  // draft keeps its window for a reform's report on a place.
  const oneYearOnly = forHousehold || currentLawRun;
  const windowYears = oneYearOnly
    ? 1
    : windowSizeWithin(draft.windowYears ?? 1, year, lastSupportedYear);
  const windowOptions = windowSizeChoices(WINDOW_YEARS, year, lastSupportedYear);

  // Who the report runs on: the whole country, a state, or a congressional
  // district; or one household.
  const region = draft.population?.region;
  const household = useMemo(
    () => (forHousehold ? draftHousehold(draft) : null),
    [forHousehold, draft]
  );
  // API v2 calculates a household in its own default year, so it runs only
  // once it is in the report's year (the household section copies it there),
  // and once the model's variables have loaded: they set a UK household's
  // roles, and say which variables the report calculates.
  const householdRunnable =
    !!household &&
    householdMatchesReportYear(household, String(year)) &&
    variables.status === 'ready';
  // Put in the draft only once chosen for good, so a new one is of the
  // report's year (and in a UK nation's place when one is chosen) then.
  const putHouseholdInDraft = (choice: HouseholdChoice) => {
    setDraftHousehold(
      draft.countryId,
      choice === 'new'
        ? { household: newV3Household(draft.countryId, String(year), region).toJSON(), name: '' }
        : {
            household: choice.household.toJSON(),
            name: choice.label ?? '',
            savedHouseholdId: choice.id,
          }
    );
    onHouseholdChosen?.();
  };
  const runOnDraftHousehold = () => {
    setDraftPopulation({ scope: 'household' });
    onHouseholdChosen?.();
  };
  // A household chosen in place of one changed in the builder waits for the
  // reader to say whether it replaces it. The question goes with what it is
  // about: once that household is saved, or the draft is another one.
  const [waitingChoice, setWaitingChoice] = useState<{
    choice: HouseholdChoice;
    startedAt: DraftReform['startedAt'];
  } | null>(null);
  const householdEdited = !!draft.population?.householdEdited;
  if (waitingChoice && (!householdEdited || waitingChoice.startedAt !== draft.startedAt)) {
    setWaitingChoice(null);
  }
  const chooseHousehold = (choice: HouseholdChoice) => {
    if (choice === 'new' && draft.population?.household && !draft.population.savedHouseholdId) {
      // "A new household" goes back to the one already described in the draft.
      setWaitingChoice(null);
      runOnDraftHousehold();
    } else if (householdEdited) {
      setWaitingChoice({ choice, startedAt: draft.startedAt });
    } else {
      putHouseholdInDraft(choice);
    }
  };
  // What the population reads as while the run is on a household: its name,
  // or which of the two choices it is.
  const householdName = draft.population?.householdName?.trim();
  const chosenHousehold = !forHousehold
    ? null
    : draft.population.savedHouseholdId
      ? { kind: 'saved' as const, label: householdName || UNTITLED_HOUSEHOLD }
      : { kind: 'new' as const, label: householdName || NEW_HOUSEHOLD_LABEL };

  // Saving changes the reform the draft came from, or saves a new one.
  // When that reform is no longer in this store (deleted, or another
  // user's), or was archived since the draft loaded it, the draft is saved
  // as a new reform instead, and an archived one stays as it is. The saved
  // reforms are read again first, as the list shown may predate the archive;
  // one archived after that read still takes the changes, which are then
  // saved as a new reform too, so they stay listed.
  const saveReform = async (draftToSave: DraftReform): Promise<Reform> => {
    const payload = draftToReform(draftToSave, currentLawValues);
    const edited = draftToSave.editingReformId
      ? (await reformStore.findMine(draftToSave.countryId)).find(
          (reform) => reform.id === draftToSave.editingReformId
        )
      : undefined;
    if (draftToSave.editingReformId && !edited?.archived) {
      try {
        const updated = await reformStore.update(draftToSave.editingReformId, {
          label: payload.label,
          parameters: payload.parameters,
          provenance: payload.provenance,
        });
        if (!updated.archived) {
          return updated;
        }
      } catch (error) {
        if (!isMissingFromStore(error)) {
          throw error;
        }
      }
    }
    return reformStore.create(payload);
  };

  // A run keeps its reform: it saves the draft first (updating the saved
  // reform it edits, or reusing a saved one that sets the same values),
  // so the report links to it and both can be found again. A reused
  // reform stays as it is, its name too. Its dynamics are saved first the
  // same way, as a saved dynamic. A save that fails runs nothing. A run of
  // current law alone has no reform to save: only its dynamics are.
  const saveForRun = async ({
    runDraft,
    runCurrentLawAlone,
  }: DraftRunRequest): Promise<{
    reform: Reform | null;
    reused: boolean;
    dynamicSave: DynamicSave | null;
  }> => {
    const dynamicSave = await saveDynamics({
      countryId: runDraft.countryId,
      year: draftYear(runDraft),
      dynamics: runDraft.dynamics ?? [],
      savedDynamic: runDraft.savedDynamic,
    });
    // Recorded at once, as Save does: should the reform's save or the run
    // fail, trying again uses these rather than saving them again.
    if (dynamicSave?.saved) {
      recordSavedAssumptions(dynamicSave.savedDynamic, {
        startedWith: runDraft.savedDynamic,
        startedAt: runDraft.startedAt,
      });
    }
    if (runCurrentLawAlone) {
      return { reform: null, reused: false, dynamicSave };
    }
    if (!runDraft.editingReformId) {
      const payload = draftToReform(runDraft, currentLawValues);
      const match = findMatchingReform(
        await reformStore.findMine(runDraft.countryId),
        payload.parameters
      );
      if (match?.id) {
        return { reform: match, reused: true, dynamicSave };
      }
    }
    return { reform: await saveReform(runDraft), reused: false, dynamicSave };
  };

  // A reform the run saved becomes the one the draft edits, so trying
  // again after a failed run changes it rather than saving another. The
  // run is the draft as it stood when "Create new report" (or "Create
  // current-law report", which saves no reform) was pressed, the one that
  // was saved, whatever is edited while the save is in flight.
  const saveAndRunMutation = useMutation({
    networkMode: SAVE_NETWORK_MODE,
    mutationFn: saveForRun,
    onSuccess: (
      { reform: saved, reused, dynamicSave },
      { runDraft, runBaseline, runParameters, runOnHousehold, runCurrentLawAlone }
    ) => {
      if (saved) {
        queryClient.invalidateQueries({ queryKey: ['reforms'] });
        if (!reused) {
          setDraftEditingReform(saved.id!, runDraft.startedAt);
        }
      }
      const runTitle = runDraft.label.trim() || unnamedReportTitle(!runCurrentLawAlone);
      const runReformId = saved?.id ?? null;
      const runYear = draftYear(runDraft);
      // The run reuses the policy this save made, if it made one. A
      // reused reform's policy may predate typed saves, and parameters
      // that loaded during the save describe the reform differently
      // from it: in both cases the run makes its own.
      const reformPolicies = !saved || reused || runParameters !== parameters ? undefined : saved;
      // Described as they stand in the year the report simulates. A run of
      // current law alone stays one, whatever loads while it is saved.
      const runProvisions = runCurrentLawAlone
        ? []
        : provisionsToRun(runDraft.provisions, runYear, parameters, runDraft.countryId);
      const runDynamics = runDraft.dynamics?.length ? runDraft.dynamics : undefined;
      // Both sides name the saved dynamic's dynamic; none without one.
      const runDynamicId = dynamicSave?.savedDynamic.dynamicId ?? undefined;
      if (runOnHousehold) {
        void runHouseholdReport.run({
          draft: runDraft,
          title: runTitle,
          provisions: runProvisions,
          reformId: runReformId,
          reformV2PolicyId: reformPolicies?.v2PolicyId,
          baseline: runBaseline,
          dynamics: runDynamics,
          dynamicId: runDynamicId,
        });
        return;
      }
      // The window as the bar showed it: ending by the last year the model
      // covers, and one year for current law alone.
      const runWindowYears = runCurrentLawAlone
        ? 1
        : windowSizeWithin(runDraft.windowYears ?? 1, runYear, lastSupportedYear);
      void runReport.run(
        runTitle,
        SOURCE_NOTES[runDraft.source] ?? 'Draft reform',
        runProvisions,
        runReformId,
        runYear,
        {
          fromDraft: true,
          draftStartedAt: runDraft.startedAt,
          reformPolicies,
          region: runDraft.population?.region,
          windowYears: runWindowYears > 1 ? runWindowYears : undefined,
          baseline: runBaseline,
          dynamics: runDynamics,
          dynamicId: runDynamicId,
        }
      );
    },
  });

  const empty = draft.provisions.length === 0;
  // The parameters added are all at current law, in a draft that can't run
  // current law alone.
  const nothingToRun = !empty && adjusted.length === 0 && !currentLawRun;
  // Saving keeps only the values that differ from current law, so a new
  // reform that changes nothing has nothing to save. A saved reform being
  // edited can still go back to current law.
  const reformToSave = !empty && (updatesSavedReform || adjusted.length > 0);
  // Model assumptions are saved for the values that differ from theirs.
  const dynamics = draft.dynamics ?? [];
  const assumptionsToSave = dynamics.some((dynamic) =>
    provisionAdjusts(dynamic, modelAssumptions.catalog.parameters[dynamic.path]?.values)
  );
  const nothingToSave = !reformToSave && !assumptionsToSave;
  // Save names what it saves: never a report.
  const savesAssumptionsAlone =
    !reformToSave && (assumptionsToSave || (empty && dynamics.length > 0));
  const saveLabel = savesAssumptionsAlone
    ? 'Save assumptions'
    : updatesSavedReform
      ? 'Update reform'
      : 'Save reform';

  /**
   * The draft a save or a run saved records the saved assumptions it just saved,
   * unless another tab named others while it saved. A draft started since
   * (its own `startedAt`) keeps its own.
   */
  const recordSavedAssumptions = (saved: SavedDynamic, { startedWith, startedAt }: SaveRequest) => {
    const nowDraft = getDraftReform();
    const now = nowDraft?.savedDynamic;
    if (nowDraft && nowDraft.startedAt === startedAt && saved.id && now?.id === startedWith?.id) {
      // A name typed while it saved is kept, to be saved next.
      const next = { id: saved.id, label: now?.label ?? saved.label ?? '' };
      // The values take the saved assumptions' dates, so a later change
      // of year leaves them their own; unless they changed while it saved.
      const catalog = modelAssumptions.catalog;
      const currentLaw = (path: string) => catalog.parameters[path]?.values;
      const nowYear = draftYear(nowDraft);
      const nowDynamics = nowDraft.dynamics ?? [];
      if (holdsDynamicValues(saved, dynamicValues(nowDynamics, currentLaw, nowYear), currentLaw)) {
        const dated = dynamicsFromPolicy(
          saved.parameters,
          catalog,
          String(nowYear),
          nowDraft.countryId
        );
        setDraftSavedDynamic(
          next,
          nowDynamics.map((dynamic) => {
            const savedValue = dated.find((value) => value.path === dynamic.path);
            // The same values, dated: an indexed one keeps its index, and a
            // list the lists it came in with.
            return { ...dynamic, ...savedValue };
          })
        );
      } else {
        setDraftSavedDynamic(next);
      }
    }
  };

  // Save saves what has something to save, the model assumptions first,
  // as a run does: each updates the saved one it came from, or is saved
  // as a new one (as a reform is). A saved reform leaves Build for the
  // reforms list; model assumptions saved alone stay, now saved.
  const saveMutation = useMutation({
    networkMode: SAVE_NETWORK_MODE,
    // Given the draft's start and the saved assumptions it names, so a draft
    // started, or others named in another tab, while it saves keeps its own.
    mutationFn: async (request: SaveRequest) => {
      if (assumptionsToSave) {
        const dynamicSave = await saveDynamics({
          countryId: draft.countryId,
          year,
          dynamics: draft.dynamics ?? [],
          savedDynamic: draft.savedDynamic,
          asNew: !draft.savedDynamic?.id,
        });
        // Recorded at once: should the reform's save fail, the next Save
        // updates these rather than saving them again.
        if (dynamicSave) {
          recordSavedAssumptions(dynamicSave.savedDynamic, request);
        }
      }
      return reformToSave ? await saveReform(draft) : null;
    },
    onSuccess: (reform, { startedAt }) => {
      if (reform) {
        queryClient.invalidateQueries({ queryKey: ['reforms'] });
        clearDraftStartedAt(startedAt);
        nav.push(`/${draft.countryId}/reforms?filter=yours`);
      }
    },
  });
  const saveError = saveMutation.error ?? saveAndRunMutation.error;
  const starting =
    saveAndRunMutation.isPending ||
    runReport.isRunning ||
    runHouseholdReport.isRunning ||
    reportCalculation.working !== null;
  // Each kind of run keeps its own error: the bar shows the one of the
  // kind it last started, so an earlier failure of the other kind doesn't
  // show over it.
  const runError =
    lastRunOnHousehold === null
      ? null
      : lastRunOnHousehold
        ? runHouseholdReport.error
        : runReport.error;
  // Why the household cannot run yet, as the household builder checks it;
  // a household outside the report's year says so in its own section.
  const householdValidation = useMemo(
    () =>
      household
        ? HouseholdValidation.isReadyForSimulation(
            household,
            draft.countryId,
            String(year),
            spmMetadata
          )
        : null,
    [household, draft.countryId, year, spmMetadata]
  );
  const householdNotReady = forHousehold && (!householdRunnable || !householdValidation?.isValid);
  const saving = saveMutation.isPending || starting;
  // Before the browser draws, so the page locks along with the bar.
  useLayoutEffect(() => {
    onSavingChange(saving);
    return () => onSavingChange(false);
  }, [saving, onSavingChange]);

  /** One press of either report button, as analytics counts it. */
  const countRun = () =>
    trackReportRunStarted({
      countryId: draft.countryId,
      regionKind: forHousehold ? 'household' : regionKindOf(region, draft.countryId),
      yearsInWindow: windowYears,
      provisionCount: adjusted.length,
      baseline: baseline.forRun ? 'saved_reform' : 'current_law',
    });

  /**
   * Calculates the draft for the report it was opened from: that report
   * again, under its link, or a new one, which leaves that report and the
   * reform it was run from as they are.
   */
  const calculateFromReport = (action: 'update' | 'create', report: ReportToChange) => {
    saveMutation.reset();
    setLastRunOnHousehold(null);
    setWaitingChoice(null);
    countRun();
    const runDraft = structuredClone(draft);
    const { parameters: draftParameters } = draftToReform(runDraft, currentLawValues);
    const typedName = runDraft.label.trim();
    const request = {
      provisions: provisionsToRun(runDraft.provisions, year, parameters, runDraft.countryId),
      parameters: draftParameters,
      year,
      region: forHousehold ? undefined : region,
      windowYears,
      householdDraft: forHousehold ? runDraft : undefined,
      baseline: baseline.forRun,
      // The report's own comparison, unchanged, is left as its record has it.
      baselineReformId: baseline.comparesAsReport ? undefined : (baseline.forRun?.reformId ?? null),
      dynamics: runDraft.dynamics ?? [],
      savedDynamic: runDraft.savedDynamic,
      name: typedName && typedName !== report.name ? typedName : null,
      valuesChanged: !sameReformChanges(report.parameters, draftParameters, {
        currentLaw: parameters,
        isDynamic: (path) => isDynamicParameter(modelAssumptions.catalog, path),
      }),
      regionChanged: populationDiffers(
        report,
        forHousehold ? { household: runDraft.population?.household } : { region }
      ),
      fromDraft: true,
      draftStartedAt: runDraft.startedAt,
      // Trying again after a failure changes what this press saved.
      onDynamicsSaved: ({ saved, savedDynamic }: DynamicSave) => {
        if (saved) {
          recordSavedAssumptions(savedDynamic, {
            startedWith: runDraft.savedDynamic,
            startedAt: runDraft.startedAt,
          });
        }
      },
    };
    void (action === 'update'
      ? reportCalculation.recompute({ ...request, report })
      : reportCalculation.createReport({
          ...request,
          title: report.name,
          ranReform: report.parameters.length > 0,
          sourceNote: SOURCE_NOTES[runDraft.source] ?? 'Draft reform',
        }));
  };
  // A draft kept across a model update can change a parameter the model
  // has since dropped. Saving and running would both send it, and the API
  // refuses a policy that sets it, so it stops both.
  // On the v2 routes only the names the catalog lacks count: the rest may
  // not have loaded yet.
  const draftMissingParameters = pathsMissingFromModel(
    adjusted.map((provision) => provision.path),
    parameters,
    catalogMissingNamesForRoutes(catalogMissingNames)
  );

  return (
    <section
      aria-label="Reform actions"
      // Stuck to the scroll area's very bottom, over the page's own padding
      // (a sticky bar stops at the padding), so nothing shows under it.
      className="tw:-bottom-lg tw:pb-lg tw:sm:-bottom-2xl tw:sm:pb-2xl"
      style={{
        position: 'sticky',
        // Over the reform scrolling under it, but under the add bar (10),
        // whose search results and policy tree open down over the page.
        zIndex: 5,
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.xs,
        paddingTop: spacing.md,
        // The page's own grey, so the bar reads as part of the page: only a
        // hairline above it parts the reform scrolling underneath.
        borderTop: `1px solid ${colors.border.light}`,
        background: colors.gray[50],
      }}
    >
      {/* On a phone the controls are two to a row, and the run takes the last row. */}
      <div
        className="tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:max-sm:flex-col tw:max-sm:items-stretch"
        style={{ gap: spacing.sm }}
      >
        <div
          inert={saving}
          className={cn(
            'tw:flex tw:flex-wrap tw:items-center tw:max-sm:grid tw:max-sm:grid-cols-2 tw:max-sm:[&>*]:w-full',
            saving && 'tw:opacity-50'
          )}
          style={{ gap: spacing.sm }}
        >
          <YearsPicker
            year={year}
            windowYears={windowYears}
            yearOptions={yearOptions}
            windowOptions={windowOptions}
            onYearChange={setDraftYear}
            onWindowChange={setDraftWindowYears}
            windowChoice={!oneYearOnly}
          />
          <PopulationPicker
            value={forHousehold ? '' : (region ?? '')}
            onChange={(next) => {
              setWaitingChoice(null);
              setDraftPopulation({ scope: 'national', region: next });
            }}
            regions={regions}
            countryId={draft.countryId}
            household={
              householdOffered
                ? {
                    chosen: chosenHousehold,
                    onChooseNew: () => chooseHousehold('new'),
                    savedHouseholds: (close) => (
                      <SavedHouseholdOptions
                        countryId={draft.countryId as AssociationCountryId}
                        year={String(year)}
                        selectedId={forHousehold ? draft.population.savedHouseholdId : undefined}
                        onSelect={(saved) => {
                          chooseHousehold(saved);
                          close();
                        }}
                      />
                    ),
                  }
                : undefined
            }
          />
          <BaselinePicker
            value={baseline.reform?.id}
            onChange={(reformId) =>
              setDraftBaseline(reformId, {
                asSaved: baseline.options.some((option) => option.id === reformId),
              })
            }
            reforms={baseline.options}
            reportComparison={baseline.reportComparison}
          />
          {/* On API v2 the run's model assumptions have their own panel, under the reform. */}
          {V3_API_ROUTES === 'v2' && onAddAssumptions && dynamics.length === 0 && (
            <AddAssumptionsButton onClick={onAddAssumptions} />
          )}
        </div>
        <div
          className="tw:ml-auto tw:flex tw:flex-wrap tw:items-center tw:max-sm:ml-0 tw:max-sm:grid tw:max-sm:grid-cols-2 tw:max-sm:[&>*]:w-full"
          style={{ gap: spacing.sm }}
        >
          {/* On a phone, boxed like Save beside it; wider, a text button. */}
          <Button
            variant={phone ? 'outline' : 'ghost'}
            onClick={() => clearDraftReform()}
            disabled={saving}
          >
            Discard
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              // An earlier run's failure is no longer what the bar tells of.
              saveAndRunMutation.reset();
              reportCalculation.clearError();
              saveMutation.mutate({
                startedWith: draft.savedDynamic,
                startedAt: draft.startedAt,
              });
            }}
            disabled={
              nothingToSave ||
              dynamicsLoading ||
              saving ||
              currentLawUnavailable ||
              draftMissingParameters.length > 0
            }
          >
            {saveMutation.isPending ? 'Saving…' : saveLabel}
          </Button>
          <ReportRunButtons
            layout="bar"
            countryId={draft.countryId}
            reportId={draft.report?.id ?? null}
            working={reportCalculation.working ?? (starting ? 'create' : null)}
            onUpdate={() => draft.report && calculateFromReport('update', draft.report)}
            onCreate={() => {
              if (draft.report) {
                calculateFromReport('create', draft.report);
                return;
              }
              // Likewise an earlier save that failed.
              saveMutation.reset();
              reportCalculation.clearError();
              setLastRunOnHousehold(forHousehold);
              setWaitingChoice(null);
              countRun();
              saveAndRunMutation.mutate({
                runDraft: structuredClone(draft),
                runBaseline: baseline.forRun,
                runParameters: parameters,
                runOnHousehold: forHousehold,
                runCurrentLawAlone: currentLawRun,
              });
            }}
            currentLawAlone={currentLawRun}
            disabled={
              (adjusted.length === 0 && !currentLawRun) ||
              dynamicsLoading ||
              saving ||
              baseline.pending ||
              baseline.failed ||
              baseline.matchesDraft ||
              currentLawUnavailable ||
              baseline.missingParameters.length > 0 ||
              draftMissingParameters.length > 0 ||
              householdNotReady
            }
            title={
              nothingToRun
                ? 'Adjust at least one value from current law to create a report'
                : undefined
            }
          />
        </div>
      </div>

      {waitingChoice && (
        <div
          role="alert"
          // Its answers change the draft, so a save locks them too.
          inert={saving}
          className={cn(saving && 'tw:opacity-50')}
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: spacing.sm,
            fontSize: typography.fontSize.sm,
            color: colors.text.primary,
          }}
        >
          <span>
            The household described in this draft is not saved. Replace it with{' '}
            {waitingChoice.choice === 'new'
              ? NEW_HOUSEHOLD_LABEL.toLowerCase()
              : savedHouseholdName(waitingChoice.choice)}
            ?
          </span>
          <Button
            size="sm"
            onClick={() => {
              setWaitingChoice(null);
              putHouseholdInDraft(waitingChoice.choice);
            }}
          >
            Replace household
          </Button>
          <Button
            size="sm"
            variant="outline"
            // Kept, it is what the run is on, also when a place was chosen before.
            onClick={() => {
              setWaitingChoice(null);
              setDraftPopulation({ scope: 'household' });
            }}
          >
            Keep this household
          </Button>
        </div>
      )}

      {/* Unchanged parameters still leave the run quietly; only "nothing changed" is said. */}
      {nothingToRun && (
        <p
          style={{
            margin: 0,
            textAlign: 'right',
            fontSize: typography.fontSize.xs,
            color: colors.text.tertiary,
          }}
        >
          No values differ from current law yet. Adjust at least one value to create a report.
        </p>
      )}
      {adjusted.length > 0 && baseline.matchesDraft && baseline.reform && (
        <p
          style={{
            margin: 0,
            textAlign: 'right',
            fontSize: typography.fontSize.xs,
            color: colors.text.tertiary,
          }}
        >
          This reform matches {savedReformName(baseline.reform)}. Change a value or compare with
          something else.
        </p>
      )}

      {baseline.failed && (
        <ErrorState
          compact
          title="Could not load current law for the comparison"
          onRetry={baseline.retry}
        />
      )}

      {draftMissingParameters.length > 0 && (
        <MissingParametersNotice subject="This reform" parameterPaths={draftMissingParameters}>
          Remove {draftMissingParameters.length === 1 ? 'it' : 'them'} from the reform to save or
          run it.
        </MissingParametersNotice>
      )}

      {baseline.reform && baseline.missingParameters.length > 0 && (
        <MissingParametersNotice
          subject={`The reform it is compared with, ${savedReformName(baseline.reform)},`}
          parameterPaths={baseline.missingParameters}
        />
      )}

      {forHousehold && householdRunnable && householdValidation && !householdValidation.isValid && (
        <p
          style={{
            margin: 0,
            textAlign: 'right',
            fontSize: typography.fontSize.xs,
            color: colors.error,
          }}
        >
          {householdValidation.errors[0]?.message}
        </p>
      )}

      {(reportCalculation.error || runError || saveError) && (
        <p
          role="alert"
          style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.error }}
        >
          {saveError instanceof DynamicSaveError
            ? 'Could not save the model assumptions. Try again.'
            : saveError
              ? 'Could not save the reform. Try again.'
              : (reportCalculation.error ?? runError)}
        </p>
      )}
    </section>
  );
}
