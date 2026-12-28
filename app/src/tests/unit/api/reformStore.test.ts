import { beforeEach, describe, expect, it, vi } from 'vitest';
import { convertParametersToPolicyJson } from '@/adapters/conversionHelpers';
import {
  ApiReformStore,
  getReformStore,
  LocalStorageReformStore,
  parametersFromPolicyJson,
  ReformNotFoundError,
} from '@/api/reformStore';
import { FOREVER } from '@/constants';
import { provisionsFromPolicy } from '@/libs/flagship/reportProvenance';
import { provisionPeriods } from '@/libs/flagship/runReport';
import { MAX_STORE_NAME_LENGTH } from '@/libs/flagship/storeText';
import {
  ASSOCIATION_IDS,
  createTestApiContext,
  fetchCall,
  itemResponse,
  pageResponse,
  policyItem,
} from '@/tests/fixtures/api/v2UserMocks';
import { REMOVED_COUNTRY_AS_COUNTRY_ID } from '@/tests/fixtures/libs/countriesMocks';
import {
  REMOVED_US_PARAMETER,
  v1PolicyContent,
} from '@/tests/fixtures/libs/flagship/missingParametersMocks';
import { KEPT_PARAMETER_CHANGE } from '@/tests/fixtures/libs/flagship/missingParameterTransferMocks';
import {
  CPI_GROWTH_SETTINGS,
  CPI_INDEXING,
  INDEXED_CHANGE_BY_YEAR,
  INDEXED_PARAMETERS,
  INDEXED_POLICY_JSON,
  INDEXED_POLICY_METADATA,
  INTERRUPTED_CHANGE_BY_YEAR,
  INTERRUPTED_POLICY_JSON,
  RESUMED_CHANGE,
  STANDARD_DEDUCTION_PATH,
} from '@/tests/fixtures/libs/flagship/storedPolicyValueMocks';
import type { Reform } from '@/types/ingredients/Reform';

const mockReformInput: Omit<Reform, 'id' | 'createdAt' | 'updatedAt'> = {
  countryId: 'us',
  label: 'CTC to $3,600 for children under 6',
  parameters: [
    {
      name: 'gov.irs.credits.ctc.amount.base[0]',
      values: [{ startDate: '2026-01-01', endDate: '2026-12-31', value: 3600 }],
    },
  ],
  baseline: 'current-law',
  provenance: { source: 'chat', ref: 'session-1', confidence: 'exact' },
};

const MATERIALIZED_POLICY_ID = 95762;
const REPLACEMENT_POLICY_ID = 95800;

const POLICY_JSON = {
  'gov.irs.credits.ctc.amount.base[0]': { '2026-01-01.2026-12-31': 3600 },
};

function apiReformStore(countryId: 'us' | 'uk' = 'us') {
  const { fetchMock, context } = createTestApiContext(countryId);
  const materializePolicy = vi.fn().mockResolvedValue(MATERIALIZED_POLICY_ID);
  const fetchPolicy = vi.fn().mockResolvedValue(v1PolicyContent(POLICY_JSON));
  const store = new ApiReformStore(context, { materializePolicy, fetchPolicy });
  return { store, fetchMock, materializePolicy, fetchPolicy };
}

const reformRow = policyItem({
  id: ASSOCIATION_IDS.REFORM,
  legacy_policy_id: MATERIALIZED_POLICY_ID,
  name: 'CTC to $3,600 for children under 6',
  baseline: 'current-law',
  provenance: { source: 'chat', ref: 'session-1', confidence: 'exact' },
});

