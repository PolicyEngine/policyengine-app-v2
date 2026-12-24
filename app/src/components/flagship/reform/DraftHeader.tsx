import { useMemo, useState } from 'react';
import { IconCalendarEvent, IconChartBar, IconChevronDown, IconPencil } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { shallowEqual, useSelector } from 'react-redux';
import { ReformNotFoundError } from '@/api/reformStore';
import type { SavedHousehold } from '@/api/savedHouseholdStore';
import { BrowserOnlyIdError } from '@/api/v2Associations';
import { isV2ApiError } from '@/api/v2UserClient';
import { savedHouseholdName } from '@/components/flagship/household/savedHouseholdDisplay';
import SavedHouseholdOptions from '@/components/flagship/household/SavedHouseholdOptions';
import { InfoIconButton } from '@/components/flagship/InfoIconButton';
import MissingParametersNotice from '@/components/flagship/MissingParametersNotice';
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
import { useRunFlagshipReport } from '@/hooks/useRunFlagshipReport';
import { useRunHouseholdReport } from '@/hooks/useRunHouseholdReport';
import { DynamicSaveError, useSaveDynamics, type DynamicSave } from '@/hooks/useSaveDynamics';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { useV3Variables } from '@/hooks/useV3Variables';
import {
  clearDraftReform,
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
  setDraftLabel,
  setDraftPopulation,
  setDraftSavedDynamic,
  setDraftWindowYears,
  setDraftYear,
} from '@/libs/draftReform';
import { householdMatchesReportYear } from '@/libs/flagship/copyHouseholdToYear';
import { UNTITLED_HOUSEHOLD, UNTITLED_REFORM } from '@/libs/flagship/draftLabels';
import { dynamicValues, holdsDynamicValues } from '@/libs/flagship/dynamicMatch';
import { newV3Household } from '@/libs/flagship/householdReport';
import {
  catalogMissingNamesForRoutes,
  pathsMissingFromModel,
} from '@/libs/flagship/missingParameters';
import { findMatchingReform } from '@/libs/flagship/reformMatch';
import { dynamicsFromPolicy } from '@/libs/flagship/reportProvenance';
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
import BaselinePicker, { savedReformName, useDraftBaseline } from './BaselinePicker';
import { ReplaceUnsavedQuestion } from './DraftSectionHeader';
import PopulationPicker, { NEW_HOUSEHOLD_LABEL } from './PopulationPicker';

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

