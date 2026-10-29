import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSelector, useStore } from 'react-redux';
import { billRunYear, type TrackedBill } from '@/api/billFeed';
import { createV2ReformPolicy, V2CatalogUnavailableError } from '@/api/reformStore';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useResolveV2ParameterIds } from '@/hooks/useFlagshipStores';
import { useV2ReportYearEconomies } from '@/hooks/useV2Reports';
import { SocietyWideCalcStrategy } from '@/libs/calculations/economy/SocietyWideCalcStrategy';
import { catalogRegionCode } from '@/libs/flagship/catalogRegions';
import { createReformPolicy, provisionParameters } from '@/libs/flagship/runReport';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { selectV2Catalog } from '@/reducers/metadataReducer';
import type { RootState } from '@/store';
import type { CalcStatus, RunStage } from '@/types/calculation';

const strategy = new SocietyWideCalcStrategy();

export interface BillEconomy {
  output: SocietyWideReportOutput | null;
  status: 'pending' | 'complete' | 'error';
  message?: string;
  queuePosition?: number;
  /** 0–100 while pending: the calculation strategy's estimate from typical run times. */
  progress?: number;
  /** The run's stage from the API while pending, when it reports one. */
  runStage?: RunStage;
  reformPolicyId?: string;
  baselinePolicyId?: string;
  year: string;
  region: string;
  retry: () => void;
}

/** The API's own message from a failed request, without the status and JSON wrapper. */
function readableError(message: string): string {
  const body = message.match(/\{[\s\S]*\}\s*$/)?.[0];
  try {
    return body ? (JSON.parse(body).message ?? message) : message;
  } catch {
    return message;
  }
}

/** A state bill is scored on its state's data; a federal bill nationwide. */
export function billRegion(bill: Pick<TrackedBill, 'state'>, countryId: string): string {
  return bill.state ? `state/${bill.state.toLowerCase()}` : countryId;
}

/**
 * The full society-wide results for a tracked bill, computed without a
 * saved report: the reform policy (deduped by the API) is scored against
 * current law through the economy endpoint, whose results the server
 * caches, so a bill computed once opens quickly for everyone after.
 */
type BillForEconomy = Pick<TrackedBill, 'id' | 'title' | 'state' | 'provisions'>;

export function useV1BillEconomy(
  bill: BillForEconomy | undefined,
  { enabled = true }: { enabled?: boolean } = {}
): BillEconomy {
  const countryId = useCurrentCountry();
  const currentLawId = useSelector((state: RootState) => state.metadata.currentLawId);
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const region = bill ? billRegion(bill, countryId) : countryId;
  const provisions = bill?.provisions ?? [];
  // A bill from a later year is scored in its first year: earlier, it changes nothing.
  const year = String(billRunYear(provisions));

  const policy = useQuery({
    queryKey: ['flagship-bill-policy', countryId, bill?.id, provisions],
    queryFn: () => createReformPolicy(countryId, provisions, parameters),
    enabled: enabled && !!bill && provisions.length > 0,
    staleTime: Infinity,
  });

  const reformPolicyId = policy.data === undefined ? undefined : String(policy.data);
  const baselinePolicyId = currentLawId ? String(currentLawId) : undefined;
  // Progress is measured from when this page began waiting on the run.
  const metadata = useMemo(
    () => ({
      calcId: `bill-${bill?.id}`,
      calcType: 'societyWide' as const,
      targetType: 'report' as const,
      startedAt: Date.now(),
    }),
    [bill?.id, reformPolicyId]
  );

  const economy = useQuery({
    queryKey: ['flagship-bill-economy', countryId, reformPolicyId, baselinePolicyId, region, year],
    queryFn: () =>
      strategy.execute(
        {
          countryId,
          calcType: 'societyWide',
          policyIds: { baseline: baselinePolicyId!, reform: reformPolicyId },
          populationId: region,
          region,
          year,
          calcId: metadata.calcId,
          estimateByRegion: true,
        },
        metadata
      ),
    enabled: enabled && !!reformPolicyId && !!baselinePolicyId,
    refetchInterval: (query) =>
      (query.state.data as CalcStatus | undefined)?.status === 'pending' ? 2000 : false,
    staleTime: Infinity,
  });

  const status: BillEconomy['status'] =
    policy.isError || economy.isError || economy.data?.status === 'error'
      ? 'error'
      : economy.data?.status === 'complete'
        ? 'complete'
        : 'pending';

  return {
    output:
      economy.data?.status === 'complete' ? (economy.data.result as SocietyWideReportOutput) : null,
    status,
    message:
      status === 'error'
        ? economy.data?.error?.message
          ? readableError(economy.data.error.message)
          : 'The calculation could not be started.'
        : economy.data?.message,
    queuePosition: economy.data?.queuePosition,
    progress: economy.data?.progress,
    runStage: economy.data?.runStage,
    reformPolicyId,
    baselinePolicyId,
    year,
    region,
    retry: () => {
      if (policy.isError) {
        void policy.refetch();
      } else {
        void economy.refetch();
      }
    },
  };
}

