import { useEffect, useId, useState, type ReactNode } from 'react';
import {
  IconChartBar,
  IconChevronDown,
  IconChevronRight,
  IconDeviceFloppy,
  IconPencil,
  IconPlus,
} from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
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
import { useRenameReport } from '@/hooks/useRenameReport';
import { useRunFlagshipReport } from '@/hooks/useRunFlagshipReport';
import { DynamicSaveError, useSaveDynamics } from '@/hooks/useSaveDynamics';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import {
  loadProvisionsIntoDraft,
  provisionAdjusts,
  provisionIntervals,
  separateDynamics,
  type DraftProvision,
  type DraftSavedDynamic,
} from '@/libs/draftReform';
import { requestAssumptionsPanel } from '@/libs/flagship/assumptionsPanelRequest';
import {
  isUntitledReform,
  SAVED_DYNAMIC_NAME_MAX_LENGTH,
  UNTITLED_ASSUMPTIONS,
} from '@/libs/flagship/draftLabels';
import { pathsMissingFromModel } from '@/libs/flagship/missingParameters';
import { isDynamicParameter } from '@/libs/flagship/modelAssumptionCatalog';
import { findMatchingReform } from '@/libs/flagship/reformMatch';
import type { ReportBaselineStatus } from '@/libs/flagship/reportBaseline';
import { RunReportBaseline, RunReportProvision } from '@/libs/flagship/runReport';
import { windowSizeChoices, windowSizeWithin } from '@/libs/flagship/supportedYears';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { getLastSupportedYear } from '@/libs/metadataUtils';
import { RootState } from '@/store';
import type { Reform } from '@/types/ingredients/Reform';
import { regionKindOf, trackReportAdjusted } from '@/utils/analytics';
import {
  adjustListEndsInRow,
  AdjustRowList,
  useAdjustRows,
  type AdjustRowsState,
} from './AdjustRows';
import ProvisionSkeleton from './ProvisionSkeleton';
import PopulationPicker from './reform/PopulationPicker';
import SidePanel from './SidePanel';

/** Years a recompute can score: the report's year alone, or a common scoring window. */
const WINDOW_CHOICES = [1, 3, 5, 10];

/** The panel's width open: Build's columns fit in one row each (SidePanel's own is 340px). */
const ADJUST_PANEL_WIDTH = 520;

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
   * run without it, so both are off, and a name typed for the model
   * assumptions is no change to save: their values here aren't all of it.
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
  /** The year the report shows: the one a recompute simulates, unless a budget window sets its own. */
  year?: string;
  /** What the report is compared with, so a recompute is too; current law when unset. */
  baseline?: RunReportBaseline;
  /**
   * What that baseline changes, against current law. One that sets a
   * parameter the model no longer has can't be compared with again.
   */
  baselineProvisions?: RunReportProvision[];
  /** The report's budget window, so a recompute scores the same years. */
  budgetWindow?: { startYear: number; windowSize: number };
  /**
   * Whether the report's baseline policy is read. Until it is, nothing says
   * what a recompute would compare with, so it is off.
   */
  baselineStatus?: ReportBaselineStatus;
  /**
   * The report's policies set parameters the model no longer has: it can be
   * neither recomputed nor taken to Build. Its name can still be saved.
   */
  runsBlocked?: boolean;
  /**
   * The reader's own record of the report: their user-report association,
   * or this browser's record. With it, a new name alone is saved to it
   * ("Save"), and nothing runs. Without it (someone else's link, a team
   * report, a tracked bill, the older report page), a new name is saved
   * with a recompute, as a report of the reader's own.
   */
  ownRecord?: FlagshipReportRecord | null;
  /**
   * The read of the reader's own record hasn't answered, or failed, so
   * whose report this is isn't known: a new name alone waits for it,
   * neither saved to a record nor saved with a recompute.
   */
  ownRecordUnknown?: boolean;
}

/** No baseline changes: current law. */
const NO_PROVISIONS: RunReportProvision[] = [];

/** What the panel says when the dynamics could not be saved: nothing more is saved or run. */
const DYNAMICS_SAVE_FAILED = 'Could not save the model assumptions. Try again.';

/** What the panel says when a name is typed for dynamics that all hold their defaults. */
const NOTHING_TO_SAVE_UNDER_NAME =
  'These are all the default assumptions, so there is nothing to save under this name.';

