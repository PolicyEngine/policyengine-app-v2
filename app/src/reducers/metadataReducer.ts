import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
// Import the API functions
import { fetchMetadata as fetchMetadataApi } from '@/api/metadata';
import type { V1ShapedVariable } from '@/api/publicApi/catalogVariables';
import { fetchV2ModelCatalogMetadata } from '@/api/publicApi/modelCatalog';
import { buildParameterTree } from '@/libs/buildParameterTree';
import { MetadataRoutes, MetadataState, V2CatalogLoad, V2CatalogReference } from '@/types/metadata';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import type { ValuesList } from '@/types/subIngredients/valueInterval';

/**
 * What to load: a country alone reads `GET /{country}/metadata` (v1), as
 * every caller always has; `{countryId, routes: 'v2', policyengineVersion}`
 * reads the small `GET /v2/model-catalog` of that .py version, the one the
 * page's server read (see PageCatalogVersionContext), and v3 loads the rest
 * on demand. A v2 request without a version reads nothing and fails: the
 * browser never reads the running version itself.
 */
export type MetadataRequest =
  | string
  | { countryId: string; routes: MetadataRoutes; policyengineVersion?: string };

/** The message of a v2 load whose page has no version. */
export const NO_PAGE_VERSION_MESSAGE = "The model's version could not be read";

export function metadataRequest(
  countryId: string,
  routes: MetadataRoutes,
  policyengineVersion?: string
): MetadataRequest {
  if (routes === 'v1') {
    return countryId;
  }
  return policyengineVersion === undefined
    ? { countryId, routes }
    : { countryId, routes, policyengineVersion };
}

function requestCountry(request: MetadataRequest): string {
  return typeof request === 'string' ? request : request.countryId;
}

function requestRoutes(request: MetadataRequest): MetadataRoutes {
  return typeof request === 'string' ? 'v1' : request.routes;
}

function requestVersion(request: MetadataRequest): string | undefined {
  return typeof request === 'string' ? undefined : request.policyengineVersion;
}

/**
 * Whether a load of `countryId` from `routes` is running, so that
 * fetchMetadataThunk refuses another (its condition).
 */
export function isMetadataLoadRunning(
  metadata: MetadataState,
  countryId: string,
  routes: MetadataRoutes
): boolean {
  return (
    metadata.loading &&
    metadata.currentCountry === countryId &&
    (metadata.routes ?? 'v1') === routes
  );
}

/**
 * Whether the store still holds this load of the v2 model catalog. Parameters
 * and variables loaded on demand join the store only under the load they
 * were asked for: a response for an earlier load, country or catalog version
 * is dropped.
 */
export function holdsCatalogLoad(state: MetadataState, load: V2CatalogLoad): boolean {
  return (
    state.routes === 'v2' &&
    state.v2LoadId === load.loadId &&
    state.currentCountry === load.countryId &&
    state.v2Catalog?.policyengineVersion === load.policyengineVersion
  );
}

const initialState: MetadataState = {
  loading: false,
  error: null,
  currentCountry: null,
  progress: 0,

  variables: {},
  parameters: {},
  entities: {},
  variableModules: {},
  economyOptions: { region: [], time_period: [], datasets: [] },
  currentLawId: 0,
  basicInputs: [],
  modelledPolicies: { core: {}, filtered: {} },
  version: null,
  parameterTree: null,
};

// Async thunk for fetching metadata
export const fetchMetadataThunk = createAsyncThunk<
  { data: Awaited<ReturnType<typeof fetchMetadataApi>>; country: string },
  MetadataRequest,
  { state: { metadata: MetadataState } }
>(
  'metadata/fetch',
  async (request: MetadataRequest, { rejectWithValue }) => {
    const country = requestCountry(request);
    const policyengineVersion = requestVersion(request);
    if (requestRoutes(request) === 'v2' && policyengineVersion === undefined) {
      return rejectWithValue(NO_PAGE_VERSION_MESSAGE);
    }
    try {
      const data =
        requestRoutes(request) === 'v2'
          ? await fetchV2ModelCatalogMetadata(country, undefined, policyengineVersion)
          : await fetchMetadataApi(country);
      if (data.status !== 'ok' || !data.result?.version) {
        return rejectWithValue(
          data.message || 'Model information did not include a resolved version'
        );
      }
      return { data, country };
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Unknown error');
    }
  },
  {
    // Prevent duplicate fetches (e.g. from React StrictMode double-invoking effects)
    condition: (request, { getState }) => {
      if (
        isMetadataLoadRunning(getState().metadata, requestCountry(request), requestRoutes(request))
      ) {
        return false;
      }
    },
  }
);

