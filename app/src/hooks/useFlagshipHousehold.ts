import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { PolicyAdapter } from '@/adapters/PolicyAdapter';
import { ApiFlagshipHouseholdStore } from '@/api/flagshipHouseholdStore';
import { fetchPolicyById } from '@/api/policy';
import { useV3SavedWork } from '@/hooks/useFlagshipStores';
import { useParameterMetadata } from '@/hooks/useParameterMetadata';
import { useV2ReportPolicies } from '@/hooks/useV2ReportPolicies';
import { useEnsureV3Parameters } from '@/hooks/useV3Parameters';
import { useParallelQueries } from '@/hooks/utils/queryUtils';
import type { CountryId } from '@/libs/countries';
import { runFlagshipHouseholdPayload } from '@/libs/flagship/householdRun';
import { householdTabVariables } from '@/libs/flagship/householdTabVariables';
import {
  isV2CurrentLawPolicy,
  runV2FlagshipHousehold,
  v2PolicyIdFor,
  type V2HouseholdReportRun,
} from '@/libs/flagship/v2HouseholdRun';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { policyKeys, v2StoredHouseholdKeys } from '@/libs/queryKeys';
import type { Household } from '@/models/Household';
import type { V1HouseholdCreateEnvelope } from '@/models/household/v1Types';
import type { RootState } from '@/store';
import type { Policy } from '@/types/ingredients/Policy';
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
  /** API v1's payload for `sent`. */
  payload: V1HouseholdCreateEnvelope;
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
  year: string;
  baselinePolicyId: string;
  reformPolicyId: string;
  /** The household asked for; nothing runs while null. */
  requested: RequestedHousehold | null;
  onCreated?: OnHouseholdCreated;
}

/** On the v1 routes: the household is created and calculated through v1's household routes. */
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
 * On the v2 routes: the household is stored and calculated as an API v2
 * household report (runV2FlagshipHousehold), current law as no policy and
 * a reform by its v2 policy, with only the variables the Household tab
 * reads (householdTabVariables). Once stored, the stored household (which
 * never changes) goes into the query cache, for the variation to read
 * without asking again; once its report is created, the caller hears the
 * household's ID and the report and run, which the variation calculates.
 * Keyed by what is sent, as on the v1 routes.
 */