describe('ApiReformStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('given a reform, when created, then its parameters become a v1 policy and the row links to it', async () => {
    // Given
    const { store, fetchMock, materializePolicy } = apiReformStore();
    fetchMock.mockResolvedValue(itemResponse(reformRow, 201));

    // When
    const created = await store.create(mockReformInput);

    // Then
    expect(materializePolicy).toHaveBeenCalledWith('us', mockReformInput.parameters, undefined);
    const call = fetchCall(fetchMock);
    expect(call.path).toBe('/v2/user-policies');
    expect(call.body).toEqual({
      country_id: 'us',
      legacy_policy_id: MATERIALIZED_POLICY_ID,
      name: 'CTC to $3,600 for children under 6',
      baseline: 'current-law',
      provenance: { source: 'chat', ref: 'session-1', confidence: 'exact' },
    });
    expect(created).toMatchObject({
      id: ASSOCIATION_IDS.REFORM,
      policyId: String(MATERIALIZED_POLICY_ID),
      parameters: mockReformInput.parameters,
    });
  });

  it('given parameter metadata, when created, then the policy is typed against it', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext('us');
    const materializePolicy = vi.fn().mockResolvedValue(MATERIALIZED_POLICY_ID);
    const metadata = { 'gov.irs.credits.ctc.amount.base[0]': { type: 'parameter' } } as any;
    const store = new ApiReformStore(context, {
      materializePolicy,
      fetchPolicy: vi.fn().mockResolvedValue(v1PolicyContent(POLICY_JSON)),
      getParameterMetadata: () => metadata,
    });
    fetchMock.mockResolvedValue(itemResponse(reformRow, 201));

    // When
    await store.create(mockReformInput);

    // Then
    expect(materializePolicy).toHaveBeenCalledWith('us', mockReformInput.parameters, metadata);
  });

  it('given a long name, when created, then it is shortened to the account limit', async () => {
    // Given: a bill title longer than the Public API's 255-character name
    const { store, fetchMock } = apiReformStore();
    fetchMock.mockResolvedValue(itemResponse(reformRow, 201));

    // When
    await store.create({ ...mockReformInput, label: 'A'.repeat(300) });

    // Then
    expect(fetchCall(fetchMock).body.name).toHaveLength(MAX_STORE_NAME_LENGTH);
  });

  it('given a reform already materialized, when created, then no new policy is made', async () => {
    // Given
    const { store, fetchMock, materializePolicy } = apiReformStore();
    fetchMock.mockResolvedValue(itemResponse(reformRow, 201));

    // When
    await store.create({ ...mockReformInput, policyId: '42' });

    // Then
    expect(materializePolicy).not.toHaveBeenCalled();
    expect(fetchCall(fetchMock).body.legacy_policy_id).toBe(42);
  });

  it('given saved rows, when listed, then parameters are rebuilt from each v1 policy', async () => {
    // Given
    const { store, fetchMock, fetchPolicy } = apiReformStore();
    fetchMock.mockResolvedValue(
      pageResponse([
        reformRow,
        policyItem({ id: 'v2-only', legacy_policy_id: null }),
        policyItem({ id: 'legacy-builder-policy', provenance: null }),
      ])
    );

    // When
    const reforms = await store.findMine('us');

    // Then
    expect(fetchPolicy).toHaveBeenCalledWith('us', String(MATERIALIZED_POLICY_ID));
    expect(reforms).toHaveLength(1);
    expect(reforms[0].parameters).toEqual(mockReformInput.parameters);
    expect(reforms[0].provenance).toEqual({
      source: 'chat',
      ref: 'session-1',
      confidence: 'exact',
    });
  });

  it('given a policy saved from the legacy builder (no provenance), when read, then it is not a reform', async () => {
    // Given
    const { store, fetchMock } = apiReformStore();
    fetchMock.mockResolvedValue(
      itemResponse(policyItem({ id: ASSOCIATION_IDS.REFORM, provenance: null }))
    );

    // When
    const reform = await store.findById(ASSOCIATION_IDS.REFORM);

    // Then
    expect(reform).toBeNull();
  });

  it('given a reform row without a baseline, when read, then it reads as a current-law reform', async () => {
    // Given
    const { store, fetchMock } = apiReformStore();
    fetchMock.mockResolvedValue(
      itemResponse(
        policyItem({
          id: ASSOCIATION_IDS.REFORM,
          baseline: null,
          provenance: { source: 'manual', ref: null, confidence: null },
        })
      )
    );

    // When
    const reform = await store.findById(ASSOCIATION_IDS.REFORM);

    // Then
    expect(reform?.baseline).toBe('current-law');
    expect(reform?.provenance).toEqual({ source: 'manual' });
  });

  it('given parameter edits, when updated, then a new v1 policy is made and the row repointed', async () => {
    // Given
    const { store, fetchMock, materializePolicy } = apiReformStore();
    materializePolicy.mockResolvedValue(REPLACEMENT_POLICY_ID);
    fetchMock.mockResolvedValue(
      itemResponse({ ...reformRow, name: 'Renamed', legacy_policy_id: REPLACEMENT_POLICY_ID })
    );
    const parameters = [
      {
        name: 'gov.irs.credits.ctc.amount.base[0]',
        values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 4000 }],
      },
    ];

    // When
    const updated = await store.update(ASSOCIATION_IDS.REFORM, { label: 'Renamed', parameters });

    // Then
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('PATCH');
    expect(call.path).toBe(`/v2/user-policies/${ASSOCIATION_IDS.REFORM}`);
    expect(call.body).toEqual({ name: 'Renamed', legacy_policy_id: REPLACEMENT_POLICY_ID });
    expect(updated.parameters).toEqual(parameters);
    expect(updated.policyId).toBe(String(REPLACEMENT_POLICY_ID));
  });

  it('given only a rename, when updated, then no policy is made and only the name is patched', async () => {
    // Given
    const { store, fetchMock, materializePolicy } = apiReformStore();
    fetchMock.mockResolvedValue(itemResponse({ ...reformRow, name: 'Renamed' }));

    // When
    await store.update(ASSOCIATION_IDS.REFORM, { label: 'Renamed' });

    // Then
    expect(materializePolicy).not.toHaveBeenCalled();
    expect(fetchCall(fetchMock).body).toEqual({ name: 'Renamed' });
  });

  it('given a transfer without the parameters the model no longer has, when updated, then only the policy is repointed and the name, baseline and provenance stay', async () => {
    // Given
    const { store, fetchMock, materializePolicy } = apiReformStore();
    materializePolicy.mockResolvedValue(REPLACEMENT_POLICY_ID);
    fetchMock.mockResolvedValue(
      itemResponse({
        ...reformRow,
        baseline: 'current-policy',
        legacy_policy_id: REPLACEMENT_POLICY_ID,
      })
    );

    // When
    const updated = await store.update(ASSOCIATION_IDS.REFORM, {
      parameters: [KEPT_PARAMETER_CHANGE],
    });

    // Then
    expect(fetchCall(fetchMock).body).toEqual({ legacy_policy_id: REPLACEMENT_POLICY_ID });
    expect(updated).toMatchObject({
      label: 'CTC to $3,600 for children under 6',
      baseline: 'current-policy',
      provenance: { source: 'chat', ref: 'session-1', confidence: 'exact' },
      policyId: String(REPLACEMENT_POLICY_ID),
      parameters: [KEPT_PARAMETER_CHANGE],
    });
    expect(updated.missingParameters).toBeUndefined();
  });

  it.each([
    ['read', (store: ApiReformStore, id: string) => store.findById(id)],
    ['renamed', (store: ApiReformStore, id: string) => store.update(id, { label: 'Renamed' })],
    [
      'edited',
      (store: ApiReformStore, id: string) =>
        store.update(id, { parameters: mockReformInput.parameters }),
    ],
    ['archived', (store: ApiReformStore, id: string) => store.update(id, { archived: true })],
  ])(
    'given a reform saved only in this browser, when %s through the API, then it is refused',
    async (_, operate) => {
      // Given
      const local = await new LocalStorageReformStore(
        { materializePolicy: async () => MATERIALIZED_POLICY_ID },
        'v1'
      ).create(mockReformInput);
      const { store, fetchMock, materializePolicy } = apiReformStore();

      // When / Then: refused before any v1 policy is made for it
      await expect(operate(store, local.id!)).rejects.toThrow(
        'This was saved only in this browser, so it cannot be opened here.'
      );
      expect(fetchMock).not.toHaveBeenCalled();
      expect(materializePolicy).not.toHaveBeenCalled();
      expect(await new LocalStorageReformStore({}, 'v1').findById(local.id!)).not.toBeNull();
    }
  );

  it('given one reform whose v1 policy fails to load, when listed, then the others still list', async () => {
    // Given
    const { store, fetchMock, fetchPolicy } = apiReformStore();
    const unloadable = policyItem({
      ...reformRow,
      id: '66666666-6666-4666-8666-666666666666',
      legacy_policy_id: REPLACEMENT_POLICY_ID,
      name: 'Unloadable',
    });
    fetchMock.mockResolvedValue(pageResponse([reformRow, unloadable]));
    fetchPolicy.mockImplementation(async (_countryId: string, policyId: string) => {
      if (policyId === String(REPLACEMENT_POLICY_ID)) {
        throw new Error('Failed to fetch policy 95800');
      }
      return v1PolicyContent(POLICY_JSON);
    });

    // When
    const reforms = await store.findMine('us');

    // Then
    expect(reforms).toHaveLength(2);
    expect(reforms[0].parameters).toHaveLength(1);
    expect(reforms[0].parametersUnavailable).toBeUndefined();
    expect(reforms[1]).toMatchObject({
      label: 'Unloadable',
      policyId: String(REPLACEMENT_POLICY_ID),
      parameters: [],
      parametersUnavailable: true,
    });
  });

  it('given a v1 policy with a change in an unknown form, when listed, then the reform says its changes could not be loaded', async () => {
    // Given
    const { store, fetchMock, fetchPolicy } = apiReformStore();
    fetchMock.mockResolvedValue(pageResponse([reformRow]));
    fetchPolicy.mockResolvedValue(v1PolicyContent({ 'gov.example': { ETERNITY: 1 } }));

    // When
    const [reform] = await store.findMine('us');

    // Then
    expect(reform).toMatchObject({ parameters: [], parametersUnavailable: true });
  });

  it('given a v1 policy that sets parameters the model no longer has, when listed, then the reform names them', async () => {
    // Given
    const { store, fetchMock, fetchPolicy } = apiReformStore();
    fetchMock.mockResolvedValue(pageResponse([reformRow]));
    fetchPolicy.mockResolvedValue(
      v1PolicyContent({ ...POLICY_JSON, [REMOVED_US_PARAMETER]: { '2026-01-01.2100-12-31': 0 } }, [
        REMOVED_US_PARAMETER,
      ])
    );

    // When
    const [reform] = await store.findMine('us');

    // Then
    expect(reform.missingParameters).toEqual([REMOVED_US_PARAMETER]);
    expect(reform.parametersUnavailable).toBeUndefined();
  });

  it.each([
    ['absent', undefined],
    ['null', null],
    ['empty', []],
  ])(
    'given a v1 policy whose missing-parameter list is %s, when read, then the reform names none',
    async (_description, missingParameters) => {
      // Given
      const { store, fetchMock, fetchPolicy } = apiReformStore();
      fetchMock.mockResolvedValue(itemResponse(reformRow));
      fetchPolicy.mockResolvedValue(v1PolicyContent(POLICY_JSON, missingParameters));

      // When
      const reform = await store.findById(ASSOCIATION_IDS.REFORM);

      // Then
      expect(reform?.parameters).toEqual(mockReformInput.parameters);
      expect(reform?.missingParameters).toBeUndefined();
    }
  );

  it('given a UK reform while the page is in the US, when created, then it is written in the UK', async () => {
    // Given
    const { store, fetchMock, materializePolicy } = apiReformStore('us');
    fetchMock.mockResolvedValue(itemResponse({ ...reformRow, country_id: 'uk' }, 201));

    // When
    await store.create({ ...mockReformInput, countryId: 'uk' });

    // Then
    expect(materializePolicy).toHaveBeenCalledWith('uk', mockReformInput.parameters, undefined);
    const call = fetchCall(fetchMock);
    expect(call.query).toEqual({ country_id: 'uk' });
    expect(call.body.country_id).toBe('uk');
  });

  it('given a reform from a country without accounts, when created, then it is written in the page country', async () => {
    // Given
    const { store, fetchMock } = apiReformStore('uk');
    fetchMock.mockResolvedValue(itemResponse({ ...reformRow, country_id: 'uk' }, 201));

    // When
    await store.create({ ...mockReformInput, countryId: REMOVED_COUNTRY_AS_COUNTRY_ID });

    // Then
    expect(fetchCall(fetchMock).body.country_id).toBe('uk');
  });

  it('given a reform, when archived, then only archived is patched and the reform reads as archived', async () => {
    // Given
    const { store, fetchMock, materializePolicy } = apiReformStore();
    fetchMock.mockResolvedValue(itemResponse({ ...reformRow, archived: true }));

    // When
    const archived = await store.update(ASSOCIATION_IDS.REFORM, { archived: true });

    // Then
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('PATCH');
    expect(call.path).toBe(`/v2/user-policies/${ASSOCIATION_IDS.REFORM}`);
    expect(call.body).toEqual({ archived: true });
    expect(materializePolicy).not.toHaveBeenCalled();
    expect(archived.archived).toBe(true);
  });

  it('given an archived reform, when asked whether it is archived, then its row answers, without its policy', async () => {
    // Given
    const { store, fetchMock, fetchPolicy } = apiReformStore();
    fetchMock.mockResolvedValue(itemResponse({ ...reformRow, archived: true }));

    // When
    const archived = await store.isArchived(ASSOCIATION_IDS.REFORM);

    // Then
    expect(archived).toBe(true);
    expect(fetchPolicy).not.toHaveBeenCalled();
  });

  it('given a reform whose policy cannot be read, when archived, then the archive succeeds and the reform reads without its changes', async () => {
    // Given
    const { store, fetchMock, fetchPolicy } = apiReformStore();
    fetchMock.mockResolvedValue(itemResponse({ ...reformRow, archived: true }));
    fetchPolicy.mockRejectedValue(new Error('Failed to fetch policy'));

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

  it('given archived and not archived rows, when listed, then only the archived one reads as archived', async () => {
    // Given
    const { store, fetchMock } = apiReformStore();
    const archivedRow = policyItem({
      ...reformRow,
      id: '88888888-8888-4888-8888-888888888888',
      archived: true,
    });
    fetchMock.mockResolvedValue(pageResponse([{ ...reformRow, archived: false }, archivedRow]));

    // When
    const reforms = await store.findMine('us');

    // Then
    const archivedById = Object.fromEntries(
      reforms.map((reform) => [reform.id, reform.archived === true])
    );
    expect(archivedById).toEqual({ [ASSOCIATION_IDS.REFORM]: false, [archivedRow.id]: true });
  });

  it('given the store, then it offers no way to delete a reform', () => {
    // Given
    const { store } = apiReformStore();

    // Then
    expect('delete' in store).toBe(false);
  });
});

