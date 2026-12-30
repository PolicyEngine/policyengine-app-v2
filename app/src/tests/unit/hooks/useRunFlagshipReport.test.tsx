import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { act, renderHook } from '@testing-library/react';
import { Provider as ReduxProvider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ApiFlagshipReportStore } from '@/api/flagshipReportStore';
import { CountryProvider } from '@/contexts/CountryContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { savedReportQueryKeys } from '@/hooks/useFlagshipStores';
import { useRunFlagshipReport } from '@/hooks/useRunFlagshipReport';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import type { CountryId } from '@/libs/countries';
import {
  clearDraftAfterRun,
  clearDraftReform,
  getDraftReform,
  startDraftReform,
} from '@/libs/draftReform';
import { flagshipReportQueryKeys, type RunReportProvision } from '@/libs/flagship/runReport';
import { v2PolicyKey } from '@/libs/queryKeys';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  dynamicParametersBody,
  US_DYNAMIC_PARAMETERS_RESULT,
  US_INCOME_ELASTICITY,
  US_INCOME_ELASTICITY_ID,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  seedDeductionMetadata,
  seedModelYears,
} from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import { UK_PERSONAL_ALLOWANCE_PROVISION } from '@/tests/fixtures/components/flagship/reportAdjustPanelMocks';
import { US_INCOME_ELASTICITY_SET } from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import {
  EARLIER_REPORT_ID,
  EARLIER_REPORTS,
  NEW_REPORT_ID,
  REPORTS_AFTER_RUN,
  RUN_PROVISIONS,
  RUN_REFORM_ID,
  RUN_TITLE,
} from '@/tests/fixtures/hooks/useRunFlagshipReportMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  AuthTestProvider,
  makeAuthValue,
  signedInAuthValue,
} from '@/tests/fixtures/libs/auth/authMocks';
import {
  UK_FIRST_SUPPORTED_YEAR,
  UK_LAST_SUPPORTED_YEAR,
  UK_REPORT_START_YEAR,
} from '@/tests/fixtures/libs/flagship/calculationErrorMocks';
import {
  SAVED_REFORM_POLICY_ID,
  SAVED_REFORM_V2_POLICY_ID,
} from '@/tests/fixtures/libs/flagship/runReportMocks';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

const mockRunFlagshipReport = vi.fn();
const mockFindMine = vi.fn();
const mockFetchStatus = vi.fn();

vi.mock('@/libs/flagship/runReport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/runReport')>()),
  runFlagshipReport: (...args: unknown[]) => mockRunFlagshipReport(...args),
}));

const PROVISIONS: RunReportProvision[] = [
  {
    path: 'gov.irs.credits.ctc.amount',
    breadcrumb: 'CTC',
    unit: null,
    baselineValue: 2000,
    value: 3000,
  },
];

/** The scope a session with sign-in off keeps its saved work under. */
const BROWSER_SCOPE = 'browser';

function renderRunWithAuth(
  auth: AuthContextValue,
  push = vi.fn(),
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  countryId: CountryId = 'us'
) {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ReduxProvider store={store}>
        <CountryProvider value={countryId}>
          <AuthTestProvider value={auth}>
            <NavigationProvider value={{ push, replace: vi.fn(), back: vi.fn() }}>
              {children}
            </NavigationProvider>
          </AuthTestProvider>
        </CountryProvider>
      </ReduxProvider>
    </QueryClientProvider>
  );
  return renderHook(() => useRunFlagshipReport(), { wrapper });
}

/** What the hook passed to runFlagshipReport on its first run. */
const runArguments = () => mockRunFlagshipReport.mock.calls[0][0];

