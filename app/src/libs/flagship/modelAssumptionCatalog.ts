import type { LoadedModelAssumptions } from '@/api/publicApi/catalogDynamicParameters';
import { buildParameterForest, sortTreeInPlace } from '@/libs/buildParameterTree';
import {
  buildConceptAliases,
  buildConceptClusters,
  buildParameterSearchEntries,
  createParameterSearchIndex,
  searchParameters,
  type ParameterSearchEntry,
  type ParameterSearchIndex,
} from '@/libs/parameterSearch';
import type { ParameterTreeNode } from '@/types/metadata';
import type {
  ParameterMetadata,
  ParameterMetadataCollection,
} from '@/types/metadata/parameterMetadata';

/**
 * App v3's model assumptions on the API v2 routes, kept apart from policy
 * parameters: their own tree and their own search, built in the browser
 * from the catalog version's whole model-assumption category (see
 * `api/publicApi/catalogDynamicParameters`), which has no search file.
 *
 * The tree has the shape the policy browser reads (`PolicyBrowser`), and
 * the search uses policy search's builders and ranking
 * (`libs/parameterSearch`), so the model-assumptions control can show the
 * category as the policy editor shows policy parameters.
 */
export interface ModelAssumptionCatalog {
  /** The catalog version the assumptions belong to, or null when there are none. */
  policyengineVersion: string | null;
  /** Labels, units, descriptions and current-law values, and every node above them. */
  parameters: ParameterMetadataCollection;
  /** Each assumption's catalog ID, which `POST /v2/dynamics` takes. */
  parameterIds: Record<string, string>;
  /**
   * A root node (no path of its own) whose children are the category's top
   * folders, each sorted by label. A folder that holds only one folder at
   * the top is skipped, so the top folders are `gov.simulation` and the
   * US's `simulation`, or the UK's `gov.simulation` and `gov.dynamic`,
   * rather than `gov` alone.
   */
  tree: ParameterTreeNode;
  /** One search entry per assumption a draft can edit today, in name order. */
  entries: ParameterSearchEntry[];
  entriesByPath: Map<string, ParameterSearchEntry>;
  /** The assumptions a draft can take: those with search entries. */
  addablePaths: Set<string>;
  index: ParameterSearchIndex;
}

/** The root's path: none, since the category's top folders sit under no one node. */
const ROOT_PATH = '';

const isFolder = (node: ParameterTreeNode) => node.type === 'parameterNode';

/**
 * The top folders of a forest: while the top holds one folder, its
 * children are the top instead; and a top folder that holds only one
 * folder gives way to that folder.
 */
function topFolders(forest: ParameterTreeNode[]): ParameterTreeNode[] {
  let top = forest;
  while (top.length === 1 && isFolder(top[0]) && (top[0].children?.length ?? 0) > 0) {
    top = top[0].children!;
  }
  return top.map((node) => {
    let folder = node;
    while (folder.children?.length === 1 && isFolder(folder.children[0])) {
      folder = folder.children[0];
    }
    return folder;
  });
}

function modelAssumptionTree(parameters: ParameterMetadataCollection): ParameterTreeNode {
  const assumptions = Object.values(parameters).filter(
    (parameter): parameter is ParameterMetadata => parameter.type === 'parameter'
  );
  const children = sortTreeInPlace(topFolders(buildParameterForest(parameters, assumptions)));
  return {
    name: ROOT_PATH,
    label: 'Model assumptions',
    index: 0,
    type: 'parameterNode',
    children,
  };
}

export function buildModelAssumptionCatalog(
  loaded: LoadedModelAssumptions
): ModelAssumptionCatalog {
  const { parameters } = loaded;
  const entries = buildParameterSearchEntries(parameters).sort((first, second) =>
    first.path.localeCompare(second.path)
  );
  return {
    policyengineVersion: loaded.policyengineVersion,
    parameters,
    parameterIds: loaded.parameterIds,
    tree: modelAssumptionTree(parameters),
    entries,
    entriesByPath: new Map(entries.map((entry) => [entry.path, entry])),
    addablePaths: new Set(entries.map((entry) => entry.path)),
    index: createParameterSearchIndex(
      entries,
      buildConceptClusters(parameters),
      buildConceptAliases(parameters)
    ),
  };
}

/** A catalog with no assumptions: what app v3 has before the category loads, and on the v1 routes. */
export const EMPTY_MODEL_ASSUMPTION_CATALOG: ModelAssumptionCatalog = {
  policyengineVersion: null,
  parameters: {},
  parameterIds: {},
  tree: {
    name: ROOT_PATH,
    label: 'Model assumptions',
    index: 0,
    type: 'parameterNode',
    children: [],
  },
  entries: [],
  entriesByPath: new Map(),
  addablePaths: new Set(),
  index: createParameterSearchIndex([]),
};

/** Policy search ignores a query shorter than this; here it lists every assumption. */
const SHORTEST_QUERY = 2;

/**
 * The assumptions matching `query`, the best match first, as policy search
 * ranks them, but every match rather than the first ten, and one result
 * per assumption. A query too short to search lists every assumption, in
 * name order.
 */
export function filterModelAssumptions(
  catalog: ModelAssumptionCatalog,
  query: string
): ParameterSearchEntry[] {
  if (query.trim().length < SHORTEST_QUERY) {
    return catalog.entries;
  }
  return searchParameters(catalog.index, query, catalog.entries.length, undefined, {
    collapseStateBreakdowns: false,
  });
}
