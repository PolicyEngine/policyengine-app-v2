import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { useSaveDynamics, type DynamicSaveRequest } from '@/hooks/useSaveDynamics';
import { US_INCOME_ELASTICITY } from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  INCOME_ELASTICITY_CHANGE,
  OTHER_SAVED_DYNAMIC_ROW_ID,
  SAVED_DYNAMIC_ROW_ID,
  savedDynamic,
} from '@/tests/fixtures/api/savedDynamicMocks';
import { loadedUsModelAssumptions } from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import { v3Wrapper } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import type { SavedDynamic } from '@/types/ingredients/SavedDynamic';

vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>()),
  useV3ModelAssumptions: () => loadedUsModelAssumptions(),
}));

const mockFindMine = vi.fn();
const mockCreate = vi.fn();
const mockUpdate = vi.fn();
vi.mock('@/api/savedDynamicStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/savedDynamicStore')>()),
  getSavedDynamicStore: () => ({ findMine: mockFindMine, create: mockCreate, update: mockUpdate }),
}));

/** The ID the store gives a new saved dynamic. */
const NEW_SAVED_DYNAMIC_ID = '99999999-9999-4999-8999-999999999999';

/** A run's dynamics: the income elasticity at -0.05 from 2026, as a saved dynamic holds it. */
function saveRequest(overrides: Partial<DynamicSaveRequest> = {}): DynamicSaveRequest {
  return {
    countryId: 'us',
    year: 2026,
    dynamics: [
      {
        path: US_INCOME_ELASTICITY,
        breadcrumb: 'Income elasticity of labor supply',
        unit: '/1',
        baselineValue: 0,
        value: -0.05,
      },
    ],
    ...overrides,
  };
}

function renderSave() {
  return renderHook(() => useSaveDynamics(), { wrapper: v3Wrapper() }).result.current;
}

describe('useSaveDynamics', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreate.mockImplementation(async (created: Omit<SavedDynamic, 'id'>) => ({
      ...created,
      id: NEW_SAVED_DYNAMIC_ID,
    }));
    mockUpdate.mockImplementation(async (id: string, changes: Partial<SavedDynamic>) => ({
      ...savedDynamic({ id }),
      ...changes,
    }));
  });

  test('given only an archived saved dynamic with the same values then a new saved dynamic is saved', async () => {
    // Given
    mockFindMine.mockResolvedValue([savedDynamic({ archived: true })]);
    const save = renderSave();

    // When
    const result = await save(saveRequest());

    // Then
    expect(mockCreate).toHaveBeenCalledWith({
      countryId: 'us',
      label: null,
      parameters: [INCOME_ELASTICITY_CHANGE],
    });
    expect(result).toMatchObject({ saved: true, savedDynamic: { id: NEW_SAVED_DYNAMIC_ID } });
  });

  test('given an archived and a listed saved dynamic with the same values then the listed one is used as it is', async () => {
    // Given
    mockFindMine.mockResolvedValue([
      savedDynamic({ archived: true }),
      savedDynamic({ id: OTHER_SAVED_DYNAMIC_ROW_ID }),
    ]);
    const save = renderSave();

    // When
    const result = await save(saveRequest());

    // Then
    expect(mockCreate).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      saved: false,
      savedDynamic: { id: OTHER_SAVED_DYNAMIC_ROW_ID },
    });
  });

  test('given an archived unnamed saved dynamic with the same values and a name typed then a new one takes the name', async () => {
    // Given
    mockFindMine.mockResolvedValue([savedDynamic({ label: null, archived: true })]);
    const save = renderSave();

    // When
    await save(saveRequest({ savedDynamic: { label: 'Short-run elasticities' } }));

    // Then
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ label: 'Short-run elasticities' })
    );
  });

  test('given the draft names an archived saved dynamic then a new one is saved, and the archived one stays as it is', async () => {
    // Given
    mockFindMine.mockResolvedValue([savedDynamic({ archived: true })]);
    const save = renderSave();

    // When
    const result = await save(
      saveRequest({
        savedDynamic: { id: SAVED_DYNAMIC_ROW_ID, label: 'Short-run elasticities' },
      })
    );

    // Then
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockCreate).toHaveBeenCalledWith({
      countryId: 'us',
      label: 'Short-run elasticities',
      parameters: [INCOME_ELASTICITY_CHANGE],
    });
    expect(result).toMatchObject({ saved: true, savedDynamic: { id: NEW_SAVED_DYNAMIC_ID } });
  });

  test('given the draft names an archived saved dynamic and its values changed then a new one is saved', async () => {
    // Given
    mockFindMine.mockResolvedValue([savedDynamic({ archived: true })]);
    const save = renderSave();

    // When
    await save(
      saveRequest({
        dynamics: [{ ...saveRequest().dynamics[0], value: -0.1 }],
        savedDynamic: { id: SAVED_DYNAMIC_ROW_ID, label: 'Short-run elasticities' },
      })
    );

    // Then
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ label: 'Short-run elasticities' })
    );
  });

  test('given the draft names an archived saved dynamic and only its name changed then a new one takes the name', async () => {
    // Given
    mockFindMine.mockResolvedValue([savedDynamic({ archived: true })]);
    const save = renderSave();

    // When
    await save(saveRequest({ savedDynamic: { id: SAVED_DYNAMIC_ROW_ID, label: 'Long-run' } }));

    // Then
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ label: 'Long-run' }));
  });

  test('given a saved dynamic archived elsewhere while its changes save then they are kept as a new one', async () => {
    // Given
    mockFindMine.mockResolvedValue([savedDynamic()]);
    mockUpdate.mockResolvedValue(savedDynamic({ archived: true }));
    const save = renderSave();

    // When
    const result = await save(
      saveRequest({
        dynamics: [{ ...saveRequest().dynamics[0], value: -0.1 }],
        savedDynamic: { id: SAVED_DYNAMIC_ROW_ID, label: 'Short-run elasticities' },
      })
    );

    // Then
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ label: 'Short-run elasticities' })
    );
    expect(result).toMatchObject({ saved: true, savedDynamic: { id: NEW_SAVED_DYNAMIC_ID } });
  });

  test('given an unnamed saved dynamic archived elsewhere while it takes the name then a new one takes it', async () => {
    // Given
    mockFindMine.mockResolvedValue([savedDynamic({ label: null })]);
    mockUpdate.mockResolvedValue(savedDynamic({ label: 'Long-run', archived: true }));
    const save = renderSave();

    // When
    const result = await save(saveRequest({ savedDynamic: { label: 'Long-run' } }));

    // Then
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ label: 'Long-run' }));
    expect(result).toMatchObject({ saved: true, savedDynamic: { id: NEW_SAVED_DYNAMIC_ID } });
  });

  test('given the draft names a listed saved dynamic and its values changed then saving sends no archived', async () => {
    // Given
    mockFindMine.mockResolvedValue([savedDynamic()]);
    const save = renderSave();

    // When
    await save(
      saveRequest({
        dynamics: [{ ...saveRequest().dynamics[0], value: -0.1 }],
        savedDynamic: { id: SAVED_DYNAMIC_ROW_ID, label: 'Short-run elasticities' },
      })
    );

    // Then
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate.mock.calls[0][1]).not.toHaveProperty('archived');
  });
});
