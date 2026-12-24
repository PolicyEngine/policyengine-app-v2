import { beforeEach, describe, expect, it, vi } from 'vitest';
import { V2CatalogUnavailableError } from '@/api/reformStore';
import {
  ApiV2SavedDynamicStore,
  getSavedDynamicStore,
  LocalStorageSavedDynamicStore,
  SavedDynamicNotFoundError,
  type NewSavedDynamic,
} from '@/api/savedDynamicStore';
import { BrowserOnlyIdError } from '@/api/v2Associations';
import {
  DYNAMIC_CATALOG,
  DYNAMIC_PARAMETER_IDS,
  INCOME_ELASTICITY_CHANGE,
  OTHER_SAVED_DYNAMIC_ROW_ID,
  REPLACEMENT_V2_DYNAMIC_ID,
  SAVED_DYNAMIC_ROW_ID,
  SUBSTITUTION_ELASTICITY_CHANGE,
  userDynamicItem,
  V2_DYNAMIC_ID,
  v2DynamicItem,
} from '@/tests/fixtures/api/savedDynamicMocks';
import {
  createTestApiContext,
  fetchCall,
  itemResponse,
  pageResponse,
} from '@/tests/fixtures/api/v2UserMocks';
import type { V2CatalogReference } from '@/types/metadata';

const BROWSER_STORAGE_KEY = 'dynamics';

const NEW_SAVED_DYNAMIC: NewSavedDynamic = {
  countryId: 'us',
  label: 'Short-run elasticities',
  parameters: [INCOME_ELASTICITY_CHANGE],
};

/** The catalog version's dynamic parameters, as the model-assumption category loads them. */
const DYNAMIC_PARAMETERS = { parameterIds: DYNAMIC_PARAMETER_IDS, parameters: {} };

function storeOptions(catalog: V2CatalogReference | null = DYNAMIC_CATALOG) {
  const createV2Dynamic = vi.fn().mockResolvedValue(v2DynamicItem());
  const fetchV2Dynamic = vi.fn().mockResolvedValue(v2DynamicItem());
  return {
    options: {
      getV2Catalog: () => catalog,
      getDynamicParameters: () => DYNAMIC_PARAMETERS,
      createV2Dynamic,
      fetchV2Dynamic,
    },
    createV2Dynamic,
    fetchV2Dynamic,
  };
}

function accountStore(catalog: V2CatalogReference | null = DYNAMIC_CATALOG) {
  const { fetchMock, context } = createTestApiContext('us');
  const { options, createV2Dynamic, fetchV2Dynamic } = storeOptions(catalog);
  const store = new ApiV2SavedDynamicStore(context, options);
  return { store, fetchMock, createV2Dynamic, fetchV2Dynamic };
}

function browserStore(catalog: V2CatalogReference | null = DYNAMIC_CATALOG) {
  const { options, createV2Dynamic } = storeOptions(catalog);
  return { store: new LocalStorageSavedDynamicStore(options), createV2Dynamic };
}

function storedBrowserDynamics() {
  return JSON.parse(localStorage.getItem(BROWSER_STORAGE_KEY) ?? '[]');
}

