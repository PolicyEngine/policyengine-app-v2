import { useCallback, useMemo } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useStore } from 'react-redux';
import {
  findReportRecordByLink,
  getFlagshipReportStore,
  parseSharedReportItem,
  type FlagshipReportRecord,
  type FlagshipReportStore,
} from '@/api/flagshipReportStore';
import {
  createV2ReformPolicyItem,
  fetchV2PolicyItem,
  getReformStore,
  type ReformStore,
} from '@/api/reformStore';
import { reportHouseholdOf, type ReportHousehold } from '@/api/reportHouseholdStore';
import { fetchSharedReport } from '@/api/sharedReport';
import { isAccountId, type ApiStoreContext } from '@/api/v2Associations';
import { useCountryContext } from '@/contexts/CountryContext';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useLoadV3Parameters } from '@/hooks/useV3Parameters';
import { useAuthStatus } from '@/libs/auth/AuthContext';
import { getBrowserUserId } from '@/libs/auth/browserUser';
import { useV2UserClient } from '@/libs/auth/useV2UserClient';
import { readV1Policy } from '@/libs/flagship/policyChecks';
import { unwrapReport } from '@/libs/flagship/reportSchema';
import { V2_POLICY_GC_TIME, v2PolicyKey } from '@/libs/queryKeys';
import { selectV2Catalog, selectV2ParameterIds } from '@/reducers/metadataReducer';
import type { RootState } from '@/store';
import { isAssociationCountry } from '@/types/v2User';

/**
 * Where the v3 workspace keeps saved work. Wherever accounts exist (sign-in
 * configured, US and UK) it is the PolicyEngine API: as the signed-in
 * account, or signed out as this browser's unauthenticated user. Without
 * sign-in (and outside the US and UK) it stays in this browser. Nothing
 * else decides it, and nothing falls back: a request that fails is an
 * ordinary error.
 */
export interface V3SavedWork {
  /** The API routes for this session's user; null keeps saved work in this browser. */
  account: ApiStoreContext | null;
  /**
   * Scopes cached saved work to whose it is: the Auth0 subject when signed
   * in, this browser's unauthenticated user when signed out, 'browser'
   * otherwise. A session that ends without a reload moves every query keyed
   * by it to new keys. (A calculated household's save is not keyed by it:
   * see useSaveCalculatedHousehold.)
   */
  scope: string;
}

export function useV3SavedWork(): V3SavedWork {
  const { status, subject } = useAuthStatus();
  const countryId = useCountryContext();
  const client = useV2UserClient();
  // Made only where it is sent: signed out in the US or UK.
  const browserUserId =
    status === 'signed_out' && isAssociationCountry(countryId) ? getBrowserUserId() : null;
  return useMemo(() => {
    if (!isAssociationCountry(countryId)) {
      return { account: null, scope: 'browser' };
    }
    if (status === 'signed_in' && subject) {
      return { account: { client, countryId }, scope: `account:${subject}` };
    }
    if (browserUserId) {
      return { account: { client, countryId }, scope: `browser-user:${browserUserId}` };
    }
    return { account: null, scope: 'browser' };
  }, [status, subject, browserUserId, countryId, client]);
}

/**
 * The catalog IDs of named parameters on the v2 routes, loading any not
 * loaded yet (each comes with its parameter loaded on demand); names the
 * catalog version does not have are left out.
 */
export function useResolveV2ParameterIds(): (
  countryId: string,
  names: readonly string[]
) => Promise<Record<string, string>> {
  const loadParameters = useLoadV3Parameters();
  const reduxStore = useStore<RootState>();
  return useCallback(
    async (_countryId: string, names: readonly string[]) => {
      await loadParameters([...names]);
      const ids = selectV2ParameterIds(reduxStore.getState());
      return Object.fromEntries(names.filter((name) => ids[name]).map((name) => [name, ids[name]]));
    },
    [loadParameters, reduxStore]
  );
}

/**
 * The reform store for this session. Which policies saved reforms point at
 * (v1 or `/v2/policies`), in the account or kept in this browser, follows
 * V3_API_ROUTES (see libs/flagship/v3ApiRoutes); on v2, the catalog IDs a
 * policy names come with the parameters loaded on demand.
 */
export function useReformStore(): ReformStore {
  const { account } = useV3SavedWork();
  const resolveParameterIds = useResolveV2ParameterIds();
  const reduxStore = useStore<RootState>();
  const queryClient = useQueryClient();

  // Metadata is read from the store when the store asks for it, so
  // metadata arriving later does not rebuild the store.
  return useMemo(
    () =>
      getReformStore(account, {
        getParameterMetadata: () => reduxStore.getState().metadata?.parameters,
        getV2Catalog: () => selectV2Catalog(reduxStore.getState()),
        resolveParameterIds,
        // Policies never change, so each is fetched once per session
        // rather than on every list of the account's reforms.
        fetchPolicy: (countryId, policyId) => readV1Policy(queryClient, countryId, policyId),
        fetchV2Policy: (countryId, policyId) =>
          queryClient.fetchQuery({
            queryKey: v2PolicyKey(countryId, policyId),
            queryFn: () => fetchV2PolicyItem(countryId, policyId),
            staleTime: Infinity,
            gcTime: V2_POLICY_GC_TIME,
            // A save lists the reforms too: offline, it fails rather than waits.
            networkMode: 'always',
          }),
        // The policy a save makes goes where the report page reads it, so
        // a run that reuses it opens a page that need not read it back.
        createV2Policy: async (countryId, parameters, catalog, parameterIds, metadata) => {
          const policy = await createV2ReformPolicyItem(
            countryId,
            parameters,
            catalog,
            parameterIds,
            metadata
          );
          queryClient.setQueryData(v2PolicyKey(countryId, policy.id), policy);
          return policy.id;
        },
      }),
    [account, resolveParameterIds, queryClient, reduxStore]
  );
}

