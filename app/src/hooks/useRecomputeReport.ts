import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useStore } from 'react-redux';
import { ReportNotFoundError } from '@/api/flagshipReportStore';
import { publicationKeys } from '@/api/v2Publications';
import { isV2ApiError } from '@/api/v2UserClient';
import { CURRENT_YEAR } from '@/constants';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useFlagshipReportStore, useReformStore } from '@/hooks/useFlagshipStores';
import { useRunFlagshipReport } from '@/hooks/useRunFlagshipReport';
import { useRunHouseholdReport } from '@/hooks/useRunHouseholdReport';
import { DynamicSaveError, useSaveDynamics, type DynamicSave } from '@/hooks/useSaveDynamics';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { useLoadV3Parameters } from '@/hooks/useV3Parameters';
import {
  setDraftReport,
  type DraftProvision,
  type DraftReform,
  type DraftSavedDynamic,
} from '@/libs/draftReform';
import { appTitleAfterChange } from '@/libs/flagship/draftLabels';
import { isDynamicParameter } from '@/libs/flagship/modelAssumptionCatalog';
import { findMatchingReform, sameReformChanges } from '@/libs/flagship/reformMatch';
import type { ReportToChange } from '@/libs/flagship/reportToChange';
import {
  SavedReportMoveError,
  type RunReportBaseline,
  type RunReportProvision,
  type SavedReportChanges,
} from '@/libs/flagship/runReport';
import type { RootState } from '@/store';
import type { Reform } from '@/types/ingredients/Reform';

/** Why a published report can't be changed: beside the button that is off, and from API v2's refusal. */
export const PUBLISHED_REPORT_REASON = 'Take down the public page to change this report.';

const UPDATE_FAILED = 'Could not update the report. Try again.';
const CREATE_FAILED = 'Could not start the report. Try again.';
const DYNAMICS_SAVE_FAILED = 'Could not save the model assumptions. Try again.';

/** The settings a report is calculated with, as Modify reform or Build has them. */
export interface RecomputeRequest {
  /** The reform's changes as the run sends them. */
  provisions: RunReportProvision[];
  /** The same changes as a saved reform keeps them. */
  parameters: Reform['parameters'];
  /** The first year; the current year when unset. */
  year?: number;
  /** A state or congressional district ("state/ca"); the whole country when unset. */
  region?: string;
  /** Years of budget to score from that year; the year alone when unset or 1. */
  windowYears?: number;
  /** The draft whose household is calculated (Build), in place of a place's population: a household report. */
  householdDraft?: DraftReform;
  /** What the reform is compared with; current law when unset. */
  baseline?: RunReportBaseline;
  /** Where the comparison can be changed (Build): its saved reform, or null for current law. */
  baselineReformId?: string | null;
  /** The dynamic parameters set for the run. */
  dynamics: DraftProvision[];
  /** The saved dynamic those came from, and the name typed for them. */
  savedDynamic?: DraftSavedDynamic;
  /** The name typed for the report; null when it wasn't changed. */
  name: string | null;
  /** Whether the reform's values differ from the report's own. */
  valuesChanged: boolean;
  /** Whether the population, a place or a household, differs from the report's own. */
  regionChanged?: boolean;
  /** A run from the draft hands the draft over: its report clears it. */
  fromDraft?: boolean;
  /** With `fromDraft`: when that draft began, so its report clears no draft started since. */
  draftStartedAt?: number;
  /** Told what the dynamics were saved as, before anything runs. */
  onDynamicsSaved?: (dynamicSave: DynamicSave) => void;
}

/** Whether a report ran a reform, and whether it does with these changes. */
const reformChange = (report: ReportToChange, parameters: Reform['parameters']) => ({
  ranReform: report.parameters.length > 0,
  runsReform: parameters.length > 0,
});

/** The first year a request calculates. */
const firstYear = (request: RecomputeRequest): number => request.year ?? Number(CURRENT_YEAR);

/**
 * Whether API v2 refused to move the report because it has a public page.
 * API v2 gives these refusals no code, so they are told apart by their
 * words (policyengine-api's `user_reports/validators.py`).
 */
function refusedAsPublished(refusal: unknown): boolean {
  return isV2ApiError(refusal, 409) && /\bis published\b/.test(refusal.message);
}

