import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { useEnsureV3Parameters } from '@/hooks/useV3Parameters';
import { provisionsToRun, reformToProvisions, type ProvisionDetails } from '@/libs/draftReform';
import { reformMissingParameters } from '@/libs/flagship/missingParameters';
import {
  dynamicParameterName,
  isDynamicParameter,
  splitDynamicParameters,
} from '@/libs/flagship/modelAssumptionCatalog';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { reformParameterNames } from '@/libs/flagship/v3ParameterNames';
import { RootState } from '@/store';
import type { Reform } from '@/types/ingredients/Reform';
import { parameterBreadcrumb } from '@/utils/parameterLabels';
import { getCurrentValue } from '@/utils/parameterValues';

/** Why a saved reform that changes nothing from current law has no report to run. */
export const CHANGES_NOTHING_REASON =
  'Adjust at least one value from current law to create a report';

/** What a saved reform's run sends: its changes and its dynamics, as they stand in a year. */
export interface SavedReformRunProvisions {
  provisions: RunReportProvision[];
  dynamics: RunReportProvision[];
}

export interface SavedReformRunInputs {
  /** Current law for the reform's parameters is in, so its changes can be read. */
  ready: boolean;
  /** Its parameters are being loaded on demand (on the v2 routes): a run waits for them. */
  waiting: boolean;
  /** Its parameters failed to load (on the v2 routes): a run waits for a retry. */
  failed: boolean;
  retry: () => unknown;
  /** Which of its parameters are dynamic is not known until the category loads. */
  dynamicsLoading: boolean;
  /** The reform as its policy alone, without the dynamic parameters it sets; null without a reform. */
  policy: Reform | null;
  /** The parameters its policy sets that the model no longer has: nothing may run it. */
  missingParameters: string[];
  /** Nothing in its policy differs from current law in the year: it has no report to run. */
  changesNothingIn: (year: number) => boolean;
  /** What a run in the year sends: its policy's changes and its dynamic parameters', as they stand then. */
  inputsIn: (year: number) => SavedReformRunProvisions;
}

/**
 * What a run of a saved reform sends, worked out in one place for every
 * page that runs one: the saved reform's own page and a saved household's.
 *
 * On the v2 routes the reform's parameters load on demand, with current law
 * for them. A reform saved in this browser before dynamics had their own
 * control can set dynamic parameters, which the run passes apart from its
 * policy, and which no policy model lists; the dynamics category says which
 * they are (on v1 it is empty, so nothing is dynamic). A run sends what
 * Build would run: only the values that differ from current law, each as it
 * stands in the year the report simulates, dated changes included.
 */
export function useSavedReformRunInputs(reform: Reform | null | undefined): SavedReformRunInputs {
  const countryId = useCurrentCountry();
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const modelAssumptions = useV3ModelAssumptions();
  const { catalog } = modelAssumptions;
  // Its names and current law: the store holds only what has been loaded.
  const names = useMemo(() => (reform ? reformParameterNames([reform]) : []), [reform]);
  const loaded = useEnsureV3Parameters(names);

  const provisionDetails: ProvisionDetails = (path) => ({
    breadcrumb: parameterBreadcrumb(path, parameters),
    unit: parameters?.[path]?.unit ?? null,
    baselineValue: getCurrentValue(parameters?.[path]?.values),
  });
  const dynamicDetails: ProvisionDetails = (path) => ({
    breadcrumb: dynamicParameterName(catalog, path),
    unit: catalog.parameters[path]?.unit ?? null,
    baselineValue: getCurrentValue(catalog.parameters[path]?.values),
  });

  const split = reform ? splitDynamicParameters(catalog, reform.parameters) : null;
  const policy: Reform | null =
    reform && split
      ? {
          ...reform,
          parameters: split.policy,
          missingParameters: reform.missingParameters?.filter(
            (path) => !isDynamicParameter(catalog, path)
          ),
        }
      : null;

  const inputsIn = (year: number): SavedReformRunProvisions => {
    if (!reform || !policy || !split) {
      return { provisions: [], dynamics: [] };
    }
    return {
      provisions: provisionsToRun(
        reformToProvisions(policy, provisionDetails),
        year,
        parameters,
        countryId
      ),
      dynamics: provisionsToRun(
        reformToProvisions({ ...reform, parameters: split.dynamics }, dynamicDetails),
        year,
        catalog.parameters,
        countryId
      ),
    };
  };

  return {
    ready: loaded.status === 'ready',
    waiting: loaded.waiting,
    failed: V3_API_ROUTES === 'v2' && loaded.status === 'error',
    retry: loaded.retry,
    dynamicsLoading: modelAssumptions.status === 'loading',
    policy,
    missingParameters: reformMissingParameters(policy),
    changesNothingIn: (year) =>
      !!reform && !reform.parametersUnavailable && inputsIn(year).provisions.length === 0,
    inputsIn,
  };
}
