import { useEffect, useState } from 'react';
import { IconChartBar, IconPencil, IconX } from '@tabler/icons-react';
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
import { CURRENT_YEAR, FOREVER } from '@/constants';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useReformStore } from '@/hooks/useFlagshipStores';
import { useRunFlagshipReport } from '@/hooks/useRunFlagshipReport';
import { DynamicSaveError, useSaveDynamics } from '@/hooks/useSaveDynamics';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import {
  loadProvisionsIntoDraft,
  provisionAdjusts,
  provisionIntervals,
  sameParameterValue,
  separateDynamics,
  yearReadDate,
  type DraftProvision,
  type DraftSavedDynamic,
} from '@/libs/draftReform';
import { isUntitledReform, periodLabel, reportProvisionName } from '@/libs/flagship/draftLabels';
import { isDynamicParameter } from '@/libs/flagship/modelAssumptionCatalog';
import { findMatchingReform } from '@/libs/flagship/reformMatch';
import { RunReportBaseline, RunReportProvision } from '@/libs/flagship/runReport';
import { windowSizeChoices, windowSizeWithin } from '@/libs/flagship/supportedYears';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { getLastSupportedYear } from '@/libs/metadataUtils';
import { RootState } from '@/store';
import type { Reform } from '@/types/ingredients/Reform';
import { ParameterMetadata } from '@/types/metadata/parameterMetadata';
import { ValueIntervalCollection } from '@/types/subIngredients/valueInterval';
import { regionKindOf, trackReportAdjusted } from '@/utils/analytics';
import { formatCurrentLaw } from '@/utils/parameterValues';
import ProvisionSkeleton from './ProvisionSkeleton';
import ModelAssumptionsControl from './reform/ModelAssumptionsControl';
import PopulationPicker from './reform/PopulationPicker';
import NumberInput from './reform/ValueInput';
import SidePanel from './SidePanel';
import ValueInput from './ValueInput';

/** Years a recompute can score: the report's year alone, or a common scoring window. */
const WINDOW_CHOICES = [1, 3, 5, 10];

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
  /** The report's year, so a recompute simulates the same year. */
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

/**
 * The report's companion panel: every provision stays editable (or
 * removable) beside the results. Recompute first reconciles with the
 * reforms this browser saved — an exact match is reused, anything new
 * is saved as its own reform — then runs the pipeline and lands on the
 * new report, linked to that reform. Collapses to a slim edge tab.
 *
 * It starts over from the reform whenever the reform changes: a shared
 * link's provisions can arrive after the results, and the values and
 * name it edits must be theirs, not those of the empty reform before.
 */
/** "2026 only", or "2026–2035 · 10 years". */
function yearsText(start: number, size: number): string {
  return size > 1 ? `${start}–${start + size - 1} · ${size} years` : `${start} only`;
}

