import { useLayoutEffect, useMemo, useState } from 'react';
import { IconCheck, IconScale } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import {
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useReformStore, useV3SavedWork } from '@/hooks/useFlagshipStores';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { useEnsureV3Parameters } from '@/hooks/useV3Parameters';
import {
  draftComparisonId,
  editDraftComparison,
  provisionAdjusts,
  provisionIntervals,
  type DraftReform,
} from '@/libs/draftReform';
import {
  catalogMissingNamesForRoutes,
  pathsMissingFromModel,
  reformMissingParameters,
} from '@/libs/flagship/missingParameters';
import { isDynamicParameter } from '@/libs/flagship/modelAssumptionCatalog';
import { sameReformParameters } from '@/libs/flagship/reformMatch';
import { provisionsFromPolicy } from '@/libs/flagship/reportProvenance';
import { takeComparisonRequest } from '@/libs/flagship/reportToChange';
import {
  comparisonForRun,
  provisionParameters,
  type RunReportBaseline,
} from '@/libs/flagship/runReport';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { reformParameterNames } from '@/libs/flagship/v3ParameterNames';
import { RootState } from '@/store';
import type { Reform } from '@/types/ingredients/Reform';
import { AdjustRowList, useAdjustRows } from '../AdjustRows';
import PickerButton from './PickerButton';

export const CURRENT_LAW_LABEL = 'Current law';

/** A saved reform's name, as Your reforms shows it. */
export function savedReformName(reform: Pick<Reform, 'label'>): string {
  return reform.label || 'Untitled reform';
}

/** A saved reform without its dynamic parameters, among its changes and its missing ones. */
export function reformPolicyOnly(reform: Reform, isDynamic: (path: string) => boolean): Reform {
  if (!reform.parameters.some((parameter) => isDynamic(parameter.name))) {
    return reform;
  }
  return {
    ...reform,
    parameters: reform.parameters.filter((parameter) => !isDynamic(parameter.name)),
    ...(reform.missingParameters && {
      missingParameters: reform.missingParameters.filter((path) => !isDynamic(path)),
    }),
  };
}

/**
 * The draft's comparison: the saved reforms it can be compared with (the
 * list Your reforms shows, less the one the draft edits, any that set
 * nothing and any archived), the chosen one once they load, and what the
 * run takes of it.
 */