describe('parametersFromPolicyJson', () => {
  it('given no metadata, then the stored values are used as-is', () => {
    expect(parametersFromPolicyJson({ 'gov.example': { '2026-01-01.2100-12-31': true } })).toEqual([
      {
        name: 'gov.example',
        values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: true }],
      },
    ]);
  });

  it('reads an onward key as no end date', () => {
    // Given: the same change, with no end as core writes it and with the far end the app writes
    const onward = { 'gov.example': { '2026-01-01.onward': 3600 } };
    const farEnd = { 'gov.example': { '2026-01-01.2100-12-31': 3600 } };

    // When
    const read = parametersFromPolicyJson(onward);

    // Then
    expect(read).toEqual([
      {
        name: 'gov.example',
        values: [{ startDate: '2026-01-01', endDate: FOREVER, value: 3600 }],
      },
    ]);
    expect(read).toEqual(parametersFromPolicyJson(farEnd));
  });

  it('reads values in the order they start, as core applies them, whatever order they are stored in', () => {
    // Given: API v1's database gives the shorter key first
    const stored = {
      [STANDARD_DEDUCTION_PATH]: { '2028-01-01.onward': 30000, '2026-01-01.2030-12-31': 18000 },
    };

    // When
    const [withMetadata] = parametersFromPolicyJson(stored, INDEXED_POLICY_METADATA);
    const [withoutMetadata] = parametersFromPolicyJson(stored);

    // Then
    for (const { values } of [withMetadata, withoutMetadata]) {
      expect(values.map(({ startDate }) => startDate)).toEqual(['2026-01-01', '2028-01-01']);
    }
  });

  it('reads an indexed value that another value interrupts, as core stores it', () => {
    // When
    const parameters = parametersFromPolicyJson(INTERRUPTED_POLICY_JSON, INDEXED_POLICY_METADATA);

    // Then
    const [provision] = provisionsFromPolicy({ parameters }, INDEXED_POLICY_METADATA, '2029');
    expect(provision).toMatchObject({ value: 19800, intervals: INTERRUPTED_CHANGE_BY_YEAR });
    expect(convertParametersToPolicyJson(parameters, INDEXED_POLICY_METADATA)).toEqual({
      [STANDARD_DEDUCTION_PATH]: {
        '2026-01-01.2027-12-31': { value: 18000, indexing: CPI_INDEXING },
        '2028-01-01.2028-12-31': 20000,
        [`2029-01-01.${FOREVER}`]: { value: 18000, indexing: RESUMED_CHANGE.indexing },
      },
    });
  });

  it('reads an indexed value as one change', () => {
    // When
    const parameters = parametersFromPolicyJson(INDEXED_POLICY_JSON, INDEXED_POLICY_METADATA);

    // Then: one change, which Build opens in Indexed mode with the values core gives each year
    expect(parameters).toEqual(INDEXED_PARAMETERS);
    expect(parametersFromPolicyJson(INDEXED_POLICY_JSON)).toEqual(INDEXED_PARAMETERS);
    expect(provisionsFromPolicy({ parameters }, INDEXED_POLICY_METADATA, '2028')).toEqual([
      expect.objectContaining({
        path: STANDARD_DEDUCTION_PATH,
        value: 19050,
        intervals: INDEXED_CHANGE_BY_YEAR,
        ...CPI_GROWTH_SETTINGS,
      }),
    ]);
  });

  it('keeps the indexing of a value it read when it writes it again', () => {
    // Given
    const parameters = parametersFromPolicyJson(INDEXED_POLICY_JSON, INDEXED_POLICY_METADATA);
    const written = {
      [STANDARD_DEDUCTION_PATH]: {
        [`2026-01-01.${FOREVER}`]: { value: 18000, indexing: CPI_INDEXING },
      },
    };

    // Then: in a household calculation's policy, and in one a run or a saved reform makes
    expect(convertParametersToPolicyJson(parameters, INDEXED_POLICY_METADATA)).toEqual(written);
    expect(provisionPeriods({ value: 18000, intervals: parameters[0].values })).toEqual(
      written[STANDARD_DEDUCTION_PATH]
    );
  });

  it.each([
    ['a date key', { 'year:2026:2': 18000 }],
    [
      'indexing',
      { '2026-01-01.onward': { value: 18000, indexing: { grow_from: 'previous_value' } } },
    ],
  ])('given %s in an unknown form, then the policy cannot be read', (_part, dateValueMap) => {
    const policyJson = { [STANDARD_DEDUCTION_PATH]: dateValueMap };

    expect(() => parametersFromPolicyJson(policyJson)).toThrow();
    expect(() => parametersFromPolicyJson(policyJson, INDEXED_POLICY_METADATA)).toThrow();
  });
});

