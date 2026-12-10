import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { useReportRerun } from '@/contexts/ReportRerunContext';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import FlagshipReportPage from '@/pages/flagship/Report.page';
import { catalogParametersResult } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import {
  jsonResponse,
  stubPublicApiFetch,
  type RouteHandler,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_REFORM_POLICY_ID,
  V2_REPORT_RUN_ID,
  v2EconomyReport,
  v2ErrorBody,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import { reportHouseholdRoutes } from '@/tests/fixtures/api/reportHouseholdRouteMocks';
import {
  ASSOCIATION_IDS,
  itemResponse,
  reportItem,
  sharedReportItem,
} from '@/tests/fixtures/api/v2UserMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, makeAuthValue } from '@/tests/fixtures/libs/auth/authMocks';

/** App v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

vi.mock('@/hooks/useReportValidationSnapshot', () => ({
  useReportValidationSnapshot: () => undefined,
}));

vi.mock('@/components/flagship/CalibrationMatches', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/flagship/CalibrationMatches')>()),
  useCalibrationMatches: () => null,
}));

vi.mock('@/components/flagship/ValidationPanel', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/flagship/ValidationPanel')>()),
  useModelTrackRecord: () => null,
}));

/**
 * A view inside the report page that re-runs it through the context, as
 * the Local areas tab does: it shows the re-run's state, and the error a
 * refused call rejects with.
 */
function ViewThatReruns() {
  const reportRerun = useReportRerun();
  const [refusal, setRefusal] = useState<string | null>(null);
  return (
    <div>
      <p>Re-run: {reportRerun?.state.status ?? 'none'}</p>
      {refusal && <p>Refused: {refusal}</p>}
      <button
        type="button"
        onClick={() =>
          reportRerun?.rerun({ force: false }).catch((error: Error) => setRefusal(error.message))
        }
      >
        Re-run from the view
      </button>
    </div>
  );
}

vi.mock('@/components/flagship/report/ReportView', () => ({
  default: () => <ViewThatReruns />,
}));

const NEW_VERSIONS = { country_package_version: '1.430.0', policyengine_version: '4.20.0' };
/** The run a re-run starts: never the run the page shows. */
const NEW_RUN_ID = 'e1f2a3b4-c5d6-4e7f-8a9b-0c1d2e3f4a5b';
const reportPath = `/v2/reports/${V2_ECONOMY_REPORT_ID}`;
const runsPath = `${reportPath}/runs`;

const savedReport = {
  report_id: V2_ECONOMY_REPORT_ID,
  current_run_id: V2_REPORT_RUN_ID,
  legacy_report_id: null,
};

const pageRoutes = (rerun: () => Response): Record<string, RouteHandler> => ({
  [`/v2/policies/${V2_REFORM_POLICY_ID}`]: () =>
    jsonResponse(v2ItemEnvelope({ id: V2_REFORM_POLICY_ID, parameter_values: [] })),
  '/v2/model-catalog/parameters': (url: URL) =>
    jsonResponse({
      status: 'ok',
      message: null,
      result: catalogParametersResult(url.searchParams.getAll('name')),
    }),
  // The reader's own saved report of the economy report, at its current run.
  [`/v2/shared-reports/${ASSOCIATION_IDS.REPORT}`]: () =>
    jsonResponse(v2ItemEnvelope(sharedReportItem({ ...savedReport }))),
  [`/v2/user-reports/${ASSOCIATION_IDS.REPORT}`]: () =>
    itemResponse(reportItem({ ...savedReport })),
  // The households on its Household tab, read as a re-run starts: none.
  ...reportHouseholdRoutes({ userReportId: ASSOCIATION_IDS.REPORT }),
  [reportPath]: () =>
    jsonResponse(v2ItemEnvelope(v2EconomyReport({ current_versions: { ...NEW_VERSIONS } }))),
  [runsPath]: (_url, request) =>
    request.method === 'POST'
      ? rerun()
      : jsonResponse({
          status: 'ok',
          message: null,
          result: {
            report_id: V2_ECONOMY_REPORT_ID,
            kind: 'economy',
            items: [],
            current_versions: NEW_VERSIONS,
          },
        }),
});

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <AuthTestProvider value={makeAuthValue()}>
        <LocationProvider value={{ pathname: `/us/report/${ASSOCIATION_IDS.REPORT}`, search: '' }}>
          <NavigationProvider value={{ push: vi.fn(), replace: vi.fn(), back: vi.fn() }}>
            <FlagshipReportPage userReportId={ASSOCIATION_IDS.REPORT} />
          </NavigationProvider>
        </LocationProvider>
      </AuthTestProvider>
    </QueryClientProvider>
  );
}

describe('ReportRerunContext', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    forgetComparisonReports();
    stubPublicApiFetch();
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a view inside the report page then it re-runs the page’s reports through the context', async () => {
    // Given
    const user = userEvent.setup();
    const fetchStub = stubPublicApiFetch(
      pageRoutes(() =>
        jsonResponse(
          v2ItemEnvelope(
            v2EconomyReport({
              current_versions: { ...NEW_VERSIONS },
              status: 'pending',
              result: null,
              run: {
                ...v2EconomyReport().run!,
                id: NEW_RUN_ID,
                ...NEW_VERSIONS,
                status: 'pending',
              },
            })
          ),
          201
        )
      )
    );
    renderPage();

    // When
    await user.click(await screen.findByRole('button', { name: 'Re-run from the view' }));

    // Then
    await waitFor(() =>
      expect(
        fetchStub.mock.calls.some(
          ([input]) =>
            input instanceof Request &&
            input.method === 'POST' &&
            publicApiPathOf(new URL(input.url)) === runsPath
        )
      ).toBe(true)
    );
    expect(await screen.findByText('Re-run: running')).toBeInTheDocument();
  });

  test('given a refused re-run then the view’s call rejects with API v2’s message', async () => {
    // Given
    const user = userEvent.setup();
    stubPublicApiFetch(
      pageRoutes(() => jsonResponse(v2ErrorBody('The simulation service is unavailable.'), 503))
    );
    renderPage();

    // When
    await user.click(await screen.findByRole('button', { name: 'Re-run from the view' }));

    // Then
    expect(
      await screen.findByText('Refused: The simulation service is unavailable.')
    ).toBeInTheDocument();
    expect(screen.getByText('Re-run: failed')).toBeInTheDocument();
  });

  test('given no API v2 report page then there is no re-run to call', () => {
    // When
    const { result } = renderHook(() => useReportRerun());

    // Then
    expect(result.current).toBeNull();
  });
});
