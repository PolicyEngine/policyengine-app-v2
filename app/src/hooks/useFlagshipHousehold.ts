import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { PolicyAdapter } from '@/adapters/PolicyAdapter';
import { ApiFlagshipHouseholdStore } from '@/api/flagshipHouseholdStore';
import { fetchPolicyById } from '@/api/policy';
import { V2HouseholdReportFailedError } from '@/api/v2HouseholdReports';
import { useReportCalculationRoutes } from '@/contexts/ReportCalculationRoutesContext';
import { useV3SavedWork } from '@/hooks/useFlagshipStores';
import { useParameterMetadata } from '@/hooks/useParameterMetadata';
import { useV2ReportPolicies } from '@/hooks/useV2ReportPolicies';
import { useEnsureV3Parameters } from '@/hooks/useV3Parameters';
import { useV3Policies } from '@/hooks/useV3Policies';
import { useParallelQueries } from '@/hooks/utils/queryUtils';
import type { CountryId } from '@/libs/countries';
import { runFlagshipHouseholdPayload } from '@/libs/flagship/householdRun';
import { householdTabVariables } from '@/libs/flagship/householdTabVariables';
import {
  isV2CurrentLawPolicy,
  readV2FlagshipHousehold,
  runV2FlagshipHousehold,
  v2PolicyIdFor,
  type PlacedV2HouseholdReport,
  type V2HouseholdReportRun,
} from '@/libs/flagship/v2HouseholdRun';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { policyParameterNames } from '@/libs/flagship/v3ParameterNames';
import { policyKeys, v2StoredHouseholdKeys } from '@/libs/queryKeys';
import type { Household } from '@/models/Household';
import type { V1HouseholdCreateEnvelope } from '@/models/household/v1Types';
import type { RootState } from '@/store';
import type { Policy } from '@/types/ingredients/Policy';
import type { V2HouseholdItem } from '@/types/v2Households';
import { householdAsSent } from '@/utils/householdAsSent';

/**
 * A household built in full (the household builder's model), run for a
 * report once the reader asks, in the payload's own country. Keyed by what is sent, so the same
 * household is not run twice on a page.
 */
