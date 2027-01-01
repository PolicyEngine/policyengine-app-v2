import type { ParameterSearchFile, ParameterSearchFileParameter } from '@/api/publicApi/searchFile';
import { SUPPORTED_SEARCH_FILE_FORMAT } from '@/api/publicApi/searchFileFormat';
import {
  buildConceptAliases,
  buildConceptClusters,
  buildParameterSearchEntries,
  buildStateNames,
  createParameterSearchIndex,
  type ParameterSearchEntry,
  type ParameterSearchIndex,
} from '@/libs/parameterSearch';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';

/**
 * v3's parameter search on the v2 routes: the search file of the catalog
 * version, turned into the collection v3's existing search builders read
 * (`libs/parameterSearch`, unchanged), so the same entries, clusters,
 * aliases and index come out as from v1's whole metadata.
 *
 * The collection holds labels, units and descriptions only: values are not
 * in the file and load on demand. Which parameters a draft can take comes
 * from the file's `editable` and `editable_changes`, for a given date.
 */

/**
 * v1's label for a parameter or node without one: "bracket N" for a
 * bracket, otherwise the last part of its path with spaces for underscores.
 */
export function v1FallbackLabel(path: string): string {
  const bracket = /\[(\d+)\]$/.exec(path);
  if (bracket) {
    return `bracket ${Number(bracket[1]) + 1}`;
  }
  return (path.split('.').pop() ?? path).replaceAll('_', ' ');
}

/** Every node above `path`: `a.b[0].c` has `a`, `a.b`, `a.b[0]`. */
export function ancestorPaths(path: string): string[] {
  const ancestors: string[] = [];
  for (let index = 1; index < path.length; index += 1) {
    if (path[index] === '.' || path[index] === '[') {
      ancestors.push(path.slice(0, index));
    }
  }
  return ancestors;
}

/**
 * The search file as a parameter collection: each parameter a reform can
 * change (economy and household set, as the file lists only those), each
 * parameter a reform cannot change (flags off, so search leaves it out but
 * its label still feeds concept clusters and aliases), every labelled node,
 * and every unlabelled node above a parameter with v1's fallback label, as
 * v1's metadata listed every node.
 */
export function searchCollectionFromFile(file: ParameterSearchFile): ParameterMetadataCollection {
  const collection: ParameterMetadataCollection = {};
  for (const node of file.nodes) {
    collection[node.path] = { type: 'parameterNode', parameter: node.path, label: node.label };
  }
  for (const parameter of file.parameters) {
    collection[parameter.path] = {
      type: 'parameter',
      parameter: parameter.path,
      label: parameter.label ?? v1FallbackLabel(parameter.path),
      unit: parameter.unit,
      description: parameter.description,
      economy: true,
      household: true,
    };
  }
  for (const parameter of file.other_parameters) {
    collection[parameter.path] = {
      type: 'parameter',
      parameter: parameter.path,
      label: parameter.label ?? v1FallbackLabel(parameter.path),
      economy: false,
      household: false,
    };
  }
  for (const path of Object.keys(collection)) {
    for (const ancestor of ancestorPaths(path)) {
      if (!collection[ancestor]) {
        collection[ancestor] = {
          type: 'parameterNode',
          parameter: ancestor,
          label: v1FallbackLabel(ancestor),
        };
      }
    }
  }
  return collection;
}

/** Whether a draft can edit the parameter's current-law value on `date` (YYYY-MM-DD). */
export function editableOn(parameter: ParameterSearchFileParameter, date: string): boolean {
  let editable = parameter.editable;
  const changes = [...(parameter.editable_changes ?? [])].sort((first, second) =>
    first.start_date.localeCompare(second.start_date)
  );
  for (const change of changes) {
    if (change.start_date.slice(0, 10) <= date) {
      editable = change.editable;
    }
  }
  return editable;
}

/**
 * Whether the search file's parameter is a list of names, which Build
 * edits as a checklist. The file has no values, so a list is told by what
 * it says: a parameter it never marks as editable is a list, unless it is
 * a rate (`/1`), a date or part of a bracket. On the versions API v1 uses
 * this gives the same lists as their values do: 636 in the US and 79 in
 * the UK.
 */
export function isNameListInFile(parameter: ParameterSearchFileParameter): boolean {
  return (
    !parameter.editable &&
    !(parameter.editable_changes ?? []).some((change) => change.editable) &&
    parameter.unit !== '/1' &&
    parameter.unit !== 'date' &&
    !parameter.path.includes('[')
  );
}

/** What v3's search and draft editor read, built from one search file for one date. */
export interface V2SearchCatalog {
  /** Labels, units and descriptions of every parameter and node in the file. */
  collection: ParameterMetadataCollection;
  /** The parameters a draft can take on the date, as search entries. */
  entries: ParameterSearchEntry[];
  index: ParameterSearchIndex;
  entriesByPath: Map<string, ParameterSearchEntry>;
  addablePaths: Set<string>;
  clusters: string[][];
}