describe('useRunFlagshipReport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seedDeductionMetadata();
    mockRunFlagshipReport.mockResolvedValue(NEW_REPORT_ID);
    mockFetchStatus.mockResolvedValue('checked');
  });

  describe('where the run records its report', () => {
    test('given a signed-in session then the run records in the account', async () => {
      // Given
      const { result } = renderRunWithAuth(signedInAuthValue());

      // When
      await act(() => result.current.run('CTC expansion', 'Hand-built draft', PROVISIONS));

      // Then
      expect(mockRunFlagshipReport).toHaveBeenCalledTimes(1);
      expect(runArguments().accountReportStore).toBeInstanceOf(ApiFlagshipReportStore);
    });

    test("given a signed-out session then the run records as this browser's user in the API", async () => {
      // Given
      const { result } = renderRunWithAuth(makeAuthValue());

      // When
      await act(() => result.current.run('CTC expansion', 'Hand-built draft', PROVISIONS));

      // Then
      expect(runArguments().accountReportStore).toBeInstanceOf(ApiFlagshipReportStore);
    });

    test('given sign-in off then the run records in this browser', async () => {
      // Given
      const { result } = renderRunWithAuth(makeAuthValue({ status: 'disabled' }));

      // When
      await act(() => result.current.run('CTC expansion', 'Hand-built draft', PROVISIONS));

      // Then
      await waitFor(() => expect(mockRunFlagshipReport).toHaveBeenCalledTimes(1));
      expect(runArguments().accountReportStore).toBeNull();
      expect(result.current.error).toBeNull();
    });

    test("given a signed-in run then the report opens at its saved report's link", async () => {
      // Given: the run answers the account row's ID, which anyone can open
      const reportRowId = '44444444-4444-4444-8444-444444444444';
      mockRunFlagshipReport.mockResolvedValue(reportRowId);
      const push = vi.fn();
      const { result } = renderRunWithAuth(signedInAuthValue(), push);

      // When
      await act(() => result.current.run('CTC expansion', 'Hand-built draft', PROVISIONS));

      // Then
      expect(push).toHaveBeenCalledWith(`/us/report/${reportRowId}`);
    });
  });

  describe('the draft a run came from', () => {
    beforeEach(() => {
      clearDraftReform();
    });

    test('given another draft started while the run starts then its report opening leaves that draft', async () => {
      // Given: a run from the first draft, held open
      let finishRun: (link: string) => void = () => {};
      mockRunFlagshipReport.mockReturnValue(
        new Promise((resolve) => {
          finishRun = resolve;
        })
      );
      const { startedAt: draftStartedAt } = startDraftReform('us', 'manual');
      const { result } = renderRunWithAuth(signedInAuthValue());
      let running: Promise<string | null> = Promise.resolve(null);
      act(() => {
        running = result.current.run('CTC expansion', 'Hand-built draft', PROVISIONS, null, 2026, {
          fromDraft: true,
          draftStartedAt,
        });
      });

      // When: the draft is discarded, another started a minute later, then the report opens
      const later = Date.now() + 60_000;
      const clock = vi.spyOn(Date, 'now').mockReturnValue(later);
      clearDraftReform();
      startDraftReform('us', 'manual');
      clock.mockRestore();
      await act(async () => {
        finishRun(NEW_REPORT_ID);
        await running;
      });
      clearDraftAfterRun(NEW_REPORT_ID);

      // Then
      expect(getDraftReform()?.startedAt).toBe(later);
    });

    test('given the same draft is open then its report opening clears it', async () => {
      // Given
      const { startedAt: draftStartedAt } = startDraftReform('us', 'manual');
      const { result } = renderRunWithAuth(signedInAuthValue());

      // When
      await act(() =>
        result.current.run('CTC expansion', 'Hand-built draft', PROVISIONS, null, 2026, {
          fromDraft: true,
          draftStartedAt,
        })
      );
      clearDraftAfterRun(NEW_REPORT_ID);

      // Then
      expect(getDraftReform()).toBeNull();
    });
  });

  describe('the saved reform’s policies', () => {
    test('given the saved reform’s policies then the run is handed its v1 policy', async () => {
      // Given
      const { result } = renderRunWithAuth(makeAuthValue({ status: 'disabled' }));

      // When
      await act(() =>
        result.current.run(RUN_TITLE, 'Hand-built draft', RUN_PROVISIONS, RUN_REFORM_ID, 2026, {
          reformPolicies: {
            policyId: SAVED_REFORM_POLICY_ID,
            v2PolicyId: SAVED_REFORM_V2_POLICY_ID,
          },
        })
      );

      // Then
      expect(runArguments().reformId).toBe(RUN_REFORM_ID);
      expect(runArguments().reformPolicyId).toBe(SAVED_REFORM_POLICY_ID);
    });

    test('given the saved reform’s policies then the run is handed its API v2 policy too', async () => {
      // Given
      const { result } = renderRunWithAuth(makeAuthValue({ status: 'disabled' }));

      // When
      await act(() =>
        result.current.run(RUN_TITLE, 'Hand-built draft', RUN_PROVISIONS, RUN_REFORM_ID, 2026, {
          reformPolicies: {
            policyId: SAVED_REFORM_POLICY_ID,
            v2PolicyId: SAVED_REFORM_V2_POLICY_ID,
          },
        })
      );

      // Then
      expect(runArguments().reformV2PolicyId).toBe(SAVED_REFORM_V2_POLICY_ID);
    });

    test('given dynamics then the run is handed them apart from the reform', async () => {
      // Given
      const { result } = renderRunWithAuth(makeAuthValue({ status: 'disabled' }));

      // When
      await act(() =>
        result.current.run(RUN_TITLE, 'Hand-built draft', RUN_PROVISIONS, RUN_REFORM_ID, 2026, {
          dynamics: [US_INCOME_ELASTICITY_SET],
        })
      );

      // Then
      expect(runArguments().provisions).toEqual(RUN_PROVISIONS);
      expect(runArguments().dynamics).toEqual([US_INCOME_ELASTICITY_SET]);
    });

    test('given a dynamic from a save then the run is handed it with the dynamics', async () => {
      // Given
      const { result } = renderRunWithAuth(makeAuthValue({ status: 'disabled' }));

      // When
      await act(() =>
        result.current.run(RUN_TITLE, 'Hand-built draft', RUN_PROVISIONS, RUN_REFORM_ID, 2026, {
          dynamics: [US_INCOME_ELASTICITY_SET],
          dynamicId: 'e1000000-0000-4000-8000-000000000001',
        })
      );

      // Then
      expect(runArguments().dynamicId).toBe('e1000000-0000-4000-8000-000000000001');
      expect(runArguments().dynamics).toEqual([US_INCOME_ELASTICITY_SET]);
    });

    test('given a run then it can load the dynamic-parameter category, once per catalog version, to make its dynamic', async () => {
      // Given
      const fetchStub = stubPublicApiFetch({
        '/v2/model-catalog/dynamic-parameters': () =>
          jsonResponse(dynamicParametersBody(US_DYNAMIC_PARAMETERS_RESULT)),
      });
      try {
        const { result } = renderRunWithAuth(makeAuthValue({ status: 'disabled' }));
        await act(() =>
          result.current.run(RUN_TITLE, 'Hand-built draft', RUN_PROVISIONS, RUN_REFORM_ID, 2026, {
            dynamics: [US_INCOME_ELASTICITY_SET],
          })
        );
        // The catalog version is read when the run asks, as the run's own catalog is.
        await seedV2ModelCatalog();

        // When
        const loadDynamicParameters = runArguments().v2?.loadDynamicParameters;
        expect(loadDynamicParameters).toBeTypeOf('function');
        const first = await loadDynamicParameters();
        const second = await loadDynamicParameters();

        // Then
        expect(first.parameterIds[US_INCOME_ELASTICITY]).toBe(US_INCOME_ELASTICITY_ID);
        expect(first.parameters[US_INCOME_ELASTICITY]?.label).toBe(
          'Income elasticity of labor supply'
        );
        expect(second.parameterIds).toEqual(first.parameterIds);
        expect(requestsTo(fetchStub, '/v2/model-catalog/dynamic-parameters')).toHaveLength(1);
      } finally {
        store.dispatch(clearMetadata());
        vi.unstubAllGlobals();
      }
    });

    test('given no saved reform’s policies then the run is given none to reuse', async () => {
      // Given
      const { result } = renderRunWithAuth(makeAuthValue({ status: 'disabled' }));

      // When
      await act(() => result.current.run(RUN_TITLE, 'Hand-built draft', RUN_PROVISIONS));

      // Then
      expect(runArguments().reformPolicyId).toBeUndefined();
    });
  });

  describe('the report page a run on API v2 opens', () => {
    /** The account's saved report, as the run's write of it answered. */
    const SAVED_V2_ROW = {
      id: '77777777-7777-4777-8777-777777777777',
      countryId: 'us',
      apiReportId: null,
      reportId: '6f1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
      title: RUN_TITLE,
      sourceNote: null,
      provisions: RUN_PROVISIONS,
      year: '2026',
      createdAt: '2026-12-01T09:00:00Z',
      reformId: null,
      budgetWindowYears: null,
      baselineReformId: null,
    };
    /** The reform's API v2 policy, as the run's create of it answered. */
    const RUN_V2_POLICY = {
      id: SAVED_REFORM_V2_POLICY_ID,
      country_id: 'us',
      tax_benefit_model_id: 'd0000000-0000-4000-8000-000000000001',
      created_at: '2026-12-01T09:00:00Z',
      updated_at: '2026-12-01T09:00:00Z',
      parameter_values: [],
    };

    test('given a run with accounts then its saved report and policies are where its page reads them', async () => {
      // Given: the run hands back what it made
      mockRunFlagshipReport.mockImplementation(
        async (runArgs: { onV2RecordsCreated?: (records: unknown) => void }) => {
          runArgs.onV2RecordsCreated?.({ savedReport: SAVED_V2_ROW, policies: [RUN_V2_POLICY] });
          return SAVED_V2_ROW.id;
        }
      );
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const { result } = renderRunWithAuth(signedInAuthValue(), vi.fn(), queryClient);

      // When
      await act(() => result.current.run(RUN_TITLE, 'Hand-built draft', RUN_PROVISIONS));

      // Then
      const cached = (queryKey: readonly unknown[]) =>
        queryClient.getQueriesData({ queryKey }).map(([, data]) => data);
      expect(cached(savedReportQueryKeys.shared)).toContainEqual(
        expect.objectContaining({ record: expect.objectContaining({ id: SAVED_V2_ROW.id }) })
      );
      // Under the key the page's record lookup reads: the session's scope, then the link.
      expect(queryClient.getQueriesData({ queryKey: savedReportQueryKeys.record })).toContainEqual([
        [...savedReportQueryKeys.record, expect.any(String), SAVED_V2_ROW.id],
        expect.objectContaining({ id: SAVED_V2_ROW.id }),
      ]);
      expect(queryClient.getQueryData(v2PolicyKey('us', RUN_V2_POLICY.id))).toEqual(RUN_V2_POLICY);
    });
  });

  describe('a saved report moved onto the run', () => {
    /** The saved report's row: the link it keeps. */
    const SAVED_REPORT_ROW_ID = '44444444-4444-4444-8444-444444444444';

    test('given a saved report then the run repoints it and answers its link', async () => {
      // Given
      mockRunFlagshipReport.mockResolvedValue(SAVED_REPORT_ROW_ID);
      const push = vi.fn();
      const { result } = renderRunWithAuth(signedInAuthValue(), push);

      // When
      let link: string | null = null;
      await act(async () => {
        link = await result.current.run(
          'CTC expansion',
          'Hand-built draft',
          PROVISIONS,
          null,
          2026,
          {
            savedReportId: SAVED_REPORT_ROW_ID,
          }
        );
      });

      // Then: the page it may already be on can run again
      expect(runArguments().savedReportId).toBe(SAVED_REPORT_ROW_ID);
      expect(link).toBe(SAVED_REPORT_ROW_ID);
      expect(push).toHaveBeenCalledWith(`/us/report/${SAVED_REPORT_ROW_ID}`);
      expect(result.current.isRunning).toBe(false);
    });

    test("given a saved report moved onto the run then its page's cached record and shared report are dropped", async () => {
      // Given: its report page was open earlier, so their old run is cached
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const sharedReportKey = ['shared-report', 'us', SAVED_REPORT_ROW_ID];
      const recordKey = ['flagship-report-record', 'account:owner', SAVED_REPORT_ROW_ID];
      queryClient.setQueryData(sharedReportKey, { record: { apiReportId: '55' } });
      queryClient.setQueryData(recordKey, { id: SAVED_REPORT_ROW_ID, apiReportId: '55' });
      mockRunFlagshipReport.mockResolvedValue(SAVED_REPORT_ROW_ID);
      const { result } = renderRunWithAuth(signedInAuthValue(), vi.fn(), queryClient);

      // When
      await act(async () => {
        await result.current.run('CTC expansion', 'Hand-built draft', PROVISIONS, null, 2026, {
          savedReportId: SAVED_REPORT_ROW_ID,
        });
      });

      // Then: the page it opens reads the saved report afresh, not the old run
      expect(queryClient.getQueryData(sharedReportKey)).toBeUndefined();
      expect(queryClient.getQueryData(recordKey)).toBeUndefined();
    });

    test('given the run answers the link the page already shows then it stays there, adding no history entry', async () => {
      // Given: the saved report's own page, an account row's link that the run keeps
      mockRunFlagshipReport.mockResolvedValue(SAVED_REPORT_ROW_ID);
      const push = vi.fn();
      const { result } = renderRunWithAuth(signedInAuthValue(), push);

      // When
      await act(async () => {
        await result.current.run('CTC expansion', 'Hand-built draft', PROVISIONS, null, 2026, {
          savedReportId: SAVED_REPORT_ROW_ID,
          currentLink: SAVED_REPORT_ROW_ID,
        });
      });

      // Then
      expect(push).not.toHaveBeenCalled();
    });

    test('given the run fails then it answers no link', async () => {
      // Given
      mockRunFlagshipReport.mockRejectedValue(new Error('Saved work is temporarily unavailable.'));
      const { result } = renderRunWithAuth(signedInAuthValue());

      // When
      let link: string | null = 'unset';
      await act(async () => {
        link = await result.current.run(
          'CTC expansion',
          'Hand-built draft',
          PROVISIONS,
          null,
          2026,
          {
            savedReportId: SAVED_REPORT_ROW_ID,
          }
        );
      });

      // Then
      expect(link).toBeNull();
      expect(result.current.error).toBe('Could not start the report. Try again.');
    });
  });

  describe('the years a run asks for', () => {
    test('given a window past the last year the model covers then the run scores only the years up to it', async () => {
      // Given: the UK model covers 2024 to 2032, and a run asks for ten years from 2026
      seedModelYears({
        countryId: 'uk',
        firstYear: UK_FIRST_SUPPORTED_YEAR,
        lastYear: UK_LAST_SUPPORTED_YEAR,
      });
      const { result } = renderRunWithAuth(
        makeAuthValue({ status: 'disabled' }),
        vi.fn(),
        undefined,
        'uk'
      );

      // When
      await act(() =>
        result.current.run(
          'Higher personal allowance',
          'Hand-built',
          [UK_PERSONAL_ALLOWANCE_PROVISION],
          null,
          UK_REPORT_START_YEAR,
          { windowYears: 10 }
        )
      );

      // Then: 2026 to 2032
      expect(runArguments().windowYears).toBe(7);
    });
  });

  describe('Your reforms after a run', () => {
    /** Your reforms' list of reports, as fresh for five minutes as the app keeps it. */
    function ReportsList() {
      const { data } = useQuery({
        queryKey: flagshipReportQueryKeys.mine(BROWSER_SCOPE, 'us'),
        queryFn: () => mockFindMine(),
        staleTime: 5 * 60 * 1000,
      });
      return <p>{data ? `${data.length} reports` : 'Loading'}</p>;
    }

    /** Where the earlier report stood when Your reforms last asked. */
    function EarlierReportStatus() {
      const { data } = useQuery({
        queryKey: flagshipReportQueryKeys.status('us', EARLIER_REPORT_ID),
        queryFn: () => mockFetchStatus(),
        staleTime: 60_000,
      });
      return <p>{data}</p>;
    }

    function RunButton() {
      const { run } = useRunFlagshipReport();
      return (
        <button type="button" onClick={() => run(RUN_TITLE, '', RUN_PROVISIONS, RUN_REFORM_ID)}>
          Run impact report
        </button>
      );
    }

    function renderRun(queryClient: QueryClient, children: React.ReactNode) {
      return render(
        <QueryClientProvider client={queryClient}>
          {children}
          <RunButton />
        </QueryClientProvider>
      );
    }

    test('given a report runs then Your reforms lists it at once', async () => {
      // Given
      const user = userEvent.setup();
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      mockFindMine.mockResolvedValueOnce(EARLIER_REPORTS).mockResolvedValue(REPORTS_AFTER_RUN);
      renderRun(queryClient, <ReportsList />);
      expect(await screen.findByText('1 reports')).toBeInTheDocument();

      // When
      await user.click(screen.getByRole('button', { name: 'Run impact report' }));

      // Then
      expect(await screen.findByText('2 reports')).toBeInTheDocument();
    });

    test('given a report runs then the reports’ statuses are asked for again', async () => {
      // Given
      const user = userEvent.setup();
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      renderRun(queryClient, <EarlierReportStatus />);
      await screen.findByText('checked');

      // When
      await user.click(screen.getByRole('button', { name: 'Run impact report' }));

      // Then
      await waitFor(() => expect(mockFetchStatus).toHaveBeenCalledTimes(2));
    });

    test('given the run fails then the list stays as it was', async () => {
      // Given
      const user = userEvent.setup();
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      mockRunFlagshipReport.mockRejectedValue(new Error('API down'));
      mockFindMine.mockResolvedValue(EARLIER_REPORTS);
      renderRun(queryClient, <ReportsList />);
      await screen.findByText('1 reports');

      // When
      await user.click(screen.getByRole('button', { name: 'Run impact report' }));

      // Then
      expect(mockFindMine).toHaveBeenCalledTimes(1);
    });
  });
});
