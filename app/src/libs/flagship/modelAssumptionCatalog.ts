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
import { formatLabelParts } from '@/utils/parameterLabels';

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

/**
 * What making a dynamic needs from the category: each dynamic parameter's
 * catalog ID (`POST /v2/dynamics` names parameters by it) and its metadata
 * (label, unit and current-law values).
 */
export type DynamicParameterCatalog = Pick<ModelAssumptionCatalog, 'parameterIds' | 'parameters'>;

/** The root's path: none, since the category's top folders sit under no one node. */
const ROOT_PATH = '';

const isFolder = (node: ParameterTreeNode) => node.type === 'parameterNode';

/** The tree's root, holding the category's top folders. */
function rootNode(children: ParameterTreeNode[]): ParameterTreeNode {
  return { name: ROOT_PATH, label: 'Model assumptions', index: 0, type: 'parameterNode', children };
}

/**
 * The top folders of a forest: while the top is one folder holding only
 * folders, its children are the top instead; and a top folder that holds
 * only one folder gives way to that folder. A folder holding assumptions
 * of its own stays, since the policy browser shows only folders at the top.
 */
function topFolders(forest: ParameterTreeNode[]): ParameterTreeNode[] {
  let top = forest;
  while (
    top.length === 1 &&
    isFolder(top[0]) &&
    (top[0].children?.length ?? 0) > 0 &&
    top[0].children!.every(isFolder)
  ) {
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
  return rootNode(sortTreeInPlace(topFolders(buildParameterForest(parameters, assumptions))));
}

/** The policy tree's root, which policy search's breadcrumbs leave out. */
const POLICY_ROOT = 'gov';

/**
 * An entry whose path starts outside `gov` (the US top-level `simulation`)
 * with its top node's label first in its breadcrumb. Policy search's
 * breadcrumbs leave a path's first key out, since for a policy parameter it
 * is always `gov`.
 */
function withTopNodeInBreadcrumb(
  entry: ParameterSearchEntry,
  parameters: ParameterMetadataCollection
): ParameterSearchEntry {
  const topKey = entry.path.split(/[.[]/)[0];
  const topLabel = parameters[topKey]?.label;
  if (topKey === POLICY_ROOT || !topLabel) {
    return entry;
  }
  const capitalized = topLabel.charAt(0).toUpperCase() + topLabel.slice(1);
  return { ...entry, breadcrumb: formatLabelParts([capitalized, entry.breadcrumb]) };
}

export function buildModelAssumptionCatalog(
  loaded: LoadedModelAssumptions
): ModelAssumptionCatalog {
  const { parameters } = loaded;
  const entries = buildParameterSearchEntries(parameters)
    .map((entry) => withTopNodeInBreadcrumb(entry, parameters))
    .sort((first, second) => first.path.localeCompare(second.path));
  return {
    policyengineVersion: loaded.policyengineVersion,
    parameters,
    parameterIds: loaded.parameterIds,
    tree: modelAssumptionTree(parameters),
    entries,
    entriesByPath: new Map(entries.map((entry) => [entry.path, entry])),
    addablePaths: new Set(entries.map((entry) => entry.path)),
    // Every entry is a model assumption, so none ranks lower for its path.
    index: createParameterSearchIndex(
      entries,
      buildConceptClusters(parameters),
      buildConceptAliases(parameters),
      undefined,
      { ranksPathsLower: false }
    ),
  };
}

/** A catalog with no assumptions: what app v3 has before the category loads, and on the v1 routes. */
export const EMPTY_MODEL_ASSUMPTION_CATALOG: ModelAssumptionCatalog = {
  policyengineVersion: null,
  parameters: {},
  parameterIds: {},
  tree: rootNode([]),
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

/**
 * Whether a path is one of the category's model assumptions (a dynamic
 * parameter), not a policy parameter or one of the category's folders.
 * False for every path while the category has not loaded, and on the v1
 * routes, where the catalog is empty.
 */
export function isDynamicParameter(catalog: ModelAssumptionCatalog, path: string): boolean {
  return catalog.parameters[path]?.type === 'parameter';
}

/**
 * A policy's parameters split by the category, each list in order: its
 * policy changes, and the dynamic parameters that a policy saved before
 * dynamics had their own control can set. Nothing is dynamic on the v1
 * routes or before the category loads.
 */
export function splitDynamicParameters<Item extends { name: string }>(
  catalog: ModelAssumptionCatalog,
  parameters: Item[]
): { policy: Item[]; dynamics: Item[] } {
  const policy: Item[] = [];
  const dynamics: Item[] = [];
  for (const parameter of parameters) {
    (isDynamicParameter(catalog, parameter.name) ? dynamics : policy).push(parameter);
  }
  return { policy, dynamics };
}

/** A path and each path above it, top first: `a.b.c` → `a`, `a.b`, `a.b.c`. */
function pathAndAncestors(path: string): string[] {
  const parts = path.split('.');
  return parts.map((_, index) => parts.slice(0, index + 1).join('.'));
}

/**
 * A model assumption's name in the model-assumptions control: the labels
 * of the folders below its top folder, then its own, so neither of the US
 * top folders (both labelled "Simulation") starts every name. The path
 * itself when the category does not have it.
 */
export function dynamicParameterName(catalog: ModelAssumptionCatalog, path: string): string {
  if (!isDynamicParameter(catalog, path)) {
    return path;
  }
  const topFolder = (catalog.tree.children ?? []).find((folder) =>
    path.startsWith(`${folder.name}.`)
  );
  const labels = pathAndAncestors(path)
    .filter((prefix) => !topFolder || prefix.length > topFolder.name.length)
    .map((prefix) => catalog.parameters[prefix]?.label)
    .filter((label): label is string => Boolean(label))
    .map((label) => label.charAt(0).toUpperCase() + label.slice(1));
  return labels.length > 0 ? formatLabelParts(labels) : path;
}
