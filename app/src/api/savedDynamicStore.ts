import type { CreateV2Dynamic, V2DynamicItem } from '@/api/v2Dynamics';
import type { ApiStoreContext } from '@/api/v2Associations';
import type { ModelAssumptionCatalog } from '@/libs/flagship/modelAssumptionCatalog';
import type { SavedDynamic } from '@/types/ingredients/SavedDynamic';
import type { V2CatalogReference } from '@/types/metadata';

export type NewSavedDynamic = Omit<SavedDynamic, 'id' | 'createdAt' | 'updatedAt'>;
export type SavedDynamicUpdates = Partial<
  Omit<SavedDynamic, 'id' | 'countryId' | 'createdAt' | 'updatedAt'>
>;

export interface SavedDynamicStore {
  create: (savedDynamic: NewSavedDynamic) => Promise<SavedDynamic>;
  findMine: (countryId?: string) => Promise<SavedDynamic[]>;
  findById: (savedDynamicId: string) => Promise<SavedDynamic | null>;
  update: (savedDynamicId: string, updates: SavedDynamicUpdates) => Promise<SavedDynamic>;
  delete: (savedDynamicId: string) => Promise<void>;
}

export class SavedDynamicNotFoundError extends Error {}

export interface SavedDynamicStoreOptions {
  getV2Catalog?: () => V2CatalogReference | null | undefined;
  getDynamicParameters?: () => Pick<ModelAssumptionCatalog, 'parameterIds' | 'parameters'> | null;
  createV2Dynamic?: CreateV2Dynamic;
  fetchV2Dynamic?: (countryId: string, dynamicId: string) => Promise<V2DynamicItem>;
}

class PlaceholderStore implements SavedDynamicStore {
  async create(savedDynamic: NewSavedDynamic): Promise<SavedDynamic> {
    return { ...savedDynamic };
  }
  async findMine(): Promise<SavedDynamic[]> {
    return [];
  }
  async findById(): Promise<SavedDynamic | null> {
    return null;
  }
  async update(): Promise<SavedDynamic> {
    return { countryId: 'us', parameters: [] };
  }
  async delete(): Promise<void> {}
}

export class LocalStorageSavedDynamicStore extends PlaceholderStore {
  constructor(_options: SavedDynamicStoreOptions = {}) {
    super();
  }
}

export class ApiV2SavedDynamicStore extends PlaceholderStore {
  constructor(_context: ApiStoreContext, _options: SavedDynamicStoreOptions = {}) {
    super();
  }
}

export function getSavedDynamicStore(
  _account?: ApiStoreContext | null,
  options?: SavedDynamicStoreOptions
): SavedDynamicStore {
  return new LocalStorageSavedDynamicStore(options);
}