describe('getReformStore', () => {
  it('given no account, then reforms stay in localStorage', () => {
    expect(getReformStore(null)).toBeInstanceOf(LocalStorageReformStore);
  });

  it('given an account on the v1 routes, then reforms are v1 policy rows', () => {
    expect(getReformStore(createTestApiContext().context, undefined, 'v1')).toBeInstanceOf(
      ApiReformStore
    );
  });
});

/** The browser store on the API v1 routes, named so the tests keep covering them after the switch. */
describe('LocalStorageReformStore', () => {
  let store: LocalStorageReformStore;
  let materializePolicy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    materializePolicy = vi.fn().mockResolvedValue(MATERIALIZED_POLICY_ID);
    store = new LocalStorageReformStore({ materializePolicy }, 'v1');
    localStorage.clear();
  });

  it('given a saved reform whose v1 policy sets parameters the model no longer has, when listed, then it names them', async () => {
    // Given
    const fetchPolicy = vi
      .fn()
      .mockResolvedValue(v1PolicyContent(POLICY_JSON, [REMOVED_US_PARAMETER]));
    const checkedStore = new LocalStorageReformStore({ materializePolicy, fetchPolicy }, 'v1');
    await checkedStore.create(mockReformInput);

    // When
    const [reform] = await checkedStore.findMine('us');

    // Then
    expect(fetchPolicy).toHaveBeenCalledWith('us', String(MATERIALIZED_POLICY_ID));
    expect(reform.missingParameters).toEqual([REMOVED_US_PARAMETER]);
    expect(reform.parameters).toEqual(mockReformInput.parameters);
  });

  it('given a saved reform whose v1 policy sets parameters the model no longer has, when read by ID, then it names them', async () => {
    // Given
    const fetchPolicy = vi
      .fn()
      .mockResolvedValue(v1PolicyContent(POLICY_JSON, [REMOVED_US_PARAMETER]));
    const checkedStore = new LocalStorageReformStore({ materializePolicy, fetchPolicy }, 'v1');
    const created = await checkedStore.create(mockReformInput);

    // When
    const reform = await checkedStore.findById(created.id!);

    // Then
    expect(reform?.missingParameters).toEqual([REMOVED_US_PARAMETER]);
  });

  it('given a saved reform, when renamed, then its v1 policy is not read', async () => {
    // Given
    const fetchPolicy = vi.fn().mockResolvedValue(v1PolicyContent(POLICY_JSON));
    const checkedStore = new LocalStorageReformStore({ materializePolicy, fetchPolicy }, 'v1');
    const created = await checkedStore.create(mockReformInput);

    // When
    await checkedStore.update(created.id!, { label: 'Renamed' });

    // Then
    expect(fetchPolicy).not.toHaveBeenCalled();
  });

  it('given a saved reform whose v1 policy cannot be read, when listed, then it lists as saved', async () => {
    // Given
    const fetchPolicy = vi.fn().mockRejectedValue(new Error('Failed to fetch policy 95762'));
    const checkedStore = new LocalStorageReformStore({ materializePolicy, fetchPolicy }, 'v1');
    await checkedStore.create(mockReformInput);

    // When
    const [reform] = await checkedStore.findMine('us');

    // Then
    expect(reform.missingParameters).toBeUndefined();
    expect(reform.parameters).toEqual(mockReformInput.parameters);
  });

  it('given a reform, when created, then it is retrievable by user and by id', async () => {
    const created = await store.create(mockReformInput);

    expect(created.id).toBeDefined();
    expect(created.createdAt).toBeDefined();

    const mine = await store.findMine('us');
    expect(mine).toHaveLength(1);

    const byId = await store.findById(created.id!);
    expect(byId?.label).toBe('CTC to $3,600 for children under 6');
  });

  it('given a reform, when created, then its v1 policy is created and its ID kept in this browser', async () => {
    const created = await store.create(mockReformInput);

    expect(materializePolicy).toHaveBeenCalledWith('us', mockReformInput.parameters, undefined);
    expect(created.policyId).toBe(String(MATERIALIZED_POLICY_ID));
    expect((await store.findById(created.id!))?.policyId).toBe(String(MATERIALIZED_POLICY_ID));
  });

  it('given a reform that already has a v1 policy, when created, then no new policy is made', async () => {
    const created = await store.create({ ...mockReformInput, policyId: '501' });

    expect(materializePolicy).not.toHaveBeenCalled();
    expect(created.policyId).toBe('501');
  });

  it('given the v1 policy cannot be created, when created, then the save fails and nothing is stored', async () => {
    materializePolicy.mockRejectedValue(new Error('Failed to create policy'));

    await expect(store.create(mockReformInput)).rejects.toThrow('Failed to create policy');
    expect(await store.findMine()).toEqual([]);
  });

  it('given reforms from two countries, when filtering by country, then only matches are returned', async () => {
    await store.create(mockReformInput);
    await store.create({ ...mockReformInput, countryId: 'uk' });

    const usOnly = await store.findMine('us');
    expect(usOnly).toHaveLength(1);
    expect(usOnly[0].countryId).toBe('us');
  });

  it('given an existing reform, when renamed, then the label changes and the v1 policy stays', async () => {
    const created = await store.create(mockReformInput);
    materializePolicy.mockClear();

    const updated = await store.update(created.id!, { label: 'Renamed' });

    expect(updated.label).toBe('Renamed');
    expect(updated.policyId).toBe(String(MATERIALIZED_POLICY_ID));
    expect(materializePolicy).not.toHaveBeenCalled();
  });

  it('given an existing reform, when its parameters change, then it points at a new v1 policy', async () => {
    const created = await store.create(mockReformInput);
    materializePolicy.mockResolvedValue(REPLACEMENT_POLICY_ID);
    const parameters = [
      {
        name: 'gov.irs.credits.ctc.amount.base[0]',
        values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 4000 }],
      },
    ];

    const updated = await store.update(created.id!, { parameters });

    expect(materializePolicy).toHaveBeenLastCalledWith('us', parameters, undefined);
    expect(updated.policyId).toBe(String(REPLACEMENT_POLICY_ID));
    expect((await store.findById(created.id!))?.parameters).toEqual(parameters);
  });

  it('given a transfer without the parameters the model no longer has, when updated, then the reform keeps its name, baseline and provenance on a new policy', async () => {
    // Given: the old policy sets a removed parameter, the new one does not
    const fetchPolicy = vi.fn(async (_countryId: string, policyId: string) =>
      policyId === String(MATERIALIZED_POLICY_ID)
        ? v1PolicyContent(POLICY_JSON, [REMOVED_US_PARAMETER])
        : v1PolicyContent(POLICY_JSON, [])
    );
    const checkedStore = new LocalStorageReformStore({ materializePolicy, fetchPolicy }, 'v1');
    const created = await checkedStore.create({ ...mockReformInput, baseline: 'current-policy' });
    materializePolicy.mockResolvedValue(REPLACEMENT_POLICY_ID);

    // When
    await checkedStore.update(created.id!, { parameters: [KEPT_PARAMETER_CHANGE] });

    // Then
    const reread = await checkedStore.findById(created.id!);
    expect(reread).toMatchObject({
      label: mockReformInput.label,
      baseline: 'current-policy',
      provenance: mockReformInput.provenance,
      policyId: String(REPLACEMENT_POLICY_ID),
      parameters: [KEPT_PARAMETER_CHANGE],
    });
    expect(reread?.missingParameters).toBeUndefined();
  });

  it('given the new v1 policy cannot be created, when updated, then the stored reform is unchanged', async () => {
    const created = await store.create(mockReformInput);
    materializePolicy.mockRejectedValue(new Error('Failed to create policy'));

    await expect(store.update(created.id!, { parameters: [] })).rejects.toThrow(
      'Failed to create policy'
    );
    expect(await store.findById(created.id!)).toEqual(created);
  });

  it('given a missing reform, when updated, then it says the reform is not here', async () => {
    await expect(store.update('rf-missing', { label: 'x' })).rejects.toBeInstanceOf(
      ReformNotFoundError
    );
    expect(materializePolicy).not.toHaveBeenCalled();
  });

  it('given an existing reform, when archived, then it reads as archived and its v1 policy stays', async () => {
    // Given
    const created = await store.create(mockReformInput);
    materializePolicy.mockClear();

    // When
    await store.update(created.id!, { archived: true });
    const archived = await store.findById(created.id!);

    // Then
    expect(archived?.archived).toBe(true);
    expect(archived?.policyId).toBe(String(MATERIALIZED_POLICY_ID));
    expect(materializePolicy).not.toHaveBeenCalled();
  });

  it('given the store, then it offers no way to delete a reform', () => {
    // Then
    expect('delete' in store).toBe(false);
  });
});