/** What model assumptions are, beside the button that adds them. */
const MODEL_ASSUMPTIONS_EXPLANATION =
  'Optional settings for how the model simulates the reform, such as how much people change their work hours in response to it.';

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
 * model covers.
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
  yearOptions: number[];
  /** The window lengths offered from `year`, none past the last year the model covers. */
  windowOptions: number[];
  onYearChange: (year: number) => void;
  onWindowChange: (windowYears: number) => void;
  /**
   * Whether a window of several years is offered: not for a household
   * report, which covers one year.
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
        <button
          type="button"
          aria-label={`${label}: ${span}`}
          className="tw:inline-flex tw:h-11 tw:cursor-pointer tw:items-center tw:rounded-md tw:border tw:border-input tw:bg-white tw:px-3 tw:text-left tw:text-sm tw:whitespace-nowrap tw:shadow-xs tw:transition-colors tw:hover:border-primary-500"
          style={{ gap: spacing.sm, fontFamily: typography.fontFamily.primary }}
        >
          <span aria-hidden style={{ display: 'inline-flex', color: colors.text.tertiary }}>
            <IconCalendarEvent size={16} />
          </span>
          {/* The label over the choice: the bar fits on one line. */}
          <span className="tw:flex tw:min-w-0 tw:flex-col tw:leading-tight">
            <span style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
              {label}
            </span>
            <span style={{ fontWeight: typography.fontWeight.medium, color: colors.text.primary }}>
              {span}
            </span>
          </span>
          <IconChevronDown
            size={14}
            aria-hidden
            style={{
              color: colors.text.tertiary,
              transform: open ? 'rotate(180deg)' : undefined,
              transition: 'transform 160ms ease',
            }}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="Report years"
        style={{ width: 320, padding: spacing.lg, fontFamily: typography.fontFamily.primary }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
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
 * The reform's title: its name. The run's settings and what to do with
 * the draft — the year, who the report runs on, discard, save, run —
 * come last, in the bar under the reform (DraftRunBar).
 */
export default function DraftHeader({ draft }: { draft: DraftReform }) {
  const [editing, setEditing] = useState(false);
  const named = draft.label.trim().length > 0;
  const titleText: React.CSSProperties = {
    fontSize: typography.fontSize['2xl'],
    fontWeight: typography.fontWeight.semibold,
    fontFamily: typography.fontFamily.primary,
    lineHeight: typography.lineHeight.tight,
  };

  return (
    <header style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
      {/* The name reads as a title with a pencil after it; a click opens it
          to typing, and Enter, Escape or a click away closes it again. */}
      {editing ? (
        <input
          // Opened by the reader's click: the cursor goes straight to the name.
          autoFocus
          value={draft.label}
          onChange={(event) => setDraftLabel(event.target.value)}
          onFocus={(event) => event.target.select()}
          onBlur={() => setEditing(false)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === 'Escape') {
              event.currentTarget.blur();
            }
          }}
          placeholder="Name your reform"
          aria-label="Reform name"
          className="tw:w-full tw:rounded-md tw:border tw:border-primary-500 tw:bg-white tw:focus:outline-none"
          style={{
            ...titleText,
            marginLeft: `-${spacing.sm}`,
            padding: `2px ${spacing.sm}`,
            color: colors.text.primary,
          }}
        />
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          aria-label="Rename the reform"
          title="Rename the reform"
          className="tw:group tw:cursor-pointer tw:rounded-md tw:border tw:border-transparent tw:hover:border-border-light tw:max-sm:min-h-10"
          style={{
            ...titleText,
            display: 'inline-flex',
            alignItems: 'center',
            alignSelf: 'flex-start',
            gap: spacing.sm,
            maxWidth: '100%',
            marginLeft: `-${spacing.sm}`,
            padding: `2px ${spacing.sm}`,
            background: 'transparent',
            textAlign: 'left',
            color: named ? colors.text.primary : colors.text.tertiary,
          }}
        >
          <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            {/* Unnamed, it reads as the report will be called. */}
            {named ? draft.label : UNTITLED_REFORM}
          </span>
          <IconPencil
            size={18}
            aria-hidden
            className="tw:shrink-0 tw:text-gray-500 tw:group-hover:text-primary-700"
          />
        </button>
      )}
    </header>
  );
}

/**
 * The last step, under the reform: the run's year, who it runs on and
 * what it is compared with on the left; throwing the draft away, saving
 * it and running it on the right. It stays at the bottom of the window
 * while the reform is longer than the screen, so the run is never a
 * scroll away, and settles in place under the table once the table ends.
 */
/** What "Save and run" saves and runs, fixed when the button is pressed. */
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
}

/** A household chosen in the Population menu: one of the saved ones, or a new one. */
type HouseholdChoice = SavedHousehold | 'new';

/** What Save saves for, fixed when the button is pressed. */
interface SaveRequest {
  /** The saved assumptions the draft came from. */
  startedWith: DraftReform['savedDynamic'];
  /** When the draft was started: which draft it is. */
  startedAt: DraftReform['startedAt'];
}

