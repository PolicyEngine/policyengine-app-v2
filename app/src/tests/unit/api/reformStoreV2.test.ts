import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPublicApiClient } from '@/api/publicApi/client';
import {
  ApiReformStore,
  ApiV2ReformStore,
  createV2ReformPolicy,
  getReformStore,
  LocalStorageReformStore,
  parametersFromV2Policy,
  V2CatalogUnavailableError,
  v2ParameterValueInputs,
} from '@/api/reformStore';
import { FOREVER } from '@/constants';
import { provisionsFromPolicy } from '@/libs/flagship/reportProvenance';
import {
  TEST_TAX_BENEFIT_MODEL_ID as V2_MODEL_ID,
  TEST_POLICYENGINE_VERSION as V2_POLICYENGINE_VERSION,
} from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import {
  jsonResponse,
  requestsSent,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  ASSOCIATION_IDS,
  createTestApiContext,
  fetchCall,
  itemResponse,
  okResponse,
  pageResponse,
  policyItem,
  TEST_API_BASE,
} from '@/tests/fixtures/api/v2UserMocks';
import { REMOVED_US_PARAMETER } from '@/tests/fixtures/libs/flagship/missingParametersMocks';
import {
  CPI_GROWTH_SETTINGS,
  CPI_INDEXING,
  INDEXED_CHANGE_BY_YEAR,
  INDEXED_PARAMETERS,
  INDEXED_POLICY_METADATA,
  INTERRUPTED_CHANGE_BY_YEAR,
  RESUMED_CHANGE,
  STANDARD_DEDUCTION_PATH,
} from '@/tests/fixtures/libs/flagship/storedPolicyValueMocks';
import type { Reform } from '@/types/ingredients/Reform';
import type { V2CatalogReference } from '@/types/metadata';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

const CTC_AMOUNT = 'gov.irs.credits.ctc.amount.base[0].amount';
const CTC_PHASE_OUT = 'gov.irs.credits.ctc.phase_out.threshold';

const V2_POLICY_ID = 'a1b2c3d4-0000-4000-8000-000000000001';
const REPLACEMENT_V2_POLICY_ID = 'a1b2c3d4-0000-4000-8000-000000000002';
const LEGACY_ONLY_POLICY_ID = 95762;

/** The API v1 route that creates a policy, which nothing on the API v2 routes may call. */
const V1_POLICY_ROUTE = '/us/policy';

const V2_PARAMETER_IDS = {
  CTC_AMOUNT: 'c0000000-0000-4000-8000-000000000001',
  CTC_PHASE_OUT: 'c0000000-0000-4000-8000-000000000002',
};

const CATALOG: V2CatalogReference = {
  policyengineVersion: V2_POLICYENGINE_VERSION,
  taxBenefitModelId: V2_MODEL_ID,
};

/** Each parameter's catalog ID, as the on-demand loads record them. */
const PARAMETER_IDS: Record<string, string> = {
  [CTC_AMOUNT]: V2_PARAMETER_IDS.CTC_AMOUNT,
  [CTC_PHASE_OUT]: V2_PARAMETER_IDS.CTC_PHASE_OUT,
};

/** Resolves catalog IDs as the store's caller does: loading them, then reading them. */
const resolveParameterIds = vi.fn(async (_countryId: string, names: readonly string[]) =>
  Object.fromEntries(
    names.filter((name) => PARAMETER_IDS[name]).map((name) => [name, PARAMETER_IDS[name]])
  )
);

const REFORM_INPUT: Omit<Reform, 'id' | 'createdAt' | 'updatedAt'> = {
  countryId: 'us',
  label: 'CTC to $3,600',
  parameters: [
    {
      name: CTC_AMOUNT,
      values: [{ startDate: '2026-01-01', endDate: FOREVER, value: 3600 }],
    },
  ],
  baseline: 'current-law',
  provenance: { source: 'manual' },
};

