import { useState } from 'react';
import {
  IconCalendarEvent,
  IconChartBar,
  IconChevronDown,
  IconInfoCircle,
  IconPencil,
  IconPlus,
} from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { ReformNotFoundError } from '@/api/reformStore';
import { BrowserOnlyIdError } from '@/api/v2Associations';
import { isV2ApiError } from '@/api/v2UserClient';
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
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { colors, spacing, typography } from '@/designTokens';
import { useReformStore } from '@/hooks/useFlagshipStores';
import { useRunFlagshipReport } from '@/hooks/useRunFlagshipReport';
import { DynamicSaveError, useSaveDynamics, type DynamicSave } from '@/hooks/useSaveDynamics';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import {
  clearDraftReform,
  DraftReform,
  draftToReform,
  draftYear,
  getDraftReform,
  provisionAdjusts,
  provisionsToRun,
  setDraftBaseline,
  setDraftEditingReform,
  setDraftLabel,
  setDraftPopulation,
  setDraftSavedDynamic,
  setDraftWindowYears,
  setDraftYear,
} from '@/libs/draftReform';
import { UNTITLED_REFORM } from '@/libs/flagship/draftLabels';
import { dynamicValues, holdsDynamicValues } from '@/libs/flagship/dynamicMatch';
import {
  catalogMissingNamesForRoutes,
  pathsMissingFromModel,
} from '@/libs/flagship/missingParameters';
import { findMatchingReform } from '@/libs/flagship/reformMatch';
import { dynamicsFromPolicy } from '@/libs/flagship/reportProvenance';
import type { RunReportBaseline } from '@/libs/flagship/runReport';
import { windowSizeChoices, windowSizeWithin } from '@/libs/flagship/supportedYears';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { getLastSupportedYear, getTaxYears } from '@/libs/metadataUtils';
import { RootState } from '@/store';
import type { Reform } from '@/types/ingredients/Reform';
import type { SavedDynamic } from '@/types/ingredients/SavedDynamic';
import { regionKindOf, trackReportRunStarted } from '@/utils/analytics';
import BaselinePicker, { savedReformName, useDraftBaseline } from './BaselinePicker';
import PopulationPicker from './PopulationPicker';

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
}: {
  year: number;
  windowYears: number;
  yearOptions: number[];
  /** The window lengths offered from `year`, none past the last year the model covers. */
  windowOptions: number[];
  onYearChange: (year: number) => void;
  onWindowChange: (windowYears: number) => void;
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
            <span style={fieldLabel}>View budgetary impacts over</span>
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
            {named ? draft.label : 'Name your reform'}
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
}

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
}: {
  draft: DraftReform;
  /**
   * Opens Build's model assumptions panel. Given while it is closed, the
   * bar offers "Add model assumptions" while the draft has none (on the
   * API v2 routes, which keep them apart from the reform).
   */
  onAddAssumptions?: () => void;
  /**
   * The draft's current-law values are still loading, or failed to (on the
   * v2 routes). Saving keeps only the values that differ from current law,
   * so neither save can run until they are in.
   */
  currentLawUnavailable?: boolean;
}) {
  const nav = useAppNavigate();
  const queryClient = useQueryClient();
  const runReport = useRunFlagshipReport();
  const reformStore = useReformStore();
  const saveDynamics = useSaveDynamics();
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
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
  const windowYears = windowSizeWithin(draft.windowYears ?? 1, year, lastSupportedYear);
  const windowOptions = windowSizeChoices(WINDOW_YEARS, year, lastSupportedYear);

  // Who the report runs on: the whole country, a state, or a congressional district.
  const region = draft.population?.region;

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
      { runDraft, runBaseline, runParameters }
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
      // The window as the bar showed it: ending by the last year the model covers.
      const runWindowYears = windowSizeWithin(
        runDraft.windowYears ?? 1,
        runYear,
        lastSupportedYear
      );
      void runReport.run(
        runDraft.label.trim() || UNTITLED_REFORM,
        SOURCE_NOTES[runDraft.source] ?? 'Draft reform',
        // Described as they stand in the year the report simulates.
        provisionsToRun(runDraft.provisions, runYear, parameters, runDraft.countryId),
        saved.id,
        runYear,
        {
          fromDraft: true,
          // The run reuses the policy this save made, if it made one. A
          // reused reform's policy may predate typed saves, and parameters
          // that loaded during the save describe the reform differently
          // from it: in both cases the run makes its own.
          reformPolicies: reused || runParameters !== parameters ? undefined : saved,
          region: runDraft.population?.region,
          windowYears: runWindowYears > 1 ? runWindowYears : undefined,
          baseline: runBaseline,
          dynamics: runDraft.dynamics?.length ? runDraft.dynamics : undefined,
          // Both sides name the saved dynamic's dynamic; none without one.
          dynamicId: dynamicSave?.savedDynamic.dynamicId ?? undefined,
        }
      );
    },
  });

  const empty = draft.provisions.length === 0;
  // The quick name box under the run bar, open while the reader types.
  const [naming, setNaming] = useState(false);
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
  const starting = saveAndRunMutation.isPending || runReport.isRunning;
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
          />
          <PopulationPicker
            value={region ?? ''}
            onChange={(next) => setDraftPopulation({ scope: 'national', region: next })}
            regions={regions}
            countryId={draft.countryId}
          />
          <BaselinePicker
            value={baseline.reform?.id}
            onChange={setDraftBaseline}
            reforms={baseline.options}
          />
          {/* On API v2 the run's model assumptions have their own panel, under the reform. */}
          {V3_API_ROUTES === 'v2' && onAddAssumptions && dynamics.length === 0 && (
            <span className="tw:inline-flex tw:items-center" style={{ gap: spacing.xs }}>
              <button
                type="button"
                onClick={onAddAssumptions}
                // Boxed like the year, population and comparison pickers beside it.
                // On a phone, where half a row is narrow, its words may wrap.
                className="tw:inline-flex tw:h-11 tw:cursor-pointer tw:items-center tw:rounded-md tw:border tw:border-input tw:bg-white tw:px-3 tw:text-sm tw:whitespace-nowrap tw:shadow-xs tw:transition-colors tw:hover:border-primary-500 tw:max-sm:min-w-0 tw:max-sm:flex-1 tw:max-sm:whitespace-normal tw:max-sm:text-left tw:max-sm:leading-tight"
                style={{
                  gap: spacing.xs,
                  fontFamily: typography.fontFamily.primary,
                  color: colors.text.secondary,
                }}
              >
                Add model assumptions
                <IconPlus size={16} aria-hidden className="tw:shrink-0" />
              </button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={MODEL_ASSUMPTIONS_EXPLANATION}
                    className="tw:inline-flex tw:shrink-0 tw:cursor-help tw:items-center tw:justify-center tw:rounded-full tw:text-gray-500 tw:hover:text-primary-700 tw:max-sm:size-10"
                    style={{ padding: 0, border: 'none', background: 'transparent' }}
                  >
                    <IconInfoCircle size={16} aria-hidden />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" style={{ maxWidth: 260 }}>
                  {MODEL_ASSUMPTIONS_EXPLANATION}
                </TooltipContent>
              </Tooltip>
            </span>
          )}
        </div>
        <div
          className="tw:ml-auto tw:flex tw:flex-wrap tw:items-center tw:max-sm:ml-0 tw:max-sm:grid tw:max-sm:grid-cols-2 tw:max-sm:[&>*]:w-full"
          style={{ gap: spacing.sm }}
        >
          {/* An unnamed reform runs as "Untitled reform": said in the bar's own row, with a quick way to name it. */}
          {adjusted.length > 0 &&
            (!draft.label.trim() || naming) &&
            (naming ? (
              <input
                autoFocus
                value={draft.label}
                onChange={(event) => setDraftLabel(event.target.value)}
                onBlur={() => setNaming(false)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === 'Escape') {
                    setNaming(false);
                  }
                }}
                placeholder="Name your reform"
                aria-label="Reform name"
                className="tw:w-[220px] tw:max-w-full tw:max-sm:col-span-2"
                style={{
                  height: 36,
                  padding: `0 ${spacing.sm}`,
                  border: `1px solid ${colors.border.light}`,
                  borderRadius: 6,
                  background: colors.background.primary,
                  fontSize: typography.fontSize.sm,
                  fontFamily: typography.fontFamily.primary,
                  color: colors.text.primary,
                }}
              />
            ) : (
              <span
                className="tw:max-sm:col-span-2"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: spacing.xs,
                  fontSize: typography.fontSize.sm,
                  color: colors.text.secondary,
                }}
              >
                <span>No name yet. The report will be called “{UNTITLED_REFORM}”.</span>
                <Button size="sm" variant="ghost" onClick={() => setNaming(true)}>
                  <IconPencil size={14} aria-hidden />
                  Name it
                </Button>
              </span>
            ))}
          <Button variant="ghost" onClick={() => clearDraftReform()}>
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
                regionKind: regionKindOf(region, draft.countryId),
                yearsInWindow: windowYears,
                provisionCount: adjusted.length,
                baseline: baseline.forRun ? 'saved_reform' : 'current_law',
              });
              saveAndRunMutation.mutate({
                runDraft: structuredClone(draft),
                runBaseline: baseline.forRun,
                runParameters: parameters,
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
              draftMissingParameters.length > 0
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

      {(runReport.error || saveError) && (
        <p
          role="alert"
          style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.error }}
        >
          {saveError instanceof DynamicSaveError
            ? 'Could not save the model assumptions. Try again.'
            : saveError
              ? 'Could not save the reform. Try again.'
              : runReport.error}
        </p>
      )}
    </section>
  );
}
