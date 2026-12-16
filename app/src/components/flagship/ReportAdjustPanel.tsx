import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import {
  IconChartBar,
  IconChevronDown,
  IconChevronRight,
  IconPencil,
  IconPlus,
} from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import {
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Stack,
  Text,
} from '@/components/ui';
import { CURRENT_YEAR } from '@/constants';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useReformStore } from '@/hooks/useFlagshipStores';
import { useRunFlagshipReport } from '@/hooks/useRunFlagshipReport';
import { DynamicSaveError, useSaveDynamics } from '@/hooks/useSaveDynamics';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { useEnsureV3Parameters } from '@/hooks/useV3Parameters';
import {
  draftListOf,
  loadProvisionsIntoDraft,
  provisionAdjusts,
  provisionChanged,
  provisionIntervals,
  sameParameterValue,
  separateDynamics,
  type DraftList,
  type DraftProvision,
  type DraftReform,
  type DraftSavedDynamic,
  type DraftWriter,
} from '@/libs/draftReform';
import { requestAssumptionsPanel } from '@/libs/flagship/assumptionsPanelRequest';
import {
  isUntitledReform,
  SAVED_DYNAMIC_NAME_MAX_LENGTH,
  UNTITLED_ASSUMPTIONS,
} from '@/libs/flagship/draftLabels';
import { isDynamicParameter } from '@/libs/flagship/modelAssumptionCatalog';
import { findMatchingReform } from '@/libs/flagship/reformMatch';
import { RunReportBaseline, RunReportProvision } from '@/libs/flagship/runReport';
import { windowSizeChoices, windowSizeWithin } from '@/libs/flagship/supportedYears';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { draftParameterNames } from '@/libs/flagship/v3ParameterNames';
import { getLastSupportedYear } from '@/libs/metadataUtils';
import { RootState } from '@/store';
import type { Reform } from '@/types/ingredients/Reform';
import { regionKindOf, trackReportAdjusted } from '@/utils/analytics';
import ProvisionSkeleton from './ProvisionSkeleton';
import {
  DraftListEditorProvider,
  useAssumptionsEditor,
  useDraftInState,
  useDraftListEditor,
  type DraftListEditor,
} from './reform/draftListEditor';
import DraftTable from './reform/DraftTable';
import ParametersStatus from './reform/ParametersStatus';
import PopulationPicker from './reform/PopulationPicker';
import SidePanel from './SidePanel';

/** Years a recompute can score: the report's year alone, or a common scoring window. */
const WINDOW_CHOICES = [1, 3, 5, 10];

/** One empty list, so a draft with no model assumptions gives the same array each render. */
const NO_DYNAMICS: DraftProvision[] = [];

interface ReportAdjustPanelProps {
  /** Title of the report being adjusted; the recomputed one appends "(adjusted)". */
  title: string;
  sourceNote: string;
  provisions: RunReportProvision[];
  /**
   * The values of the report's dynamic (the API v2 dynamic both sides ran
   * with), each a dynamic parameter; none when the report names none.
   */
  dynamics?: RunReportProvision[];
  /**
   * The report's dynamic could not be read. A recompute or Build would
   * run without it, so both are off.
   */
  dynamicsUnknown?: boolean;
  /**
   * The reform's changes, or their parameters' names and units, are still
   * loading: placeholders, not raw paths, and nothing to recompute or take
   * to Build yet.
   */
  loading?: boolean;
  /** The report's population ("state/ca"), so a recompute runs on it too. */
  region?: string;
  /**
   * The year the report shows (in a report of several years, the one chosen
   * in its year switcher), so a recompute simulates that year.
   */
  year?: string;
  /** What the report is compared with, so a recompute is too; current law when unset. */
  baseline?: RunReportBaseline;
  /** The report's budget window, so a recompute scores the same years. */
  budgetWindow?: { startYear: number; windowSize: number };
  /**
   * The report's baseline policy could not be loaded. A recompute would
   * compare with current law instead, so it is off.
   */
  baselineUnknown?: boolean;
  /**
   * The report's policies set parameters the model no longer has: it can be
   * neither recomputed nor taken to Build.
   */
  runsBlocked?: boolean;
}