/** The query keys a saved report's page reads it under, without the session and link. */
export const savedReportQueryKeys = {
  /** This session's record a report link names. */
  record: ['flagship-report-record'] as const,
  /** A saved report as anyone holding its link reads it. */
  shared: ['shared-report'] as const,
};

export interface FlagshipReportStoreSelection {
  store: FlagshipReportStore;
  /**
   * True when records go to the account: one `/v2/user-reports` row per
   * saved report, which a transfer repoints at its new run.
   */
  isAccount: boolean;
  /** The session scope for cached records (see V3SavedWork). */
  scope: string;
}

export function useFlagshipReportStore(): FlagshipReportStoreSelection {
  const { account, scope } = useV3SavedWork();
  return useMemo(
    () => ({
      store: getFlagshipReportStore(account),
      isAccount: !!account,
      scope,
    }),
    [account, scope]
  );
}

/**
 * This session's record a report link names — the account's row when
 * signed in (US/UK), signed out this browser's unauthenticated user's, and
 * otherwise this browser's — with the saved reform it was run from. Null
 * when there is none: a report someone else ran.
 */
export function useReportRecord(link: string | undefined) {
  return useReportRecordQuery(link).data ?? null;
}

/**
 * useReportRecord's query, for a reader that waits until the session's
 * record is known. With an account a UUID link is a saved report's ID, so
 * only that row is read; without one, the run the link names (`runId`)
 * picks this browser's record of that run (findReportRecordByLink).
 */
export function useReportRecordQuery(link: string | undefined, runId?: string | null) {
  const { store, scope, isAccount } = useFlagshipReportStore();
  const recordRunId = isAccount ? null : (runId ?? null);
  return useQuery({
    queryKey: [
      ...savedReportQueryKeys.record,
      scope,
      link ?? '',
      ...(recordRunId ? [recordRunId] : []),
    ],
    queryFn: () => findReportRecordByLink(store, link!, { isAccount, runId: recordRunId }),
    enabled: !!link,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}

/** A saved report as anyone holding its link reads it. */
export interface SharedReport {
  /**
   * The owner's title, source note, budget window, validation and the
   * growth settings of its indexed changes; the changes are its policy's.
   */
  record: FlagshipReportRecord;
  /** The owner's saved reform the report was compared with; null for current law. */
  baselineReform: { name: string | null } | null;
  /**
   * The households the owner saved on the report's Household tab, in the
   * order they were added: empty when the shared read lists none. Absent
   * when a run's write put the report here (cacheSharedReport) after moving
   * an existing saved report onto the run, whose households it didn't read.
   */
  households?: ReportHousehold[];
}

const sharedReportKey = (countryId: string, link: string) =>
  [...savedReportQueryKeys.shared, countryId, link] as const;

/**
 * Puts the account's saved report, as the account answered the run's
 * write of it, where useSharedReport reads it, in the shape that read
 * gives: the row without the links to its owner's saved reforms. A report
 * compared with a saved reform is left for the page to read, since the
 * shared read names that reform as stored and the row does not carry it.
 * `households` are those on the saved report, as the shared read lists
 * them: none for one the run created. Left out for one it moved onto the
 * run, whose households it didn't read.
 */
export function cacheSharedReport(
  queryClient: QueryClient,
  countryId: string,
  record: FlagshipReportRecord,
  households?: ReportHousehold[]
): void {
  if (!isAccountId(record.id) || record.baselineReformId) {
    return;
  }
  const shared: SharedReport = {
    record: { ...record, reformId: null, baselineReformId: null },
    baselineReform: null,
    ...(households ? { households } : {}),
  };
  queryClient.setQueryData(sharedReportKey(countryId, record.id), shared);
}

/**
 * Puts a saved report's new current run where useSharedReport reads it,
 * once the owner's update of it succeeded: its page, open now or cached,
 * then shows that run. The earlier run's validation pin goes with it, as
 * the update dropped it.
 */
export function setSharedReportRun(
  queryClient: QueryClient,
  countryId: string,
  link: string,
  reportRunId: string
): void {
  queryClient.setQueryData<SharedReport | null>(sharedReportKey(countryId, link), (shared) =>
    shared ? { ...shared, record: { ...shared.record, reportRunId, validation: null } } : shared
  );
}

/**
 * The saved report a link names (an account row's ID), read with no
 * credential, so whoever opens the link sees the report as its owner ran
 * it. Null data when no saved report has that ID; an unreadable one is an
 * error.
 */
export function useSharedReport(link: string | undefined) {
  const countryId = useCurrentCountry();
  return useQuery({
    queryKey: sharedReportKey(countryId, link ?? ''),
    queryFn: async (): Promise<SharedReport | null> => {
      const item = await fetchSharedReport(countryId, link!);
      return item
        ? {
            record: unwrapReport(parseSharedReportItem(item)),
            baselineReform: item.baseline_reform,
            households: (item.households ?? []).map(reportHouseholdOf),
          }
        : null;
    },
    enabled: !!link && isAccountId(link),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}