const catalogsByFile = new WeakMap<ParameterSearchFile, Map<string, V2SearchCatalog>>();

/** Today, as the date part of an ISO timestamp. */
export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * The search file in `bytes`, the body of `GET /v2/parameters/search-file`
 * (UTF-8 JSON), refused unless it is the format this app reads. The search
 * worker reads the file this way, so the page never holds it parsed.
 */
export function parseV2SearchFile(bytes: ArrayBuffer): ParameterSearchFile {
  const file = JSON.parse(new TextDecoder().decode(bytes)) as ParameterSearchFile;
  if (file.format !== SUPPORTED_SEARCH_FILE_FORMAT) {
    throw new Error(
      `The Public API sent search file format ${file.format}; this app reads format ${SUPPORTED_SEARCH_FILE_FORMAT}.`
    );
  }
  return file;
}

/**
 * The first part of the catalog: the file as a collection, and the
 * parameters a draft can take on `date` as search entries. The search
 * worker calls it, replies to the page with the entries, then calls
 * `buildV2SearchIndex`; the page calls both through `buildV2SearchCatalog`
 * only where there is no worker, on Ask, and in tests.
 */
export function buildV2SearchEntries(
  file: ParameterSearchFile,
  date: string
): { collection: ParameterMetadataCollection; entries: ParameterSearchEntry[] } {
  const collection = searchCollectionFromFile(file);
  const editable = new Set(
    file.parameters.filter((parameter) => editableOn(parameter, date)).map((entry) => entry.path)
  );
  // Lists of names too, which Build edits as checklists, ranked as on v1.
  const nameLists = new Set(file.parameters.filter(isNameListInFile).map((entry) => entry.path));
  const entries = buildParameterSearchEntries(collection)
    .filter((entry) => editable.has(entry.path) || nameLists.has(entry.path))
    .map((entry) => (nameLists.has(entry.path) ? { ...entry, nameList: true } : entry));
  return { collection, entries };
}

/**
 * The second part of the catalog, which serves only searches: the
 * same-meaning name groups, the aliases, the state names and the index
 * over the entries. The search worker calls it after its reply to the page.
 */
export function buildV2SearchIndex(
  collection: ParameterMetadataCollection,
  entries: ParameterSearchEntry[]
): { index: ParameterSearchIndex; clusters: string[][] } {
  const clusters = buildConceptClusters(collection);
  return {
    index: createParameterSearchIndex(
      entries,
      clusters,
      buildConceptAliases(collection),
      buildStateNames(collection)
    ),
    clusters,
  };
}

/**
 * Each folder's path and label: what the page asks labels of (a folder's
 * breadcrumb and its subfolders), sent with the worker's reply.
 */
export function v2FolderLabels(collection: ParameterMetadataCollection): [string, string][] {
  const labels: [string, string][] = [];
  for (const [path, item] of Object.entries(collection)) {
    if (item?.type === 'parameterNode' && typeof item.label === 'string') {
      labels.push([path, item.label]);
    }
  }
  return labels;
}

/**
 * The search catalog for a file on a date, built once per file and date
 * (the file is large, so every reader shares one build).
 */
export function buildV2SearchCatalog(
  file: ParameterSearchFile,
  date: string = todayIsoDate()
): V2SearchCatalog {
  const byDate = catalogsByFile.get(file) ?? new Map<string, V2SearchCatalog>();
  catalogsByFile.set(file, byDate);
  const built = byDate.get(date);
  if (built) {
    return built;
  }

  const { collection, entries } = buildV2SearchEntries(file, date);
  const { index, clusters } = buildV2SearchIndex(collection, entries);
  const catalog: V2SearchCatalog = {
    collection,
    entries,
    index,
    entriesByPath: new Map(entries.map((entry) => [entry.path, entry])),
    addablePaths: new Set(entries.map((entry) => entry.path)),
    clusters,
  };
  byDate.set(date, catalog);
  return catalog;
}

const filesByBytes = new WeakMap<ArrayBuffer, ParameterSearchFile>();

/**
 * The search catalog for the file in `bytes` on a date, built on the page:
 * Ask's, and Build's where the search worker doesn't exist or failed. The
 * bytes are parsed once per buffer, so every such reader shares one build.
 */
export function buildV2SearchCatalogFromBytes(
  bytes: ArrayBuffer,
  date: string = todayIsoDate()
): V2SearchCatalog {
  let file = filesByBytes.get(bytes);
  if (!file) {
    file = parseV2SearchFile(bytes);
    filesByBytes.set(bytes, file);
  }
  return buildV2SearchCatalog(file, date);
}