/** "2026 only", or "2026–2035 · 10 years". */
function yearsText(start: number, size: number): string {
  return size > 1 ? `${start}–${start + size - 1} · ${size} years` : `${start} only`;
}

/**
 * How one of the panel's lists differs from the report's: the report's
 * provisions taken out of it, and those whose dated values differ from the
 * report's, or that the report doesn't have (a breakdown's other member,
 * set in its row's details).
 */
function differencesFromReport(report: DraftProvision[], current: DraftProvision[]) {
  const currentPaths = new Set(current.map((provision) => provision.path));
  const removed = report.filter((provision) => !currentPaths.has(provision.path));
  const changed = current.filter((provision) => {
    const original = report.find((candidate) => candidate.path === provision.path);
    return original
      ? !sameParameterValue(provisionIntervals(provision), provisionIntervals(original))
      : provisionChanged(provision);
  });
  return { removed, changed };
}

/** Whether the report has `provision`, with the same dated values. */
function asReportHasIt(provision: DraftProvision, report: DraftProvision[]): boolean {
  const original = report.find((candidate) => candidate.path === provision.path);
  return (
    !!original && sameParameterValue(provisionIntervals(provision), provisionIntervals(original))
  );
}

/** Where a removed provision's last state is kept: its list and its path. */
const removedCopyKey = (list: DraftList, path: string) => `${list}:${path}`;

/**
 * The draft with the report's removed provisions back in `list`, in the
 * report's order, each as it was when removed here (`removedCopies`) or
 * else with the report's values; anything set here that the report
 * doesn't have stays after them.
 */
function withRemovedRestored(
  draft: DraftReform,
  list: DraftList,
  report: DraftProvision[],
  removedCopies: Record<string, DraftProvision>
): DraftReform {
  const current = draftListOf(draft, list);
  const restored = [
    ...report.map(
      (provision) =>
        current.find((candidate) => candidate.path === provision.path) ??
        withReportDetailsOn(
          removedCopies[removedCopyKey(list, provision.path)] ?? { ...provision },
          report
        )
    ),
    ...current.filter(
      (provision) => !report.some((candidate) => candidate.path === provision.path)
    ),
  ];
  return list === 'dynamics'
    ? { ...draft, dynamics: restored }
    : { ...draft, provisions: restored };
}

/**
 * What the report holds that the panel's draft takes on in place, as one
 * comparable string: the year the report shows, and each provision's
 * name, unit, current law and growth settings. Each can arrive or change
 * after the panel starts (a bill's parameter metadata, this browser's
 * record of how Build indexed a change, another year chosen in a report
 * of several years), and starting the panel over would drop its edits and
 * fold it.
 */
function reportDetailsOf(
  year: number,
  provisions: DraftProvision[],
  dynamics: DraftProvision[]
): string {
  const details = (provision: DraftProvision) => [
    provision.path,
    provision.breadcrumb,
    provision.unit,
    provision.baselineValue ?? null,
    provision.growth ?? null,
    provision.growthStart ?? null,
    provision.growthBase ?? null,
    provision.growthRoundTo ?? null,
    provision.growthRound ?? null,
  ];
  return JSON.stringify([year, provisions.map(details), dynamics.map(details)]);
}

/**
 * A provision of the panel's draft with the report's name, unit and
 * current law for it, and, while the panel hasn't changed its dated
 * values, the report's growth settings too.
 */
function withReportDetailsOn(provision: DraftProvision, report: DraftProvision[]): DraftProvision {
  const original = report.find((candidate) => candidate.path === provision.path);
  if (!original) {
    return provision;
  }
  const described = {
    ...provision,
    breadcrumb: original.breadcrumb,
    unit: original.unit,
    baselineValue: original.baselineValue,
  };
  if (!sameParameterValue(provisionIntervals(provision), provisionIntervals(original))) {
    return described;
  }
  return {
    ...described,
    growth: original.growth,
    growthStart: original.growthStart,
    growthBase: original.growthBase,
    growthRoundTo: original.growthRoundTo,
    growthRound: original.growthRound,
  };
}