export function useDraftBaseline(draft: DraftReform) {
  const currentLaw = useSelector((state: RootState) => state.metadata.parameters);
  const catalogMissingNames = useSelector(
    (state: RootState) => state.metadata.v2MissingParameterNames
  );
  // This session's saved reforms, cached under the key Your reforms uses.
  const reformStore = useReformStore();
  const { scope } = useV3SavedWork();
  const { data: saved, isPending } = useQuery({
    queryKey: ['reforms', scope, draft.countryId],
    queryFn: () => reformStore.findMine(draft.countryId),
  });
  // On the API v2 routes a reform saved in this browser before dynamics had
  // their own control can set dynamic parameters: it is offered, and
  // compared with, as its policy alone. (On v1 the category is empty.)
  const modelAssumptions = useV3ModelAssumptions();
  const { catalog } = modelAssumptions;
  // A reform that sets nothing runs as current law, so it is not offered.
  const options = useMemo(
    () =>
      (saved ?? [])
        .map((reform) => reformPolicyOnly(reform, (path) => isDynamicParameter(catalog, path)))
        .filter(
          (reform) =>
            !!reform.id &&
            reform.id !== draft.editingReformId &&
            reform.parameters.length > 0 &&
            !reform.archived
        ),
    [saved, catalog, draft.editingReformId]
  );
  // What the draft's report is compared with: the report's own policy and
  // values, under the name its saved reform has now, or, once no saved
  // reform has it, the name the report's page shows.
  const { comparison } = draft;
  const comparisonId = comparison && draftComparisonId(comparison);
  const savedComparison = options.find((option) => option.id === comparisonId);
  const savedComparisonName = savedComparison && savedReformName(savedComparison);
  // An archived one is no longer offered by its saved reform, but a run still
  // names it, so the new report says that it was archived.
  const archivedComparison = saved?.find((reform) => reform.id === comparisonId && reform.archived);
  const ownComparison = useMemo<Reform | undefined>(() => {
    const parameters = comparison?.parameters ?? [];
    return comparison && !isPending
      ? {
          id: comparisonId,
          countryId: draft.countryId,
          label: savedComparisonName ?? comparison.label,
          parameters,
          missingParameters: pathsMissingFromModel(
            parameters.map((parameter) => parameter.name),
            currentLaw,
            catalogMissingNamesForRoutes(catalogMissingNames)
          ),
          baseline: 'current-law',
          provenance: { source: 'manual' },
        }
      : undefined;
  }, [
    comparison,
    comparisonId,
    isPending,
    savedComparisonName,
    draft.countryId,
    currentLaw,
    catalogMissingNames,
  ]);
  const comparesAsReport = !!ownComparison && draft.baselineReformId === comparisonId;
  // Any other comparison no longer saved, or archived, reads, and runs, as current law.
  const reform = comparesAsReport
    ? ownComparison
    : draft.baselineReformId
      ? options.find((option) => option.id === draft.baselineReformId)
      : undefined;
  // Current law for the comparison's parameters: on the v2 routes they
  // load once it is chosen (the draft's own load with the draft).
  const baselineNames = useMemo(() => (reform ? reformParameterNames([reform]) : []), [reform]);
  const baselineParameters = useEnsureV3Parameters(baselineNames);
  const forRun: RunReportBaseline | undefined = comparesAsReport
    ? comparisonForRun({
        ...comparison!,
        label: savedReformName(ownComparison),
        reformId: savedComparison?.id ?? archivedComparison?.id ?? null,
      })
    : reform && {
        reformId: reform.id,
        label: savedReformName(reform),
        parameters: reform.parameters,
      };
  // What each side changes in the run: only the values that differ from
  // current law, as the run sends the draft's.
  const draftChanges = draft.provisions
    .filter((provision) => provisionAdjusts(provision, currentLaw?.[provision.path]?.values))
    .map((provision) => ({ name: provision.path, values: provisionIntervals(provision) }));
  const baselineChanges = (reform?.parameters ?? []).filter((parameter) =>
    provisionAdjusts(
      { value: parameter.values[0]?.value, baselineValue: undefined, intervals: parameter.values },
      currentLaw?.[parameter.name]?.values
    )
  );
  return {
    options,
    reform,
    forRun,
    /** The saved reform the draft edits was archived: saving the draft makes a new one. */
    editsArchivedReform: !!saved?.some(
      (savedReform) => savedReform.id === draft.editingReformId && savedReform.archived
    ),
    /** The comparison of the report the draft came from, on offer once no saved reform has it. */
    reportComparison: savedComparison ? undefined : ownComparison,
    /** The draft still compares with it, so an update leaves the report's own record of it. */
    comparesAsReport: comparesAsReport && !comparison?.edited,
    /**
     * The parameters the chosen comparison's policy sets that the model no
     * longer has: while there are any, the draft cannot run against it.
     */
    missingParameters: reformMissingParameters(reform),
    /**
     * The chosen comparison is not known until the saved reforms load, nor
     * what it changes until current law for its parameters is in.
     */
    pending:
      (!!draft.baselineReformId && isPending) ||
      (!!reform && baselineParameters.waiting) ||
      // Which of its parameters are dynamic is not known until the category loads.
      (!!reform && modelAssumptions.status === 'loading'),
    /**
     * Current law for the comparison's parameters failed to load (on the v2
     * routes; on v1 it comes with the whole metadata): what it changes is
     * unknown, so the run waits for a retry.
     */
    failed: !!reform && V3_API_ROUTES === 'v2' && baselineParameters.status === 'error',
    retry: baselineParameters.retry,
    /** The draft changes just what its comparison changes: the report would show no change. */
    matchesDraft:
      !!reform &&
      draftChanges.length > 0 &&
      sameReformParameters(baselineChanges, draftChanges, {
        currentLaw,
        countryId: draft.countryId,
      }),
  };
}

/** Matches a reform by any word of its name, not cmdk's fuzzy default. */
function nameFilter(_value: string, search: string, keywords?: string[]): number {
  const query = search.trim().toLowerCase();
  if (!query) {
    return 1;
  }
  const name = (keywords?.[0] ?? '').toLowerCase();
  if (name.startsWith(query)) {
    return 1;
  }
  return name.split(/\s+/).some((word) => word.startsWith(query)) ? 0.8 : 0;
}