export function useFlagshipHouseholdPayload({
  year,
  baselinePolicyId,
  reformPolicyId,
  payload,
  onCreated,
}: {
  year: string;
  baselinePolicyId: string;
  reformPolicyId: string;
  /** The household asked for; nothing runs while null. */
  payload: V1HouseholdCreateEnvelope | null;
  /** Called with the household's ID once the API has stored it, while it is calculated. */
  onCreated?: (householdId: string, payload: V1HouseholdCreateEnvelope) => void;
}) {
  // The latest callback, outside the query's key.
  const created = useRef(onCreated);
  created.current = onCreated;
  return useQuery({
    queryKey: [
      'flagship-household-full',
      payload?.country_id ?? null,
      year,
      baselinePolicyId,
      reformPolicyId,
      payload,
    ],
    queryFn: () =>
      runFlagshipHouseholdPayload({
        year,
        payload: payload!,
        baselinePolicyId,
        reformPolicyId,
        onCreated: (householdId) => created.current?.(householdId, payload!),
      }),
    enabled: !!payload,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

/** The household a run was asked for, and what was sent for it. */
export interface RequestedHousehold {
  /** The household as the reader described it. */
  household: Household;
  /** The household as it was sent (householdAsSent): what its result is for. */
  sent: Household;
  /** API v1's payload for `sent` (payloadFor). */
  payload: V1HouseholdCreateEnvelope;
  /** Why a stored household could only be read with its geography ids as held. */
  refusal?: Error;
  /**
   * On API v2, the household report already created for it, which is read
   * rather than created: a household saved on the report, or listed on its
   * shared link, as the Household tab opens it.
   */
  existing?: ExistingHouseholdReport;
  /** When the caller places each household's report (placeReport): this request's placement. */
  placement?: HouseholdPlacement;
}

/**
 * A request whose household's report the caller places. Each one is a
 * request of its own (`sequence`), so it runs and is saved even when the
 * same inputs were asked for before. `rerun` says the same household was
 * asked for last and its household report's run failed
 * (V2HouseholdReportFailedError), so a new run is wanted; any other
 * failure (a save or a read that failed) is not one.
 */
interface HouseholdPlacement {
  sequence: number;
  rerun: boolean;
}

/**
 * On API v2, where a household's report comes from when the caller saves
 * what it calculates: how a saved report's owner saves the households on
 * its Household tab. Given the stored household, whether a new run of its
 * report is wanted after a failed one (`rerun`), and the variables a run
 * calculates; answers the report and the run of it to read.
 */
export type PlaceRequestedHouseholdReport = (
  stored: V2HouseholdItem,
  request: { rerun: boolean; variables: readonly string[] }
) => Promise<PlacedV2HouseholdReport>;

/** A household report already created, with the stored household it calculates. */
export interface ExistingHouseholdReport extends PlacedV2HouseholdReport {
  householdId: string;
}

/**
 * Called once the household's calculation is under way: with the
 * household's ID once API v1 has stored it, or, on API v2, once its
 * household report is created, with that report and run too.
 */
type OnHouseholdCreated = (
  householdId: string,
  payload: V1HouseholdCreateEnvelope,
  report?: V2HouseholdReportRun
) => void;

interface HouseholdRunQueryArgs {
  tabVariables?: string[];
  year: string;
  baselinePolicyId: string;
  reformPolicyId: string;
  /** The household asked for; nothing runs while null. */
  requested: RequestedHousehold | null;
  onCreated?: OnHouseholdCreated;
  /** The dynamic both sides run with, on API v2. */
  dynamicId?: string | null;
  /** On API v2, where the household's report comes from (PlaceRequestedHouseholdReport). */
  placeReport?: PlaceRequestedHouseholdReport;
  /**
   * The caller's own key, when its run saves what it calculates
   * (placeReport): two households with the same inputs each run, so each
   * is saved.
   */
  saveKey?: string | null;
}

/** On API v1: the household is created and calculated through API v1's household routes. */
function useV1HouseholdRunQuery({
  year,
  baselinePolicyId,
  reformPolicyId,
  requested,
  onCreated,
}: HouseholdRunQueryArgs) {
  return useFlagshipHouseholdPayload({
    year,
    baselinePolicyId,
    reformPolicyId,
    payload: requested?.payload ?? null,
    onCreated,
  });
}

/**
 * On API v2: the household is stored and calculated as an API v2
 * household report (runV2FlagshipHousehold), current law as no policy and
 * a reform by its v2 policy, with only the variables the Household tab
 * reads (householdTabVariables). Once stored, the stored household (which
 * never changes) goes into the query cache, for the variation to read
 * without asking again; once its report is created, the caller hears the
 * household's ID and the report and run, which the variation calculates.
 * Keyed by what is sent, as on API v1.
 */
function useV2HouseholdRunQuery({
  tabVariables,
  year,
  baselinePolicyId,
  reformPolicyId,
  requested,
  onCreated,
  dynamicId = null,
  placeReport,
  saveKey = null,
}: HouseholdRunQueryArgs) {
  const queryClient = useQueryClient();
  const metadata = useSelector((state: RootState) => state.metadata);
  const { currentLawId } = metadata;
  const countryId = requested?.payload.country_id ?? null;
  // Callers outside the Household tab can omit the variable list.
  const variables = useMemo(
    () => tabVariables ?? (countryId ? householdTabVariables(countryId, year, metadata) : []),
    [tabVariables, countryId, year, metadata]
  );
  // The latest callback, outside the query's key.
  const created = useRef(onCreated);
  created.current = onCreated;
  // The latest placement, outside the query's key, as the callback.
  const placed = useRef(placeReport);
  placed.current = placeReport;
  const existing = requested?.existing ?? null;
  return useQuery({
    queryKey: [
      'flagship-household-v2',
      countryId,
      year,
      baselinePolicyId,
      reformPolicyId,
      currentLawId,
      dynamicId,
      variables,
      requested?.payload ?? null,
      existing,
      saveKey,
      requested?.placement ?? null,
    ],
    queryFn: ({ signal }) => {
      // The stored household's ID, which the caller hears with the report.
      let storedId = '';
      const options = {
        signal,
        onStored: (stored: V2HouseholdItem) => {
          storedId = stored.id;
          queryClient.setQueryData(
            v2StoredHouseholdKeys.byId(stored.country_id, stored.id),
            stored
          );
        },
        onReportCreated: (report: V2HouseholdReportRun) => {
          created.current?.(storedId, requested!.payload, report);
        },
      };
      if (existing) {
        // The household is read once: the Household tab has it already.
        const stored = queryClient.getQueryData<V2HouseholdItem>(
          v2StoredHouseholdKeys.byId(countryId!, existing.householdId)
        );
        return readV2FlagshipHousehold(
          { countryId: countryId!, ...existing, variables, ...(stored ? { stored } : {}) },
          options
        );
      }
      const placement = requested!.placement;
      const place = placed.current;
      return runV2FlagshipHousehold(
        {
          year,
          household: requested!.sent,
          payload: requested!.payload,
          baselinePolicyId: v2PolicyIdFor(baselinePolicyId, currentLawId),
          reformPolicyId: v2PolicyIdFor(reformPolicyId, currentLawId),
          dynamicId,
          variables,
        },
        {
          ...options,
          placeReport:
            place && placement
              ? (stored) => place(stored, { rerun: placement.rerun, variables })
              : undefined,
        }
      );
    },
    enabled: !!requested,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

/**
 * A requested household's run, on the API the report's policies are on,
 * as ReportCalculationRoutesContext says: an API v2 report's page says
 * 'v2'; an API v1 report's page says nothing, so 'v1', whatever
 * V3_API_ROUTES is. The other API's query is given no household, so it
 * sends nothing.
 */
function useHouseholdRunQuery({ requested, ...args }: HouseholdRunQueryArgs) {
  const routes = useReportCalculationRoutes();
  const onApiV1 = useV1HouseholdRunQuery({
    ...args,
    requested: routes === 'v1' ? requested : null,
  });
  const onApiV2 = useV2HouseholdRunQuery({
    ...args,
    requested: routes === 'v2' ? requested : null,
  });
  return routes === 'v2' ? onApiV2 : onApiV1;
}

const samePayload = (first: V1HouseholdCreateEnvelope, second: V1HouseholdCreateEnvelope) =>
  JSON.stringify(first) === JSON.stringify(second);

/**
 * A v3 household result's run, asked for when the reader presses
 * Calculate, for the report section's households. The household asked
 * for is fixed when asked, so the result keeps describing it while the
 * reader edits the builder.
 * Every household is sent as householdAsSent prepares it, and the one on
 * screen is compared in that form.
 */
export function useRequestedHouseholdRun({
  tabVariables,
  year,
  baselinePolicyId,
  reformPolicyId,
  onCreated,
  dynamicId,
  placeReport,
}: {
  /** Null while the policies that determine the variable list are loading. */
  tabVariables?: string[] | null;
  year: string;
  baselinePolicyId: string;
  reformPolicyId: string;
  /** Called once the calculation is under way: on API v1 once the household is stored, on API v2 once its household report is created (see OnHouseholdCreated). */
  onCreated?: OnHouseholdCreated;
  /** On API v2, the dynamic both sides run with: the economy report's on its Household tab. */
  dynamicId?: string | null;
  /**
   * On API v2, where each household's report comes from: how a saved
   * report's owner saves the households on its Household tab. Each caller
   * that passes one runs its own households, even ones another caller
   * runs with the same inputs, and every request it makes runs, so what is
   * saved is always the household last asked for.
   */
  placeReport?: PlaceRequestedHouseholdReport;
}) {
  const metadata = useSelector((state: RootState) => state.metadata);
  const routes = useReportCalculationRoutes();
  const sentFor = (household: Household) => householdAsSent(household, metadata, year);
  // Compare households as sent. Only an existing v2 report can still be
  // read when the codec refuses an id, so keep the reason for a retry.
  const payloadFor = (sent: Household, existing?: ExistingHouseholdReport) => {
    try {
      return { payload: sent.toV1CreationPayload() };
    } catch (error) {
      if (routes !== 'v2' || !existing) {
        throw error;
      }
      return {
        payload: sent.toV1CreationPayload({ geographyIdsAsHeld: true }),
        refusal: error instanceof Error ? error : new Error(String(error)),
      };
    }
  };
  const [requested, setRequested] = useState<RequestedHousehold | null>(null);
  // Why the household last asked for can't be sent. The request before it
  // stays, so its result is back once the household is edited (clearError).
  const [requestError, setRequestError] = useState<Error | null>(null);
  const ownKey = useId();
  const placements = useRef(0);
  // Read a saved run immediately, requesting no extra variables until
  // the policies settle. Keep a new request queued until then.
  const waiting = tabVariables === null && !requested?.existing;
  const run = useHouseholdRunQuery({
    tabVariables: tabVariables === null ? [] : tabVariables,
    year,
    baselinePolicyId,
    reformPolicyId,
    requested: waiting ? null : requested,
    onCreated,
    dynamicId,
    placeReport,
    saveKey: placeReport ? ownKey : null,
  });
  const running = !!requested && (waiting || run.isFetching);
  const failed = !!requestError || (!!requested && !running && run.isError);

  /** Whether this household is the one last asked for. */
  const isRequested = (household: Household) => {
    if (!requested) {
      return false;
    }
    try {
      const { payload } = payloadFor(sentFor(household), requested.existing);
      return samePayload(requested.payload, payload);
    } catch {
      return false;
    }
  };

  /**
   * Asks for a household's run, or, given `existing`, reads the household
   * report already created for it. The same household again is the same
   * query, which keeps its error until asked again, so it asks once more.
   * A caller that places each household's report runs every request, and
   * the same household asked for again after its run failed is a re-run.
   * A household that can't be sent fails at once, and nothing is sent.
   * Answers whether it was asked for.
   */
  const request = (household: Household, existing?: ExistingHouseholdReport): boolean => {
    let next: RequestedHousehold;
    try {
      const sent = sentFor(household);
      next = { household, sent, ...payloadFor(sent, existing), ...(existing ? { existing } : {}) };
    } catch (error) {
      setRequestError(error instanceof Error ? error : new Error(String(error)));
      return false;
    }
    const { payload } = next;
    setRequestError(null);
    if (placeReport) {
      placements.current += 1;
      const rerun =
        !existing &&
        failed &&
        run.error instanceof V2HouseholdReportFailedError &&
        !!requested &&
        samePayload(requested.payload, payload);
      setRequested({
        ...next,
        placement: { sequence: placements.current, rerun },
      });
      return true;
    }
    if (
      requested &&
      samePayload(requested.payload, payload) &&
      requested.existing?.reportId === existing?.reportId
    ) {
      void run.refetch();
    } else {
      setRequested(next);
    }
    return true;
  };

  return {
    /** The household asked for; null until Calculate. */
    requested,
    /** The run's query, for its data and error. */
    run,
    running,
    failed,
    /** Why it failed: the run's error, or why the household can't be sent. */
    error: requestError ?? run.error,
    /** The run's result, once it has one and is not running again. */
    result: requested && !running && !requestError ? run.data : undefined,
    request,
    /**
     * After a failure: the household as it is now when it can run, so an
     * input fixed after the failure counts; otherwise the household that
     * failed, once more, never one that cannot run. A stored report that
     * could not be read, whose household can't be sent, is read again; one
     * whose run failed is not, as reading it again can't help. Answers
     * whether anything was asked for.
     */
    retry: (household: Household, canRun: boolean): boolean => {
      const again = canRun || requestError ? household : requested?.household;
      if (again && requested?.refusal && run.isError && isRequested(again)) {
        if (run.error instanceof V2HouseholdReportFailedError) {
          setRequestError(requested.refusal);
          return false;
        }
        setRequestError(null);
        void run.refetch();
        return true;
      }
      if (again && (canRun || requestError || placeReport)) {
        return request(again);
      }
      void run.refetch();
      return true;
    },
    /** Forgets why the household can't be sent, once it is edited; a run's error stays. */
    clearError: () => setRequestError(null),
    /** Forgets the request and its result: the next result waits for Calculate. */
    clear: () => {
      setRequested(null);
      setRequestError(null);
    },
    /** Whether the household on screen, or on its way, is this one. */
    shows: (household: Household) => !failed && isRequested(household),
  };
}

interface HouseholdPoliciesArgs {
  forBreakdown?: boolean;
  countryId: string;
  policyIds: string[];
  enabled: boolean;
}

/** The report's policies as either routes give them (useFlagshipHouseholdPolicies). */
interface HouseholdPolicies {
  /** The policies loaded so far, in the app's model. */
  policies: Policy[];
  isLoading: boolean;
  /**
   * Why a policy, or on API v2 the parameters the policies set,
   * could not be loaded; null while nothing has failed.
   */
  error: Error | null;
  /** Asks again for whatever failed; undefined when asking again can't help. */
  retry?: () => Promise<unknown>;
}

/** An API v1 report's policies with V3_API_ROUTES at 'v1': as before v3 loaded parameters on demand. */
function useV1HouseholdPolicies({
  countryId,
  policyIds,
  enabled,
}: HouseholdPoliciesArgs): HouseholdPolicies {
  const { parameters, isReady } = useParameterMetadata(countryId);
  const results = useParallelQueries<Policy>(policyIds, {
    queryKey: policyKeys.byId,
    queryFn: async (policyId) =>
      PolicyAdapter.fromMetadata(await fetchPolicyById(countryId, policyId), parameters),
    enabled: enabled && isReady && policyIds.length > 0,
    staleTime: 5 * 60 * 1000,
    structuralSharing: false,
  });
  const policies = results.queries
    .map((query) => query.data)
    .filter((policy): policy is Policy => !!policy);
  const error = (results.error as Error | null) ?? null;
  return {
    policies,
    /** Waiting for the model's parameters, or for a policy. */
    isLoading: enabled && !error && policies.length < new Set(policyIds).size,
    error,
    retry: () => Promise.all(results.queries.map((query) => query.refetch())),
  };
}

/** Asks useV3Policies for no policy, with one list each time. */
const NO_POLICY_IDS: string[] = [];

/**
 * An API v1 report's policies with V3_API_ROUTES at 'v2': each is read from
 * API v1 as the report's page reads it (useV3Policies, under the same
 * query key), with the parameters it sets then loaded from API v2's
 * catalog. A policy that cannot be read, or whose parameters fail to
 * load, is named in the error. So is one that sets a parameter the catalog
 * lacks, which is held back: a variation sends the policy's parameters, and
 * the model would refuse them.
 */
function useV1ReportPoliciesOnApiV2Catalog({
  countryId,
  policyIds,
  enabled,
}: HouseholdPoliciesArgs): HouseholdPolicies {
  const uniqueIds = useMemo(() => [...new Set(policyIds)], [policyIds]);
  const { policies, failedPolicyIds, catalogMissingParameters, retry } = useV3Policies(
    countryId,
    enabled ? uniqueIds : NO_POLICY_IDS,
    enabled
  );
  const unusable = policies.filter((policy) =>
    policy.parameters?.some(({ name }) => catalogMissingParameters.includes(name))
  );
  const error =
    failedPolicyIds.length > 0
      ? new Error(`Could not load policy ${failedPolicyIds.join(', ')}`)
      : unusable.length > 0
        ? new Error(
            `Policy ${unusable.map(({ id }) => id).join(', ')} sets parameters the model no longer has: ${catalogMissingParameters.join(', ')}`
          )
        : null;
  return {
    policies:
      unusable.length > 0 ? policies.filter((policy) => !unusable.includes(policy)) : policies,
    /** Waiting for a policy, or for the parameters the policies set. */
    isLoading: enabled && !error && policies.length < uniqueIds.length,
    error,
    // Another read can't bring back a parameter the model no longer has.
    retry: error && failedPolicyIds.length === 0 ? undefined : retry,
  };
}

/** An API v1 report's policies, for the metadata V3_API_ROUTES (a constant) loads. */
const useV1ReportPolicies =
  V3_API_ROUTES === 'v2' ? useV1ReportPoliciesOnApiV2Catalog : useV1HouseholdPolicies;

/**
 * An API v2 report's policies: each policy's `/v2/policies` record, read as the saved
 * household report page reads them (useV2ReportPolicies, under the same
 * query keys), with the parameters they set then loaded from the catalog,
 * which the Policy section labels them by. Current law has no record
 * (isV2CurrentLawPolicy): it is a policy that sets nothing.
 */
function useV2HouseholdPolicies({
  countryId,
  policyIds,
  enabled,
}: HouseholdPoliciesArgs): HouseholdPolicies {
  const currentLawId = useSelector((state: RootState) => state.metadata.currentLawId);
  const uniqueIds = useMemo(() => [...new Set(policyIds)], [policyIds]);
  const read = useV2ReportPolicies(
    countryId,
    enabled ? uniqueIds.filter((policyId) => !isV2CurrentLawPolicy(policyId, currentLawId)) : []
  );
  const parameterNames = useMemo(
    () => policyParameterNames(read.policies.flatMap((policy) => policy.parameters ?? [])),
    [read.policies]
  );
  const parameterStatus = useEnsureV3Parameters(parameterNames);
  const parametersFailed = parameterStatus.status === 'error';
  const policies = useMemo(
    () =>
      enabled
        ? uniqueIds.flatMap((policyId): Policy[] => {
            if (isV2CurrentLawPolicy(policyId, currentLawId)) {
              return [{ id: policyId, countryId: countryId as CountryId, parameters: [] }];
            }
            const policy = read.policies.find((loaded) => loaded.id === policyId);
            return policy ? [policy] : [];
          })
        : [],
    [enabled, uniqueIds, currentLawId, countryId, read.policies]
  );
  const error =
    read.failedPolicyIds.length > 0
      ? new Error(`Could not load policy ${read.failedPolicyIds.join(', ')}`)
      : parametersFailed
        ? new Error(parameterStatus.message ?? 'Could not load the parameters the policies set')
        : null;
  return {
    policies,
    /** Waiting for a policy, or for the parameters the policies set. */
    isLoading: enabled && !error && (policies.length < uniqueIds.length || parameterStatus.waiting),
    error,
    retry: () => Promise.all([read.retry(), parametersFailed ? parameterStatus.retry() : null]),
  };
}

/**
 * The report's policies in the app's model: for the v1
 * household breakdowns that send a policy's parameters with their request
 * (earnings variation, marginal tax rates). They are read from the API
 * the report's policies are on, as ReportCalculationRoutesContext says:
 * an API v1 report's from API v1 (`/{country}/policy/{id}`,
 * useV1ReportPolicies); an API v2 report's from API v2 (`/v2/policies`),
 * as the saved household report page reads them, so a policy read there
 * is not read again. The other API is asked for nothing. Nothing runs
 * until `enabled`. Both implementations are called, so a caller needs the
 * app's store and country providers, as every page has.
 */
export function useFlagshipHouseholdPolicies({
  enabled: requested,
  forBreakdown = false,
  ...args
}: HouseholdPoliciesArgs): HouseholdPolicies {
  const routes = useReportCalculationRoutes();
  const variables = useSelector((state: RootState) => state.metadata.variables);
  const needsLists = useMemo(
    () =>
      forBreakdown &&
      Object.values(variables ?? {}).some(
        ({ adds, subtracts }) => typeof adds === 'string' || typeof subtracts === 'string'
      ),
    [forBreakdown, variables]
  );
  const enabled = requested && (!forBreakdown || needsLists);
  const onApiV1 = useV1ReportPolicies({ ...args, enabled: enabled && routes === 'v1' });
  const onApiV2 = useV2HouseholdPolicies({ ...args, enabled: enabled && routes === 'v2' });
  return routes === 'v2' ? onApiV2 : onApiV1;
}

/**
 * Saves each household the report calculates to the session's user, in the
 * background: a `/v2/user-households` row for its v1 household, or for its
 * stored v2 household on an API v2 report's page. Only where
 * saved work goes to the account (see useV3SavedWork), and in the account's
 * country. Once saved, a household is not looked up or saved again on the
 * page, even when the session ends on it. A failed save is logged to the
 * console and tried again the next time the household's result shows, or
 * when the session's user changes while it shows. Nothing shows the row, so
 * a failure changes nothing on the page.
 */
export function useSaveCalculatedHousehold({
  countryId,
  household,
}: {
  countryId: CountryId;
  /**
   * The calculated household (its v1 ID, or its stored v2 ID on an API v2
   * report's page) and its summary, which names the row; nothing is saved while
   * there is none.
   */
  household: { id: string; name: string } | undefined;
}) {
  const { account } = useV3SavedWork();
  const queryClient = useQueryClient();
  const householdId = household?.id;
  const name = household?.name;
  useEffect(() => {
    if (!account || account.countryId !== countryId || !householdId || name === undefined) {
      return;
    }
    const store = new ApiFlagshipHouseholdStore(account);
    queryClient
      .fetchQuery({
        // Not keyed by the session's user: a session that ends on the page
        // must not save the household on screen again as this browser's
        // user, which signing in would then merge into the account twice.
        queryKey: ['flagship-household-saved', countryId, householdId],
        queryFn: () => store.saveCalculated({ householdId, name }),
        staleTime: Infinity,
        // Kept for the page's life, so a saved household is not looked up again.
        gcTime: Infinity,
        retry: false,
      })
      .catch((error: unknown) => {
        // Nothing on the page reads the row, so a failure is only logged.
        console.error('[useSaveCalculatedHousehold] Save failed:', error);
      });
  }, [account, countryId, householdId, name, queryClient]);
}
