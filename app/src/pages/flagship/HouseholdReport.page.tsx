import { useCallback, useId, useMemo, useState, type ReactNode } from 'react';
import { useSelector } from 'react-redux';
import type { SavedHousehold } from '@/api/savedHouseholdStore';
import HouseholdBuilderPanel from '@/components/flagship/household/HouseholdBuilderPanel';
import HouseholdNetIncomeResult from '@/components/flagship/household/HouseholdNetIncomeResult';
import SavedHouseholdPicker from '@/components/flagship/household/SavedHouseholdPicker';
import SaveHouseholdForm from '@/components/flagship/household/SaveHouseholdForm';
import SaveHouseholdReportForm from '@/components/flagship/household/SaveHouseholdReportForm';
import PolicyValuesTable, { reportPolicyColumns } from '@/components/flagship/PolicyValuesTable';
import {
  HouseholdVariationKeeper,
  type HouseholdBreakdownSource,
  type HouseholdVariationSource,
} from '@/components/flagship/report/household/HouseholdBreakdowns';
import HouseholdImpactResult from '@/components/flagship/report/household/HouseholdImpactResult';
import HouseholdReproducibility from '@/components/flagship/report/household/HouseholdReproducibility';
import { householdResultCardStyle } from '@/components/flagship/report/household/householdResultParts';
import {
  HouseholdCalculateRow,
  HouseholdRunFailure,
  HouseholdRunProgress,
} from '@/components/flagship/report/household/householdRunParts';
import HouseholdSubPage from '@/components/flagship/report/household/HouseholdSubPage';
import { ErrorState } from '@/components/flagship/states';
import V3VariablesGate from '@/components/flagship/V3VariablesGate';
import { Label, Spinner, Stack, Text, Title } from '@/components/ui';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { colors, spacing, typography } from '@/designTokens';
import {
  useFlagshipHouseholdPolicies,
  useRequestedHouseholdRun,
  type RequestedHousehold,
} from '@/hooks/useFlagshipHousehold';
import { copyHouseholdToYear } from '@/libs/flagship/copyHouseholdToYear';
import { describeHousehold } from '@/libs/flagship/householdDescription';
import { householdAmountInputs, newV3Household } from '@/libs/flagship/householdReport';
import type { HouseholdCalculationProvenance } from '@/libs/flagship/householdRun';
import { isV2CurrentLawPolicy } from '@/libs/flagship/v2HouseholdRun';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { getTaxYears } from '@/libs/metadataUtils';
import type { Household } from '@/models/Household';
import type { RootState } from '@/store';
import type { HouseholdCalculationData } from '@/types/calculation/household';
import type { AssociationCountryId } from '@/types/v2User';
import { HouseholdValidation } from '@/utils/HouseholdValidation';
import { convertPoliciesToV1Format, type HouseholdReproduction } from '@/utils/reproducibilityCode';

export interface HouseholdReportPageProps {
  /** The household's country: its model, currency and inputs. */
  countryId: AssociationCountryId;
  /**
   * The year the report opens in; the household it opens with moves to it.
   * The reader can choose another.
   */
  year: string;
  /** The household the report opens with; a new household when absent. */
  household?: Household;
  /** The saved household the report opens with: the builder holds it, and saving edits it. */
  savedHousehold?: SavedHousehold | null;
  /** The baseline policy: current law unless given. */
  baselinePolicyId?: string;
  /** What the baseline is called: "current law" unless given. */
  baselineLabel?: string;
  /** The reform policy; without it, or when it is the baseline, the report is baseline-only. */
  reformPolicyId?: string;
  /** What the reform is called, for the heading. */
  reformLabel?: string;
  /**
   * The saved reforms (`/v2/user-policies` rows) the reform and the
   * baseline are, when they are saved ones: a saved report records them,
   * and the report list shows it under its reform.
   */
  reformId?: string;
  baselineReformId?: string;
  title?: string;
}