describe('ApiV2SavedDynamicStore', () => {
  it('given a saved dynamic then its values become a dynamic and the row names it', async () => {
    // Given
    const { store, fetchMock, createV2Dynamic } = accountStore();
    fetchMock.mockResolvedValue(itemResponse(userDynamicItem(), 201));

    // When
    const saved = await store.create(NEW_SAVED_DYNAMIC);

    // Then
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(createV2Dynamic).toHaveBeenCalledWith(
      'us',
      [INCOME_ELASTICITY_CHANGE],
      DYNAMIC_CATALOG,
      DYNAMIC_PARAMETER_IDS,
      {}
    );
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('POST');
    expect(call.path).toBe('/v2/user-dynamics');
    expect(call.body).toEqual({
      country_id: 'us',
      dynamic_id: V2_DYNAMIC_ID,
      name: 'Short-run elasticities',
    });
    expect(saved).toEqual({
      id: SAVED_DYNAMIC_ROW_ID,
      countryId: 'us',
      label: 'Short-run elasticities',
      dynamicId: V2_DYNAMIC_ID,
      parameters: [INCOME_ELASTICITY_CHANGE],
      createdAt: userDynamicItem().created_at,
      updatedAt: userDynamicItem().updated_at,
    });
  });

  it('given a saved dynamic without a name then the row is saved without one', async () => {
    // Given
    const { store, fetchMock } = accountStore();
    fetchMock.mockResolvedValue(itemResponse(userDynamicItem({ name: null }), 201));

    // When
    const saved = await store.create({ ...NEW_SAVED_DYNAMIC, label: null });

    // Then
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchCall(fetchMock).body).toEqual({ country_id: 'us', dynamic_id: V2_DYNAMIC_ID });
    expect(saved.label).toBeNull();
  });

  it('given a saved dynamic already on a dynamic then no dynamic is created', async () => {
    // Given
    const { store, fetchMock, createV2Dynamic } = accountStore();
    fetchMock.mockResolvedValue(itemResponse(userDynamicItem(), 201));

    // When
    await store.create({ ...NEW_SAVED_DYNAMIC, dynamicId: V2_DYNAMIC_ID });

    // Then
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(createV2Dynamic).not.toHaveBeenCalled();
    expect(fetchCall(fetchMock).body.dynamic_id).toBe(V2_DYNAMIC_ID);
  });

  it('given no catalog loaded then saving fails before any request', async () => {
    // Given
    const { store, fetchMock, createV2Dynamic } = accountStore(null);

    // When
    const creation = store.create(NEW_SAVED_DYNAMIC);

    // Then
    await expect(creation).rejects.toBeInstanceOf(V2CatalogUnavailableError);
    expect(createV2Dynamic).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("given saved rows then each lists with its dynamic's values, most recently updated first", async () => {
    // Given
    const { store, fetchMock, fetchV2Dynamic } = accountStore();
    fetchMock.mockResolvedValue(
      pageResponse([
        userDynamicItem({ updated_at: '2026-10-12T09:00:00+00:00' }),
        userDynamicItem({
          id: OTHER_SAVED_DYNAMIC_ROW_ID,
          dynamic_id: REPLACEMENT_V2_DYNAMIC_ID,
          name: 'Long-run elasticities',
        }),
      ])
    );

    // When
    const saved = await store.findMine('us');

    // Then
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchCall(fetchMock).path).toBe('/v2/user-dynamics');
    expect(fetchCall(fetchMock).query.country_id).toBe('us');
    expect(fetchV2Dynamic).toHaveBeenCalledWith('us', V2_DYNAMIC_ID);
    expect(fetchV2Dynamic).toHaveBeenCalledWith('us', REPLACEMENT_V2_DYNAMIC_ID);
    expect(saved.map((entry) => entry.id)).toEqual([
      OTHER_SAVED_DYNAMIC_ROW_ID,
      SAVED_DYNAMIC_ROW_ID,
    ]);
    expect(saved[0].parameters).toEqual([INCOME_ELASTICITY_CHANGE]);
  });

  it('given a dynamic that cannot be read then its row lists with its values unavailable', async () => {
    // Given
    const { store, fetchMock, fetchV2Dynamic } = accountStore();
    fetchMock.mockResolvedValue(pageResponse([userDynamicItem()]));
    fetchV2Dynamic.mockRejectedValue(new Error('Dynamic not found'));

    // When
    const saved = await store.findMine('us');

    // Then
    expect(saved).toEqual([
      expect.objectContaining({
        id: SAVED_DYNAMIC_ROW_ID,
        parameters: [],
        parametersUnavailable: true,
      }),
    ]);
  });

  it("given another country than the store's then nothing is listed or requested", async () => {
    // Given
    const { store, fetchMock } = accountStore();

    // When
    const saved = await store.findMine('uk');

    // Then
    expect(saved).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("given a saved row's ID then it is read with its dynamic's values", async () => {
    // Given
    const { store, fetchMock } = accountStore();
    fetchMock.mockResolvedValue(itemResponse(userDynamicItem()));

    // When
    const saved = await store.findById(SAVED_DYNAMIC_ROW_ID);

    // Then
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchCall(fetchMock).path).toBe(`/v2/user-dynamics/${SAVED_DYNAMIC_ROW_ID}`);
    expect(saved?.parameters).toEqual([INCOME_ELASTICITY_CHANGE]);
  });

  it('given changed values then a new dynamic is made and the row is pointed at it', async () => {
    // Given
    const { store, fetchMock, createV2Dynamic } = accountStore();
    createV2Dynamic.mockResolvedValue(v2DynamicItem(REPLACEMENT_V2_DYNAMIC_ID));
    fetchMock.mockResolvedValue(
      itemResponse(userDynamicItem({ dynamic_id: REPLACEMENT_V2_DYNAMIC_ID }))
    );

    // When
    const updated = await store.update(SAVED_DYNAMIC_ROW_ID, {
      parameters: [SUBSTITUTION_ELASTICITY_CHANGE],
    });

    // Then
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('PATCH');
    expect(call.path).toBe(`/v2/user-dynamics/${SAVED_DYNAMIC_ROW_ID}`);
    expect(call.body).toEqual({ dynamic_id: REPLACEMENT_V2_DYNAMIC_ID });
    expect(updated).toMatchObject({
      dynamicId: REPLACEMENT_V2_DYNAMIC_ID,
      parameters: [SUBSTITUTION_ELASTICITY_CHANGE],
    });
  });

  it('given only a new name then only the name is patched', async () => {
    // Given
    const { store, fetchMock, createV2Dynamic } = accountStore();
    fetchMock.mockResolvedValue(itemResponse(userDynamicItem({ name: 'Renamed' })));

    // When
    await store.update(SAVED_DYNAMIC_ROW_ID, { label: 'Renamed' });

    // Then
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(createV2Dynamic).not.toHaveBeenCalled();
    expect(fetchCall(fetchMock).body).toEqual({ name: 'Renamed' });
  });

  it('given an emptied name then the row is patched to have none', async () => {
    // Given
    const { store, fetchMock } = accountStore();
    fetchMock.mockResolvedValue(itemResponse(userDynamicItem({ name: null })));

    // When
    await store.update(SAVED_DYNAMIC_ROW_ID, { label: '' });

    // Then
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchCall(fetchMock).body).toEqual({ name: null });
  });

  it('given an ID saved only in this browser then updating fails before any dynamic is made', async () => {
    // Given
    const { store, fetchMock, createV2Dynamic } = accountStore();

    // When
    const update = store.update('dy-browser1', { parameters: [SUBSTITUTION_ELASTICITY_CHANGE] });

    // Then
    await expect(update).rejects.toBeInstanceOf(BrowserOnlyIdError);
    expect(createV2Dynamic).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('given a saved row when archived then only archived is patched and it reads as archived', async () => {
    // Given
    const { store, fetchMock, createV2Dynamic } = accountStore();
    fetchMock.mockResolvedValue(itemResponse(userDynamicItem({ archived: true })));

    // When
    const archived = await store.update(SAVED_DYNAMIC_ROW_ID, { archived: true });

    // Then
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('PATCH');
    expect(call.path).toBe(`/v2/user-dynamics/${SAVED_DYNAMIC_ROW_ID}`);
    expect(call.body).toEqual({ archived: true });
    expect(createV2Dynamic).not.toHaveBeenCalled();
    expect(archived).toMatchObject({ archived: true, dynamicId: V2_DYNAMIC_ID });
  });

  it('given a saved row whose dynamic cannot be read when archived then the archive succeeds and it reads without its values', async () => {
    // Given
    const { store, fetchMock, fetchV2Dynamic } = accountStore();
    fetchMock.mockResolvedValue(itemResponse(userDynamicItem({ archived: true })));
    fetchV2Dynamic.mockRejectedValue(new Error('Dynamic not found'));

    // When
    const archived = await store.update(SAVED_DYNAMIC_ROW_ID, { archived: true });

    // Then
    expect(fetchCall(fetchMock).body).toEqual({ archived: true });
    expect(archived).toMatchObject({
      id: SAVED_DYNAMIC_ROW_ID,
      archived: true,
      parameters: [],
      parametersUnavailable: true,
    });
  });

  it('given an archived row when brought back then archived false is patched and it reads as not archived', async () => {
    // Given
    const { store, fetchMock } = accountStore();
    fetchMock.mockResolvedValue(itemResponse(userDynamicItem({ archived: false })));

    // When
    const restored = await store.update(SAVED_DYNAMIC_ROW_ID, { archived: false });

    // Then
    expect(fetchCall(fetchMock).body).toEqual({ archived: false });
    expect(restored.archived).toBeFalsy();
  });

  it('given archived and not archived rows when listed then only the archived one reads as archived', async () => {
    // Given
    const { store, fetchMock } = accountStore();
    fetchMock.mockResolvedValue(
      pageResponse([
        userDynamicItem({ archived: false }),
        userDynamicItem({ id: OTHER_SAVED_DYNAMIC_ROW_ID, archived: true }),
      ])
    );

    // When
    const saved = await store.findMine('us');

    // Then
    const archivedById = Object.fromEntries(
      saved.map((entry) => [entry.id, entry.archived === true])
    );
    expect(archivedById).toEqual({
      [SAVED_DYNAMIC_ROW_ID]: false,
      [OTHER_SAVED_DYNAMIC_ROW_ID]: true,
    });
  });

  it('given the store then it offers no way to delete a saved dynamic', () => {
    // Given
    const { store } = accountStore();

    // Then
    expect('delete' in store).toBe(false);
  });
});

describe('LocalStorageSavedDynamicStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('given a saved dynamic then its dynamic is made and it is kept in this browser with its ID', async () => {
    // Given
    const { store, createV2Dynamic } = browserStore();

    // When
    const saved = await store.create(NEW_SAVED_DYNAMIC);

    // Then
    expect(createV2Dynamic).toHaveBeenCalledWith(
      'us',
      [INCOME_ELASTICITY_CHANGE],
      DYNAMIC_CATALOG,
      DYNAMIC_PARAMETER_IDS,
      {}
    );
    expect(saved.id).toMatch(/^dy-[a-z0-9]+$/);
    expect(saved).toMatchObject({
      countryId: 'us',
      label: 'Short-run elasticities',
      dynamicId: V2_DYNAMIC_ID,
      parameters: [INCOME_ELASTICITY_CHANGE],
    });
    expect(saved.createdAt).toBeDefined();
    expect(saved.updatedAt).toBe(saved.createdAt);
    expect(storedBrowserDynamics()).toEqual([saved]);
  });

  it('given no catalog loaded then nothing is made or kept', async () => {
    // Given
    const { store, createV2Dynamic } = browserStore(null);

    // When
    const creation = store.create(NEW_SAVED_DYNAMIC);

    // Then
    await expect(creation).rejects.toBeInstanceOf(V2CatalogUnavailableError);
    expect(createV2Dynamic).not.toHaveBeenCalled();
    expect(storedBrowserDynamics()).toEqual([]);
  });

  it("given saved dynamics in two countries then only the country's are listed, most recently updated first", async () => {
    // Given
    localStorage.setItem(
      BROWSER_STORAGE_KEY,
      JSON.stringify([
        {
          id: 'dy-older',
          countryId: 'us',
          dynamicId: V2_DYNAMIC_ID,
          parameters: [INCOME_ELASTICITY_CHANGE],
          updatedAt: '2026-10-12T09:00:00Z',
        },
        {
          id: 'dy-uk',
          countryId: 'uk',
          dynamicId: V2_DYNAMIC_ID,
          parameters: [],
          updatedAt: '2026-10-12T12:00:00Z',
        },
        {
          id: 'dy-newer',
          countryId: 'us',
          dynamicId: REPLACEMENT_V2_DYNAMIC_ID,
          parameters: [SUBSTITUTION_ELASTICITY_CHANGE],
          updatedAt: '2026-10-12T10:00:00Z',
        },
      ])
    );
    const { store } = browserStore();

    // When
    const saved = await store.findMine('us');

    // Then
    expect(saved.map((entry) => entry.id)).toEqual(['dy-newer', 'dy-older']);
  });

  it('given changed values then a new dynamic is made and kept', async () => {
    // Given
    const { store, createV2Dynamic } = browserStore();
    const saved = await store.create(NEW_SAVED_DYNAMIC);
    createV2Dynamic.mockResolvedValue(v2DynamicItem(REPLACEMENT_V2_DYNAMIC_ID));

    // When
    const updated = await store.update(saved.id!, {
      parameters: [SUBSTITUTION_ELASTICITY_CHANGE],
    });

    // Then
    expect(updated).toMatchObject({
      id: saved.id,
      dynamicId: REPLACEMENT_V2_DYNAMIC_ID,
      parameters: [SUBSTITUTION_ELASTICITY_CHANGE],
    });
    expect(await store.findById(saved.id!)).toEqual(updated);
  });

  it('given only a new name then the dynamic stays the same', async () => {
    // Given
    const { store, createV2Dynamic } = browserStore();
    const saved = await store.create(NEW_SAVED_DYNAMIC);

    // When
    const updated = await store.update(saved.id!, { label: 'Renamed' });

    // Then
    expect(createV2Dynamic).toHaveBeenCalledTimes(1);
    expect(updated).toMatchObject({ label: 'Renamed', dynamicId: V2_DYNAMIC_ID });
  });

  it('given an ID this browser does not hold then updating fails', async () => {
    // Given
    const { store } = browserStore();

    // When
    const update = store.update('dy-missing', { label: 'Renamed' });

    // Then
    await expect(update).rejects.toBeInstanceOf(SavedDynamicNotFoundError);
  });

  it('given a saved dynamic when archived and brought back then it keeps archived each time and its dynamic stays', async () => {
    // Given
    const { store, createV2Dynamic } = browserStore();
    const saved = await store.create(NEW_SAVED_DYNAMIC);

    // When
    await store.update(saved.id!, { archived: true });
    const whileArchived = await store.findById(saved.id!);
    await store.update(saved.id!, { archived: false });
    const broughtBack = await store.findById(saved.id!);

    // Then
    expect(createV2Dynamic).toHaveBeenCalledTimes(1);
    expect(whileArchived).toMatchObject({ archived: true, dynamicId: V2_DYNAMIC_ID });
    expect(broughtBack).toMatchObject({ archived: false, dynamicId: V2_DYNAMIC_ID });
  });

  it('given the store then it offers no way to delete a saved dynamic', () => {
    // Given
    const { store } = browserStore();

    // Then
    expect('delete' in store).toBe(false);
  });
});

describe('getSavedDynamicStore', () => {
  it('given no account then saved dynamics are kept in this browser', () => {
    expect(getSavedDynamicStore(null)).toBeInstanceOf(LocalStorageSavedDynamicStore);
  });

  it('given an account then saved dynamics are its /v2/user-dynamics rows', () => {
    const { context } = createTestApiContext('us');
    expect(getSavedDynamicStore(context)).toBeInstanceOf(ApiV2SavedDynamicStore);
  });
});