export function DraftRunBar({
  draft,
  currentLawUnavailable = false,
  onAddAssumptions,
  onHouseholdChosen,
}: {
  draft: DraftReform;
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
   * v2 routes). Saving keeps only the values that differ from current law,
   * so neither save can run until they are in.
   */
  currentLawUnavailable?: boolean;
}) {
  const nav = useAppNavigate();
  const queryClient = useQueryClient();
  const phone = useMediaQuery(PHONE_QUERY);
  const runReport = useRunFlagshipReport();
  const runHouseholdReport = useRunHouseholdReport();
  // Whether the run last started here was a household report's; none yet.
  const [lastRunOnHousehold, setLastRunOnHousehold] = useState<boolean | null>(null);
  const variables = useV3Variables();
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
  // A household report covers one year: the draft keeps its window for a place.
  const windowYears = forHousehold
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

  // What the report compares the reform with: current law, or a saved reform.
  const baseline = useDraftBaseline(draft);

  // Saving changes the reform the draft came from, or saves a new one.
  // When that reform is no longer in this store (deleted, or another
  // user's), the draft is saved as a new reform instead.
  const saveReform = async (draftToSave: DraftReform): Promise<Reform> => {
    const payload = draftToReform(draftToSave, currentLawValues);
    if (draftToSave.editingReformId) {
      try {
        return await reformStore.update(draftToSave.editingReformId, {
          label: payload.label,
          parameters: payload.parameters,
          provenance: payload.provenance,
        });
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
  // same way, as a saved dynamic. A save that fails runs nothing.
  const saveForRun = async (
    runDraft: DraftReform
  ): Promise<{ reform: Reform; reused: boolean; dynamicSave: DynamicSave | null }> => {
    const dynamicSave = await saveDynamics({
      countryId: runDraft.countryId,
      year: draftYear(runDraft),
      dynamics: runDraft.dynamics ?? [],
      savedDynamic: runDraft.savedDynamic,
    });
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
  // run is the draft as it stood when "Save and run" was pressed, the one
  // that was saved, whatever is edited while the save is in flight.
  const saveAndRunMutation = useMutation({
    mutationFn: ({ runDraft }: DraftRunRequest) => saveForRun(runDraft),
    onSuccess: (
      { reform: saved, reused, dynamicSave },
      { runDraft, runBaseline, runParameters, runOnHousehold }
    ) => {
      queryClient.invalidateQueries({ queryKey: ['reforms'] });
      if (!reused) {
        setDraftEditingReform(saved.id!);
      }
      // Likewise a saved dynamic the run saved: trying again changes it.
      if (dynamicSave?.saved && dynamicSave.savedDynamic.id) {
        setDraftSavedDynamic({
          id: dynamicSave.savedDynamic.id,
          label: dynamicSave.savedDynamic.label ?? '',
        });
      }
      const runYear = draftYear(runDraft);
      // The run reuses the policy this save made, if it made one. A
      // reused reform's policy may predate typed saves, and parameters
      // that loaded during the save describe the reform differently
      // from it: in both cases the run makes its own.
      const reformPolicies = reused || runParameters !== parameters ? undefined : saved;
      // Described as they stand in the year the report simulates.
      const runProvisions = provisionsToRun(
        runDraft.provisions,
        runYear,
        parameters,
        runDraft.countryId
      );
      const runDynamics = runDraft.dynamics?.length ? runDraft.dynamics : undefined;
      // Both sides name the saved dynamic's dynamic; none without one.
      const runDynamicId = dynamicSave?.savedDynamic.dynamicId ?? undefined;
      if (runOnHousehold) {
        void runHouseholdReport.run({
          draft: runDraft,
          title: runDraft.label.trim() || UNTITLED_REFORM,
          provisions: runProvisions,
          reformId: saved.id,
          reformV2PolicyId: reformPolicies?.v2PolicyId,
          baseline: runBaseline,
          dynamics: runDynamics,
          dynamicId: runDynamicId,
        });
        return;
      }
      // The window as the bar showed it: ending by the last year the model covers.
      const runWindowYears = windowSizeWithin(
        runDraft.windowYears ?? 1,
        runYear,
        lastSupportedYear
      );
      void runReport.run(
        runDraft.label.trim() || UNTITLED_REFORM,
        SOURCE_NOTES[runDraft.source] ?? 'Draft reform',
        runProvisions,
        saved.id,
        runYear,
        {
          fromDraft: true,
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
  // The report models what the reform changes: a parameter added but
  // left at current law stays in the draft, out of the run.
  const adjusted = draft.provisions.filter((provision) =>
    provisionAdjusts(provision, parameters?.[provision.path]?.values)
  );
  // Saving keeps only those values, so a new reform that changes nothing
  // has nothing to save. A saved reform being edited can still go back to
  // current law.
  const reformToSave = !empty && (!!draft.editingReformId || adjusted.length > 0);
  // Model assumptions are saved for the values that differ from theirs.
  const dynamics = draft.dynamics ?? [];
  const assumptionsToSave = dynamics.some((dynamic) =>
    provisionAdjusts(dynamic, modelAssumptions.catalog.parameters[dynamic.path]?.values)
  );
  const nothingToSave = !reformToSave && !assumptionsToSave;

  /**
   * The draft Save saved records the saved assumptions it just saved,
   * unless others were chosen while it saved. A draft started since (its
   * own `startedAt`) keeps its own.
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
            // The same values, dated: a list keeps the lists it came in with.
            return savedValue
              ? { ...savedValue, ...(dynamic.listOrigin ? { listOrigin: dynamic.listOrigin } : {}) }
              : dynamic;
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
    // Given the draft's start and the saved assumptions it came from, so a
    // draft started, or others chosen, while it saves keeps its own.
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
    onSuccess: (reform) => {
      if (reform) {
        queryClient.invalidateQueries({ queryKey: ['reforms'] });
        clearDraftReform();
        nav.push(`/${draft.countryId}/reforms?filter=yours`);
      }
    },
  });
  const saveError = saveMutation.error ?? saveAndRunMutation.error;
  const starting =
    saveAndRunMutation.isPending || runReport.isRunning || runHouseholdReport.isRunning;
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
          className="tw:flex tw:flex-wrap tw:items-center tw:max-sm:grid tw:max-sm:grid-cols-2 tw:max-sm:[&>*]:w-full"
          style={{ gap: spacing.sm }}
        >
          <YearsPicker
            year={year}
            windowYears={windowYears}
            yearOptions={yearOptions}
            windowOptions={windowOptions}
            onYearChange={setDraftYear}
            onWindowChange={setDraftWindowYears}
            windowChoice={!forHousehold}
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
            onChange={setDraftBaseline}
            reforms={baseline.options}
          />
          {/* On API v2 the run's model assumptions have their own panel, under the reform. */}
          {V3_API_ROUTES === 'v2' && onAddAssumptions && dynamics.length === 0 && (
            // Boxed like the year, population and comparison pickers beside
            // it, its words set like their values, and an information icon in
            // the box that says what model assumptions are, as "Include
            // contributed" has. On a phone, where half a row is narrow, its
            // words may wrap, and the box keeps little padding on its right
            // and around the icon.
            <div className="tw:flex tw:h-11 tw:items-center tw:gap-xs tw:rounded-md tw:border tw:border-input tw:bg-white tw:pr-3 tw:shadow-xs tw:transition-colors tw:hover:border-primary-500 tw:max-sm:min-w-0 tw:max-sm:gap-0.5 tw:max-sm:pr-xs">
              <button
                type="button"
                onClick={onAddAssumptions}
                className="tw:flex tw:h-full tw:min-w-0 tw:flex-1 tw:cursor-pointer tw:items-center tw:rounded-md tw:border-none tw:bg-transparent tw:pl-3 tw:text-sm tw:whitespace-nowrap tw:max-sm:whitespace-normal tw:max-sm:text-left tw:max-sm:leading-tight"
                style={{
                  fontFamily: typography.fontFamily.primary,
                  fontWeight: typography.fontWeight.medium,
                  color: colors.text.primary,
                }}
              >
                Add model assumptions
              </button>
              <InfoIconButton explanation={MODEL_ASSUMPTIONS_EXPLANATION} tooltipMaxWidth={260} />
            </div>
          )}
        </div>
        <div
          className="tw:ml-auto tw:flex tw:flex-wrap tw:items-center tw:max-sm:ml-0 tw:max-sm:grid tw:max-sm:grid-cols-2 tw:max-sm:[&>*]:w-full"
          style={{ gap: spacing.sm }}
        >
          {/* On a phone, boxed like Save beside it; wider, a text button. */}
          <Button variant={phone ? 'outline' : 'ghost'} onClick={() => clearDraftReform()}>
            Discard
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              saveMutation.mutate({
                startedWith: draft.savedDynamic,
                startedAt: draft.startedAt,
              })
            }
            disabled={
              nothingToSave ||
              dynamicsLoading ||
              saveMutation.isPending ||
              starting ||
              currentLawUnavailable ||
              draftMissingParameters.length > 0
            }
          >
            {draft.editingReformId ? 'Save changes' : 'Save'}
          </Button>
          <Button
            className="tw:max-sm:col-span-2"
            onClick={() => {
              trackReportRunStarted({
                countryId: draft.countryId,
                regionKind: forHousehold ? 'household' : regionKindOf(region, draft.countryId),
                yearsInWindow: windowYears,
                provisionCount: adjusted.length,
                baseline: baseline.forRun ? 'saved_reform' : 'current_law',
              });
              setLastRunOnHousehold(forHousehold);
              setWaitingChoice(null);
              saveAndRunMutation.mutate({
                runDraft: structuredClone(draft),
                runBaseline: baseline.forRun,
                runParameters: parameters,
                runOnHousehold: forHousehold,
              });
            }}
            disabled={
              adjusted.length === 0 ||
              dynamicsLoading ||
              starting ||
              saveMutation.isPending ||
              baseline.pending ||
              baseline.failed ||
              baseline.matchesDraft ||
              currentLawUnavailable ||
              baseline.missingParameters.length > 0 ||
              draftMissingParameters.length > 0 ||
              householdNotReady
            }
            title={
              !empty && adjusted.length === 0
                ? 'Adjust at least one value from current law to run the report'
                : undefined
            }
          >
            <IconChartBar size={16} />
            {starting
              ? 'Starting report…'
              : // With a budget window, the run covers its years.
                `Save and run ${yearsLabel(year, windowYears)} report`}
          </Button>
        </div>
      </div>

      {waitingChoice && (
        <ReplaceUnsavedQuestion
          replaceLabel="Replace household"
          keepLabel="Keep this household"
          onReplace={() => {
            setWaitingChoice(null);
            putHouseholdInDraft(waitingChoice.choice);
          }}
          // Kept, it is what the run is on, also when a place was chosen before.
          onKeep={() => {
            setWaitingChoice(null);
            setDraftPopulation({ scope: 'household' });
          }}
        >
          The household described in this draft is not saved. Replace it with{' '}
          {waitingChoice.choice === 'new'
            ? NEW_HOUSEHOLD_LABEL.toLowerCase()
            : savedHouseholdName(waitingChoice.choice)}
          ?
        </ReplaceUnsavedQuestion>
      )}

      {/* Unchanged parameters still leave the run quietly; only "nothing changed" is said. */}
      {!empty && adjusted.length === 0 && (
        <p
          style={{
            margin: 0,
            textAlign: 'right',
            fontSize: typography.fontSize.xs,
            color: colors.text.tertiary,
          }}
        >
          No values differ from current law yet. Adjust at least one value to run the report.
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

      {(runError || saveError) && (
        <p
          role="alert"
          style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.error }}
        >
          {saveError instanceof DynamicSaveError
            ? 'Could not save the model assumptions. Try again.'
            : saveError
              ? 'Could not save the reform. Try again.'
              : runError}
        </p>
      )}
    </section>
  );
}
