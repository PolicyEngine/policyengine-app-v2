import type { components } from '@/api/publicApi/schema';
import type { V2BudgetWindowReportItem } from '@/api/v2Reports';
import { catalogParametersResult } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import { jsonResponse } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_LEGACY_REPORT_NUMBER,
  V2_REFORM_POLICY_ID,
  v2EconomyReport,
  v2ErrorBody,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';

/** The parameter the report's reform changes: the Child Tax Credit's base amount. */
export const CTC_AMOUNT = 'gov.irs.credits.ctc.amount.base[0].amount';

export const reportPath = (reportId: string) => `/v2/reports/${reportId}`;
export const sharedReportPath = (rowId: string) => `/v2/shared-reports/${rowId}`;

/** A lookup by API v1 report number, which API v2 doesn't have. */
export const LEGACY_LOOKUP_PATH = `/v2/reports/by-legacy-number/${V2_LEGACY_REPORT_NUMBER}`;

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

/** Current law for the Child Tax Credit's base amount, below the reform's $2,500. */
const CTC_CURRENT_LAW: components['schemas']['MetadataCatalogParameter'] = {
  id: 'c0000000-0000-4000-8000-000000000001',
  name: CTC_AMOUNT,
  label: 'Child Tax Credit base amount',
  description: null,
  data_type: 'float',
  unit: 'currency-USD',
  period: null,
  economy: true,
  household: true,
  values: [{ start_date: '2025-01-01T00:00:00', end_date: null, value: 2000 }],
};

/** The model catalog's parameters, with the Child Tax Credit's base amount among them. */
export function catalogWithCtc(url: URL) {
  const names = url.searchParams.getAll('name');
  const result = catalogParametersResult(names);
  const asksForCtc = names.includes(CTC_AMOUNT);
  return jsonResponse({
    status: 'ok',
    message: null,
    result: {
      ...result,
      parameters: [...result.parameters, ...(asksForCtc ? [CTC_CURRENT_LAW] : [])],
      node_labels: asksForCtc
        ? { ...result.node_labels, 'gov.irs.credits.ctc': 'Child Tax Credit' }
        : result.node_labels,
      missing_names: result.missing_names.filter((name) => name !== CTC_AMOUNT),
    },
  });
}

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

/**
 * The routes of a budget window's report page: the window as `windowRead`
 * answers it at the time, each of its years read with `?year=` as an
 * economy report under the window's ID, and no saved report under the
 * window's own ID.
 */
export function budgetWindowPageRoutes(windowRead: () => V2BudgetWindowReportItem) {
  const windowId = windowRead().id;
  return {
    ...V2_REPORT_PAGE_ROUTES,
    [sharedReportPath(windowId)]: () => jsonResponse(v2ErrorBody('Not found'), 404),
    [reportPath(windowId)]: (url: URL) => {
      const year = url.searchParams.get('year');
      return jsonResponse(
        v2ItemEnvelope(year ? v2EconomyReport({ id: windowId, year: Number(year) }) : windowRead())
      );
    },
  };
}