/** "2026 only", or "2026–2035 · 10 years". */
function yearsText(start: number, size: number): string {
  return size > 1 ? `${start}–${start + size - 1} · ${size} years` : `${start} only`;
}

/**
 * The report's companion panel: every provision stays editable (or
 * removable) beside the results. Its one button says what it will do.
 * "Save and recompute", once anything that runs has changed, first
 * reconciles with the reader's saved reforms (their account's, or this
 * browser's) — an exact match is reused, anything new is saved as its own
 * reform — then runs the pipeline and lands on the new report, linked to
 * that reform. "Save", while only names have changed, saves them and runs
 * nothing: the report's name to the reader's own record of it, and the
 * model assumptions' name to a saved dynamic (Anthony's finding 74,
 * 2026-12-24). Collapses to a slim edge tab.
 *
 * It starts over from the reform whenever the reform changes: a shared
 * link's provisions can arrive after the results, and the values it
 * edits must be theirs, not those of the empty reform before. A new
 * report name only starts its name field over, so the panel stays open
 * after a Save renames the report.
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
    [...policy, ...dynamics].map((provision) => [
      provision.path,
      provision.value,
      provision.intervals ?? null,
    ]),
    dynamics.map((dynamic) => dynamic.path),
  ]);
  // A run started here that answered a report also starts the panel over.
  // Mostly the page then goes, for the new report's; a run that lands on
  // the report already open (the same request, so the same report and
  // run, where accounts don't exist) leaves it, and the run hook would
  // keep the panel busy.
  const [runsLanded, setRunsLanded] = useState(0);
  return (
    <AdjustPanel
      key={`${reform}#${runsLanded}`}
      {...props}
      loading={props.loading || status === 'loading'}
      provisions={policy}
      reportDynamics={dynamics}
      onRunLanded={() => setRunsLanded((count) => count + 1)}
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
  baselineProvisions = NO_PROVISIONS,
  baselineStatus = 'ready',
  runsBlocked = false,
  dynamicsUnknown = false,
  budgetWindow,
  ownRecord = null,
  ownRecordUnknown = false,
  onRunLanded,
}: ReportAdjustPanelProps & { reportDynamics: DraftProvision[]; onRunLanded: () => void }) {
  const runReport = useRunFlagshipReport();
  const saveDynamics = useSaveDynamics();
  const renameReport = useRenameReport();
  const { catalog: modelAssumptions } = useV3ModelAssumptions();
  const nav = useAppNavigate();
  const countryId = useCurrentCountry();
  const store = useReformStore();
  const queryClient = useQueryClient();
  // The reform's changes, and apart from them the run's model assumptions:
  // the same rows, edited and removed the same way.
  const provisionRows = useAdjustRows(provisions);
  const { removed } = provisionRows;
  const dynamicRows = useAdjustRows(reportDynamics);
  // The name the model assumptions are saved under; none typed, they are
  // saved unnamed (or a saved dynamic with their values is used as it is).
  const [assumptionsName, setAssumptionsName] = useState('');
  const savedDynamic: DraftSavedDynamic | undefined = assumptionsName.trim()
    ? { label: assumptionsName }
    : undefined;
  // The name Save last saved them under: the field keeps it, and only
  // another name is a change to save. With the report's dynamics unread,
  // the values here aren't all of them, so none is saved under a name.
  const [savedAssumptionsName, setSavedAssumptionsName] = useState('');
  const assumptionsRenamed =
    !dynamicsUnknown &&
    assumptionsName.trim() !== '' &&
    assumptionsName.trim() !== savedAssumptionsName;
  const dynamicValuesChanged =
    dynamicRows.removed.size > 0 || reportDynamics.some(dynamicRows.valueChanged);
  // Why the last Save or Save and recompute did not finish. The run hook
  // keeps its own error until its next run, so it shows only until a Save.
  const [actionError, setActionError] = useState<string | null>(null);
  const [runErrorShown, setRunErrorShown] = useState(true);
  const [isReconciling, setIsReconciling] = useState(false);
  const [isSavingNames, setIsSavingNames] = useState(false);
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
  // name to start; left as is, the new one is "… (adjusted)". A new name
  // for the report (a Save renamed it) starts the field over from it.
  const [name, setName] = useState(title);
  const [nameStartedFrom, setNameStartedFrom] = useState(title);
  if (nameStartedFrom !== title) {
    setNameStartedFrom(title);
    setName(title);
  }
  const renamed = name.trim() !== '' && name.trim() !== title.trim();
  const regions = useSelector((state: RootState) => state.metadata.economyOptions.region);
  // The year a recompute simulates: a budget window's first year, whichever of
  // its years the report is showing; the current year when the report has none.
  const runYear = budgetWindow?.startYear ?? (year ? Number(year) : undefined);
  const windowStart = runYear ?? Number(CURRENT_YEAR);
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
  const catalogMissingNames = useSelector(
    (state: RootState) => state.metadata.v2MissingParameterNames
  );
  const { active } = provisionRows;
  // API v2 refuses a policy that sets a parameter its catalog lacks, whatever
  // the report's own API said of it: the row has to go before a recompute.
  const missingFromModel = pathsMissingFromModel(
    active.map((provision) => provision.path),
    parameterMetadata,
    catalogMissingNames ?? []
  );
  // So is a baseline that sets one, which has no row here to remove.
  const baselineMissingFromModel = pathsMissingFromModel(
    baselineProvisions.map((provision) => provision.path),
    parameterMetadata,
    catalogMissingNames ?? []
  );
  // Anything that runs differently: a recompute's change.
  const calculationChanged =
    dynamicValuesChanged ||
    removed.size > 0 ||
    population !== reportRegion ||
    windowYears !== reportWindow ||
    provisions.some(provisionRows.edited);
  // The button recomputes once anything that runs has changed, or for a new
  // name with no record of the reader's to save it to: then a report of
  // their own holds it. Otherwise it saves the names alone. Until the read
  // of the reader's record answers, a new name alone waits for it.
  const recomputes = calculationChanged || (renamed && !ownRecord && !ownRecordUnknown);
  const namesChanged = (renamed && !!ownRecord) || assumptionsRenamed;
  // Saving the dynamics' name alone would leave the report's unsaved.
  const nameWaitsForRecord = renamed && !ownRecord && ownRecordUnknown;
  const isRecomputing = isReconciling || runReport.isRunning;
  const busy = isRecomputing || isSavingNames;
  // While its baseline policy loads, a report whose record names no
  // comparison has none to take to Build yet.
  const buildUnavailable =
    loading ||
    runsBlocked ||
    dynamicsUnknown ||
    baselineStatus === 'loading' ||
    active.length === 0;

  if (provisions.length === 0 && reportDynamics.length === 0 && !loading) {
    return null;
  }

  // The reform's changes and model assumptions as the panel has them (see useAdjustRows).
  const adjustedProvisions = () => provisionRows.adjusted(runYear, countryId);
  const dynamics = dynamicRows.adjusted(runYear, countryId);
  // The dynamics saved as both buttons save them: a saved dynamic with the
  // same values, or a new one, under the name typed; null when none of
  // the values differs from the defaults, so there is nothing to save.
  const saveReportDynamics = () =>
    saveDynamics({ countryId, year: runYear ?? Number(CURRENT_YEAR), dynamics, savedDynamic });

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
  const changesLaw = adjustedProvisions().some((provision) =>
    provisionAdjusts(provision, currentLawFor(provision))
  );

  // Back to Build with the reform as the panel has it, to add to it there.
  const editInBuild = () => {
    const label = name.trim() || title;
    loadProvisionsIntoDraft(countryId, adjustedProvisions(), {
      label: isUntitledReform(label) ? '' : label,
      year: runYear,
      region: population,
      baselineReformId: baseline?.reformId,
      windowYears: windowYears > 1 ? windowYears : undefined,
      dynamics,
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

  const recompute = async () => {
    // What the reader changed, sent once per click: kinds of change and counts, no values.
    trackReportAdjusted({
      countryId,
      regionKind: regionKindOf(population, countryId),
      valuesChanged: provisions.some(
        (provision) => !removed.has(provision.path) && provisionRows.valueChanged(provision)
      ),
      yearsChanged: windowYears !== reportWindow,
      regionChanged: population !== reportRegion,
      provisionsRemoved: removed.size,
      renamed,
    });
    setActionError(null);
    setIsReconciling(true);
    try {
      // The dynamics first, as Build's "Save and run" saves them: a saved
      // dynamic with the same values, or a new one. Nothing runs if that fails.
      const dynamicSave = await saveReportDynamics();
      const adjusted = adjustedProvisions();
      // The reform as it runs: every provision with the dated values the
      // run sends (see provisionPeriods), so what is saved is what ran.
      const parameters = adjusted.map((provision) => ({
        name: provision.path,
        values: provisionIntervals(provision),
      }));

      // Reconcile with this session's saved reforms: reuse one that sets
      // the same values over the same dates, otherwise save this one.
      const match = findMatchingReform(await store.findMine(countryId), parameters);

      // Only more or fewer years: the same reform, under its own name.
      const onlyYears =
        removed.size === 0 &&
        population === reportRegion &&
        provisions.every((provision) => !provisionRows.valueChanged(provision));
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

      // The run clears the run hook's error as it starts: from here on, an
      // error the hook shows is this run's.
      setRunErrorShown(true);
      const answered = await runReport.run(runTitle, sourceNote, adjusted, reformId, runYear, {
        reformPolicies,
        region: population,
        baseline,
        // The years chosen here; the report's own unless changed.
        windowYears: windowYears > 1 ? windowYears : undefined,
        dynamics: dynamics.length > 0 ? dynamics : undefined,
        dynamicId: dynamicSave?.savedDynamic.dynamicId ?? undefined,
      });
      if (answered) {
        onRunLanded();
      }
    } catch (error) {
      setActionError(
        error instanceof DynamicSaveError
          ? DYNAMICS_SAVE_FAILED
          : 'Could not start the recompute. Try again.'
      );
    } finally {
      setIsReconciling(false);
    }
  };

  // Only names changed: they are saved as they are, and nothing runs, so
  // nothing that stops a recompute stops this. The model assumptions first,
  // as a recompute saves them; nothing more is saved if that fails. With
  // nothing to save (every value its default), the name isn't kept as saved.
  const saveNames = async () => {
    setActionError(null);
    setRunErrorShown(false);
    setIsSavingNames(true);
    try {
      if (assumptionsRenamed) {
        let dynamicSave: Awaited<ReturnType<typeof saveReportDynamics>>;
        try {
          dynamicSave = await saveReportDynamics();
        } catch {
          setActionError(DYNAMICS_SAVE_FAILED);
          return;
        }
        if (dynamicSave) {
          setSavedAssumptionsName(assumptionsName.trim());
        } else {
          setActionError(NOTHING_TO_SAVE_UNDER_NAME);
        }
      }
      if (renamed && ownRecord) {
        try {
          // The report's page shows the new name at once, which starts the field over.
          await renameReport(ownRecord.id, name.trim());
        } catch {
          setActionError('Could not save the name. Try again.');
        }
      }
    } finally {
      setIsSavingNames(false);
    }
  };

  const shownError = actionError || (runErrorShown ? runReport.error : null);

  const recomputeUnavailable =
    loading ||
    runsBlocked ||
    baselineStatus !== 'ready' ||
    dynamicsUnknown ||
    missingFromModel.length > 0 ||
    baselineMissingFromModel.length > 0 ||
    busy ||
    !changesLaw;

  return (
    <SidePanel
      title="Modify reform"
      meta={`${active.length} provision${active.length === 1 ? '' : 's'}`}
      defaultOpen={false}
      // Wide enough for Build's columns: the name, current law, the value, when and ×.
      width={ADJUST_PANEL_WIDTH}
    >
      {/* The name and population are adjustable too: the same reform, named or run anew. */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: spacing.sm,
          padding: `${spacing.md} ${spacing.lg}`,
        }}
      >
        <label style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
          <span style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
            Reform name
          </span>
          {/* Every box, menu and button here is 44px high, as Build's run bar. */}
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="tw:h-11"
          />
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
              className="tw:w-full tw:cursor-pointer tw:bg-white tw:hover:border-primary-500 tw:data-[size=default]:h-11"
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
      {/* The fields end at a border inset as far as they are from the panel's sides. */}
      <div
        aria-hidden
        style={{ margin: `0 ${spacing.lg}`, borderTop: `1px solid ${colors.border.light}` }}
      />
      {/* The reform's changes, a subsection of Modify reform under its fields.
          Build's column headings head them, so its title only names the section. */}
      <AdjustSubsection
        title="Adjust parameters"
        titleHidden
        borderBelow={loading || !adjustListEndsInRow(provisionRows)}
      >
        {loading ? (
          <div style={{ padding: `0 ${spacing.lg}` }}>
            <ProvisionSkeleton count={active.length} />
          </div>
        ) : (
          <AdjustRowList
            rows={provisionRows}
            countryId={countryId}
            noun="provision"
            allRemoved="All provisions removed — restore some to recompute."
            runYear={runYear}
            columns
          />
        )}
      </AdjustSubsection>
      {/* With none, model assumptions are added in Build's assumptions panel. */}
      {V3_API_ROUTES === 'v2' && reportDynamics.length === 0 && (
        <div
          style={{
            padding: `${spacing.md} ${spacing.lg}`,
            borderBottom: `1px solid ${colors.border.light}`,
          }}
        >
          {/* Secondary: Save, below, is the panel's main action. */}
          <Button
            type="button"
            variant="secondary"
            onClick={addAssumptionsInBuild}
            disabled={buildUnavailable || busy}
            // As tall as the panel's boxes, the panel's width.
            className="tw:h-11 tw:w-full"
          >
            Add model assumptions
            <IconPlus size={16} aria-hidden />
          </Button>
        </div>
      )}
      {V3_API_ROUTES === 'v2' && reportDynamics.length > 0 && (
        <AssumptionsSection
          rows={dynamicRows}
          countryId={countryId}
          loading={loading}
          name={assumptionsName}
          onNameChange={setAssumptionsName}
          changed={
            dynamics.filter((dynamic) => provisionAdjusts(dynamic, assumptionLawFor(dynamic)))
              .length
          }
          runYear={runYear}
        />
      )}

      <Stack style={{ gap: spacing.sm, padding: spacing.lg }}>
        {shownError && (
          <Text style={{ fontSize: typography.fontSize.xs, color: colors.error }}>
            {shownError}
          </Text>
        )}
        {runsBlocked && (
          <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
            This report uses parameters the model no longer has, so it cannot be recomputed or
            edited in Build.
          </Text>
        )}
        {!runsBlocked && missingFromModel.length > 0 && (
          <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
            The model no longer has {missingFromModel.join(', ')}. Remove{' '}
            {missingFromModel.length === 1 ? 'it' : 'them'} before you recompute.
          </Text>
        )}
        {!runsBlocked && baselineMissingFromModel.length > 0 && (
          <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
            The baseline sets {baselineMissingFromModel.join(', ')}, which the model no longer has,
            so a recompute cannot compare with it.
            {!buildUnavailable && ' Edit in Build to compare with something else.'}
          </Text>
        )}
        {!runsBlocked && dynamicsUnknown && (
          <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
            The report's dynamics could not be loaded, so it can be neither recomputed nor edited in
            Build.
          </Text>
        )}
        {!runsBlocked && baselineStatus === 'error' && (
          <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
            The baseline policy could not be loaded, so a recompute cannot compare with it.
          </Text>
        )}
        {baselineStatus !== 'error' && recomputes && active.length > 0 && !changesLaw && (
          <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
            Nothing differs from current law. Change a value to recompute.
          </Text>
        )}
        {/* One button, which says what it will do: save the names alone, or save and recompute. */}
        <Button
          className="tw:h-11"
          onClick={recomputes ? recompute : saveNames}
          disabled={
            recomputes
              ? recomputeUnavailable
              : loading || busy || !namesChanged || nameWaitsForRecord
          }
        >
          {recomputes ? (
            <>
              <IconChartBar size={16} />
              {isRecomputing ? 'Recomputing…' : 'Save and recompute'}
            </>
          ) : (
            <>
              <IconDeviceFloppy size={16} />
              {isSavingNames ? 'Saving…' : 'Save'}
            </>
          )}
        </Button>
        <Button
          variant="outline"
          className="tw:h-11"
          onClick={editInBuild}
          // The baseline's message points here, so it reads buildUnavailable too.
          disabled={buildUnavailable || busy}
        >
          <IconPencil size={16} />
          Edit in Build
        </Button>
      </Stack>
    </SidePanel>
  );
}