export default function ReportAdjustPanel(props: ReportAdjustPanelProps) {
  // On the API v2 routes a report run before dynamics had their own control
  // can set dynamic parameters in its reform: they move into the panel's
  // Model assumptions control, with their values, once the category loads.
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
  const nav = useAppNavigate();
  const countryId = useCurrentCountry();
  const store = useReformStore();
  const queryClient = useQueryClient();
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  // The run's dynamic parameters, kept apart from the reform's changes.
  const [dynamics, setDynamics] = useState<DraftProvision[]>(reportDynamics);
  const setDynamic = (dynamic: DraftProvision, value: unknown) =>
    setDynamics((current) =>
      current.some((existing) => existing.path === dynamic.path)
        ? current.map((existing) =>
            existing.path === dynamic.path ? { ...existing, value, intervals: undefined } : existing
          )
        : [...current, { ...dynamic, value, intervals: undefined }]
    );
  const removeDynamic = (path: string) =>
    setDynamics((current) => current.filter((dynamic) => dynamic.path !== path));
  // The saved dynamic chosen in the panel's side sheet, or saved there, and the name typed.
  const [savedDynamic, setSavedDynamic] = useState<DraftSavedDynamic | undefined>();
  const changeSavedDynamic = (next: DraftSavedDynamic, chosenDynamics?: DraftProvision[]) => {
    setSavedDynamic(next);
    if (chosenDynamics) {
      setDynamics(chosenDynamics);
    }
  };
  const dynamicsChanged =
    dynamics.length !== reportDynamics.length ||
    dynamics.some(
      (dynamic) =>
        !reportDynamics.some(
          (original) =>
            original.path === dynamic.path && sameParameterValue(original.value, dynamic.value)
        )
    );
  const [reconcileError, setReconcileError] = useState<string | null>(null);
  const [isReconciling, setIsReconciling] = useState(false);
  const [values, setValues] = useState<Record<string, any>>(() =>
    Object.fromEntries(provisions.map((provision) => [provision.path, provision.value]))
  );
  // A provision set over several periods edits each period's value, on
  // its own dates, rather than one value over all of them.
  const periodsOf = (provision: RunReportProvision) =>
    (provision.intervals?.length ?? 0) > 1 ? provision.intervals! : null;
  const [periodValues, setPeriodValues] = useState<Record<string, any[]>>(() =>
    Object.fromEntries(
      provisions.flatMap((provision) => {
        const periods = periodsOf(provision);
        return periods ? [[provision.path, periods.map((period) => period.value)]] : [];
      })
    )
  );
  const periodChanged = (provision: RunReportProvision) => {
    const periods = periodsOf(provision);
    return (
      !!periods &&
      periods.some(
        (period, index) => !sameParameterValue(periodValues[provision.path]?.[index], period.value)
      )
    );
  };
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
  // The year a recompute simulates; the current year when the report has none.
  const runYear = year ? Number(year) : undefined;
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
  const active = provisions.filter((provision) => !removed.has(provision.path));
  const isDirty =
    dynamicsChanged ||
    removed.size > 0 ||
    renamed ||
    population !== reportRegion ||
    windowYears !== reportWindow ||
    provisions.some((provision) =>
      periodsOf(provision) ? periodChanged(provision) : values[provision.path] !== provision.value
    );
  const busy = isReconciling || runReport.isRunning;

  if (provisions.length === 0 && reportDynamics.length === 0 && !loading) {
    return null;
  }

  /**
   * The provisions as the panel has them. A value edited here holds from
   * 1 January of the report's year on, over whatever dated values come
   * before it (as Build's inline edit sets it): left on the provision's
   * old dates, or on the current year's, the run would miss the edit.
   */
  const adjustedProvisions = (): RunReportProvision[] =>
    active.map((provision) => {
      const periods = periodsOf(provision);
      if (periods) {
        if (!periodChanged(provision)) {
          return { ...provision };
        }
        const intervals = periods.map((period, index) => ({
          ...period,
          value: periodValues[provision.path][index],
        }));
        const inYear = new ValueIntervalCollection(intervals).getValueAtDate(
          yearReadDate(runYear ?? CURRENT_YEAR, countryId)
        );
        return {
          ...provision,
          value: inYear ?? provision.value,
          intervals,
          growth: undefined,
          growthStart: undefined,
          growthBase: undefined,
          growthRoundTo: undefined,
          growthRound: undefined,
        };
      }
      const value = values[provision.path];
      if (sameParameterValue(value, provision.value)) {
        return { ...provision };
      }
      const schedule = new ValueIntervalCollection(provisionIntervals(provision));
      schedule.addInterval({
        startDate: `${runYear ?? CURRENT_YEAR}-01-01`,
        endDate: FOREVER,
        value,
      });
      return {
        ...provision,
        value,
        intervals: schedule.getIntervals(),
        // A value held from one year on no longer grows as the old one did.
        growth: undefined,
        growthStart: undefined,
        growthBase: undefined,
        growthRoundTo: undefined,
        growthRound: undefined,
      };
    });

  // Current law for a provision: the parameter's own history, or, before
  // the metadata has it, the current law the report recorded, for every year.
  const currentLawFor = (provision: RunReportProvision) =>
    parameterMetadata?.[provision.path]?.values ??
    (provision.baselineValue !== undefined && provision.baselineValue !== null
      ? { '0001-01-01': provision.baselineValue }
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

  const recompute = async () => {
    // What the reader changed, sent once per click: kinds of change and counts, no values.
    trackReportAdjusted({
      countryId,
      regionKind: regionKindOf(population, countryId),
      valuesChanged: provisions.some(
        (provision) =>
          !removed.has(provision.path) &&
          (periodsOf(provision)
            ? periodChanged(provision)
            : !sameParameterValue(values[provision.path], provision.value))
      ),
      yearsChanged: windowYears !== reportWindow,
      regionChanged: population !== reportRegion,
      provisionsRemoved: removed.size,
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
        dynamics,
        savedDynamic,
      });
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
        provisions.every((provision) =>
          periodsOf(provision)
            ? !periodChanged(provision)
            : sameParameterValue(values[provision.path], provision.value)
        );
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

      await runReport.run(runTitle, sourceNote, adjusted, reformId, runYear, {
        reformPolicies,
        region: population,
        baseline,
        // The years chosen here; the report's own unless changed.
        windowYears: windowYears > 1 ? windowYears : undefined,
        dynamics: dynamics.length > 0 ? dynamics : undefined,
        dynamicId: dynamicSave?.savedDynamic.dynamicId ?? undefined,
      });
    } catch (error) {
      setReconcileError(
        error instanceof DynamicSaveError
          ? 'Could not save the dynamic. Try again.'
          : 'Could not start the recompute. Try again.'
      );
    } finally {
      setIsReconciling(false);
    }
  };

  return (
    <SidePanel
      title="Adjust parameters"
      meta={`${active.length} provision${active.length === 1 ? '' : 's'}`}
      defaultOpen={false}
    >
      {/* The name and population are adjustable too: the same reform, named or run anew. */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: spacing.sm,
          padding: `${spacing.md} ${spacing.lg}`,
          borderBottom: `1px solid ${colors.border.light}`,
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
        {V3_API_ROUTES === 'v2' && (
          <ModelAssumptionsControl
            dynamics={dynamics}
            year={runYear ?? Number(CURRENT_YEAR)}
            onSet={setDynamic}
            onRemove={removeDynamic}
            disabled={loading || dynamicsUnknown}
            savedDynamic={savedDynamic}
            onSavedDynamicChange={changeSavedDynamic}
          />
        )}
      </div>
      {loading ? (
        <div style={{ padding: `0 ${spacing.lg}` }}>
          <ProvisionSkeleton count={active.length} />
        </div>
      ) : (
        <Stack style={{ gap: 0 }}>
          {active.map((provision) => {
            const name = reportProvisionName(provision);
            return (
              <Stack
                key={provision.path}
                style={{
                  gap: spacing.sm,
                  padding: `${spacing.md} ${spacing.lg}`,
                  borderBottom: `1px solid ${colors.border.light}`,
                }}
              >
                <Stack
                  style={{
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: spacing.sm,
                  }}
                >
                  {/* The name in full, wrapping; the parameter's place in the tree on hover. */}
                  <Text
                    title={provision.breadcrumb || provision.path}
                    style={{
                      fontSize: typography.fontSize.sm,
                      fontWeight: typography.fontWeight.medium,
                      lineHeight: typography.lineHeight.tight,
                      color: colors.text.primary,
                    }}
                  >
                    {name}
                  </Text>
                  <button
                    type="button"
                    onClick={() => setRemoved((current) => new Set([...current, provision.path]))}
                    aria-label={`Remove ${name}`}
                    // A fingertip wide on a phone, without moving the name.
                    className="tw:max-sm:-my-3 tw:max-sm:-mr-3 tw:max-sm:inline-flex tw:max-sm:size-10 tw:max-sm:items-center tw:max-sm:justify-center"
                    style={{
                      border: 'none',
                      background: 'none',
                      cursor: 'pointer',
                      color: colors.text.secondary,
                      padding: 2,
                      flexShrink: 0,
                    }}
                  >
                    <IconX size={14} />
                  </button>
                </Stack>
                {periodsOf(provision) ? (
                  // Each period on its own line: its dates, then its value to edit.
                  <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
                    {periodsOf(provision)!.map((period, index) => (
                      <div
                        key={period.startDate}
                        style={{ display: 'flex', alignItems: 'center', gap: spacing.sm }}
                      >
                        <span
                          style={{
                            width: 84,
                            flexShrink: 0,
                            fontSize: typography.fontSize.xs,
                            color: colors.text.secondary,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {periodLabel(period, countryId)}
                        </span>
                        {typeof period.value === 'boolean' ? (
                          <ValueInput
                            value={periodValues[provision.path]?.[index]}
                            onChange={(next) =>
                              setPeriodValues((current) => ({
                                ...current,
                                [provision.path]: current[provision.path].map((value, at) =>
                                  at === index ? next : value
                                ),
                              }))
                            }
                            ariaLabel={`${name}, ${periodLabel(period, countryId)}`}
                          />
                        ) : (
                          <div style={{ width: 150 }}>
                            <NumberInput
                              param={{ unit: provision.unit } as ParameterMetadata}
                              value={periodValues[provision.path]?.[index]}
                              onChange={(next) =>
                                setPeriodValues((current) => ({
                                  ...current,
                                  [provision.path]: current[provision.path].map((value, at) =>
                                    at === index ? next : value
                                  ),
                                }))
                              }
                              ariaLabel={`${name}, ${periodLabel(period, countryId)}`}
                            />
                          </div>
                        )}
                      </div>
                    ))}
                    <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
                      Baseline: {formatCurrentLaw(provision.baselineValue, provision.unit)}
                    </Text>
                  </div>
                ) : (
                  /* The value to edit; what it was, quietly beside it, as Build shows it. */
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: spacing.sm,
                    }}
                  >
                    {typeof values[provision.path] === 'boolean' ? (
                      <ValueInput
                        value={values[provision.path]}
                        onChange={(next) =>
                          setValues((current) => ({ ...current, [provision.path]: next }))
                        }
                        ariaLabel={`New value for ${name}`}
                      />
                    ) : (
                      // Build's box: rates as percentages, amounts with their currency.
                      <div style={{ width: 150 }}>
                        <NumberInput
                          param={{ unit: provision.unit } as ParameterMetadata}
                          value={values[provision.path]}
                          onChange={(next) =>
                            setValues((current) => ({ ...current, [provision.path]: next }))
                          }
                          ariaLabel={`New value for ${name}`}
                        />
                      </div>
                    )}
                    {!sameParameterValue(values[provision.path], provision.baselineValue) && (
                      <Text
                        style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}
                      >
                        Baseline: {formatCurrentLaw(provision.baselineValue, provision.unit)}
                      </Text>
                    )}
                  </div>
                )}
              </Stack>
            );
          })}
          {active.length === 0 && (
            <Text
              style={{
                fontSize: typography.fontSize.sm,
                color: colors.text.secondary,
                padding: `${spacing.md} ${spacing.lg}`,
              }}
            >
              All provisions removed — restore some to recompute.
            </Text>
          )}
          {removed.size > 0 && (
            <button
              type="button"
              onClick={() => setRemoved(new Set())}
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
              Restore {removed.size} removed provision{removed.size === 1 ? '' : 's'}
            </button>
          )}
        </Stack>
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
        {!baselineUnknown && isDirty && active.length > 0 && !changesLaw && (
          <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
            Nothing differs from current law. Change a value to recompute.
          </Text>
        )}
        <Button
          onClick={recompute}
          disabled={
            loading ||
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
          disabled={loading || runsBlocked || dynamicsUnknown || busy || active.length === 0}
        >
          <IconPencil size={16} />
          Edit in Build
        </Button>
      </Stack>
    </SidePanel>
  );
}