/** The v2 policy as GET /v2/policies/{id} returns it. */
function v2Policy(policyId = V2_POLICY_ID) {
  return {
    id: policyId,
    country_id: 'us',
    tax_benefit_model_id: V2_MODEL_ID,
    created_at: '2026-10-20T10:00:00Z',
    updated_at: '2026-10-20T10:00:00Z',
    parameter_values: [
      {
        id: 'b0000000-0000-4000-8000-000000000001',
        parameter_id: V2_PARAMETER_IDS.CTC_AMOUNT,
        parameter_name: CTC_AMOUNT,
        value: 3600,
        start_date: '2026-01-01T00:00:00Z',
        end_date: '2100-12-31T00:00:00Z',
      },
      {
        id: 'b0000000-0000-4000-8000-000000000002',
        parameter_id: V2_PARAMETER_IDS.CTC_PHASE_OUT,
        parameter_name: CTC_PHASE_OUT,
        value: 'Infinity',
        start_date: '2027-01-01T00:00:00Z',
        end_date: null,
      },
      {
        id: 'b0000000-0000-4000-8000-000000000003',
        parameter_id: V2_PARAMETER_IDS.CTC_PHASE_OUT,
        parameter_name: CTC_PHASE_OUT,
        value: 400000,
        start_date: '2026-01-01T00:00:00Z',
        end_date: '2026-12-31T00:00:00Z',
      },
    ],
  };
}

const V2_REFORM_ROW = policyItem({
  id: ASSOCIATION_IDS.REFORM,
  policy_id: V2_POLICY_ID,
  legacy_policy_id: null,
  name: 'CTC to $3,600',
  baseline: 'current-law',
  provenance: { source: 'manual', ref: null, confidence: null },
});

function v2Store(catalog: V2CatalogReference | null = CATALOG) {
  const { fetchMock, context } = createTestApiContext('us');
  const createPolicy = vi.fn().mockResolvedValue(V2_POLICY_ID);
  const fetchV2Policy = vi.fn().mockResolvedValue(v2Policy());
  const fetchPolicy = vi.fn().mockResolvedValue({
    policy_json: { [CTC_AMOUNT]: { '2026-01-01.2100-12-31': 3000 } },
    missing_parameters: [],
  });
  const store = new ApiV2ReformStore(context, {
    getV2Catalog: () => catalog,
    resolveParameterIds,
    createV2Policy: createPolicy,
    fetchV2Policy,
    fetchPolicy,
  });
  return { store, fetchMock, createPolicy, fetchV2Policy, fetchPolicy };
}

