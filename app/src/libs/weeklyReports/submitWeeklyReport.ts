import type { PublicApiClient } from '@/api/publicApi/client';
import type { V2CatalogReference } from '@/types/metadata';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import type { WeeklyReportDefinition } from './weeklyReportPlan';

/** Placeholder until the job is built. */
export interface WeeklyReformPlan {
  definition: WeeklyReportDefinition;
  year: string;
  currentLawId: number;
  catalog: V2CatalogReference;
  parameterId: string;
  parameters: ParameterMetadataCollection;
  baselineValue: number;
  reformValue: number;
}

export interface WeeklyRunOutcome {
  api: 'v1' | 'v2';
  run: 'national' | 'local areas';
  status: 'succeeded' | 'failed' | 'timed out';
  ids: Record<string, string>;
  seconds: number;
  error?: string;
}

export interface WeeklyRunDependencies {
  sleep: (milliseconds: number) => Promise<void>;
  log: (message: string) => void;
}

export interface ApiV2WeeklyRunDependencies extends WeeklyRunDependencies {
  routeClient: PublicApiClient;
  publicApiBaseUrl: string;
  getServerToken: () => Promise<string>;
}

export async function planWeeklyReform(
  definition: WeeklyReportDefinition,
  _when: { date: Date; manualRunNumber: number | null },
  _routeClient: PublicApiClient
): Promise<WeeklyReformPlan> {
  return {
    definition,
    year: '',
    currentLawId: 0,
    catalog: { policyengineVersion: '', taxBenefitModelId: '' },
    parameterId: '',
    parameters: {},
    baselineValue: 0,
    reformValue: 0,
  };
}

export async function submitApiV1WeeklyReport(
  _plan: WeeklyReformPlan,
  _dependencies: WeeklyRunDependencies
): Promise<WeeklyRunOutcome[]> {
  return [];
}

export async function submitApiV2WeeklyReport(
  _plan: WeeklyReformPlan,
  _dependencies: ApiV2WeeklyRunDependencies
): Promise<WeeklyRunOutcome[]> {
  return [];
}

export function readServerCredential(_environment: Record<string, string | undefined>) {
  return { tokenEndpointHost: '', audience: '', clientId: '', clientSecret: '' };
}

export function fetchResolvingAgainst(_origin: string, fetchImplementation: typeof fetch) {
  return fetchImplementation;
}

export function weeklyReportSummary(
  _definition: WeeklyReportDefinition,
  _api: 'v1' | 'v2',
  _outcomes: WeeklyRunOutcome[]
): string {
  return '';
}
