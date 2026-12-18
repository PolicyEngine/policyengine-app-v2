import { renderHook, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useNameLabels } from '@/hooks/useNameLabels';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  catalogVariablesEnvelope,
  VARIABLES_PATH,
} from '@/tests/fixtures/api/publicApi/catalogVariablesMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { seedMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import { seedV2ModelCatalog, v3Wrapper } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

describe('useNameLabels with v3 on the v2 routes', () => {
  let fetchStub: ReturnType<typeof stubPublicApiFetch>;

  beforeEach(() => {
    fetchStub = stubPublicApiFetch({
      [VARIABLES_PATH]: () => jsonResponse(catalogVariablesEnvelope()),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    store.dispatch(clearMetadata());
  });

  test("given API v2's metadata then a list's names wait for the variables, then read by label", async () => {
    // Given
    await seedV2ModelCatalog();

    // When
    const { result } = renderHook(() => useNameLabels(), { wrapper: v3Wrapper() });

    // Then
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.forList(undefined, ['snap', 'ssi']).labels(['snap', 'ssi'])).toEqual([
      'SNAP',
      'SSI',
    ]);
  });

  test("given a page that loaded API v1's metadata then the labels are ready at once, from its variables", () => {
    // Given: API v1's metadata, which holds every variable's label.
    seedMetadata({
      countryId: 'us',
      parameters: {},
      variables: { is_tanf_non_cash_eligible: { label: 'Eligibility for TANF non-cash benefit' } },
      regions: [],
      firstYear: 2025,
      lastYear: 2027,
    });

    // When
    const { result } = renderHook(() => useNameLabels(), { wrapper: v3Wrapper() });

    // Then
    expect(result.current.status).toBe('ready');
    expect(
      result.current
        .forList(undefined, ['is_tanf_non_cash_eligible'])
        .label('is_tanf_non_cash_eligible')
    ).toBe('Eligibility for TANF non-cash benefit');
    expect(requestsTo(fetchStub, VARIABLES_PATH)).toHaveLength(0);
  });
});
