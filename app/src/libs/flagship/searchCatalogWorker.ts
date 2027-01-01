import {
  searchParametersWidening,
  type ParameterSearchEntry,
  type ParameterSearchFilters,
} from '@/libs/parameterSearch';
import type { SearchWorkerMessage, SearchWorkerRequest } from '@/libs/parameterSearchWorkerHandler';
import { buildV2SearchCatalogFromBytes, v2FolderLabels } from './v2ParameterSearch';

/** What Build reads of its catalog besides searching: the worker's reply to `'build-catalog'`. */
export interface SearchCatalogReply {
  entries: ParameterSearchEntry[];
  /** Each folder's path and label. */
  folderLabels: [string, string][];
}

/** One search of Build's catalog. */
export interface CatalogSearchRequest {
  query: string;
  filters: ParameterSearchFilters;
  limit: number;
  /** The page's counts of picked parameters, which rank results (see searchPriors). */
  usageCounts: Map<string, number>;
}

export interface CatalogSearchAnswer {
  entries: ParameterSearchEntry[];
  /** Filters the entries satisfy, when wider than requested. */
  widenedFilters?: ParameterSearchFilters;
}

/**
 * Build's search catalog, built in the search worker, which keeps the
 * catalog's one index and answers every search from it.
 */
export interface SearchCatalogWorker {
  /**
   * Sends the worker a copy of `keptBytes`, the search file's bytes the
   * page keeps, and resolves with the entries and folder labels as soon as
   * they exist, before the worker builds the index. Only the copy is
   * transferred (which empties it on the page), so `keptBytes` stays whole.
   */
  buildCatalog: (keptBytes: ArrayBuffer, date: string) => Promise<SearchCatalogReply>;
  /** One search, answered once the worker's index exists. */
  search: (request: CatalogSearchRequest) => Promise<CatalogSearchAnswer>;
}

interface Pending<Value> {
  resolve: (value: Value) => void;
  reject: (reason: unknown) => void;
}

interface PendingSearch extends Pending<CatalogSearchAnswer> {
  request: CatalogSearchRequest;
}

/** The search worker, or null where `Worker` doesn't exist or won't start. */
function startSearchWorker(): Worker | null {
  if (typeof Worker === 'undefined') {
    return null;
  }
  try {
    return new Worker(new URL('../parameterSearch.worker.ts', import.meta.url), {
      type: 'module',
    });
  } catch {
    return null;
  }
}

/** Resolves `pending` with what `work` returns, or rejects it with what `work` throws. */
function settle<Value>(pending: Pending<Value>, work: () => Value): void {
  try {
    pending.resolve(work());
  } catch (error) {
    pending.reject(error);
  }
}

/**
 * One search worker and the requests it hasn't answered. Without a worker,
 * or once it fails (its `onerror`, which a failure while building the index
 * raises too), it builds the catalog on the page from the bytes the page
 * kept and answers every search there, as `useParameterSearch` does when
 * its own worker fails. It never reads the file again.
 */
class CatalogWorkerConnection implements SearchCatalogWorker {
  private worker: Worker | null;
  private keptBytes: ArrayBuffer | null = null;
  private date = '';
  private readonly pendingBuilds: Pending<SearchCatalogReply>[] = [];
  private readonly pendingSearches = new Map<number, PendingSearch>();
  private lastSearchId = 0;

  constructor() {
    this.worker = startSearchWorker();
    if (this.worker) {
      this.worker.onmessage = ({ data }: MessageEvent<SearchWorkerMessage>) => this.receive(data);
      this.worker.onerror = () => this.stopWorker();
    }
  }

  buildCatalog(keptBytes: ArrayBuffer, date: string): Promise<SearchCatalogReply> {
    this.keptBytes = keptBytes;
    this.date = date;
    const worker = this.worker;
    if (!worker) {
      return this.onPage(() => this.replyFromPage());
    }
    return new Promise((resolve, reject) => {
      this.pendingBuilds.push({ resolve, reject });
      const fileBytes = keptBytes.slice(0);
      worker.postMessage({ type: 'build-catalog', fileBytes, date } satisfies SearchWorkerRequest, [
        fileBytes,
      ]);
    });
  }

  search(request: CatalogSearchRequest): Promise<CatalogSearchAnswer> {
    const worker = this.worker;
    if (!worker) {
      return this.onPage(() => this.searchOnPage(request));
    }
    const id = ++this.lastSearchId;
    return new Promise((resolve, reject) => {
      this.pendingSearches.set(id, { request, resolve, reject });
      worker.postMessage({ type: 'search', id, ...request } satisfies SearchWorkerRequest);
    });
  }

  /** Stops the worker; whatever is still asked of it is answered on the page. */
  terminate(): void {
    this.stopWorker();
  }

  private receive(message: SearchWorkerMessage): void {
    if ('type' in message) {
      // The worker answers 'build-catalog' messages in the order they were sent.
      const build = this.pendingBuilds.shift();
      if (message.type === 'catalog') {
        build?.resolve({ entries: message.entries, folderLabels: message.folderLabels });
      } else {
        build?.reject(new Error(message.message));
      }
      return;
    }
    const search = this.pendingSearches.get(message.id);
    this.pendingSearches.delete(message.id);
    search?.resolve({ entries: message.entries, widenedFilters: message.widenedFilters });
  }

  private stopWorker(): void {
    this.worker?.terminate();
    this.worker = null;
    for (const build of this.pendingBuilds.splice(0)) {
      settle(build, () => this.replyFromPage());
    }
    const searches = [...this.pendingSearches.values()];
    this.pendingSearches.clear();
    for (const search of searches) {
      settle(search, () => this.searchOnPage(search.request));
    }
  }

  private catalogOnPage() {
    if (!this.keptBytes) {
      throw new Error('The search file has not been read yet.');
    }
    return buildV2SearchCatalogFromBytes(this.keptBytes, this.date);
  }

  private replyFromPage(): SearchCatalogReply {
    const catalog = this.catalogOnPage();
    return { entries: catalog.entries, folderLabels: v2FolderLabels(catalog.collection) };
  }

  private searchOnPage(request: CatalogSearchRequest): CatalogSearchAnswer {
    const result = searchParametersWidening(
      this.catalogOnPage().index,
      request.query,
      request.limit,
      request.filters
    );
    return {
      entries: result.entries,
      widenedFilters: result.filters === request.filters ? undefined : result.filters,
    };
  }

  private onPage<Value>(work: () => Value): Promise<Value> {
    return new Promise((resolve, reject) => settle({ resolve, reject }, work));
  }
}

/** One worker per catalog version, for the page's lifetime. */
const workersByCatalogVersion = new Map<string, CatalogWorkerConnection>();

/**
 * The search worker for a catalog version's Build catalog, started by the
 * first call, so that it starts while the search file's bytes are read.
 */
export function searchCatalogWorkerFor(
  countryId: string,
  policyengineVersion: string
): SearchCatalogWorker {
  const key = `${countryId} ${policyengineVersion}`;
  let connection = workersByCatalogVersion.get(key);
  if (!connection) {
    connection = new CatalogWorkerConnection();
    workersByCatalogVersion.set(key, connection);
  }
  return connection;
}

/** Stops every catalog worker and forgets it, so each test starts with none. */
export function terminateSearchCatalogWorkers(): void {
  for (const connection of workersByCatalogVersion.values()) {
    connection.terminate();
  }
  workersByCatalogVersion.clear();
}
