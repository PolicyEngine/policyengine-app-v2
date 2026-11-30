import { catalogParametersResult } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import { jsonResponse } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_LEGACY_REPORT_NUMBER,
  V2_REFORM_POLICY_ID,
  v2ErrorBody,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';

/** The parameter the report's reform changes: the Child Tax Credit's base amount. */
export const CTC_AMOUNT = 'gov.irs.credits.ctc.amount.base[0].amount';

/** The reform's one change, as a run's details and a saved record keep it. */
export const CTC_PROVISION = {
  path: CTC_AMOUNT,
  breadcrumb: 'CTC',
  unit: null,
  baselineValue: 2000,
  value: 2500,
};

export const reportPath = (reportId: string) => `/v2/reports/${reportId}`;
export const sharedReportPath = (rowId: string) => `/v2/shared-reports/${rowId}`;

/** A lookup by API v1 report number, which API v2 doesn't have. */
export const LEGACY_LOOKUP_PATH = `/v2/reports/by-legacy-number/${V2_LEGACY_REPORT_NUMBER}`;

/** How long this browser's record takes to read, in the test where it comes after the report. */
export const RECORD_DELAY_MS = 150;

/** The reform's v2 policy: a larger Child Tax Credit. */
export const V2_REFORM_POLICY = {
  id: V2_REFORM_POLICY_ID,
  country_id: 'us',
  tax_benefit_model_id: 'd0000000-0000-4000-8000-000000000001',
  created_at: '2026-10-20T10:00:00Z',
  updated_at: '2026-10-20T10:00:00Z',
  parameter_values: [
    {
      id: 'b0000000-0000-4000-8000-000000000001',
      parameter_id: 'c0000000-0000-4000-8000-000000000001',
      parameter_name: CTC_AMOUNT,
      value: 2500,
      start_date: '2026-01-01T00:00:00Z',
      end_date: null,
    },
  ],
};

/**
 * The routes every v2 report page test answers: the reform's policy, its
 * parameters from the catalog, and no saved report under the report's own ID.
 */
export const V2_REPORT_PAGE_ROUTES = {
  [`/v2/policies/${V2_REFORM_POLICY_ID}`]: () => jsonResponse(v2ItemEnvelope(V2_REFORM_POLICY)),
  '/v2/model-catalog/parameters': (url: URL) =>
    jsonResponse({
      status: 'ok',
      message: null,
      result: catalogParametersResult(url.searchParams.getAll('name')),
    }),
  [sharedReportPath(V2_ECONOMY_REPORT_ID)]: () => jsonResponse(v2ErrorBody('Not found'), 404),
};