/** A calculation's model versions, from its .py bundle, else its SPM receipt. */
function versionsOf(provenance: HouseholdCalculationProvenance, countryId: string) {
  return {
    policyengineVersion:
      provenance.policyengineBundle?.policyengine_version ??
      provenance.spmProvenance?.runtime_versions?.policyengine ??
      null,
    modelVersion:
      provenance.policyengineBundle?.model_version ??
      provenance.spmProvenance?.runtime_versions?.[`policyengine-${countryId}`] ??
      null,
  };
}

/** A household moved into a year, or the reason it cannot move (inputs in several years). */
function moveToYear(
  household: Household,
  year: string
): { household: Household; error: null } | { household: null; error: string } {
  try {
    return { household: copyHouseholdToYear(household, year), error: null };
  } catch (error) {
    return { household: null, error: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * The household the report opens with, moved into the year it opens in,
 * as choosing a year or a saved household moves it. A household that
 * cannot move opens in its own year, with the reason, so the year shown
 * is always the one its inputs are in.
 */
function openingHousehold(
  household: Household,
  year: string
): { household: Household; year: string; yearError: string | null } {
  const moved = moveToYear(household, year);
  if (moved.household) {
    return { household: moved.household, year, yearError: null };
  }
  return {
    household,
    year: household.year === null ? year : String(household.year),
    yearError: moved.error,
  };
}

/** A variation run the report keeps, with the request and calculation it was opened for. */
interface KeptVariationRun {
  requested: RequestedHousehold;
  /** The calculation: the household's id, the year and both policies. */
  key: string;
  source: HouseholdVariationSource;
  startedAt: number;
}

/** Whether a kept run is the one for this request and calculation. */
function isKeptFor(
  run: KeptVariationRun | null,
  requested: RequestedHousehold | null,
  key: string | null
): run is KeptVariationRun {
  return !!run && run.requested === requested && run.key === key;
}

/** One section of the report, named for assistive technology. */
function ReportSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} style={{ ...householdResultCardStyle, minWidth: 0 }}>
      {children}
    </section>
  );
}

/**
 * v3's standalone household report: one household, run under a baseline
 * and, optionally, a reform, in a year the reader chooses (issue #498).
 * It shows the net income headline (the change in it when there is a
 * reform), the v2 breakdowns (net income tree, varying earnings with the
 * household's own amounts offered, issue #1096, and marginal tax rates),
 * the household's inputs, the policies and Reproduce in Python (with a
 * pandas DataFrame option, issue #1095). With accounts, a saved household
 * can be opened, and the household saved or its changes saved.
 *
 * It calculates as the report section does: as an API v2 household report
 * (`/v2/reports`) with V3_API_ROUTES at 'v2', which "Save this report"
 * then keeps at the run it calculated, without calculating it again, and
 * through API v1's `/{country}/household` routes at 'v1'. No route
 * renders it yet: see `pages/flagship/householdEntryPoints.ts`.
 *
 * Its policies are on the API app v3 uses (V3_API_ROUTES), so its
 * sections calculate there (ReportCalculationRoutesContext).
 */
export default function HouseholdReportPage(props: HouseholdReportPageProps) {
  return (
    <ReportCalculationRoutesContext.Provider value={V3_API_ROUTES}>
      <HouseholdReportContent {...props} />
    </ReportCalculationRoutesContext.Provider>
  );
}