/** The panel's draft in `year`, with the report's details on each provision (see reportDetailsOf). */
function withReportDetails(
  draft: DraftReform,
  year: number,
  provisions: DraftProvision[],
  dynamics: DraftProvision[]
): DraftReform {
  return {
    ...draft,
    year,
    provisions: draft.provisions.map((provision) => withReportDetailsOn(provision, provisions)),
    ...(draft.dynamics
      ? { dynamics: draft.dynamics.map((dynamic) => withReportDetailsOn(dynamic, dynamics)) }
      : {}),
  };
}

/**
 * The report's companion panel: every provision stays editable (or
 * removable) beside the results, in Build's table and its rows' details.
 * The panel keeps the report's reform and model assumptions as a draft of
 * its own, so editing here never changes the reform left in Build; only
 * "Edit in Build" writes Build's draft. Recompute first reconciles with the
 * reforms this browser saved — an exact match is reused, anything new
 * is saved as its own reform — then runs the pipeline and lands on the
 * new report, linked to that reform. Collapses to a slim edge tab.
 *
 * It starts over from the reform whenever the reform's name or values
 * change: a shared link's provisions can arrive after the results, and
 * the values and name it edits must be theirs, not those of the empty
 * reform before. What else can arrive later (names, units, current law,
 * growth settings, the year shown) goes onto its draft in place.
 */
export default function ReportAdjustPanel(props: ReportAdjustPanelProps) {
  // On the API v2 routes a report run before dynamics had their own control
  // can set dynamic parameters in its reform: they move into the panel's
  // Model assumptions section, with their values, once the category loads.
  // Until then the panel waits, as for its changes, so none is recomputed
  // or taken to Build as a policy change. (On v1 it is always ready.)
  const { catalog, status } = useV3ModelAssumptions();
  const { policy, dynamics: policyDynamics } = separateDynamics(props.provisions, (path) =>
    isDynamicParameter(catalog, path)
  );
  // The report's own dynamic first; a dynamic parameter its policy also
  // sets (from before dynamics had their own control) keeps the dynamic's value.
  const reportDynamic = props.dynamics ?? [];
  const dynamics = [
    ...reportDynamic,
    ...policyDynamics.filter(
      (dynamic) => !reportDynamic.some((existing) => existing.path === dynamic.path)
    ),
  ];
  const reform = JSON.stringify([
    props.title,
    [...policy, ...dynamics].map((provision) => [
      provision.path,
      provision.value,
      provision.intervals ?? null,
    ]),
    dynamics.map((dynamic) => dynamic.path),
  ]);
  return (
    <AdjustPanel
      key={reform}
      {...props}
      loading={props.loading || status === 'loading'}
      provisions={policy}
      reportDynamics={dynamics}
    />
  );
}

