import type { components } from '@/api/publicApi/schema';
import { byRecentUpdate, V2CatalogUnavailableError } from '@/api/reformStore';
import {
  AccountAssociationRoutes,
  BrowserOnlyIdError,
  isAccountId,
  type ApiStoreContext,
} from '@/api/v2Associations';
import {
  createV2DynamicItem,
  fetchV2DynamicItem,
  parametersFromV2Dynamic,
  type CreateV2Dynamic,
  type V2DynamicItem,
} from '@/api/v2Dynamics';
import type { ModelAssumptionCatalog } from '@/libs/flagship/modelAssumptionCatalog';
import { clampStoreText } from '@/libs/flagship/storeText';
import type { SavedDynamic } from '@/types/ingredients/SavedDynamic';
import type { V2CatalogReference } from '@/types/metadata';
import type { Parameter } from '@/types/subIngredients/parameter';
import type { UserDynamicItem } from '@/types/v2User';

type UserDynamicCreateRequest = components['schemas']['UserDynamicCreateRequest'];
type UserDynamicPatchRequest = components['schemas']['UserDynamicPatchRequest'];

/**
 * Store for saved dynamics: names for dynamic-parameter values, kept as
 * saved reforms are. Saving one first makes its values an API v2 dynamic
 * (`POST /v2/dynamics`), and a save that cannot create the dynamic fails.
 * Where saved work is in the account, signed in or signed out, a saved
 * dynamic is a `/v2/user-dynamics` row naming the dynamic (`dynamic_id`);
 * where it is in the browser (sign-in not configured), it lives in
 * localStorage with the dynamic's ID, as reforms do. Changed values make a
 * new dynamic and point the saved dynamic at it; a rename keeps the
 * dynamic.
 */
export type NewSavedDynamic = Omit<SavedDynamic, 'id' | 'createdAt' | 'updatedAt' | 'archived'>;
/** What an update changes. `archived` only ever archives: app v3 brings no saved dynamic back. */
export type SavedDynamicUpdates = Partial<
  Omit<SavedDynamic, 'id' | 'countryId' | 'createdAt' | 'updatedAt' | 'archived'>
> & { archived?: true };

export interface SavedDynamicStore {
  create: (savedDynamic: NewSavedDynamic) => Promise<SavedDynamic>;
  /** This session's saved dynamics in the country, most recently updated first. */
  findMine: (countryId?: string) => Promise<SavedDynamic[]>;
  findById: (savedDynamicId: string) => Promise<SavedDynamic | null>;
  /** Changes a saved dynamic, or archives it. App v3 deletes none. */
  update: (savedDynamicId: string, updates: SavedDynamicUpdates) => Promise<SavedDynamic>;
}

/** The saved dynamic is not in this store: deleted, or saved in the other sign-in state. */
export class SavedDynamicNotFoundError extends Error {
  constructor() {
    super('Failed to update the saved dynamic');
    this.name = 'SavedDynamicNotFoundError';
  }
}

/** The catalog version's dynamic parameters: their catalog IDs and metadata. */
type DynamicParameters = Pick<ModelAssumptionCatalog, 'parameterIds' | 'parameters'>;

export interface SavedDynamicStoreOptions {
  /** The loaded API v2 catalog version: its PolicyEngine.py version and model ID. */
  getV2Catalog?: () => V2CatalogReference | null | undefined;
  /** The catalog version's dynamic parameters (`useV3ModelAssumptions`), once loaded. */
  getDynamicParameters?: () => DynamicParameters | null;
  createV2Dynamic?: CreateV2Dynamic;
  /** Reads an API v2 dynamic. */
  fetchV2Dynamic?: (countryId: string, dynamicId: string) => Promise<V2DynamicItem>;
}

/** Makes values an API v2 dynamic for the loaded catalog version; answers its ID. */
class DynamicMaker {
  private readonly getV2Catalog: NonNullable<SavedDynamicStoreOptions['getV2Catalog']>;
  private readonly getDynamicParameters: NonNullable<
    SavedDynamicStoreOptions['getDynamicParameters']
  >;
  private readonly createV2Dynamic: CreateV2Dynamic;

