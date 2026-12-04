import { useEffect, useRef, useState } from 'react';
import { IconAdjustmentsHorizontal, IconChevronDown, IconPlus, IconX } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Button,
  Input,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Stack,
  Text,
} from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useV3SavedWork } from '@/hooks/useFlagshipStores';
import { savedDynamicQueryKeys, useSavedDynamicStore } from '@/hooks/useSavedDynamicStore';
import { useSaveDynamics } from '@/hooks/useSaveDynamics';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import type { DraftProvision, DraftSavedDynamic } from '@/libs/draftReform';
import {
  SAVED_DYNAMIC_NAME_MAX_LENGTH,
  savedDynamicName,
  UNTITLED_DYNAMIC,
} from '@/libs/flagship/draftLabels';
import {
  dynamicValues,
  findMatchingSavedDynamic,
  holdsDynamicValues,
} from '@/libs/flagship/dynamicMatch';
import {
  dynamicParameterName,
  filterModelAssumptions,
  type ModelAssumptionCatalog,
} from '@/libs/flagship/modelAssumptionCatalog';
import { currentLawIn, dynamicsFromPolicy } from '@/libs/flagship/reportProvenance';
import type { SavedDynamic } from '@/types/ingredients/SavedDynamic';
import { formatCurrentLaw } from '@/utils/parameterValues';
import ValueInput from './ValueInput';

interface ModelAssumptionsControlProps {
  /** The dynamic parameters set for the run, with their values. */
  dynamics: DraftProvision[];
  /** The year the run simulates: a parameter added starts at current law in it. */
  year: number;
  /** Sets a dynamic parameter: one added from the search, or a new value for one set. */
  onSet: (dynamic: DraftProvision, value: unknown) => void;
  onRemove: (path: string) => void;
  disabled?: boolean;
  /** The saved dynamic the values came from or were saved as, and their name. */
  savedDynamic?: DraftSavedDynamic;
  /**
   * Called with a new name, a saved dynamic chosen, or a save that
   * succeeded. Given `dynamics` (a saved dynamic's values, with their
   * dates), they replace those set. Without it the side sheet offers no
   * saved dynamics.
   */
  onSavedDynamicChange?: (savedDynamic: DraftSavedDynamic, dynamics?: DraftProvision[]) => void;
}

const LIST_STYLE = {
  display: 'flex',
  flexDirection: 'column',
  margin: 0,
  padding: 0,
} as const;

const SMALL_TEXT = { fontSize: typography.fontSize.sm, color: colors.text.secondary } as const;

/**
 * The run's dynamic parameters (labelled "Model assumptions"): a button
 * beside the run's other settings, boxed like them, that reads "Default"
 * with none set, a saved dynamic's name when its values are set, or how
 * many are set otherwise. It opens a side sheet listing them with their
 * values and a search of the rest. On the API v2 routes they are kept
 * apart from the reform's changes, which the policy editor edits; a saved
 * reform never holds them.
 */