const metadataSlice = createSlice({
  name: 'metadata',
  initialState,
  reducers: {
    setCurrentCountry(state, action: PayloadAction<string>) {
      if (state.currentCountry === action.payload) {
        return;
      }

      // Changing country invalidates any pending response as well as cached capabilities.
      return { ...initialState, currentCountry: action.payload };
    },
    clearMetadata(state) {
      return { ...initialState, currentCountry: state.currentCountry };
    },
    /**
     * Parameters loaded on demand from the v2 routes join the store, under
     * the model catalog load they were asked for only (see holdsCatalogLoad).
     */
    catalogParametersLoaded(
      state,
      action: PayloadAction<
        V2CatalogLoad & {
          parameters: ParameterMetadataCollection;
          parameterIds: Record<string, string>;
          missingNames: string[];
        }
      >
    ) {
      const { parameters, parameterIds, missingNames } = action.payload;
      if (!holdsCatalogLoad(state, action.payload)) {
        return;
      }
      Object.assign(state.parameters, parameters);
      state.v2ParameterIds = { ...state.v2ParameterIds, ...parameterIds };
      if (missingNames.length > 0) {
        state.v2MissingParameterNames = [
          ...new Set([...(state.v2MissingParameterNames ?? []), ...missingNames]),
        ];
      }
    },
    /**
     * Every variable of a catalog version, loaded once in the background on
     * the v2 routes, joins the store in v1's shape, with the dated values of
     * the parameters their adds or subtracts name, under the model catalog
     * load they were asked for only (see holdsCatalogLoad).
     */
    catalogVariablesLoaded(
      state,
      action: PayloadAction<
        V2CatalogLoad & {
          variables: Record<string, V1ShapedVariable>;
          partParameterValues: Record<string, ValuesList>;
        }
      >
    ) {
      const { loadId, variables, partParameterValues } = action.payload;
      if (!holdsCatalogLoad(state, action.payload)) {
        return;
      }
      state.variables = variables;
      state.v2PartParameterValues = partParameterValues;
      state.v2VariablesLoadId = loadId;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMetadataThunk.pending, (_state, action) => {
        const routes = requestRoutes(action.meta.arg);
        return {
          ...initialState,
          currentCountry: requestCountry(action.meta.arg),
          currentRequestId: action.meta.requestId,
          loading: true,
          ...(routes === 'v1' ? {} : { routes }),
        };
      })
      .addCase(fetchMetadataThunk.fulfilled, (state, action) => {
        const { data, country } = action.payload;
        if (
          !state.currentRequestId ||
          state.currentRequestId !== action.meta.requestId ||
          state.currentCountry !== country
        ) {
          return;
        }
        const body = data.result;

        state.loading = false;
        state.error = null;
        state.currentRequestId = undefined;
        state.currentCountry = country;

        // Transform API response to state
        state.variables = body.variables;
        state.parameters = body.parameters;
        state.entities = body.entities;
        state.variableModules = body.variableModules;
        state.economyOptions = body.economy_options;
        state.currentLawId = body.current_law_id;
        state.basicInputs = body.basicInputs;
        state.modelledPolicies = body.modelled_policies;
        state.version = body.version;
        state.spm = body.spm;

        if (requestRoutes(action.meta.arg) === 'v2') {
          // Parameters arrive on demand, so there is no whole tree to build:
          // v3 reads the tree one level at a time from the v2 routes.
          state.routes = 'v2';
          state.v2Catalog = body.v2Catalog ?? null;
          state.v2LoadId = action.meta.requestId;
          state.parameterTree = null;
          return;
        }

        // Build parameter tree from parameters (following V1 approach)
        try {
          state.parameterTree = buildParameterTree(body.parameters) || null;
        } catch (error) {
          state.parameterTree = null;
        }
      })
      .addCase(fetchMetadataThunk.rejected, (state, action) => {
        if (
          !state.currentRequestId ||
          state.currentRequestId !== action.meta.requestId ||
          state.currentCountry !== requestCountry(action.meta.arg)
        ) {
          return;
        }
        state.loading = false;
        state.currentRequestId = undefined;
        state.error = (action.payload as string) || action.error.message || 'Unknown error';
      });
  },
});

export const { setCurrentCountry, clearMetadata, catalogParametersLoaded, catalogVariablesLoaded } =
  metadataSlice.actions;

/** The v2 catalog version and model the store holds, once its model catalog is in; null otherwise. */
export function selectV2Catalog(state: { metadata: MetadataState }): V2CatalogReference | null {
  return state.metadata.routes === 'v2' ? (state.metadata.v2Catalog ?? null) : null;
}

/** The v2 catalog version the store holds, once its model catalog is in; null otherwise. */
export function selectV2CatalogVersion(state: { metadata: MetadataState }): string | null {
  return selectV2Catalog(state)?.policyengineVersion ?? null;
}

/** The catalog IDs of the parameters loaded on demand, by name. */
export function selectV2ParameterIds(state: { metadata: MetadataState }): Record<string, string> {
  return state.metadata.v2ParameterIds ?? {};
}

/** The load of the v2 model catalog the store holds; null before one is in. */
export function selectV2LoadId(state: { metadata: MetadataState }): string | null {
  return state.metadata.routes === 'v2' ? (state.metadata.v2LoadId ?? null) : null;
}

// currentCountry identifies both the active request and the metadata used by readiness checks.

export default metadataSlice.reducer;