describe('createV2ReformPolicy', () => {
  it('given parameters then POST /v2/policies names catalog UUIDs at UTC midnight', async () => {
    // Given
    const fetchMock = vi.fn().mockResolvedValue(okResponse({ item: v2Policy() }, 201));
    const client = createPublicApiClient({
      baseUrl: TEST_API_BASE,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    const parameters = [
      ...REFORM_INPUT.parameters,
      {
        name: CTC_PHASE_OUT,
        values: [{ startDate: '2027-01-01', endDate: FOREVER, value: Infinity }],
      },
    ];

    // When
    const policyId = await createV2ReformPolicy(
      'us',
      parameters,
      CATALOG,
      PARAMETER_IDS,
      undefined,
      client
    );

    // Then
    expect(policyId).toBe(V2_POLICY_ID);
    const request = fetchMock.mock.calls[0][0] as Request;
    const url = new URL(request.url);
    expect(request.method).toBe('POST');
    expect(url.pathname).toBe('/v2/policies');
    expect(url.searchParams.get('country_id')).toBe('us');
    expect(url.searchParams.get('policyengine_version')).toBe(V2_POLICYENGINE_VERSION);
    expect(await request.json()).toEqual({
      country_id: 'us',
      tax_benefit_model_id: V2_MODEL_ID,
      parameter_values: [
        {
          parameter_id: V2_PARAMETER_IDS.CTC_AMOUNT,
          value: 3600,
          start_date: '2026-01-01T00:00:00Z',
          end_date: '2100-12-31T00:00:00Z',
        },
        {
          parameter_id: V2_PARAMETER_IDS.CTC_PHASE_OUT,
          value: 'Infinity',
          start_date: '2027-01-01T00:00:00Z',
          end_date: '2100-12-31T00:00:00Z',
        },
      ],
    });
  });

  it('given a parameter the catalog lacks then nothing is sent', async () => {
    // Given
    const fetchMock = vi.fn();
    const client = createPublicApiClient({
      baseUrl: TEST_API_BASE,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    // When
    const creation = createV2ReformPolicy(
      'us',
      [{ name: 'gov.contrib.unlisted', values: REFORM_INPUT.parameters[0].values }],
      CATALOG,
      PARAMETER_IDS,
      undefined,
      client
    );

    // Then
    await expect(creation).rejects.toThrow('gov.contrib.unlisted');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('parametersFromV2Policy', () => {
  it('given a v2 policy then each parameter lists its dated values, oldest first', () => {
    expect(parametersFromV2Policy(v2Policy())).toEqual([
      {
        name: CTC_AMOUNT,
        values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 3600 }],
      },
      {
        name: CTC_PHASE_OUT,
        values: [
          { startDate: '2026-01-01', endDate: '2026-12-31', value: 400000 },
          { startDate: '2027-01-01', endDate: FOREVER, value: 'Infinity' },
        ],
      },
    ]);
  });
});

describe('an indexed value in a v2 policy', () => {
  /** The API's types gain `indexing` when API v2 stores it (task 2.6 · 18 of the core API project). */
  const indexedPolicy = (indexing: unknown = CPI_INDEXING) => ({
    parameter_values: [
      {
        ...v2Policy().parameter_values[0],
        parameter_name: STANDARD_DEDUCTION_PATH,
        value: 18000,
        end_date: null,
        indexing,
      },
    ],
  });

  it('reads an indexed API v2 value', () => {
    // When
    const parameters = parametersFromV2Policy(indexedPolicy());

    // Then
    expect(parameters).toEqual(INDEXED_PARAMETERS);
    expect(provisionsFromPolicy({ parameters }, INDEXED_POLICY_METADATA, '2028')).toEqual([
      expect.objectContaining({
        value: 19050,
        intervals: INDEXED_CHANGE_BY_YEAR,
        ...CPI_GROWTH_SETTINGS,
      }),
    ]);
  });

  it('reads an indexed API v2 value that another value interrupts, as core stores it', () => {
    // Given
    const [stored] = indexedPolicy().parameter_values;
    const policy = {
      parameter_values: [
        { ...stored, end_date: '2027-12-31T00:00:00Z' },
        {
          ...stored,
          value: 20000,
          indexing: null,
          start_date: '2028-01-01T00:00:00Z',
          end_date: '2028-12-31T00:00:00Z',
        },
        { ...stored, indexing: RESUMED_CHANGE.indexing, start_date: '2029-01-01T00:00:00Z' },
      ],
    };

    // When
    const parameters = parametersFromV2Policy(policy);

    // Then
    expect(provisionsFromPolicy({ parameters }, INDEXED_POLICY_METADATA, '2029')[0]).toMatchObject({
      value: 19800,
      intervals: INTERRUPTED_CHANGE_BY_YEAR,
    });
  });

  it('given a null indexing then the value is a plain one', () => {
    expect(parametersFromV2Policy(indexedPolicy(null))).toEqual([
      {
        name: STANDARD_DEDUCTION_PATH,
        values: [{ startDate: '2026-01-01', endDate: FOREVER, value: 18000 }],
      },
    ]);
  });

  it('given indexing in an unknown form then the policy cannot be read', () => {
    expect(() => parametersFromV2Policy(indexedPolicy({ grow_from: 'previous_value' }))).toThrow(
      'Cannot read how a value is indexed'
    );
  });

  it('keeps the indexing of a value it read when it writes it again', () => {
    // When
    const [sent] = v2ParameterValueInputs(
      parametersFromV2Policy(indexedPolicy()),
      { [STANDARD_DEDUCTION_PATH]: V2_PARAMETER_IDS.CTC_AMOUNT },
      INDEXED_POLICY_METADATA,
      (name) => `${name} is missing`
    );

    // Then
    expect(sent).toEqual({
      parameter_id: V2_PARAMETER_IDS.CTC_AMOUNT,
      value: 18000,
      start_date: '2026-01-01T00:00:00Z',
      end_date: `${FOREVER}T00:00:00Z`,
      indexing: CPI_INDEXING,
    });
  });
});

describe('the values a v2 policy sends and reads', () => {
  it('given a stored value that is not a parameter value then reading the policy fails, naming the parameter', () => {
    const policy = v2Policy();
    delete (policy.parameter_values[0] as { value?: unknown }).value;

    expect(() => parametersFromV2Policy(policy)).toThrow(CTC_AMOUNT);
  });

  it('given a value that is not finite JSON then the policy is not sent, naming the parameter', async () => {
    // Given
    const fetchMock = vi.fn();
    const client = createPublicApiClient({
      baseUrl: TEST_API_BASE,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    const parameters = [
      {
        name: CTC_AMOUNT,
        values: [{ startDate: '2026-01-01', endDate: FOREVER, value: Number.NaN }],
      },
    ];

    // When
    const creating = createV2ReformPolicy(
      'us',
      parameters,
      CATALOG,
      PARAMETER_IDS,
      undefined,
      client
    );

    // Then
    await expect(creating).rejects.toThrow(CTC_AMOUNT);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('ApiV2ReformStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('given a reform then its parameters become a v2 policy and the row links policy_id', async () => {
    // Given
    const { store, fetchMock, createPolicy } = v2Store();
    fetchMock.mockResolvedValue(itemResponse(V2_REFORM_ROW, 201));

    // When
    const created = await store.create(REFORM_INPUT);

    // Then
    expect(resolveParameterIds).toHaveBeenCalledWith('us', [CTC_AMOUNT]);
    expect(createPolicy).toHaveBeenCalledWith(
      'us',
      REFORM_INPUT.parameters,
      CATALOG,
      { [CTC_AMOUNT]: V2_PARAMETER_IDS.CTC_AMOUNT },
      undefined
    );
    const call = fetchCall(fetchMock);
    expect(call.path).toBe('/v2/user-policies');
    expect(call.body).toEqual({
      country_id: 'us',
      policy_id: V2_POLICY_ID,
      name: 'CTC to $3,600',
      baseline: 'current-law',
      provenance: { source: 'manual', ref: null, confidence: null },
    });
    expect(created).toMatchObject({
      id: ASSOCIATION_IDS.REFORM,
      policyId: null,
      v2PolicyId: V2_POLICY_ID,
      parameters: REFORM_INPUT.parameters,
    });
  });

  it('given a reform already on a v2 policy then no new policy is created', async () => {
    // Given
    const { store, fetchMock, createPolicy } = v2Store();
    fetchMock.mockResolvedValue(itemResponse(V2_REFORM_ROW, 201));

    // When
    await store.create({ ...REFORM_INPUT, v2PolicyId: V2_POLICY_ID });

    // Then
    expect(createPolicy).not.toHaveBeenCalled();
    expect(fetchCall(fetchMock).body.policy_id).toBe(V2_POLICY_ID);
  });

  it('given no v2 catalog loaded then saving fails before any request', async () => {
    // Given
    const { store, fetchMock, createPolicy } = v2Store(null);

    // When
    const creation = store.create(REFORM_INPUT);

    // Then
    await expect(creation).rejects.toThrow('model');
    expect(createPolicy).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('given saved rows then v2 rows read their policy and v1-only rows read the v1 policy', async () => {
    // Given
    const { store, fetchMock, fetchV2Policy, fetchPolicy } = v2Store();
    const legacyRow = policyItem({
      id: '66666666-6666-4666-8666-666666666666',
      policy_id: null,
      legacy_policy_id: LEGACY_ONLY_POLICY_ID,
      provenance: { source: 'bill', ref: 'HR-1', confidence: null },
      updated_at: '2026-10-01T00:00:00+00:00',
    });
    fetchMock.mockResolvedValue(
      pageResponse([
        V2_REFORM_ROW,
        legacyRow,
        policyItem({ id: 'legacy-builder', provenance: null }),
      ])
    );

    // When
    const reforms = await store.findMine('us');

    // Then
    expect(fetchV2Policy).toHaveBeenCalledWith('us', V2_POLICY_ID);
    expect(fetchPolicy).toHaveBeenCalledWith('us', String(LEGACY_ONLY_POLICY_ID));
    // Each kind of policy in its own field: a v2 UUID, or a v1 numeric ID.
    expect(reforms.map((reform) => [reform.id, reform.v2PolicyId, reform.policyId])).toEqual([
      [ASSOCIATION_IDS.REFORM, V2_POLICY_ID, null],
      [legacyRow.id, null, String(LEGACY_ONLY_POLICY_ID)],
    ]);
    expect(reforms[0].parameters).toEqual(parametersFromV2Policy(v2Policy()));
    expect(reforms[1].parameters).toEqual([
      {
        name: CTC_AMOUNT,
        values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 3000 }],
      },
    ]);
  });

  it('given a v1-only row whose policy sets parameters the model no longer has then the reform names them', async () => {
    // Given
    const { store, fetchMock, fetchPolicy } = v2Store();
    const legacyRow = policyItem({
      id: '77777777-7777-4777-8777-777777777777',
      policy_id: null,
      legacy_policy_id: LEGACY_ONLY_POLICY_ID,
      provenance: { source: 'manual', ref: null, confidence: null },
    });
    fetchPolicy.mockResolvedValue({
      policy_json: { [CTC_AMOUNT]: { '2026-01-01.2100-12-31': 3000 } },
      missing_parameters: ['gov.irs.credits.removed_credit.amount'],
    });
    fetchMock.mockResolvedValue(pageResponse([legacyRow]));

    // When
    const reforms = await store.findMine('us');

    // Then
    expect(reforms.map((reform) => reform.missingParameters)).toEqual([
      ['gov.irs.credits.removed_credit.amount'],
    ]);
  });

  it('given a v2 row whose policy sets parameters the model no longer has then the reform names them', async () => {
    // Given
    const { store, fetchMock, fetchV2Policy, fetchPolicy } = v2Store();
    fetchV2Policy.mockResolvedValue({ ...v2Policy(), missing_parameters: [REMOVED_US_PARAMETER] });
    fetchMock.mockResolvedValue(pageResponse([V2_REFORM_ROW]));

    // When
    const reforms = await store.findMine('us');

    // Then
    expect(reforms.map((reform) => reform.missingParameters)).toEqual([[REMOVED_US_PARAMETER]]);
    expect(fetchPolicy).not.toHaveBeenCalled();
  });

  it('given a v2 row whose policy the API could not check then no parameter is named missing', async () => {
    // Given: null missing_parameters means the catalog was not published, so nothing was checked
    const { store, fetchMock, fetchV2Policy } = v2Store();
    fetchV2Policy.mockResolvedValue({ ...v2Policy(), missing_parameters: null });
    fetchMock.mockResolvedValue(pageResponse([V2_REFORM_ROW]));

    // When
    const [reform] = await store.findMine('us');

    // Then
    expect(reform.missingParameters).toBeUndefined();
  });

  it('given a row whose policy fails to load then it is listed without its changes', async () => {
    // Given
    const { store, fetchMock, fetchV2Policy } = v2Store();
    fetchV2Policy.mockRejectedValue(new Error('Policy not found'));
    fetchMock.mockResolvedValue(pageResponse([V2_REFORM_ROW]));

    // When
    const [reform] = await store.findMine('us');

    // Then
    expect(reform.parametersUnavailable).toBe(true);
    expect(reform.parameters).toEqual([]);
  });

  it('given changed parameters then a new v2 policy is created and the row is repointed', async () => {
    // Given
    const { store, fetchMock, createPolicy } = v2Store();
    createPolicy.mockResolvedValue(REPLACEMENT_V2_POLICY_ID);
    fetchMock.mockResolvedValue(
      itemResponse({ ...V2_REFORM_ROW, policy_id: REPLACEMENT_V2_POLICY_ID })
    );
    const changed = [
      { name: CTC_AMOUNT, values: [{ startDate: '2026-01-01', endDate: FOREVER, value: 4000 }] },
    ];

    // When
    const updated = await store.update(ASSOCIATION_IDS.REFORM, {
      parameters: changed,
      label: 'CTC to $4,000',
    });

    // Then
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('PATCH');
    expect(call.path).toBe(`/v2/user-policies/${ASSOCIATION_IDS.REFORM}`);
    expect(call.body).toEqual({ name: 'CTC to $4,000', policy_id: REPLACEMENT_V2_POLICY_ID });
    expect(updated.v2PolicyId).toBe(REPLACEMENT_V2_POLICY_ID);
    expect(updated.parameters).toEqual(changed);
  });

  it('given only a new name then only the name is patched', async () => {
    // Given
    const { store, fetchMock, createPolicy } = v2Store();
    fetchMock.mockResolvedValue(itemResponse({ ...V2_REFORM_ROW, name: 'Renamed' }));

    // When
    await store.update(ASSOCIATION_IDS.REFORM, { label: 'Renamed' });

    // Then
    expect(createPolicy).not.toHaveBeenCalled();
    expect(fetchCall(fetchMock).body).toEqual({ name: 'Renamed' });
  });

  it('given a reform when archived then only archived is patched and the reform reads as archived', async () => {
    // Given
    const { store, fetchMock, createPolicy } = v2Store();
    fetchMock.mockResolvedValue(itemResponse({ ...V2_REFORM_ROW, archived: true }));

    // When
    const archived = await store.update(ASSOCIATION_IDS.REFORM, { archived: true });

    // Then
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('PATCH');
    expect(call.path).toBe(`/v2/user-policies/${ASSOCIATION_IDS.REFORM}`);
    expect(call.body).toEqual({ archived: true });
    expect(createPolicy).not.toHaveBeenCalled();
    expect(archived).toMatchObject({ archived: true, v2PolicyId: V2_POLICY_ID });
  });

  it('given a reform whose policy cannot be read when archived then the archive succeeds and the reform reads without its changes', async () => {
    // Given
    const { store, fetchMock, fetchV2Policy } = v2Store();
    fetchMock.mockResolvedValue(itemResponse({ ...V2_REFORM_ROW, archived: true }));
    fetchV2Policy.mockRejectedValue(new Error('Policy not found'));

    // When
    const archived = await store.update(ASSOCIATION_IDS.REFORM, { archived: true });

    // Then
    expect(fetchCall(fetchMock).body).toEqual({ archived: true });
    expect(archived).toMatchObject({
      id: ASSOCIATION_IDS.REFORM,
      archived: true,
      parameters: [],
      parametersUnavailable: true,
    });
  });

  it('given archived and not archived rows when listed then only the archived one reads as archived', async () => {
    // Given
    const { store, fetchMock } = v2Store();
    const archivedRow = policyItem({
      ...V2_REFORM_ROW,
      id: '88888888-8888-4888-8888-888888888888',
      archived: true,
    });
    fetchMock.mockResolvedValue(pageResponse([{ ...V2_REFORM_ROW, archived: false }, archivedRow]));

    // When
    const reforms = await store.findMine('us');

    // Then
    const archivedById = Object.fromEntries(
      reforms.map((reform) => [reform.id, reform.archived === true])
    );
    expect(archivedById).toEqual({ [ASSOCIATION_IDS.REFORM]: false, [archivedRow.id]: true });
  });

  it.each([true, false])(
    'given a saved reform with archived %s then isArchived answers it from its row alone, without its policy',
    async (archived) => {
      // Given
      const { store, fetchMock, fetchV2Policy } = v2Store();
      fetchMock.mockResolvedValue(itemResponse({ ...V2_REFORM_ROW, archived }));

      // When
      const answer = await store.isArchived(ASSOCIATION_IDS.REFORM);

      // Then
      expect(answer).toBe(archived);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchV2Policy).not.toHaveBeenCalled();
    }
  );

  it('given the store then it offers no way to delete a reform', () => {
    // Given
    const { store } = v2Store();

    // Then
    expect('delete' in store).toBe(false);
  });
});

describe('getReformStore', () => {
  it('given an account then the routes decide between the v1 and v2 stores', () => {
    const { context } = createTestApiContext('us');

    expect(getReformStore(context, {}, 'v1')).toBeInstanceOf(ApiReformStore);
    expect(getReformStore(context, {}, 'v2')).toBeInstanceOf(ApiV2ReformStore);
  });

  it('given no account then reforms stay in this browser on either routes', () => {
    expect(getReformStore(null, {}, 'v1')).toBeInstanceOf(LocalStorageReformStore);
    expect(getReformStore(null, {}, 'v2')).toBeInstanceOf(LocalStorageReformStore);
  });

  it('given no account on the v2 routes then reforms kept in this browser are saved as v2 policies', async () => {
    // Given
    localStorage.clear();
    const createV2Policy = vi.fn().mockResolvedValue(V2_POLICY_ID);
    const materializePolicy = vi.fn().mockResolvedValue(LEGACY_ONLY_POLICY_ID);
    const store = getReformStore(
      null,
      { getV2Catalog: () => CATALOG, resolveParameterIds, createV2Policy, materializePolicy },
      'v2'
    );

    // When
    const created = await store.create(REFORM_INPUT);

    // Then
    expect(materializePolicy).not.toHaveBeenCalled();
    expect(created).toMatchObject({ policyId: null, v2PolicyId: V2_POLICY_ID });
  });

  it("given no routes then the store follows V3_API_ROUTES, here 'v1'", () => {
    const { context } = createTestApiContext('us');

    expect(getReformStore(context)).toBeInstanceOf(ApiReformStore);
  });
});

describe('LocalStorageReformStore on the v2 routes', () => {
  /** The v2 policies POST /v2/policies answers, in order: the first save's, then a change's. */
  let createdPolicyIds: string[];
  let fetchStub: ReturnType<typeof stubPublicApiFetch>;

  /** The store a session without an account uses after the switch, with nothing stubbed but fetch. */
  function browserV2Store(
    catalog: V2CatalogReference | null = CATALOG,
    options: {
      fetchV2Policy?: ReturnType<typeof vi.fn>;
      fetchPolicy?: ReturnType<typeof vi.fn>;
    } = {}
  ) {
    return new LocalStorageReformStore(
      { getV2Catalog: () => catalog, resolveParameterIds, ...options },
      'v2'
    );
  }

  beforeEach(() => {
    localStorage.clear();
    createdPolicyIds = [V2_POLICY_ID, REPLACEMENT_V2_POLICY_ID];
    fetchStub = stubPublicApiFetch({
      '/v2/policies': () =>
        jsonResponse(
          { status: 'ok', message: null, result: { item: v2Policy(createdPolicyIds.shift()) } },
          201
        ),
      // Answered as API v1 would, so a request here shows in the requests sent, not as a failure.
      [V1_POLICY_ROUTE]: () =>
        jsonResponse({ status: 'ok', message: null, result: { policy_id: LEGACY_ONLY_POLICY_ID } }),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('given a reform when saved then its parameters become a v2 policy and nothing goes to the v1 policy route', async () => {
    // Given
    const store = browserV2Store();

    // When
    const created = await store.create(REFORM_INPUT);

    // Then
    expect(requestsSent(fetchStub)).toEqual(['POST /v2/policies']);
    expect(created).toMatchObject({ policyId: null, v2PolicyId: V2_POLICY_ID });
    expect(await store.findById(created.id!)).toMatchObject({
      policyId: null,
      v2PolicyId: V2_POLICY_ID,
      parameters: REFORM_INPUT.parameters,
    });
  });

  it('given a saved reform when its parameters change then it points at a new v2 policy and nothing goes to the v1 policy route', async () => {
    // Given
    const store = browserV2Store();
    const created = await store.create(REFORM_INPUT);
    fetchStub.mockClear();
    const changed = [
      { name: CTC_AMOUNT, values: [{ startDate: '2026-01-01', endDate: FOREVER, value: 4000 }] },
    ];

    // When
    const updated = await store.update(created.id!, { parameters: changed });

    // Then
    expect(requestsSent(fetchStub)).toEqual(['POST /v2/policies']);
    expect(updated).toMatchObject({ policyId: null, v2PolicyId: REPLACEMENT_V2_POLICY_ID });
    expect(await store.findById(created.id!)).toMatchObject({
      v2PolicyId: REPLACEMENT_V2_POLICY_ID,
      parameters: changed,
    });
  });

  it('given a saved reform when renamed then nothing is sent and both policy IDs stay', async () => {
    // Given
    const store = browserV2Store();
    const created = await store.create(REFORM_INPUT);
    fetchStub.mockClear();

    // When
    const renamed = await store.update(created.id!, { label: 'Renamed' });

    // Then
    expect(requestsSent(fetchStub)).toEqual([]);
    expect(renamed).toMatchObject({ label: 'Renamed', policyId: null, v2PolicyId: V2_POLICY_ID });
  });

  it('given a saved reform when archived then nothing is sent and it reads as archived on the same policy', async () => {
    // Given
    const store = browserV2Store();
    const created = await store.create(REFORM_INPUT);
    fetchStub.mockClear();

    // When
    await store.update(created.id!, { archived: true });
    const archived = await store.findById(created.id!);

    // Then
    expect(requestsSent(fetchStub)).toEqual([]);
    expect(archived).toMatchObject({ archived: true, v2PolicyId: V2_POLICY_ID });
  });

  it('given a reform already on a v2 policy when saved then no policy is made', async () => {
    // Given
    const store = browserV2Store();

    // When
    const created = await store.create({ ...REFORM_INPUT, v2PolicyId: REPLACEMENT_V2_POLICY_ID });

    // Then
    expect(requestsSent(fetchStub)).toEqual([]);
    expect(created).toMatchObject({ policyId: null, v2PolicyId: REPLACEMENT_V2_POLICY_ID });
  });

  it('given no v2 catalog loaded when saved then the save fails before any request and nothing is stored', async () => {
    // Given
    const store = browserV2Store(null);

    // When
    const creation = store.create(REFORM_INPUT);

    // Then
    await expect(creation).rejects.toBeInstanceOf(V2CatalogUnavailableError);
    expect(requestsSent(fetchStub)).toEqual([]);
    expect(await store.findMine()).toEqual([]);
  });

  it('given a saved reform whose v2 policy sets parameters the model no longer has when listed or read then it names them', async () => {
    // Given
    const fetchV2Policy = vi
      .fn()
      .mockResolvedValue({ ...v2Policy(), missing_parameters: [REMOVED_US_PARAMETER] });
    const fetchPolicy = vi.fn();
    const store = browserV2Store(CATALOG, { fetchV2Policy, fetchPolicy });
    const created = await store.create(REFORM_INPUT);

    // When
    const [listed] = await store.findMine('us');
    const read = await store.findById(created.id!);

    // Then
    expect(fetchV2Policy).toHaveBeenCalledWith('us', V2_POLICY_ID);
    expect(listed.missingParameters).toEqual([REMOVED_US_PARAMETER]);
    expect(read?.missingParameters).toEqual([REMOVED_US_PARAMETER]);
    expect(listed.parameters).toEqual(REFORM_INPUT.parameters);
    expect(fetchPolicy).not.toHaveBeenCalled();
  });

  it('given a saved reform whose v2 policy the API could not check when listed then no parameter is named missing', async () => {
    // Given
    const fetchV2Policy = vi.fn().mockResolvedValue({ ...v2Policy(), missing_parameters: null });
    const store = browserV2Store(CATALOG, { fetchV2Policy });
    await store.create(REFORM_INPUT);

    // When
    const [listed] = await store.findMine('us');

    // Then
    expect(fetchV2Policy).toHaveBeenCalledWith('us', V2_POLICY_ID);
    expect(listed.missingParameters).toBeUndefined();
  });

  it('given a saved reform whose v2 policy cannot be read when listed then it lists as saved', async () => {
    // Given
    const fetchV2Policy = vi.fn().mockRejectedValue(new Error('Policy not found'));
    const store = browserV2Store(CATALOG, { fetchV2Policy });
    await store.create(REFORM_INPUT);

    // When
    const [listed] = await store.findMine('us');

    // Then
    expect(fetchV2Policy).toHaveBeenCalledWith('us', V2_POLICY_ID);
    expect(listed.missingParameters).toBeUndefined();
    expect(listed.parameters).toEqual(REFORM_INPUT.parameters);
  });

  it('given a reform saved before the switch on a v1 policy when listed then its v1 policy is not read', async () => {
    // Given: saved on the v1 routes, listed after the switch
    const materializePolicy = vi.fn().mockResolvedValue(LEGACY_ONLY_POLICY_ID);
    await new LocalStorageReformStore({ materializePolicy }, 'v1').create(REFORM_INPUT);
    const fetchV2Policy = vi.fn();
    const fetchPolicy = vi.fn();
    const store = browserV2Store(CATALOG, { fetchV2Policy, fetchPolicy });

    // When
    const [listed] = await store.findMine('us');

    // Then
    expect(fetchPolicy).not.toHaveBeenCalled();
    expect(fetchV2Policy).not.toHaveBeenCalled();
    expect(listed).toMatchObject({
      policyId: String(LEGACY_ONLY_POLICY_ID),
      parameters: REFORM_INPUT.parameters,
    });
  });

  it('given a reform saved before the switch on a v1 policy when its parameters change then it holds only its new v2 policy', async () => {
    // Given
    const materializePolicy = vi.fn().mockResolvedValue(LEGACY_ONLY_POLICY_ID);
    const saved = await new LocalStorageReformStore({ materializePolicy }, 'v1').create(
      REFORM_INPUT
    );
    const store = browserV2Store();
    const changed = [
      { name: CTC_AMOUNT, values: [{ startDate: '2026-01-01', endDate: FOREVER, value: 4000 }] },
    ];

    // When
    const updated = await store.update(saved.id!, { parameters: changed });

    // Then
    expect(requestsSent(fetchStub)).toEqual(['POST /v2/policies']);
    expect(updated).toMatchObject({ policyId: null, v2PolicyId: V2_POLICY_ID });
    expect(await store.findById(saved.id!)).toMatchObject({
      policyId: null,
      v2PolicyId: V2_POLICY_ID,
      parameters: changed,
    });
  });

  it('given a reform saved before the switch on a v1 policy when renamed then it keeps its v1 policy and nothing is sent', async () => {
    // Given
    const materializePolicy = vi.fn().mockResolvedValue(LEGACY_ONLY_POLICY_ID);
    const saved = await new LocalStorageReformStore({ materializePolicy }, 'v1').create(
      REFORM_INPUT
    );
    const store = browserV2Store();

    // When
    const renamed = await store.update(saved.id!, { label: 'Renamed' });

    // Then
    expect(requestsSent(fetchStub)).toEqual([]);
    expect(renamed).toMatchObject({ label: 'Renamed', policyId: String(LEGACY_ONLY_POLICY_ID) });
    expect(renamed.v2PolicyId).toBeUndefined();
  });
});