export default function ModelAssumptionsControl({
  dynamics,
  year,
  onSet,
  onRemove,
  disabled = false,
  savedDynamic,
  onSavedDynamicChange,
}: ModelAssumptionsControlProps) {
  const countryId = useCurrentCountry();
  const { status, catalog, retry } = useV3ModelAssumptions();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const savedDynamics = useSavedDynamicChoice({
    dynamics,
    year,
    catalog,
    savedDynamic,
    onSavedDynamicChange,
  });
  const nameOf = (dynamic: Pick<DraftProvision, 'path' | 'breadcrumb'>) => {
    const name = dynamicParameterName(catalog, dynamic.path);
    // Until the category loads, a parameter set before keeps the name it was set with.
    return name === dynamic.path && dynamic.breadcrumb ? dynamic.breadcrumb : name;
  };
  const setPaths = new Set(dynamics.map((dynamic) => dynamic.path));
  const results = filterModelAssumptions(catalog, query).filter(
    (entry) => catalog.addablePaths.has(entry.path) && !setPaths.has(entry.path)
  );

  const add = (path: string) => {
    const baselineValue = currentLawIn(catalog.parameters[path]?.values, String(year), countryId);
    onSet(
      {
        path,
        breadcrumb: dynamicParameterName(catalog, path),
        unit: catalog.parameters[path]?.unit ?? null,
        baselineValue,
        value: baselineValue,
      },
      baselineValue
    );
    setQuery('');
  };

  const currentLabel = savedDynamics.chosenUnchanged
    ? savedDynamicName(savedDynamics.chosenUnchanged)
    : dynamics.length > 0
      ? `${dynamics.length} changed`
      : 'Default';

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      {/* Boxed like the year, population and comparison pickers beside it. */}
      <button
        type="button"
        aria-label={`Model assumptions: ${currentLabel}`}
        onClick={() => setOpen(true)}
        disabled={disabled}
        className="tw:inline-flex tw:h-11 tw:cursor-pointer tw:items-center tw:rounded-md tw:border tw:border-input tw:bg-white tw:px-3 tw:text-left tw:text-sm tw:whitespace-nowrap tw:shadow-xs tw:transition-colors tw:hover:border-primary-500 tw:disabled:cursor-not-allowed tw:disabled:opacity-50 tw:disabled:hover:border-input"
        style={{ gap: spacing.sm, fontFamily: typography.fontFamily.primary, maxWidth: '100%' }}
      >
        <span aria-hidden style={{ display: 'inline-flex', color: colors.text.tertiary }}>
          <IconAdjustmentsHorizontal size={16} />
        </span>
        {/* The label over the choice: the bar fits on one line. */}
        <span className="tw:flex tw:min-w-0 tw:flex-col tw:leading-tight">
          <span style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
            Model assumptions
          </span>
          <span
            className="tw:truncate"
            style={{
              maxWidth: 200,
              fontWeight: typography.fontWeight.medium,
              color: colors.text.primary,
            }}
          >
            {currentLabel}
          </span>
        </span>
        <IconChevronDown
          size={14}
          aria-hidden
          style={{ flexShrink: 0, color: colors.text.tertiary }}
        />
      </button>
      <SheetContent
        side="right"
        // An explicit width: Tailwind's named sizes (max-w-md) read the
        // app's spacing scale here, which made the sheet 12px wide.
        className="tw:w-full tw:overflow-y-auto tw:sm:max-w-[28rem]"
        style={{ fontFamily: typography.fontFamily.primary }}
      >
        <SheetHeader>
          <SheetTitle>Model assumptions</SheetTitle>
          <SheetDescription>
            How people and businesses respond to the reform in this run, such as labour supply
            responses. They are set for the run and kept apart from the reform's policy changes.
          </SheetDescription>
        </SheetHeader>
        <Stack style={{ gap: spacing.lg, padding: `0 ${spacing.lg} ${spacing.lg}` }}>
          {status === 'error' ? (
            <Stack role="alert" style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
              <Text style={{ fontSize: typography.fontSize.sm, color: colors.error }}>
                Could not load the model assumptions
              </Text>
              <Button size="sm" variant="outline" onClick={() => retry()}>
                Try again
              </Button>
            </Stack>
          ) : null}
          {onSavedDynamicChange && <SavedDynamicChoice choice={savedDynamics} />}
          {dynamics.length > 0 && (
            <ul style={{ ...LIST_STYLE, gap: spacing.md }}>
              {dynamics.map((dynamic) => {
                const name = nameOf(dynamic);
                const parameter = catalog.parameters[dynamic.path];
                return (
                  <li
                    key={dynamic.path}
                    style={{
                      listStyle: 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: spacing.xs,
                      paddingBottom: spacing.md,
                      borderBottom: `1px solid ${colors.border.light}`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: spacing.sm }}>
                      <Text
                        style={{
                          flex: 1,
                          fontSize: typography.fontSize.sm,
                          color: colors.text.primary,
                        }}
                      >
                        {name}
                      </Text>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Remove ${name}`}
                        onClick={() => onRemove(dynamic.path)}
                      >
                        <IconX size={14} aria-hidden />
                      </Button>
                    </div>
                    {parameter ? (
                      <ValueInput
                        param={parameter}
                        value={dynamic.value}
                        onChange={(value) => onSet(dynamic, value)}
                        ariaLabel={`New value for ${name}`}
                      />
                    ) : (
                      <Text style={{ fontSize: typography.fontSize.sm }}>
                        {formatCurrentLaw(dynamic.value, dynamic.unit)}
                      </Text>
                    )}
                    <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
                      Current law: {formatCurrentLaw(dynamic.baselineValue, dynamic.unit)}
                    </Text>
                  </li>
                );
              })}
            </ul>
          )}
          {onSavedDynamicChange && status === 'ready' && savedDynamics.values.length > 0 && (
            <SavedDynamicSave
              choice={savedDynamics}
              savedDynamic={savedDynamic}
              onNameChange={(label) =>
                onSavedDynamicChange({
                  ...(savedDynamic?.id ? { id: savedDynamic.id } : {}),
                  label,
                })
              }
            />
          )}
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search model assumptions"
            aria-label="Search model assumptions"
          />
          {status === 'loading' ? (
            <Text
              role="status"
              aria-label="Loading model assumptions"
              style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary }}
            >
              Loading model assumptions…
            </Text>
          ) : status === 'ready' && results.length === 0 ? (
            <Text style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
              {query.trim() ? 'No model assumptions match.' : 'Every model assumption is set.'}
            </Text>
          ) : (
            <ul aria-label="Model assumptions to add" style={{ ...LIST_STYLE, gap: spacing.xs }}>
              {results.map((entry) => {
                const name = dynamicParameterName(catalog, entry.path);
                return (
                  <li key={entry.path} style={{ listStyle: 'none' }}>
                    <button
                      type="button"
                      aria-label={`Add ${name}`}
                      onClick={() => add(entry.path)}
                      className="tw:max-sm:min-h-10 tw:hover:bg-gray-100"
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: spacing.sm,
                        width: '100%',
                        padding: spacing.sm,
                        border: 'none',
                        borderRadius: 6,
                        background: 'none',
                        cursor: 'pointer',
                        textAlign: 'left',
                        fontFamily: typography.fontFamily.primary,
                        fontSize: typography.fontSize.sm,
                        color: colors.text.primary,
                      }}
                    >
                      <IconPlus size={14} aria-hidden style={{ marginTop: 3, flexShrink: 0 }} />
                      <span>{name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Stack>
      </SheetContent>
    </Sheet>
  );
}

/**
 * The side sheet's saved dynamics: the list to choose from, whether the
 * values set are saved, and the saves. With no `onSavedDynamicChange`
 * there is nothing to choose or save, and nothing is read.
 */
function useSavedDynamicChoice({
  dynamics,
  year,
  catalog,
  savedDynamic,
  onSavedDynamicChange,
}: {
  dynamics: DraftProvision[];
  year: number;
  catalog: ModelAssumptionCatalog;
  savedDynamic?: DraftSavedDynamic;
  onSavedDynamicChange?: (savedDynamic: DraftSavedDynamic, dynamics?: DraftProvision[]) => void;
}) {
  const countryId = useCurrentCountry();
  const { scope } = useV3SavedWork();
  const store = useSavedDynamicStore();
  const saveDynamics = useSaveDynamics();
  const list = useQuery({
    queryKey: savedDynamicQueryKeys.mine(scope, countryId),
    queryFn: () => store.findMine(countryId),
    enabled: !!onSavedDynamicChange,
  });
  const [pendingChoice, setPendingChoice] = useState<SavedDynamic | null>(null);

  const currentLaw = (path: string) => catalog.parameters[path]?.values;
  // The values that differ from current law: what a save keeps.
  const values = dynamicValues(dynamics, currentLaw, year);
  const chosen = savedDynamic?.id
    ? list.data?.find((saved) => saved.id === savedDynamic.id)
    : undefined;
  const chosenHoldsValues =
    !!chosen && values.length > 0 && holdsDynamicValues(chosen, values, currentLaw);
  const nameUnchanged =
    !!chosen && (chosen.label?.trim() || null) === (savedDynamic?.label.trim() || null);

  const apply = (saved: SavedDynamic) => {
    setPendingChoice(null);
    onSavedDynamicChange?.(
      { ...(saved.id ? { id: saved.id } : {}), label: saved.label ?? '' },
      dynamicsFromPolicy(saved.parameters, catalog, String(year), countryId)
    );
  };
  // Values no saved dynamic holds would be lost: replacing them asks first.
  const choose = (saved: SavedDynamic) => {
    const unsaved =
      values.length > 0 && !findMatchingSavedDynamic(list.data ?? [], values, currentLaw);
    if (unsaved) {
      setPendingChoice(saved);
    } else {
      apply(saved);
    }
  };

  // The values, year and choice as they stand when a save answers, not
  // as they were when it started.
  const latest = useRef({ dynamics, year, savedDynamic });
  useEffect(() => {
    latest.current = { dynamics, year, savedDynamic };
  });
  const saveMutation = useMutation({
    mutationFn: (asNew: boolean) =>
      saveDynamics({ countryId, year, dynamics, savedDynamic, asNew }),
  });
  // Given with the save, so a save that answers once the control is gone
  // (Build left for another page) changes nothing.
  const startSave = (asNew: boolean) => {
    const startedWith = savedDynamic;
    saveMutation.mutate(asNew, {
      onSuccess: (result) => {
        const now = latest.current;
        // Another saved dynamic chosen while it saved stays chosen.
        if (!result || now.savedDynamic?.id !== startedWith?.id) {
          return;
        }
        const saved = result.savedDynamic;
        // A name typed while it saved is kept, to be saved next.
        const label =
          now.savedDynamic?.label !== startedWith?.label
            ? (now.savedDynamic?.label ?? '')
            : (saved.label ?? '');
        const next = { ...(saved.id ? { id: saved.id } : {}), label };
        // The values take the saved dynamic's dates, so a later change of
        // year leaves them its own; unless they changed while it saved.
        if (
          !holdsDynamicValues(saved, dynamicValues(now.dynamics, currentLaw, now.year), currentLaw)
        ) {
          onSavedDynamicChange?.(next);
          return;
        }
        const dated = dynamicsFromPolicy(saved.parameters, catalog, String(now.year), countryId);
        onSavedDynamicChange?.(
          next,
          now.dynamics.map(
            (dynamic) => dated.find((savedValue) => savedValue.path === dynamic.path) ?? dynamic
          )
        );
      },
    });
  };
  const save = {
    mutate: startSave,
    isPending: saveMutation.isPending,
    isError: saveMutation.isError,
  };

  return {
    list,
    values,
    chosenId: savedDynamic?.id,
    /** The saved dynamic chosen, while the values set are still its own. */
    chosenUnchanged: chosenHoldsValues ? chosen : undefined,
    /** Nothing to save: the chosen saved dynamic holds these values under this name. */
    upToDate: chosenHoldsValues && nameUnchanged,
    pendingChoice,
    choose,
    apply,
    keepValues: () => setPendingChoice(null),
    save,
  };
}

type SavedDynamicChoiceState = ReturnType<typeof useSavedDynamicChoice>;

/** The saved dynamics to choose from, and the question before values set are replaced. */
function SavedDynamicChoice({ choice }: { choice: SavedDynamicChoiceState }) {
  const { list, pendingChoice } = choice;
  return (
    <Stack style={{ gap: spacing.sm }}>
      <Text
        style={{
          fontSize: typography.fontSize.sm,
          fontWeight: typography.fontWeight.semibold,
          color: colors.text.primary,
        }}
      >
        Saved dynamics
      </Text>
      {list.isPending && (
        <Text role="status" style={SMALL_TEXT}>
          Loading your saved dynamics…
        </Text>
      )}
      {list.isError && (
        <Stack style={{ gap: spacing.xs, alignItems: 'flex-start' }}>
          <Text style={{ ...SMALL_TEXT, color: colors.error }}>
            Could not load your saved dynamics
          </Text>
          <Button size="sm" variant="outline" onClick={() => list.refetch()}>
            Try again
          </Button>
        </Stack>
      )}
      {list.data && list.data.length === 0 && (
        <Text style={SMALL_TEXT}>
          No saved dynamics yet. Values you set here can be saved under a name.
        </Text>
      )}
      {list.data && list.data.length > 0 && (
        <ul aria-label="Saved dynamics" style={{ ...LIST_STYLE, gap: spacing.xs }}>
          {list.data.map((saved) => (
            <li key={saved.id} style={{ listStyle: 'none' }}>
              <Button
                size="sm"
                variant={saved.id === choice.chosenId ? 'default' : 'outline'}
                aria-pressed={saved.id === choice.chosenId}
                // A saved dynamic whose values could not be read has none to put in.
                disabled={saved.parametersUnavailable}
                onClick={() => choice.choose(saved)}
                style={{ width: '100%', justifyContent: 'flex-start' }}
              >
                {savedDynamicName(saved)}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {pendingChoice && (
        <Stack role="alert" style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
          <Text style={{ fontSize: typography.fontSize.sm, color: colors.text.primary }}>
            The values set here are not saved. Replace them with {savedDynamicName(pendingChoice)}?
          </Text>
          <div style={{ display: 'flex', gap: spacing.sm }}>
            <Button size="sm" onClick={() => choice.apply(pendingChoice)}>
              Replace values
            </Button>
            <Button size="sm" variant="outline" onClick={choice.keepValues}>
              Keep these values
            </Button>
          </div>
        </Stack>
      )}
    </Stack>
  );
}

/**
 * The name the values are saved under, and the saves: a new saved
 * dynamic, or with one chosen, its changes or another saved dynamic.
 */
function SavedDynamicSave({
  choice,
  savedDynamic,
  onNameChange,
}: {
  choice: SavedDynamicChoiceState;
  savedDynamic?: DraftSavedDynamic;
  onNameChange: (label: string) => void;
}) {
  const { save } = choice;
  return (
    <Stack style={{ gap: spacing.sm }}>
      <Input
        aria-label="Dynamic name"
        value={savedDynamic?.label ?? ''}
        maxLength={SAVED_DYNAMIC_NAME_MAX_LENGTH}
        placeholder={UNTITLED_DYNAMIC}
        onChange={(event) => onNameChange(event.target.value)}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing.sm }}>
        {savedDynamic?.id ? (
          <>
            <Button
              size="sm"
              disabled={save.isPending || choice.upToDate}
              onClick={() => save.mutate(false)}
            >
              Save changes
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={save.isPending}
              onClick={() => save.mutate(true)}
            >
              Save as new dynamic
            </Button>
          </>
        ) : (
          <Button size="sm" disabled={save.isPending} onClick={() => save.mutate(true)}>
            Save dynamic
          </Button>
        )}
      </div>
      {save.isError && (
        <Text role="alert" style={{ ...SMALL_TEXT, color: colors.error }}>
          Could not save the dynamic. Try again.
        </Text>
      )}
    </Stack>
  );
}