/**
 * A fixed subsection holding a list of rows: "Adjust parameters" in Modify
 * reform, "Adjust assumptions" in Model assumptions. Nothing closes it. Its
 * heading is a small uppercase label, as SidePanel draws a kicker, so it
 * reads as part of the panel or section above it rather than as a header of
 * its own. A row draws its own bottom border, so the subsection draws one
 * only when asked: when it doesn't end in a row (while loading, or ending in
 * the restore button or the "All … removed" text).
 */
function AdjustSubsection({
  title,
  borderAbove = false,
  borderBelow = false,
  titleHidden = false,
  children,
}: {
  title: string;
  borderAbove?: boolean;
  borderBelow?: boolean;
  /** The title names the section for screen readers only, where headings take its place. */
  titleHidden?: boolean;
  children: ReactNode;
}) {
  const titleId = useId();
  const border = `1px solid ${colors.border.light}`;
  return (
    <section
      aria-labelledby={titleId}
      style={{
        borderTop: borderAbove ? border : undefined,
        borderBottom: borderBelow ? border : undefined,
      }}
    >
      <Text
        id={titleId}
        className={titleHidden ? 'tw:sr-only' : undefined}
        style={{
          padding: `${spacing.md} ${spacing.lg} 0`,
          fontSize: typography.fontSize.xs,
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
          color: colors.text.secondary,
          fontWeight: typography.fontWeight.semibold,
        }}
      >
        {title}
      </Text>
      {children}
    </section>
  );
}