function ComparisonEditor({
  reform,
  year,
  close,
}: {
  reform: Reform;
  year: number;
  close: () => void;
}) {
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const provisions = provisionsFromPolicy(reform, parameters, String(year), reform.countryId);
  const rows = useAdjustRows(provisions);
  const changed = rows.removed.size > 0 || provisions.some(rows.edited);
  const apply = () => {
    const name = savedReformName(reform);
    editDraftComparison(
      name.endsWith(' (edited)') ? name : `${name} (edited)`,
      provisionParameters(rows.adjusted(year, reform.countryId))
    );
    close();
  };

  return (
    <Dialog open onOpenChange={(next) => !next && close()}>
      <DialogContent className="tw:max-h-[90dvh] tw:overflow-y-auto tw:sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Edit comparison</DialogTitle>
          <DialogDescription>
            Changes apply to a copy of {savedReformName(reform)} in this draft.
          </DialogDescription>
        </DialogHeader>
        <AdjustRowList
          rows={rows}
          countryId={reform.countryId}
          runYear={year}
          noun="provision"
          allRemoved="Restore a parameter or choose current law in the comparison picker."
        />
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button disabled={!changed || rows.active.length === 0} onClick={apply}>
            Apply comparison
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface BaselinePickerProps {
  /** The comparison as the draft has it, when it can be edited; needs `year` too. */
  editableComparison?: Reform;
  /** The draft's year, from which an edited comparison takes effect. */
  year?: number;
  /** When the draft was started, to take its report's request to edit the comparison. */
  startedAt?: number;
  /** The saved reform compared with; current law when unset. */
  value: string | undefined;
  onChange: (reformId: string | undefined) => void;
  /** The saved reforms on offer. */
  reforms: Reform[];
  /** What the draft's report is compared with, when no saved reform has it. */
  reportComparison?: Reform;
  /**
   * What the choice is, over it and in the trigger's name ("Compared with:
   * Current law"): a saved household's run box chooses its "Reform".
   */
  label?: string;
}

/**
 * What the report compares the reform with: current law, or one of the
 * reforms saved in Your reforms. It sits beside the year and population
 * pickers and reads the same way: "Compared with Current law". A saved
 * household's run box offers the same choice as its reform, under its own
 * `label`.
 */
export default function BaselinePicker({
  editableComparison,
  year,
  startedAt,
  value,
  onChange,
  reforms,
  reportComparison,
  label = 'Compared with',
}: BaselinePickerProps) {
  const [editing, setEditing] = useState(false);
  useLayoutEffect(() => {
    if (startedAt !== undefined && takeComparisonRequest(startedAt)) {
      setEditing(true);
    }
  }, [startedAt]);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const selected = value
    ? [...(reportComparison ? [reportComparison] : []), ...reforms].find(
        (reform) => reform.id === value
      )
    : undefined;
  const currentLabel = selected ? savedReformName(selected) : CURRENT_LAW_LABEL;

  const choose = (reformId: string | undefined) => {
    onChange(reformId);
    setOpen(false);
    setSearch('');
  };

  const check = (isSelected: boolean) => (
    <IconCheck
      size={14}
      aria-hidden
      style={{
        flexShrink: 0,
        color: colors.primary[600],
        visibility: isSelected ? 'visible' : 'hidden',
      }}
    />
  );

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setSearch('');
        }
      }}
    >
      <PopoverTrigger asChild>
        <PickerButton
          icon={<IconScale size={16} />}
          label={label}
          choice={currentLabel}
          choiceMaxWidth={200}
          open={open}
        />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        // On a phone each choice is a fingertip tall.
        className="tw:max-sm:[&_[data-slot=command-item]]:min-h-10"
        style={{ width: 300, padding: 0 }}
      >
        <Command filter={nameFilter} label="Find a saved reform">
          {reforms.length > 0 && (
            <CommandInput
              // 16px on a phone, so the browser does not zoom in to type.
              className="tw:max-sm:text-base"
              placeholder="Find a saved reform…"
              value={search}
              onValueChange={setSearch}
            />
          )}
          <CommandList>
            <CommandEmpty>No matching reform</CommandEmpty>
            <CommandGroup>
              <CommandItem
                value="current-law"
                keywords={[CURRENT_LAW_LABEL]}
                onSelect={() => choose(undefined)}
                style={{ justifyContent: 'space-between', cursor: 'pointer' }}
              >
                <span>{CURRENT_LAW_LABEL}</span>
                {check(!selected)}
              </CommandItem>
              {reportComparison && (
                <CommandItem
                  value={reportComparison.id}
                  keywords={[savedReformName(reportComparison)]}
                  onSelect={() => choose(reportComparison.id)}
                  style={{ justifyContent: 'space-between', gap: spacing.sm, cursor: 'pointer' }}
                >
                  <span className="tw:truncate">{savedReformName(reportComparison)}</span>
                  {check(reportComparison.id === selected?.id)}
                </CommandItem>
              )}
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading="Your reforms">
              {reforms.length === 0 ? (
                <CommandItem value="no-saved-reforms" disabled>
                  <span style={{ color: colors.text.tertiary }}>No saved reforms yet</span>
                </CommandItem>
              ) : (
                reforms.map((reform) => {
                  // A reform that cannot run cannot be compared with.
                  const missingParameters = reformMissingParameters(reform);
                  const unavailable = missingParameters.length > 0;
                  return (
                    <CommandItem
                      key={reform.id}
                      value={reform.id}
                      keywords={[savedReformName(reform)]}
                      onSelect={() => choose(reform.id)}
                      disabled={unavailable}
                      style={{
                        justifyContent: 'space-between',
                        gap: spacing.sm,
                        cursor: unavailable ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <span className="tw:flex tw:min-w-0 tw:flex-col">
                        <span className="tw:truncate">{savedReformName(reform)}</span>
                        {unavailable && (
                          <span
                            style={{
                              fontSize: typography.fontSize.xs,
                              color: colors.text.tertiary,
                            }}
                          >
                            Uses parameters the model no longer has: {missingParameters.join(', ')}
                          </span>
                        )}
                      </span>
                      {check(reform.id === selected?.id)}
                    </CommandItem>
                  );
                })
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
      {editableComparison && year !== undefined && (
        <Button variant="ghost" onClick={() => setEditing(true)}>
          Edit comparison
        </Button>
      )}
      {editableComparison && year !== undefined && editing && (
        <ComparisonEditor reform={editableComparison} year={year} close={() => setEditing(false)} />
      )}
    </Popover>
  );
}