/**
 * A tracked bill's full results on the v2 routes: its provisions become a
 * `/v2/policies` policy of the loaded catalog version (deduplicated by the
 * Public API), scored against current law in a v2 economy report for the
 * bill's run year, in its region by catalog code. The report is submitted
 * once a page session and read again while it runs (as another year of a
 * report is, useV2ReportYearEconomies); a v2 report is not shared between
 * readers, so each session that asks submits its own, reusing the
 * simulations' runs the simulation service already has.
 */
export function useV2BillEconomy(
  bill: BillForEconomy | undefined,
  { enabled = true }: { enabled?: boolean } = {}
): BillEconomy {
  const countryId = useCurrentCountry();
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const regions = useSelector((state: RootState) => state.metadata.economyOptions.region);
  const reduxStore = useStore<RootState>();
  const resolveParameterIds = useResolveV2ParameterIds();
  const region = catalogRegionCode(
    bill ? billRegion(bill, countryId) : undefined,
    countryId,
    regions
  );
  const provisions = bill?.provisions ?? [];
  const year = String(billRunYear(provisions));

  const policy = useQuery({
    queryKey: ['flagship-bill-v2-policy', countryId, bill?.id, provisions],
    queryFn: async () => {
      const catalog = selectV2Catalog(reduxStore.getState());
      if (!catalog) {
        throw new V2CatalogUnavailableError();
      }
      const policyParameters = provisionParameters(provisions);
      return createV2ReformPolicy(
        countryId,
        policyParameters,
        catalog,
        await resolveParameterIds(
          countryId,
          policyParameters.map((parameter) => parameter.name)
        ),
        parameters
      );
    },
    enabled: enabled && !!bill && provisions.length > 0,
    staleTime: Infinity,
    retry: false,
  });
  const reformPolicyId = policy.data;
  const economy = useV2ReportYearEconomies({
    countryId,
    reformPolicyId: enabled ? reformPolicyId : undefined,
    baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
    region,
    years: [year],
  })[year];

  const status: BillEconomy['status'] = policy.isError
    ? 'error'
    : economy.status === 'complete' || economy.status === 'error'
      ? economy.status
      : 'pending';
  return {
    output: economy.output,
    status,
    message:
      status === 'error'
        ? (policy.isError ? policy.error.message : economy.message) ||
          'The calculation could not be started.'
        : undefined,
    runStage: economy.runStage,
    reformPolicyId,
    baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
    year,
    region,
    retry: () => {
      if (policy.isError) {
        void policy.refetch();
      } else {
        economy.retry();
      }
    },
  };
}

/** A bill's full results on the routes v3 uses (V3_API_ROUTES, a constant). */
export const useBillEconomy = V3_API_ROUTES === 'v2' ? useV2BillEconomy : useV1BillEconomy;