/** The standalone household report, inside HouseholdReportPage's context. */
function HouseholdReportContent({
  countryId,
  year: initialYear,
  household: initialHousehold,
  savedHousehold: initialSaved = null,
  baselinePolicyId: givenBaselinePolicyId,
  baselineLabel = 'current law',
  reformPolicyId: givenReformPolicyId,
  reformLabel,
  reformId,
  baselineReformId,
  title = 'Household report',
}: HouseholdReportPageProps) {
  const yearId = useId();
  const metadata = useSelector((state: RootState) => state.metadata);
  const taxYears = useSelector(getTaxYears);
  // Current law under one ID, the model's current-law ID, however it was
  // named (API v2's own 'current-law', say): the Policy section knows it as
  // current law only by that ID.
  const currentLawPolicyId = String(metadata.currentLawId);
  const baselinePolicyId =
    givenBaselinePolicyId && !isV2CurrentLawPolicy(givenBaselinePolicyId, metadata.currentLawId)
      ? givenBaselinePolicyId
      : currentLawPolicyId;
  const reformPolicyId =
    givenReformPolicyId && isV2CurrentLawPolicy(givenReformPolicyId, metadata.currentLawId)
      ? currentLawPolicyId
      : givenReformPolicyId;
  const runsReform = !!reformPolicyId && reformPolicyId !== baselinePolicyId;
  const [opening] = useState(() =>
    openingHousehold(
      initialSaved?.household ?? initialHousehold ?? newV3Household(countryId, initialYear),
      initialYear
    )
  );
  const [year, setYear] = useState(opening.year);
  const [household, setHousehold] = useState<Household>(opening.household);
  const [yearError, setYearError] = useState<string | null>(opening.yearError);
  const [saved, setSaved] = useState<SavedHousehold | null>(initialSaved);
  // The save form's key: how many saved households the picker has opened.
  // The form starts again, with the opened household's label, only then; a
  // save keeps it, so its confirmation or its error stays on screen.
  const [savedHouseholdOpenings, setSavedHouseholdOpenings] = useState(0);
  const runReformPolicyId = runsReform ? reformPolicyId : baselinePolicyId;
  const { requested, run, running, failed, result, request, retry, clear, shows } =
    useRequestedHouseholdRun({ year, baselinePolicyId, reformPolicyId: runReformPolicyId });

  // The variation run (Varying earnings, Marginal tax rates), started when
  // either output first opens and kept here, with its start time, while
  // its result shows: the outputs fetch it themselves, and a fetch with no
  // one left to read it is cancelled, so without this, moving between
  // them would start the run, and its progress bar, again from 0. A run
  // belongs to one request: the same household asked for again, after its
  // result cleared, shows the result already held, but its run starts
  // afresh when an output opens.
  const [variationRun, setVariationRun] = useState<KeptVariationRun | null>(null);
  const resultHouseholdId = result?.householdId;
  // The calculation a variation run belongs to.
  const variationKey = resultHouseholdId
    ? [resultHouseholdId, year, baselinePolicyId, runReformPolicyId].join('|')
    : null;
  const openVariation = useCallback(() => {
    if (!variationKey || !resultHouseholdId || !requested) {
      return;
    }
    setVariationRun((current) =>
      isKeptFor(current, requested, variationKey)
        ? current
        : {
            requested,
            key: variationKey,
            source: {
              countryId,
              year,
              householdId: resultHouseholdId,
              baselinePolicyId,
              reformPolicyId: runReformPolicyId,
              household: requested.payload.data as unknown as HouseholdCalculationData,
              report: result?.report,
            },
            startedAt: Date.now(),
          }
    );
  }, [
    variationKey,
    resultHouseholdId,
    requested,
    countryId,
    year,
    baselinePolicyId,
    runReformPolicyId,
    result?.report,
  ]);
  // Only the shown result's run: another request's is let go.
  const shownVariation = isKeptFor(variationRun, requested, variationKey) ? variationRun : null;

  const policyIds = useMemo(
    () => (runsReform ? [baselinePolicyId, reformPolicyId] : [baselinePolicyId]),
    [runsReform, baselinePolicyId, reformPolicyId]
  );
  const policyQuery = useFlagshipHouseholdPolicies({ countryId, policyIds, enabled: !!result });

  // The amounts the calculated household sets, once per calculation: a new
  // list on every render would make the earnings variation rebuild its
  // options from every model variable each time the page renders.
  const householdInputs = useMemo(
    () => (requested ? householdAmountInputs(requested.household) : []),
    [requested]
  );
  const yearOptions = useMemo(() => {
    const years = taxYears.map((option) => String(option.value));
    return years.includes(year) ? years : [year, ...years];
  }, [taxYears, year]);
  const validation = useMemo(
    () => HouseholdValidation.isReadyForSimulation(household, countryId, year, metadata),
    [household, countryId, year, metadata]
  );

  /** A household moved into the report's year; null, with the reason shown, when it cannot be. */
  const inReportYear = (next: Household, nextYear: string): Household | null => {
    const moved = moveToYear(next, nextYear);
    setYearError(moved.error);
    return moved.household;
  };

  const changeYear = (nextYear: string) => {
    const moved = inReportYear(household, nextYear);
    if (moved) {
      setYear(nextYear);
      setHousehold(moved);
      // A result belongs to its year: the next one waits for Calculate.
      clear();
    }
  };

  // A saved household opens as the report opens one: in the report's year,
  // or, when it cannot move, in its own year with the reason.
  const openSaved = (next: SavedHousehold) => {
    const opened = openingHousehold(next.household, year);
    setSaved(next);
    setSavedHouseholdOpenings((openings) => openings + 1);
    setHousehold(opened.household);
    setYear(opened.year);
    setYearError(opened.yearError);
    clear();
  };

  // Who the result is for: the household calculated, not the builder's
  // household if the reader has edited it since (a year change clears the result).
  const summary = requested
    ? `${describeHousehold(requested.household, year, countryId, metadata?.variables)} · ${year}`
    : '';
  const comparison = runsReform
    ? `${reformLabel ?? 'Reform'} compared with ${baselineLabel}`
    : `Under ${baselineLabel}`;

  const breakdowns: HouseholdBreakdownSource | null = result
    ? {
        countryId,
        year,
        householdId: result.householdId,
        baselinePolicyId,
        reformPolicyId: runReformPolicyId,
        baseline: result.baseline,
        reform: runsReform ? result.reform : result.baseline,
        gains: runsReform && Math.round(result.netIncome.change) > 0,
        householdInputs,
        report: result.report,
      }
    : null;

  const reproductions: HouseholdReproduction[] =
    result && requested && !policyQuery.isLoading
      ? policyIds.map((policyId, index) => {
          const role = index === 0 ? 'baseline' : 'reform';
          const provenance = result.provenance[role];
          // Each block's own policy, by id: when one policy fails to load,
          // the other is never given to its block, which says it cannot load.
          const policy = policyQuery.policies.find((loaded) => loaded.id === policyId);
          return {
            role,
            // The household as it was sent, so the code calculates what API v1 did.
            household: requested.sent,
            policy: policy ? convertPoliciesToV1Format([policy]).baseline.data : null,
            spmConfig: provenance.spmConfig,
            spmProvenance: provenance.spmProvenance,
            ...versionsOf(provenance, countryId),
          };
        })
      : [];

  const quietText = { margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary };

  return (
    <Stack style={{ width: '100%', minWidth: 0, gap: spacing.xl }}>
      <Stack style={{ gap: spacing.xs }}>
        <Title order={1} style={{ margin: 0 }}>
          {title}
        </Title>
        <Text style={quietText}>{comparison}</Text>
      </Stack>

      {/* Everything below reads the model's variables, and a UK household's
          roles depend on them: on the v2 routes it waits until they load,
          as the Household tab does. */}
      <V3VariablesGate label="Loading the household report">
        <ReportSection label="Household">
          <Stack style={{ gap: spacing.lg }}>
            <Stack style={{ gap: spacing.sm }}>
              <Title order={2} style={{ margin: 0, fontSize: typography.fontSize.lg }}>
                Saved households
              </Title>
              <SavedHouseholdPicker
                countryId={countryId}
                selectedId={saved?.id}
                onSelect={openSaved}
                disabled={running}
              />
            </Stack>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: spacing.md }}>
              <Stack style={{ gap: spacing.xs }}>
                <Label htmlFor={yearId}>Year</Label>
                <select
                  id={yearId}
                  value={year}
                  disabled={running}
                  onChange={(event) => changeYear(event.target.value)}
                  className="tw:rounded-md tw:border tw:border-input tw:bg-background tw:p-sm"
                >
                  {yearOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </Stack>
              {yearError && (
                <Text role="alert" style={{ ...quietText, color: colors.error }}>
                  {yearError}
                </Text>
              )}
            </div>

            <div style={{ minWidth: 0 }}>
              <HouseholdBuilderPanel
                household={household}
                countryId={countryId}
                year={year}
                onChange={setHousehold}
                disabled={running}
              />
            </div>

            <HouseholdCalculateRow
              onCalculate={() => request(household)}
              disabled={running || !validation.isValid || shows(household)}
              validation={validation}
            />

            <SaveHouseholdForm
              key={savedHouseholdOpenings}
              household={household}
              saved={saved}
              onSaved={setSaved}
            />
          </Stack>
        </ReportSection>

        {running && <HouseholdRunProgress />}

        {failed && (
          <HouseholdRunFailure
            error={run.error}
            onRetry={() => retry(household, validation.isValid)}
          />
        )}

        {result && requested && breakdowns && (
          <>
            {runsReform ? (
              // The result has no card or heading of its own (the Household
              // tab's panel names it there), so the report gives it both, as
              // the baseline-only result has them.
              <div style={{ ...householdResultCardStyle, gap: spacing.xs, minWidth: 0 }}>
                <Title order={3} style={{ margin: 0 }}>
                  Household impact
                </Title>
                <HouseholdImpactResult
                  impact={result}
                  countryId={countryId}
                  summary={summary}
                  breakdowns={breakdowns}
                  variationStartedAt={shownVariation?.startedAt}
                  onVariationOpen={openVariation}
                />
              </div>
            ) : (
              <HouseholdNetIncomeResult
                netIncome={result.netIncome.baseline}
                countryId={countryId}
                summary={summary}
                breakdowns={breakdowns}
                variationStartedAt={shownVariation?.startedAt}
                onVariationOpen={openVariation}
              />
            )}
            {shownVariation && <HouseholdVariationKeeper source={shownVariation.source} />}

            {result.report && (
              // Only an API v2 household report can be saved; a save keeps the
              // run it calculated, so each run is a report of its own to save.
              <ReportSection label="Save this report">
                <SaveHouseholdReportForm
                  key={`${result.report.reportId}:${result.report.runId}`}
                  countryId={countryId}
                  year={year}
                  report={result.report}
                  reformId={runsReform ? (reformId ?? null) : null}
                  baselineReformId={baselineReformId ?? null}
                />
              </ReportSection>
            )}

            <ReportSection label="Household inputs">
              <HouseholdSubPage baselineHousehold={requested.household} />
            </ReportSection>

            <ReportSection label="Policy">
              {/* The other sections' components draw their own h2; the table draws none. */}
              <h2 className="tw:text-2xl tw:font-bold tw:text-gray-900">Policy</h2>
              {policyQuery.error ? (
                <ErrorState
                  compact
                  title="The report's policies could not be loaded"
                  description={policyQuery.error.message}
                  onRetry={policyQuery.retry}
                />
              ) : policyQuery.isLoading ? (
                <div
                  role="status"
                  style={{ display: 'flex', alignItems: 'center', gap: spacing.sm }}
                >
                  <Spinner size="sm" />
                  <Text style={quietText}>Loading the report&apos;s policies...</Text>
                </div>
              ) : (
                <PolicyValuesTable
                  columns={reportPolicyColumns({
                    baselinePolicyId,
                    reformPolicyId: runsReform ? (reformPolicyId ?? null) : null,
                    currentLawPolicyId,
                    policies: policyQuery.policies,
                  })}
                  year={year}
                  emptyText="No policy changes for this report"
                />
              )}
            </ReportSection>

            <ReportSection label="Reproduce in Python">
              <HouseholdReproducibility
                countryId={countryId}
                year={year}
                simulations={reproductions}
                offerDataFrame
              />
            </ReportSection>
          </>
        )}
      </V3VariablesGate>
    </Stack>
  );
}