  constructor(options: SavedDynamicStoreOptions) {
    this.getV2Catalog = options.getV2Catalog ?? (() => null);
    this.getDynamicParameters = options.getDynamicParameters ?? (() => null);
    this.createV2Dynamic = options.createV2Dynamic ?? createV2DynamicItem;
  }

  async dynamicId(countryId: string, parameters: Parameter[]): Promise<string> {
    const catalog = this.getV2Catalog();
    const dynamicParameters = this.getDynamicParameters();
    if (!catalog || !dynamicParameters) {
      throw new V2CatalogUnavailableError('dynamic');
    }
    const dynamic = await this.createV2Dynamic(
      countryId,
      parameters,
      catalog,
      dynamicParameters.parameterIds,
      dynamicParameters.parameters
    );
    return dynamic.id;
  }
}

/** Saved dynamics kept in this browser, each with the ID of its API v2 dynamic. */
export class LocalStorageSavedDynamicStore implements SavedDynamicStore {
  private readonly STORAGE_KEY = 'dynamics';
  private readonly maker: DynamicMaker;

  constructor(options: SavedDynamicStoreOptions = {}) {
    this.maker = new DynamicMaker(options);
  }

  async create(savedDynamic: NewSavedDynamic): Promise<SavedDynamic> {
    const dynamicId = isAccountId(savedDynamic.dynamicId)
      ? savedDynamic.dynamicId
      : await this.maker.dynamicId(savedDynamic.countryId, savedDynamic.parameters);

    // "dy-[base36 time][random]", as reforms kept in this browser are "rf-…".
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 6);
    const now = new Date().toISOString();
    const created: SavedDynamic = {
      ...savedDynamic,
      dynamicId,
      id: `dy-${timestamp}${random}`,
      createdAt: now,
      updatedAt: now,
    };

    this.setStored([...this.getStored(), created]);
    return created;
  }

  async findMine(countryId?: string): Promise<SavedDynamic[]> {
    return byRecentUpdate(
      this.getStored().filter((saved) => !countryId || saved.countryId === countryId)
    );
  }

  async findById(savedDynamicId: string): Promise<SavedDynamic | null> {
    return this.getStored().find((saved) => saved.id === savedDynamicId) ?? null;
  }

  async update(savedDynamicId: string, updates: SavedDynamicUpdates): Promise<SavedDynamic> {
    const existing = this.getStored().find((saved) => saved.id === savedDynamicId);
    if (!existing) {
      throw new SavedDynamicNotFoundError();
    }
    // Changed values are a new dynamic; a rename keeps the dynamic.
    const dynamicId =
      updates.parameters !== undefined
        ? await this.maker.dynamicId(existing.countryId, updates.parameters)
        : (updates.dynamicId ?? existing.dynamicId);

    // Read again after the request, so a change made meanwhile is kept.
    const stored = this.getStored();
    const index = stored.findIndex((saved) => saved.id === savedDynamicId);
    if (index === -1) {
      throw new SavedDynamicNotFoundError();
    }
    const updated: SavedDynamic = {
      ...stored[index],
      ...updates,
      dynamicId,
      updatedAt: new Date().toISOString(),
    };
    stored[index] = updated;
    this.setStored(stored);
    return updated;
  }

  private getStored(): SavedDynamic[] {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (!stored) {
        return [];
      }
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private setStored(savedDynamics: SavedDynamic[]): void {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(savedDynamics));
  }
}

/**
 * Saved dynamics in the account (`/v2/user-dynamics`). Each row names an
 * API v2 dynamic, whose values are read from `GET /v2/dynamics/{id}`. Only
 * account IDs open: one saved in this browser (`dy-…`) answers
 * BrowserOnlyIdError.
 */
export class ApiV2SavedDynamicStore implements SavedDynamicStore {
  private readonly routes: AccountAssociationRoutes<UserDynamicItem>;
  private readonly maker: DynamicMaker;
  private readonly fetchV2Dynamic: NonNullable<SavedDynamicStoreOptions['fetchV2Dynamic']>;

