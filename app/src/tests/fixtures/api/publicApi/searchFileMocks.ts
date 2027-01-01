import type { components } from '@/api/publicApi/schema';
import { DEFAULT_SEARCH_FILTERS, type ParameterSearchFilters } from '@/libs/parameterSearch';
import { TEST_POLICYENGINE_VERSION } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import { buildSearchQualityParameterCollection } from '@/tests/fixtures/libs/parameterSearchMocks';

type SearchFile = components['schemas']['MetadataParameterSearchFileContent'];

export const STANDARD_DEDUCTION_SINGLE = 'gov.irs.deductions.standard.amount.SINGLE';
export const STANDARD_DEDUCTION_JOINT = 'gov.irs.deductions.standard.amount.JOINT';
export const CTC_FIRST_BRACKET_AMOUNT = 'gov.irs.credits.ctc.amount.base[0].amount';
export const CTC_FULLY_REFUNDABLE = 'gov.irs.credits.ctc.refundable.fully_refundable';
/** Not editable until 2026, when its value becomes a number. */
export const CTC_PHASE_OUT_SINGLE = 'gov.irs.credits.ctc.phase_out.threshold.SINGLE';
/** A parameter a reform cannot change: in the file for its label only. */
export const CTC_ARPA_AMOUNT = 'gov.irs.credits.ctc.amount.arpa';

/** A small US search file, as `GET /v2/parameters/search-file` returns it. */
export const US_SEARCH_FILE: SearchFile = {
  format: 2,
  country_id: 'us',
  policyengine_version: TEST_POLICYENGINE_VERSION,
  parameters: [
    {
      path: CTC_FIRST_BRACKET_AMOUNT,
      label: null,
      unit: 'currency-USD',
      description: 'Child Tax Credit base amount for the first bracket.',
      editable: true,
    },
    {
      path: CTC_PHASE_OUT_SINGLE,
      label: 'CTC phase-out threshold for single filers',
      unit: 'currency-USD',
      description: null,
      editable: false,
      editable_changes: [{ start_date: '2026-01-01', editable: true }],
    },
    {
      path: CTC_FULLY_REFUNDABLE,
      label: 'Child Tax Credit fully refundable',
      unit: 'bool',
      description: null,
      editable: true,
    },
    {
      path: STANDARD_DEDUCTION_JOINT,
      label: null,
      unit: 'currency-USD',
      description: null,
      editable: true,
    },
    {
      path: STANDARD_DEDUCTION_SINGLE,
      label: null,
      unit: 'currency-USD',
      description: 'Standard deduction for single filers.',
      editable: true,
    },
  ],
  other_parameters: [{ path: CTC_ARPA_AMOUNT, label: 'ARPA Child Tax Credit amount' }],
  nodes: [
    { path: 'gov', label: 'Government' },
    { path: 'gov.irs', label: 'IRS' },
    { path: 'gov.irs.credits.ctc', label: 'Child Tax Credit' },
    { path: 'gov.irs.credits.ctc.amount.base', label: 'Child Tax Credit base amount' },
    { path: 'gov.irs.deductions.standard', label: 'Standard deduction' },
    { path: 'gov.irs.deductions.standard.amount', label: 'Standard deduction amount' },
  ],
};

export function searchFileResponse(file: unknown = US_SEARCH_FILE, status = 200): Response {
  return new Response(JSON.stringify(file), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** A search file's bytes, as the browser receives them. */
export function searchFileBytes(file: unknown = US_SEARCH_FILE): ArrayBuffer {
  const encoded = new TextEncoder().encode(JSON.stringify(file));
  return encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength);
}

/** The number of bytes `searchFileResponse(file)` and `jsonResponse(file)` send. */
export function searchFileByteLength(file: unknown = US_SEARCH_FILE): number {
  return new TextEncoder().encode(JSON.stringify(file)).byteLength;
}

/**
 * A search file holding the model-shaped collection of the search quality
 * tests (`buildSearchQualityParameterCollection`): each of its parameters
 * editable, and each of its folders as a node.
 */
export function searchQualitySearchFile(): SearchFile {
  const collection = buildSearchQualityParameterCollection();
  const parameters: SearchFile['parameters'] = [];
  const nodes: SearchFile['nodes'] = [];
  for (const [path, item] of Object.entries(collection)) {
    if (item.type === 'parameterNode') {
      nodes.push({ path, label: item.label ?? path });
    } else {
      parameters.push({
        path,
        label: item.label ?? null,
        unit: item.unit ?? null,
        description: item.description ?? null,
        editable: true,
      });
    }
  }
  return {
    format: 2,
    country_id: 'us',
    policyengine_version: TEST_POLICYENGINE_VERSION,
    parameters,
    other_parameters: [],
    nodes,
  };
}

/** One search of the search quality tests: its query, result limit and filters. */
export interface SearchQualityQuery {
  query: string;
  limit: number;
  filters: ParameterSearchFilters;
}

/**
 * The queries, limits and filters of `parameterSearch.test.ts`'s "search
 * quality with model-shaped metadata" tests.
 */
export const SEARCH_QUALITY_QUERIES: SearchQualityQuery[] = [
  { query: 'child tax credit amount', limit: 10, filters: DEFAULT_SEARCH_FILTERS },
  { query: 'earned income credit maximum', limit: 10, filters: DEFAULT_SEARCH_FILTERS },
  { query: 'snap', limit: 10, filters: DEFAULT_SEARCH_FILTERS },
  { query: 'standard deduction', limit: 10, filters: DEFAULT_SEARCH_FILTERS },
  { query: 'ssi', limit: 10, filters: DEFAULT_SEARCH_FILTERS },
  { query: 'chid tax credit', limit: 10, filters: DEFAULT_SEARCH_FILTERS },
  { query: 'tax', limit: 5, filters: DEFAULT_SEARCH_FILTERS },
  { query: 'ctc additional bracket', limit: 10, filters: DEFAULT_SEARCH_FILTERS },
  {
    query: 'ctc additional bracket',
    limit: 10,
    filters: { includeContrib: true, stateScope: 'all' },
  },
  {
    query: 'income tax rate',
    limit: 10,
    filters: { includeContrib: false, stateScope: 'federal' },
  },
  { query: 'income tax rate', limit: 20, filters: { includeContrib: false, stateScope: 'ut' } },
  {
    query: 'ctc additional bracket threshold',
    limit: 10,
    filters: { includeContrib: false, stateScope: 'all' },
  },
  { query: 'child tax', limit: 10, filters: DEFAULT_SEARCH_FILTERS },
];