/**
 * The report's model assumptions, under Modify reform's Adjust parameters
 * and like them: one row each, edited and removed the same way, in a fixed
 * subsection, Adjust assumptions, under the name they are saved under. Its
 * header collapses it and counts those that differ from current law. New
 * ones are added in Build.
 */
function AssumptionsSection({
  rows,
  countryId,
  loading,
  name,
  onNameChange,
  changed,
  runYear,
}: {
  rows: AdjustRowsState;
  countryId: string;
  loading: boolean;
  name: string;
  onNameChange: (name: string) => void;
  /** How many differ from current law. */
  changed: number;
  /** The year a recompute simulates, as for the reform's changes. */
  runYear?: number;
}) {
  const [open, setOpen] = useState(true);
  const titleId = useId();
  // Open and ending in a row, the section leaves the border under it to that row.
  const endsInRow = open && !loading && adjustListEndsInRow(rows);
  return (
    <section
      aria-labelledby={titleId}
      style={{ borderBottom: endsInRow ? undefined : `1px solid ${colors.border.light}` }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
          padding: `${spacing.md} ${spacing.lg} ${open ? spacing.sm : spacing.md}`,
        }}
      >
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          aria-label={`${open ? 'Collapse' : 'Expand'} model assumptions`}
          // Its resting background is a class, as an inline one would override the hover class.
          className="tw:cursor-pointer tw:rounded-md tw:bg-transparent tw:hover:bg-gray-100 tw:max-sm:min-h-10"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: spacing.xs,
            marginLeft: `-${spacing.xs}`,
            padding: `2px ${spacing.xs}`,
            border: 'none',
            fontSize: typography.fontSize.sm,
            fontWeight: typography.fontWeight.semibold,
            fontFamily: typography.fontFamily.primary,
            color: colors.text.primary,
          }}
        >
          {open ? (
            <IconChevronDown size={16} aria-hidden style={{ color: colors.text.secondary }} />
          ) : (
            <IconChevronRight size={16} aria-hidden style={{ color: colors.text.secondary }} />
          )}
          <span id={titleId}>Model assumptions</span>
        </button>
        {changed > 0 && (
          <span style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
            {changed} changed
          </span>
        )}
      </div>
      {open && (
        <>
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
              className="tw:h-11"
              value={name}
              maxLength={SAVED_DYNAMIC_NAME_MAX_LENGTH}
              placeholder={UNTITLED_ASSUMPTIONS}
              onChange={(event) => onNameChange(event.target.value)}
            />
          </label>
          {/* The last row or the section around it draws the border under it. */}
          <AdjustSubsection title="Adjust assumptions" borderAbove>
            {loading ? (
              <div style={{ padding: `0 ${spacing.lg}` }}>
                <ProvisionSkeleton count={rows.active.length} />
              </div>
            ) : (
              <AdjustRowList
                rows={rows}
                countryId={countryId}
                noun="assumption"
                allRemoved="All model assumptions removed: a recompute runs without them."
                runYear={runYear}
              />
            )}
          </AdjustSubsection>
        </>
      )}
    </section>
  );
}