function useV2HouseholdRunQuery({
  year,
  baselinePolicyId,
  reformPolicyId,
  requested,
  onCreated,
}: HouseholdRunQueryArgs) {
  const queryClient = useQueryClient();
  const metadata = useSelector((state: RootState) => state.metadata);
  const { currentLawId } = metadata;
  const countryId = requested?.payload.country_id ?? null;
  // The Household tab's views render once the model's variables are in the
  // store (V3VariablesGate), so the list is whole when a household is asked for.
  const variables = useMemo(
    () => (countryId ? householdTabVariables(countryId, year, metadata) : []),
    [countryId, year, metadata]
  );
  // The latest callback, outside the query's key.
  const created = useRef(onCreated);
  created.current = onCreated;
  return useQuery({
    queryKey: [
      'flagship-household-v2',
      countryId,
      year,
      baselinePolicyId,
      reformPolicyId,
      currentLawId,
      variables,
      requested?.payload ?? null,
    ],
    queryFn: ({ signal }) => {
      // The stored household's ID, which the caller hears with the report.
      let storedId = '';
      return runV2FlagshipHousehold(
        {
          year,
          household: requested!.sent,
          payload: requested!.payload,
          baselinePolicyId: v2PolicyIdFor(baselinePolicyId, currentLawId),
          reformPolicyId: v2PolicyIdFor(reformPolicyId, currentLawId),
          variables,
        },
        {
          signal,
          onStored: (stored) => {
            storedId = stored.id;
            queryClient.setQueryData(
              v2StoredHouseholdKeys.byId(stored.country_id, stored.id),
              stored
            );
          },
          onReportCreated: (report) => {
            created.current?.(storedId, requested!.payload, report);
          },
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

/** A requested household's run on the routes v3 uses (V3_API_ROUTES, a constant). */
const useHouseholdRunQuery =
  V3_API_ROUTES === 'v2' ? useV2HouseholdRunQuery : useV1HouseholdRunQuery;

const samePayload = (first: V1HouseholdCreateEnvelope, second: V1HouseholdCreateEnvelope) =>
  JSON.stringify(first) === JSON.stringify(second);

/**
 * A v3 household result's run, asked for when the reader presses
 * Calculate, for the report section's households and the standalone
 * household report alike. The household asked for is fixed when asked,
 * so the result keeps describing it while the reader edits the builder.
 * Every household is sent as householdAsSent prepares it, and the one on
 * screen is compared in that form.
 */
export function useRequestedHouseholdRun({
  year,
  baselinePolicyId,
  reformPolicyId,
  onCreated,
}: {
  year: string;
  baselinePolicyId: string;
  reformPolicyId: string;
  /** Called once the calculation is under way: on API v1 once the household is stored, on API v2 once its household report is created (see OnHouseholdCreated). */
  onCreated?: OnHouseholdCreated;
}) {
  const metadata = useSelector((state: RootState) => state.metadata);
  const sentFor = (household: Household) => householdAsSent(household, metadata, year);
  const [requested, setRequested] = useState<RequestedHousehold | null>(null);
  const run = useHouseholdRunQuery({
    year,
    baselinePolicyId,
    reformPolicyId,
    requested,
    onCreated,
  });
  const running = !!requested && run.isFetching;
  const failed = !!requested && !running && run.isError;

  /**
   * Asks for a household's run. The same household again is the same
   * query, which keeps its error until asked again, so it asks once more.
   */
  const request = (household: Household) => {
    const sent = sentFor(household);
    const payload = sent.toV1CreationPayload();
    if (requested && samePayload(requested.payload, payload)) {
      void run.refetch();
    } else {
      setRequested({ household, sent, payload });
    }
  };

  return {
    /** The household asked for; null until Calculate. */
    requested,
    /** The run's query, for its data and error. */
    run,
    running,
    failed,
    /** The run's result, once it has one and is not running again. */
    result: requested && !running ? run.data : undefined,
    request,
    /**
     * After a failure: the household as it is now when it can run, so an
     * input fixed after the failure counts; otherwise the household that
     * failed, once more, never one that cannot run.
     */
    retry: (household: Household, canRun: boolean) => {
      if (canRun) {
        request(household);
      } else {
        void run.refetch();
      }
    },
    /** Forgets the request and its result: the next result waits for Calculate. */
    clear: () => setRequested(null),
    /** Whether the household on screen, or on its way, is this one. */
    shows: (household: Household) =>
      !!requested &&
      !failed &&
      samePayload(requested.payload, sentFor(household).toV1CreationPayload()),
  };
}

interface HouseholdPoliciesArgs {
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
   * Why a policy, or on the v2 routes the parameters the policies set,
   * could not be loaded; null while nothing has failed.
   */
  error: Error | null;
  /** Asks again for whatever failed. */
  retry: () => Promise<unknown>;
}

/** On the v1 routes: as before v3 loaded parameters on demand. */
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

/**
 * On the v2 routes: each policy's `/v2/policies` record, read as the saved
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
    () => [
      ...new Set(
        read.policies.flatMap(
          (policy) => policy.parameters?.map((parameter) => parameter.name) ?? []
        )
      ),
    ],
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
 * The report's policies in the app's model: for the standalone household
 * report's Policy section and Reproduce in Python, and for the v1
 * household breakdowns that send a policy's parameters with their request
 * (earnings variation, marginal tax rates). On the v1 routes each is read
 * from API v1 (`/{country}/policy/{id}`); on the v2 routes, from API v2
 * (`/v2/policies`), as the saved household report page reads them, so a
 * policy read there is not read again. Nothing runs until `enabled`. The
 * routes v3 uses (V3_API_ROUTES, a constant) pick the implementation.
 */
export const useFlagshipHouseholdPolicies =
  V3_API_ROUTES === 'v2' ? useV2HouseholdPolicies : useV1HouseholdPolicies;

/**
 * Saves each household the report calculates to the session's user, in the
 * background: a `/v2/user-households` row for its v1 household, or for its
 * stored v2 household on the v2 routes (V3_API_ROUTES). Only where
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
   * The calculated household (its v1 ID, or its stored v2 ID on the v2
   * routes) and its summary, which names the row; nothing is saved while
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