function AdjustPanel({
  title,
  sourceNote,
  provisions,
  reportDynamics,
  loading = false,
  region,
  year,
  baseline,
  baselineUnknown = false,
  runsBlocked = false,
  dynamicsUnknown = false,
  budgetWindow,
}: ReportAdjustPanelProps & { reportDynamics: DraftProvision[] }) {
  const runReport = useRunFlagshipReport();
  const saveDynamics = useSaveDynamics();
  const { catalog: modelAssumptions } = useV3ModelAssumptions();
  const nav = useAppNavigate();
  const countryId = useCurrentCountry();
  const store = useReformStore();
  const queryClient = useQueryClient();
  // The year a recompute simulates (the one the report shows); the current
  // year when the report has none.
  const runYear = year ? Number(year) : undefined;
  const draftYear = runYear ?? Number(CURRENT_YEAR);
  // The report's reform and model assumptions, as a draft the panel keeps
  // to itself: Build's table edits it here as it edits Build's own.
  const { draft, writer, setDraft } = useDraftInState(() => ({
    countryId,
    label: title,
    provisions: provisions.map((provision) => ({ ...provision })),
    ...(reportDynamics.length > 0
      ? { dynamics: reportDynamics.map((dynamic) => ({ ...dynamic })) }
      : {}),
    population: { scope: 'national' },
    source: 'manual',
    year: draftYear,
  }));
  // The report's details that arrive or change later go onto the draft in place.
  const reportDetails = reportDetailsOf(draftYear, provisions, reportDynamics);
  const [detailsApplied, setDetailsApplied] = useState(reportDetails);
  if (reportDetails !== detailsApplied) {
    setDetailsApplied(reportDetails);
    setDraft((latest) => withReportDetails(latest, draftYear, provisions, reportDynamics));
  }
  // What each provision held when it was removed here, so restoring brings
  // it back as it was. The panel's removals go through here to keep it.
  const [removedCopies, setRemovedCopies] = useState<Record<string, DraftProvision>>({});
  const panelWriter = useMemo<DraftWriter>(
    () => ({
      setIntervals: writer.setIntervals,
      remove: (path, list = 'provisions') => {
        const removing = draftListOf(draft, list).find((provision) => provision.path === path);
        if (removing) {
          setRemovedCopies((copies) => ({ ...copies, [removedCopyKey(list, path)]: removing }));
        }
        writer.remove(path, list);
      },
    }),
    [writer, draft]
  );
  const draftProvisions = draft.provisions;
  const draftDynamics = draft.dynamics ?? NO_DYNAMICS;
  const provisionDifferences = differencesFromReport(provisions, draftProvisions);
  const dynamicDifferences = differencesFromReport(reportDynamics, draftDynamics);
  const removedCount = provisionDifferences.removed.length;
  const valuesChanged = provisionDifferences.changed.length > 0;

  // Build's editors, each writing the panel's draft in place of the browser's.
  const reformEditor = useDraftListEditor();
  const assumptionsEditor = useAssumptionsEditor();
  const provisionEditor = useMemo<DraftListEditor>(
    () => ({ ...reformEditor, writer: panelWriter }),
    [reformEditor, panelWriter]
  );
  const dynamicsEditor = useMemo<DraftListEditor>(
    () => ({ ...assumptionsEditor, writer: panelWriter }),
    [assumptionsEditor, panelWriter]
  );
  // The table waits as Build's does: for the search catalog, which groups
  // a breakdown's members into one row, then (on the API v2 routes) for the
  // draft's parameters, with their groups and the indexes a value can grow with.
  const catalog = reformEditor.catalog;
  const draftNames = useMemo(
    () => draftParameterNames(draftProvisions, catalog.addablePaths, countryId),
    [draftProvisions, catalog.addablePaths, countryId]
  );
  const draftParameters = useEnsureV3Parameters(draftNames);
  const tableLoader =
    catalog.status !== 'ready'
      ? catalog
      : draftParameters.status !== 'ready'
        ? draftParameters
        : null;

  // The name the model assumptions are saved under; none typed, they are
  // saved unnamed (or a saved dynamic with their values is used as it is).
  const [assumptionsName, setAssumptionsName] = useState('');
  const savedDynamic: DraftSavedDynamic | undefined = assumptionsName.trim()
    ? { label: assumptionsName }
    : undefined;
  const dynamicsChanged =
    dynamicDifferences.removed.length > 0 ||
    dynamicDifferences.changed.length > 0 ||
    savedDynamic !== undefined;
  const [reconcileError, setReconcileError] = useState<string | null>(null);
  const [isReconciling, setIsReconciling] = useState(false);
  // Who the recompute runs on: the report's population to start, any other on choice.
  // The whole country is the API's region for it, not a part of it.
  const reportRegion = region && region !== countryId ? region : undefined;
  const [population, setPopulation] = useState<string | undefined>(reportRegion);
  const [populationChosen, setPopulationChosen] = useState(false);
  // The report's population can arrive after the panel does (its simulations
  // load later); follow it until a population is chosen here.
  useEffect(() => {
    if (!populationChosen) {
      setPopulation(reportRegion);
    }
  }, [reportRegion, populationChosen]);
  // What the recomputed reform and its report are called: this report's
  // name to start; left as is, the new one is "… (adjusted)".
  const [name, setName] = useState(title);
  const renamed = name.trim() !== '' && name.trim() !== title.trim();
  const regions = useSelector((state: RootState) => state.metadata.economyOptions.region);
  const windowStart = budgetWindow?.startYear ?? runYear ?? Number(CURRENT_YEAR);
  // How many years a recompute scores, from the report's year: the report's own to start.
  // No window runs past the last year the model and data cover (from the
  // country metadata): a longer one, the report's own too, ends on that year.
  const lastSupportedYear = useSelector(getLastSupportedYear);
  const reportWindow = windowSizeWithin(
    budgetWindow?.windowSize ?? 1,
    windowStart,
    lastSupportedYear
  );
  const [chosenWindow, setChosenWindow] = useState(budgetWindow?.windowSize ?? 1);
  const windowYears = windowSizeWithin(chosenWindow, windowStart, lastSupportedYear);
  const windowChoices = windowSizeChoices(
    [...WINDOW_CHOICES, reportWindow],
    windowStart,
    lastSupportedYear
  );

  const parameterMetadata = useSelector((state: RootState) => state.metadata.parameters);
  const isDirty =
    dynamicsChanged ||
    removedCount > 0 ||
    valuesChanged ||
    renamed ||
    population !== reportRegion ||
    windowYears !== reportWindow;
  const busy = isReconciling || runReport.isRunning;

  if (provisions.length === 0 && reportDynamics.length === 0 && !loading) {
    return null;
  }

  // What a recompute sends: the draft's provisions and model assumptions,
  // each with its dated values, but not one the panel set back to current
  // law with no dated values (Build's "Reset to current law"), which would
  // otherwise be sent as the report year's current-law value until 2100.
  // One the report already had that way stays, as the report ran it (a
  // bill can hold an amount at today's law that current law raises later).
  const provisionsToSend = draftProvisions.filter(
    (provision) => provisionChanged(provision) || asReportHasIt(provision, provisions)
  );
  const dynamicsToSend = draftDynamics.filter(
    (dynamic) => provisionChanged(dynamic) || asReportHasIt(dynamic, reportDynamics)
  );

  // Current law for a provision: the parameter's own history, or, before
  // the metadata has it, the current law the report recorded, for every year.
  const currentLawFor = (provision: RunReportProvision) =>
    parameterMetadata?.[provision.path]?.values ??
    (provision.baselineValue !== undefined && provision.baselineValue !== null
      ? { '0001-01-01': provision.baselineValue }
      : undefined);
  // A model assumption's own current law, from its category, or what the report recorded.
  const assumptionLawFor = (dynamic: RunReportProvision) =>
    modelAssumptions.parameters[dynamic.path]?.values ??
    (dynamic.baselineValue !== undefined && dynamic.baselineValue !== null
      ? { '0001-01-01': dynamic.baselineValue }
      : undefined);
  // A recompute with nothing differing from current law has no report to run.
  const changesLaw = provisionsToSend.some((provision) =>
    provisionAdjusts(provision, currentLawFor(provision))
  );

  // Back to Build with the reform as the panel has it, to add to it there.
  // This is the one place the panel writes the browser's draft.
  const editInBuild = () => {
    const label = name.trim() || title;
    loadProvisionsIntoDraft(countryId, draftProvisions, {
      label: isUntitledReform(label) ? '' : label,
      year: runYear,
      region: population,
      baselineReformId: baseline?.reformId,
      windowYears: windowYears > 1 ? windowYears : undefined,
      dynamics: draftDynamics,
      savedDynamic,
    });
    nav.push(`/${countryId}/build`);
  };
  // With none, model assumptions are added in Build: the reform goes there,
  // and Build opens its assumptions panel with the cursor in its search.
  const addAssumptionsInBuild = () => {
    requestAssumptionsPanel();
    editInBuild();
  };
  const restoreRemoved = (list: DraftList) =>
    setDraft((latest) =>
      withRemovedRestored(
        latest,
        list,
        list === 'dynamics' ? reportDynamics : provisions,
        removedCopies
      )
    );

  const recompute = async () => {
    // What the reader changed, sent once per click: kinds of change and counts, no values.
    trackReportAdjusted({
      countryId,
      regionKind: regionKindOf(population, countryId),
      valuesChanged,
      yearsChanged: windowYears !== reportWindow,
      regionChanged: population !== reportRegion,
      provisionsRemoved: removedCount,
      renamed,
    });
    setReconcileError(null);
    setIsReconciling(true);
    try {
      // The dynamics first, as Build's "Save and run" saves them: a saved
      // dynamic with the same values, or a new one. Nothing runs if that fails.
      const dynamicSave = await saveDynamics({
        countryId,
        year: runYear ?? Number(CURRENT_YEAR),
        dynamics: dynamicsToSend,
        savedDynamic,
      });
      // The reform as it runs: every provision with the dated values the
      // run sends (see provisionPeriods), so what is saved is what ran.
      const parameters = provisionsToSend.map((provision) => ({
        name: provision.path,
        values: provisionIntervals(provision),
      }));

      // Reconcile with this session's saved reforms: reuse one that sets
      // the same values over the same dates, otherwise save this one.
      const match = findMatchingReform(await store.findMine(countryId), parameters);

      // Only more or fewer years: the same reform, under its own name.
      const onlyYears = removedCount === 0 && population === reportRegion && !valuesChanged;
      const label = renamed ? name.trim() : onlyYears ? title : `${title} (adjusted)`;
      let reformId: string;
      let runTitle: string;
      // The policies the save below makes, for the run to reuse. A reused
      // reform's policy may predate typed saves, so the run makes its own.
      let reformPolicies: Pick<Reform, 'policyId' | 'v2PolicyId'> | undefined;
      if (match) {
        reformId = match.id!;
        runTitle = renamed ? label : match.label || label;
      } else {
        const created = await store.create({
          countryId,
          label,
          parameters,
          baseline: 'current-law',
          provenance: { source: 'manual', ref: 'report-adjust' },
        });
        queryClient.invalidateQueries({ queryKey: ['reforms'] });
        reformId = created.id!;
        runTitle = created.label || label;
        reformPolicies = created;
      }

      await runReport.run(runTitle, sourceNote, provisionsToSend, reformId, runYear, {
        reformPolicies,
        region: population,
        baseline,
        // The years chosen here; the report's own unless changed.
        windowYears: windowYears > 1 ? windowYears : undefined,
        dynamics: dynamicsToSend.length > 0 ? dynamicsToSend : undefined,
        dynamicId: dynamicSave?.savedDynamic.dynamicId ?? undefined,
      });
    } catch (error) {
      setReconcileError(
        error instanceof DynamicSaveError
          ? 'Could not save the model assumptions. Try again.'
          : 'Could not start the recompute. Try again.'
      );
    } finally {
      setIsReconciling(false);
    }
  };

  return (
    <SidePanel
      title="Adjust parameters"
      meta={`${draftProvisions.length} provision${draftProvisions.length === 1 ? '' : 's'}`}
      defaultOpen={false}
    >
      {/* The name, population and years are adjustable too: the same reform, named or run anew. */}
      <PanelSection title="Modify reform">
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: spacing.sm,
            padding: `0 ${spacing.lg}`,
          }}
        >
          <label style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
            <span style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
              Reform name
            </span>
            <Input value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <PopulationPicker
            value={population ?? ''}
            onChange={(next) => {
              setPopulationChosen(true);
              setPopulation(next);
            }}
            regions={regions}
            countryId={countryId}
          />
          <label style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
            <span style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
              Years
            </span>
            <Select
              value={String(windowYears)}
              onValueChange={(next) => setChosenWindow(Number(next))}
            >
              <SelectTrigger
                aria-label="Years"
                className="tw:w-full tw:cursor-pointer tw:bg-white tw:hover:border-primary-500"
                style={{ fontFamily: typography.fontFamily.primary }}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper" align="start">
                {windowChoices.map((size) => (
                  <SelectItem key={size} value={String(size)} className="tw:cursor-pointer">
                    {yearsText(windowStart, size)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        </div>
      </PanelSection>
      {/* The reform's changes in Build's table, with no row for adding one: that is Build's. */}
      <PanelSection title="Adjust parameters" collapsible>
        <div style={{ padding: `0 ${spacing.lg}` }}>
          {loading || tableLoader?.status === 'loading' ? (
            <ProvisionSkeleton count={draftProvisions.length} />
          ) : tableLoader ? (
            <ParametersStatus loader={tableLoader} />
          ) : (
            <DraftListEditorProvider value={provisionEditor}>
              <DraftTable
                draft={draft}
                emptyText="All provisions removed — restore some to recompute."
              />
            </DraftListEditorProvider>
          )}
        </div>
        <RestoreButton
          count={removedCount}
          noun="provision"
          onRestore={() => restoreRemoved('provisions')}
        />
      </PanelSection>
      {/* With none, model assumptions are added in Build's assumptions panel. */}
      {V3_API_ROUTES === 'v2' && reportDynamics.length === 0 && (
        <div
          style={{
            padding: `${spacing.md} ${spacing.lg}`,
            borderBottom: `1px solid ${colors.border.light}`,
          }}
        >
          <button
            type="button"
            onClick={addAssumptionsInBuild}
            disabled={
              loading || runsBlocked || dynamicsUnknown || busy || draftProvisions.length === 0
            }
            // Boxed like the population and years pickers, the panel's width.
            className="tw:flex tw:h-11 tw:w-full tw:cursor-pointer tw:items-center tw:justify-center tw:rounded-md tw:border tw:border-input tw:bg-white tw:px-3 tw:text-sm tw:whitespace-nowrap tw:shadow-xs tw:transition-colors tw:hover:border-primary-500 tw:disabled:cursor-not-allowed tw:disabled:opacity-50 tw:disabled:hover:border-input"
            style={{
              gap: spacing.xs,
              fontFamily: typography.fontFamily.primary,
              color: colors.text.primary,
            }}
          >
            Add model assumptions
            <IconPlus size={16} aria-hidden />
          </button>
        </div>
      )}
      {V3_API_ROUTES === 'v2' && reportDynamics.length > 0 && (
        <AssumptionsSection
          draft={draft}
          editor={dynamicsEditor}
          loading={loading}
          name={assumptionsName}
          onNameChange={setAssumptionsName}
          changed={
            draftDynamics.filter((dynamic) => provisionAdjusts(dynamic, assumptionLawFor(dynamic)))
              .length
          }
          removedCount={dynamicDifferences.removed.length}
          onRestore={() => restoreRemoved('dynamics')}
        />
      )}

      <Stack style={{ gap: spacing.sm, padding: spacing.lg }}>
        {(reconcileError || runReport.error) && (
          <Text style={{ fontSize: typography.fontSize.xs, color: colors.error }}>
            {reconcileError || runReport.error}
          </Text>
        )}
        {runsBlocked && (
          <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
            This report uses parameters the model no longer has, so it cannot be recomputed or
            edited in Build.
          </Text>
        )}
        {!runsBlocked && dynamicsUnknown && (
          <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
            The report's dynamics could not be loaded, so it can be neither recomputed nor edited in
            Build.
          </Text>
        )}
        {!runsBlocked && baselineUnknown && (
          <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
            The baseline policy could not be loaded, so a recompute cannot compare with it.
          </Text>
        )}
        {!baselineUnknown && isDirty && draftProvisions.length > 0 && !changesLaw && (
          <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
            Nothing differs from current law. Change a value to recompute.
          </Text>
        )}
        <Button
          onClick={recompute}
          disabled={
            loading ||
            tableLoader !== null ||
            runsBlocked ||
            baselineUnknown ||
            dynamicsUnknown ||
            !isDirty ||
            busy ||
            !changesLaw
          }
        >
          <IconChartBar size={16} />
          {busy ? 'Recomputing…' : 'Recompute'}
        </Button>
        <Button
          variant="outline"
          onClick={editInBuild}
          disabled={
            loading || runsBlocked || dynamicsUnknown || busy || draftProvisions.length === 0
          }
        >
          <IconPencil size={16} />
          Edit in Build
        </Button>
      </Stack>
    </SidePanel>
  );
}

/** Puts the report's removed provisions, or model assumptions, back: "Restore 2 removed provisions". */
function RestoreButton({
  count,
  noun,
  onRestore,
}: {
  count: number;
  noun: 'provision' | 'assumption';
  onRestore: () => void;
}) {
  if (count === 0) {
    return null;
  }
  return (
    <button
      type="button"
      onClick={onRestore}
      className="tw:max-sm:min-h-10"
      style={{
        border: 'none',
        background: 'none',
        cursor: 'pointer',
        color: colors.text.secondary,
        fontSize: typography.fontSize.xs,
        fontFamily: typography.fontFamily.primary,
        padding: `${spacing.sm} ${spacing.lg}`,
        textAlign: 'left',
      }}
    >
      Restore {count} removed {noun}
      {count === 1 ? '' : 's'}
    </button>
  );
}

/**
 * One of the panel's sections, under a header that names it: "Modify
 * reform", "Adjust parameters" or "Model assumptions". A collapsible one's
 * header is a button that closes and opens it, open to start. The button
 * is named by the section alone, with aria-expanded saying which way it
 * stands: "Collapse Adjust parameters" already names the panel's own button.
 */
function PanelSection({
  title,
  aside,
  collapsible = false,
  children,
}: {
  title: string;
  /** On the header's right, such as "1 changed". */
  aside?: ReactNode;
  collapsible?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  const titleId = useId();
  const shown = !collapsible || open;
  const titleStyle = {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    fontFamily: typography.fontFamily.primary,
    color: colors.text.primary,
  };
  return (
    <section aria-labelledby={titleId} style={{ borderBottom: `1px solid ${colors.border.light}` }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
          padding: `${spacing.md} ${spacing.lg} ${shown ? spacing.sm : spacing.md}`,
        }}
      >
        {collapsible ? (
          <button
            type="button"
            onClick={() => setOpen((current) => !current)}
            aria-expanded={open}
            className="tw:cursor-pointer tw:rounded-md tw:hover:bg-gray-100 tw:max-sm:min-h-10"
            style={{
              ...titleStyle,
              display: 'inline-flex',
              alignItems: 'center',
              gap: spacing.xs,
              marginLeft: `-${spacing.xs}`,
              padding: `2px ${spacing.xs}`,
              border: 'none',
              background: 'transparent',
            }}
          >
            {open ? (
              <IconChevronDown size={16} aria-hidden style={{ color: colors.text.secondary }} />
            ) : (
              <IconChevronRight size={16} aria-hidden style={{ color: colors.text.secondary }} />
            )}
            <span id={titleId}>{title}</span>
          </button>
        ) : (
          <span id={titleId} style={titleStyle}>
            {title}
          </span>
        )}
        {aside}
      </div>
      {shown && <div style={{ paddingBottom: spacing.md }}>{children}</div>}
    </section>
  );
}

/**
 * The report's model assumptions, under its reform's changes and in the
 * same table: edited and removed the same way, with the name they are
 * saved under. A section like "Adjust parameters", whose header counts
 * those that differ from current law. New ones are added in Build.
 */
function AssumptionsSection({
  draft,
  editor,
  loading,
  name,
  onNameChange,
  changed,
  removedCount,
  onRestore,
}: {
  draft: DraftReform;
  /** Build's model assumptions editor, writing the panel's draft. */
  editor: DraftListEditor;
  loading: boolean;
  name: string;
  onNameChange: (name: string) => void;
  /** How many differ from current law. */
  changed: number;
  /** How many of the report's model assumptions are removed here. */
  removedCount: number;
  onRestore: () => void;
}) {
  return (
    <PanelSection
      title="Model assumptions"
      collapsible
      aside={
        changed > 0 && (
          <span style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
            {changed} changed
          </span>
        )
      }
    >
      <label
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: spacing.xs,
          padding: `0 ${spacing.lg} ${spacing.sm}`,
        }}
      >
        <span style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
          Assumptions name
        </span>
        <Input
          value={name}
          maxLength={SAVED_DYNAMIC_NAME_MAX_LENGTH}
          placeholder={UNTITLED_ASSUMPTIONS}
          onChange={(event) => onNameChange(event.target.value)}
        />
      </label>
      <div style={{ padding: `${spacing.sm} ${spacing.lg} 0` }}>
        {loading ? (
          <ProvisionSkeleton count={draft.dynamics?.length ?? 0} />
        ) : (
          <DraftListEditorProvider value={editor}>
            <DraftTable
              draft={draft}
              emptyText="All model assumptions removed: a recompute runs without them."
            />
          </DraftListEditorProvider>
        )}
      </div>
      <RestoreButton count={removedCount} noun="assumption" onRestore={onRestore} />
    </PanelSection>
  );
}