  constructor(
    private readonly context: ApiStoreContext,
    options: SavedDynamicStoreOptions = {}
  ) {
    this.routes = new AccountAssociationRoutes(context, 'user-dynamics', 'Saved dynamic');
    this.maker = new DynamicMaker(options);
    this.fetchV2Dynamic = options.fetchV2Dynamic ?? fetchV2DynamicItem;
  }

  async create(savedDynamic: NewSavedDynamic): Promise<SavedDynamic> {
    const countryId = this.routes.writeCountry(savedDynamic.countryId);
    const dynamicId = isAccountId(savedDynamic.dynamicId)
      ? savedDynamic.dynamicId
      : await this.maker.dynamicId(countryId, savedDynamic.parameters);
    const item = await this.routes.create<UserDynamicCreateRequest>({
      country_id: countryId,
      dynamic_id: dynamicId,
      ...(savedDynamic.label ? { name: clampStoreText(savedDynamic.label) } : {}),
    });
    return this.fromItem(item, savedDynamic.parameters);
  }

  async findMine(countryId?: string): Promise<SavedDynamic[]> {
    if (countryId && countryId !== this.context.countryId) {
      return [];
    }
    const items = await this.routes.list();
    // A dynamic that cannot be read lists without its values (flagged),
    // rather than failing the list.
    const loaded = await Promise.allSettled(items.map((item) => this.withValues(item)));
    return byRecentUpdate(
      loaded.map((outcome, index) =>
        outcome.status === 'fulfilled'
          ? outcome.value
          : { ...this.fromItem(items[index], []), parametersUnavailable: true }
      )
    );
  }

  async findById(savedDynamicId: string): Promise<SavedDynamic | null> {
    const item = await this.routes.get(savedDynamicId);
    return item ? this.withValues(item) : null;
  }

  async update(savedDynamicId: string, updates: SavedDynamicUpdates): Promise<SavedDynamic> {
    // Refuse a browser ID before creating a dynamic for it.
    if (!isAccountId(savedDynamicId)) {
      throw new BrowserOnlyIdError();
    }
    const body: UserDynamicPatchRequest = {};
    if (updates.label !== undefined) {
      body.name = clampStoreText(updates.label ?? '') || null;
    }
    if (updates.parameters !== undefined) {
      body.dynamic_id = await this.maker.dynamicId(this.context.countryId, updates.parameters);
    } else if (isAccountId(updates.dynamicId)) {
      body.dynamic_id = updates.dynamicId;
    }
    if (updates.archived !== undefined) {
      body.archived = updates.archived;
    }
    const item = await this.routes.patch(savedDynamicId, body);
    if (updates.parameters !== undefined) {
      return this.fromItem(item, updates.parameters);
    }
    // The change is saved: a dynamic that can't be read comes back without
    // its values (flagged), as the list shows it.
    return this.withValues(item).catch(() => ({
      ...this.fromItem(item, []),
      parametersUnavailable: true,
    }));
  }

  private async withValues(item: UserDynamicItem): Promise<SavedDynamic> {
    return this.fromItem(
      item,
      parametersFromV2Dynamic(await this.fetchV2Dynamic(item.country_id, item.dynamic_id))
    );
  }

  private fromItem(item: UserDynamicItem, parameters: Parameter[]): SavedDynamic {
    return {
      id: item.id,
      countryId: item.country_id,
      label: item.name ?? null,
      dynamicId: item.dynamic_id,
      parameters,
      // Only an archived one carries the field: absent means not archived.
      ...(item.archived === true ? { archived: true } : {}),
      createdAt: item.created_at,
      updatedAt: item.updated_at,
    };
  }
}

/**
 * The saved-dynamic store for a session: the account's when given one,
 * else this browser's. Dynamics exist only on API v2, so both stores make
 * API v2 dynamics.
 */
export function getSavedDynamicStore(
  account?: ApiStoreContext | null,
  options?: SavedDynamicStoreOptions
): SavedDynamicStore {
  return account
    ? new ApiV2SavedDynamicStore(account, options)
    : new LocalStorageSavedDynamicStore(options);
}