/**
 * Whether API v2 refused to move the report because one of its households
 * can't be copied into the new first year: each of its reasons names the
 * copy (`copy_household_into_year` and `store_household_copy`). Its other
 * 422s are about the household's calculation.
 */
function refusedHouseholdCopy(refusal: unknown): boolean {
  return (
    isV2ApiError(refusal, 422) &&
    /changing the year (can't|would)|copy into \d{4} can't be stored/.test(refusal.message)
  );
}

/**
 * What to say of a change of a saved report to `year` that failed. Only
 * the refusal to move the report itself says something of its own: a 404
 * for one of the run's policies isn't a report that no longer exists.
 */
function updateFailureMessage(error: unknown, year: number): string {
  if (error instanceof DynamicSaveError) {
    return DYNAMICS_SAVE_FAILED;
  }
  const refusal = error instanceof SavedReportMoveError ? error.cause : undefined;
  if (isV2ApiError(refusal, 404) || refusal instanceof ReportNotFoundError) {
    return 'This report no longer exists. Create a new report instead.';
  }
  if (refusedAsPublished(refusal)) {
    return PUBLISHED_REPORT_REASON;
  }
  if (refusedHouseholdCopy(refusal)) {
    return `A household on this report can't be copied into ${year}. Create a new report instead.`;
  }
  // The words are `user_report_households/moves/validators.py`'s.
  if (
    isV2ApiError(refusal, 409) &&
    /has linked households, so it can name only/.test(refusal.message)
  ) {
    return "This report has households, so it can't become a household report. Create a new report instead.";
  }
  return UPDATE_FAILED;
}

/**
 * Calculates a report with changed settings, from its Modify reform panel or
 * from Build: `recompute` changes the reader's own saved report, which
 * keeps its record and its link, and `createReport` makes another one and
 * leaves the first as it is (Anthony, 2026-12-26).
 *
 * `recompute` writes in this order: the dynamics, a new saved reform if it
 * needs one, the draft's household if it runs on one, the policies, the
 * report, the saved report's record (which then names the new report and
 * its run), and last the report's own saved reform. Each write can be
 * repeated, so after a failure at any of them the same press again finishes
 * the change. What happens to the saved reform when its values changed
 * (Anthony, 2026-12-26):
 *
 * - The report's own saved reform takes the new values, under its ID and
 *   name, when it still has the report's and no other report of the
 *   reader's uses it, as its reform or as its comparison. An archived
 *   report counts: its link still runs the reform's values.
 * - Otherwise it stays as it is: another report runs its values, or it was
 *   edited after this one ran, or archived. The report is then filed under
 *   a saved reform that already has the new values (its own, if edited to
 *   them), or under a new one, saved before the record names it. An
 *   archived reform is never the one: one archived while the report was
 *   being calculated has taken the new values, so that press fails, and
 *   the next one files the report under another.
 *
 * A change of the years, the population or the dynamics writes no reform.
 * Nor does a household report whose values are all put back to current law
 * (Build; a place can't run without a change): it runs current law alone, its
 * record names no saved reform, and the one it named stays as it is.
 * A report whose name the app gave takes the app's other name when it starts
 * or stops running a reform (`appTitleAfterChange`), and a reform saved for
 * it then has no name.
 * A report of one policy, whose record holds that policy's saved reform as
 * its comparison (`reformStoredAsComparison`), names it as its reform after
 * any change, if it is still saved.
 * With `householdDraft` (Build) both calculate a household report on that
 * draft's household, saved and shown as any other.
 * A draft of the same report left in Build keeps its own changes, and
 * tells them from the report as it is now.
 *
 * `working` is what is under way, until a page it opens has replaced this
 * one; `error` is why the last press didn't finish.
 */
export function useRecomputeReport(): {
  recompute: (
    request: RecomputeRequest & {
      report: ReportToChange;
      /** The report link the page shows, when its address names no run: it then stays open. */
      currentLink?: string;
    }
  ) => Promise<string | null>;
  createReport: (
    request: RecomputeRequest & {
      /**
       * The name of the report the settings came from; a new one is
       * "… (adjusted)", or takes the app's own name (`appTitleAfterChange`).
       */
      title: string;
      /** Whether that report ran a reform; it did when unset. */
      ranReform?: boolean;
      sourceNote: string;
    }
  ) => Promise<string | null>;
  working: 'update' | 'create' | null;
  error: string | null;
  /** Hides the error, as another action starts. */
  clearError: () => void;
} {
  const countryId = useCurrentCountry();
  const queryClient = useQueryClient();
  const runReport = useRunFlagshipReport();
  const runHouseholdReport = useRunHouseholdReport();
  const saveDynamics = useSaveDynamics();
  const reformStore = useReformStore();
  const { store: reportStore } = useFlagshipReportStore();
  const { catalog: modelAssumptions } = useV3ModelAssumptions();
  const loadParameters = useLoadV3Parameters();
  const appStore = useStore<RootState>();
  const [action, setAction] = useState<'update' | 'create'>('update');
  const [isPreparing, setIsPreparing] = useState(false);
  const [isOpening, setIsOpening] = useState(false);
  const [preparationError, setPreparationError] = useState<string | null>(null);
  // The run hook keeps its error until its next run: it is hidden from the
  // moment something else starts until that run does.
  const [runErrorShown, setRunErrorShown] = useState(true);
  // Each kind of run keeps its own error: the one last started shows its.
  const [lastRunOnHousehold, setLastRunOnHousehold] = useState(false);

  const reformsChanged = () => queryClient.invalidateQueries({ queryKey: ['reforms'] });

  /** One press: what it prepares, then its run, with one error and one busy state. */
  const press = async (
    pressed: 'update' | 'create',
    failureMessage: (error: unknown) => string,
    prepareAndRun: () => Promise<string | null>
  ): Promise<string | null> => {
    setAction(pressed);
    setPreparationError(null);
    setRunErrorShown(false);
    setIsOpening(false);
    setIsPreparing(true);
    try {
      return await prepareAndRun();
    } catch (error) {
      setPreparationError(failureMessage(error));
      return null;
    } finally {
      setIsPreparing(false);
    }
  };

  /** The run's dynamics, saved first: nothing runs when that fails. */
  const saveRunDynamics = async (request: RecomputeRequest) => {
    const dynamicSave = await saveDynamics({
      countryId,
      year: firstYear(request),
      dynamics: request.dynamics,
      savedDynamic: request.savedDynamic,
    });
    if (dynamicSave) {
      request.onDynamicsSaved?.(dynamicSave);
    }
    return dynamicSave;
  };

  /** The run's own settings, which both actions send alike. */
  const runSettings = (request: RecomputeRequest, dynamicSave: DynamicSave | null) => ({
    region: request.region,
    baseline: request.baseline,
    windowYears: request.windowYears && request.windowYears > 1 ? request.windowYears : undefined,
    dynamics: request.dynamics.length > 0 ? request.dynamics : undefined,
    dynamicId: dynamicSave?.savedDynamic.dynamicId ?? undefined,
    ...(request.fromDraft && { fromDraft: true, draftStartedAt: request.draftStartedAt }),
  });

  /** Starts the run: a household report on the draft's household, else a society-wide one. */
  const startRun = (
    request: RecomputeRequest,
    dynamicSave: DynamicSave | null,
    {
      title,
      sourceNote,
      reformId,
    }: { title: string; sourceNote: string; reformId?: string | null },
    options: Pick<
      NonNullable<Parameters<typeof runReport.run>[5]>,
      | 'reformPolicies'
      | 'savedReportId'
      | 'savedReportChanges'
      | 'afterSavedReportMoved'
      | 'currentLink'
      | 'failureMessage'
    >
  ): Promise<string | null> => {
    const { householdDraft, provisions, year } = request;
    const settings = runSettings(request, dynamicSave);
    setRunErrorShown(true);
    setLastRunOnHousehold(!!householdDraft);
    if (!householdDraft) {
      return runReport.run(title, sourceNote, provisions, reformId, year, {
        ...settings,
        ...options,
      });
    }
    return runHouseholdReport.run({
      draft: householdDraft,
      title,
      provisions,
      reformId,
      reformV2PolicyId: options.reformPolicies?.v2PolicyId,
      baseline: settings.baseline,
      dynamics: settings.dynamics,
      dynamicId: settings.dynamicId,
      savedReportId: options.savedReportId,
      savedReportChanges: options.savedReportChanges,
      afterSavedReportMoved: options.afterSavedReportMoved,
      failureMessage: options.failureMessage,
    });
  };

  /** A new saved reform with these values, listed at once. */
  const saveAsNewReform = async (label: string | null, parameters: Reform['parameters']) => {
    const created = await reformStore.create({
      countryId,
      label,
      parameters,
      baseline: 'current-law',
      provenance: { source: 'manual', ref: 'report-adjust' },
    });
    void reformsChanged();
    return created;
  };

  /**
   * Where the report is filed once its values changed: the saved reform its
   * record names after the move, the policies a save of it made, and what
   * is left to write once the report has moved.
   */
  const reformAfterChange = async (
    report: ReportToChange,
    { parameters, name }: RecomputeRequest
  ): Promise<{
    reformId: string | null;
    reformPolicies?: Pick<Reform, 'policyId' | 'v2PolicyId'>;
    afterSavedReportMoved?: () => Promise<void>;
  }> => {
    if (parameters.length === 0) {
      return { reformId: null };
    }
    const [reforms, reports] = await Promise.all([
      reformStore.findMine(countryId),
      reportStore.findMine(countryId),
    ]);
    const ownReform = report.reformId
      ? reforms.find((reform) => reform.id === report.reformId && !reform.archived)
      : undefined;
    if (ownReform?.parametersUnavailable) {
      throw new Error("The report's saved reform could not be read.");
    }
    // It can hold a parameter that the report doesn't run, whose current law
    // the page then hasn't loaded: a value set back to current law.
    await loadParameters(ownReform?.parameters.map(({ name }) => name) ?? []);
    const { parameters: currentLaw, v2MissingParameterNames } = appStore.getState().metadata;
    const ownReformHas = (changes: Reform['parameters']) =>
      !!ownReform &&
      sameReformChanges(ownReform.parameters, changes, {
        currentLaw,
        isDynamic: (path) => isDynamicParameter(modelAssumptions, path),
        missingFromModel: v2MissingParameterNames,
      });
    if (ownReform?.id && ownReformHas(parameters)) {
      return { reformId: ownReform.id };
    }
    const usedByAnotherReport = reports.some(
      (other) =>
        other.id !== report.id &&
        (other.reformId === report.reformId || other.baselineReformId === report.reformId)
    );
    if (ownReform?.id && !usedByAnotherReport && ownReformHas(report.parameters)) {
      const reformId = ownReform.id;
      return {
        reformId,
        afterSavedReportMoved: async () => {
          const updated = await reformStore.update(reformId, { parameters });
          void reformsChanged();
          // Archived since it was read above: the same press again files the
          // report under another reform, so its new values stay listed.
          if (updated.archived) {
            throw new Error("The report's saved reform was archived.");
          }
        },
      };
    }
    const match = findMatchingReform(reforms, parameters);
    if (match?.id) {
      return { reformId: match.id };
    }
    const appTitle = appTitleAfterChange(report.name, reformChange(report, parameters));
    const created = await saveAsNewReform(
      name ?? (appTitle ? null : `${ownReform?.label || report.name} (adjusted)`),
      parameters
    );
    return { reformId: created.id!, reformPolicies: created };
  };

  /**
   * The app's name for the report after a change, when it takes one. A name
   * its owner has given it since Build opened it stays: the draft holds a
   * copy of the one before.
   */
  const newAppTitle = async (
    report: ReportToChange,
    parameters: Reform['parameters']
  ): Promise<string | null> => {
    const title = appTitleAfterChange(report.name, reformChange(report, parameters));
    if (title === null || title === report.name) {
      return null;
    }
    const stored = (await reportStore.findMine(countryId)).find(({ id }) => id === report.id);
    return stored?.title && stored.title !== report.name ? null : title;
  };

  /** The saved reform's ID, or null once its owner has deleted it, which API v2 refuses to name. */
  const reformIdIfSaved = async (reformId: string | null): Promise<string | null> => {
    const reforms = reformId ? await reformStore.findMine(countryId) : [];
    return reforms.some((reform) => reform.id === reformId) ? reformId : null;
  };

  return {
    recompute: ({ report, currentLink, ...request }) => {
      const failureMessage = (error: unknown) => updateFailureMessage(error, firstYear(request));
      return press('update', failureMessage, async () => {
        const dynamicSave = await saveRunDynamics(request);
        // A run of current law alone names no saved reform, also when the
        // values of the report's own came to match current law since.
        const filed =
          request.valuesChanged || request.parameters.length === 0
            ? await reformAfterChange(report, request)
            : null;
        const newTitle = request.name ?? (await newAppTitle(report, request.parameters));
        const savedReportChanges: SavedReportChanges = {
          ...(newTitle !== null && { title: newTitle }),
          ...(filed && { reformId: filed.reformId }),
          ...(!filed &&
            report.reformStoredAsComparison && {
              reformId: await reformIdIfSaved(report.reformId),
            }),
          ...(request.baselineReformId !== undefined && {
            baselineReformId: request.baselineReformId,
          }),
        };
        let publishedMeanwhile = false;
        const link = await startRun(
          request,
          dynamicSave,
          {
            title: newTitle ?? report.name,
            // The report keeps its own source note, which its record holds.
            sourceNote: '',
            reformId: filed ? filed.reformId : report.reformId,
          },
          {
            reformPolicies: filed?.reformPolicies,
            savedReportId: report.id,
            savedReportChanges,
            afterSavedReportMoved: filed?.afterSavedReportMoved,
            currentLink,
            failureMessage: (error) => {
              publishedMeanwhile =
                error instanceof SavedReportMoveError && refusedAsPublished(error.cause);
              return failureMessage(error);
            },
          }
        );
        if (publishedMeanwhile) {
          // The button then reads that the report is published, and says
          // why it is off: the same words aren't needed twice.
          const publication = publicationKeys.one(countryId, report.id);
          await queryClient.invalidateQueries({ queryKey: publication });
          if (queryClient.getQueryData(publication)) {
            setRunErrorShown(false);
          }
        }
        if (link) {
          setDraftReport(countryId, {
            id: report.id,
            link,
            name: newTitle ?? report.name,
            reformId: filed ? filed.reformId : report.reformId,
            region: request.region,
            household: request.householdDraft?.population?.household,
            parameters: request.parameters,
          });
        }
        setIsOpening(!!link && link !== currentLink);
        return link;
      });
    },
    createReport: ({ title, ranReform = true, sourceNote, ...request }) =>
      press(
        'create',
        (error) => (error instanceof DynamicSaveError ? DYNAMICS_SAVE_FAILED : CREATE_FAILED),
        async () => {
          const dynamicSave = await saveRunDynamics(request);
          const runsReform = request.parameters.length > 0;
          const appTitle = appTitleAfterChange(title, { ranReform, runsReform });
          const label =
            request.name ??
            appTitle ??
            (request.valuesChanged || request.regionChanged ? `${title} (adjusted)` : title);
          // Current law alone: there is no reform to save.
          if (!runsReform) {
            return startRun(request, dynamicSave, { title: label, sourceNote, reformId: null }, {});
          }
          // A saved reform that sets the same values over the same dates is
          // used as it is, under its own name; otherwise this one is saved.
          const match = findMatchingReform(
            await reformStore.findMine(countryId),
            request.parameters
          );
          // The policies the save makes, for the run to reuse. A reused
          // reform's policy may predate typed saves, so the run makes its own.
          const created = match
            ? undefined
            : await saveAsNewReform(request.name ?? (appTitle ? null : label), request.parameters);
          return startRun(
            request,
            dynamicSave,
            {
              title: match ? (request.name ?? (match.label || label)) : created?.label || label,
              sourceNote,
              reformId: match ? match.id : created?.id,
            },
            { reformPolicies: created }
          );
        }
      ),
    working:
      isPreparing || runReport.isRunning || runHouseholdReport.isRunning || isOpening
        ? action
        : null,
    error:
      preparationError ??
      (runErrorShown ? (lastRunOnHousehold ? runHouseholdReport : runReport).error : null),
    clearError: () => {
      setPreparationError(null);
      setRunErrorShown(false);
    },
  };
}
