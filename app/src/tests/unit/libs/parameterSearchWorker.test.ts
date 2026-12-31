import { afterEach, describe, expect, test, vi } from 'vitest';
import { buildV2SearchCatalog } from '@/libs/flagship/v2ParameterSearch';
import { createParameterSearchIndex, DEFAULT_SEARCH_FILTERS } from '@/libs/parameterSearch';
import {
  createSearchWorkerHandler,
  type SearchWorkerMessage,
  type SearchWorkerResponse,
} from '@/libs/parameterSearchWorkerHandler';
import {
  SEARCH_QUALITY_QUERIES,
  searchFileBytes,
  searchQualitySearchFile,
  US_SEARCH_FILE,
} from '@/tests/fixtures/api/publicApi/searchFileMocks';
import { MockSearchWorker } from '@/tests/fixtures/hooks/parameterSearchWorker';

/** Counts the search indexes built, and which of them a mock worker built. */
vi.mock('@/libs/parameterSearch', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/libs/parameterSearch')>();
  return { ...actual, createParameterSearchIndex: vi.fn(actual.createParameterSearchIndex) };
});

const CATALOG_DATE = '2026-12-31';
const NO_USAGE = new Map<string, number>();

afterEach(() => {
  MockSearchWorker.reset();
  vi.mocked(createParameterSearchIndex).mockClear();
});

describe('the search worker given a search file', () => {
  test("given a search file's bytes then the worker replies with the entries before it builds the index, and builds the index once", () => {
    // Given
    const posted: { message: SearchWorkerMessage; indexesBuiltBefore: number }[] = [];
    const handle = createSearchWorkerHandler((message) =>
      posted.push({
        message,
        indexesBuiltBefore: vi.mocked(createParameterSearchIndex).mock.calls.length,
      })
    );
    vi.mocked(createParameterSearchIndex).mockClear();

    // When
    handle({
      type: 'build-catalog',
      fileBytes: searchFileBytes(US_SEARCH_FILE),
      date: CATALOG_DATE,
    });
    handle({
      type: 'search',
      id: 1,
      query: 'standard deduction',
      filters: DEFAULT_SEARCH_FILTERS,
      limit: 10,
      usageCounts: NO_USAGE,
    });

    // Then
    const indexesBuilt = vi.mocked(createParameterSearchIndex).mock.calls.length;
    const reference = buildV2SearchCatalog(US_SEARCH_FILE, CATALOG_DATE);
    expect(posted[0].message).toEqual({
      type: 'catalog',
      entries: reference.entries,
      folderLabels: expect.arrayContaining([['gov.irs.deductions.standard', 'Standard deduction']]),
    });
    expect(posted[0].indexesBuiltBefore).toBe(0);
    const answer = posted[1].message as SearchWorkerResponse;
    expect(answer.id).toBe(1);
    expect(answer.entries.length).toBeGreaterThan(0);
    expect(indexesBuilt).toBe(1);
  });

  test("given a file in another format then the worker answers with today's format message", () => {
    // Given
    const posted: SearchWorkerMessage[] = [];
    const handle = createSearchWorkerHandler((message) => posted.push(message));

    // When
    handle({
      type: 'build-catalog',
      fileBytes: searchFileBytes({ ...US_SEARCH_FILE, format: 1 }),
      date: CATALOG_DATE,
    });

    // Then
    expect(posted).toEqual([
      {
        type: 'catalog-failed',
        message: 'The Public API sent search file format 1; this app reads format 2.',
      },
    ]);
  });
});

/** Posts a search to a mock worker running the real handler, and waits for its answer. */
function searchIn(
  worker: MockSearchWorker,
  id: number,
  { query, limit, filters }: (typeof SEARCH_QUALITY_QUERIES)[number]
): Promise<SearchWorkerResponse> {
  return new Promise((resolve) => {
    worker.onmessage = ({ data }) => {
      if (!('type' in data) && data.id === id) {
        resolve(data);
      }
    };
    worker.postMessage({ type: 'search', id, query, filters, limit, usageCounts: NO_USAGE });
  });
}

/** Waits for a mock worker's reply to build-catalog. */
function catalogReplyOf(worker: MockSearchWorker): Promise<SearchWorkerMessage> {
  return new Promise((resolve) => {
    worker.onmessage = ({ data }) => resolve(data);
  });
}

describe("the search worker against today's path", () => {
  test.each([
    ['US_SEARCH_FILE', US_SEARCH_FILE],
    ['the search quality collection as a search file', searchQualitySearchFile()],
  ])(
    'given %s then build-catalog and search answer the search quality queries as buildV2SearchCatalog, init and search do',
    async (_name, file) => {
      // Given: today's path, an index built on the page and copied to a worker with 'init'
      MockSearchWorker.runsRealHandler = true;
      const todaysWorker = new MockSearchWorker();
      const { index } = buildV2SearchCatalog(file, CATALOG_DATE);
      todaysWorker.postMessage({
        type: 'init',
        entries: index.entries,
        clusters: index.clusters,
        aliases: index.aliases,
        stateNames: index.stateNames,
        ranksPathsLower: index.ranksPathsLower,
      });
      // And the new path, the file's bytes sent to a worker that builds everything
      const catalogWorker = new MockSearchWorker();
      const reply = catalogReplyOf(catalogWorker);
      const fileBytes = searchFileBytes(file);
      catalogWorker.postMessage({ type: 'build-catalog', fileBytes, date: CATALOG_DATE }, [
        fileBytes,
      ]);
      expect(await reply).toMatchObject({ type: 'catalog' });

      // When / Then
      let id = 0;
      for (const search of SEARCH_QUALITY_QUERIES) {
        id += 1;
        const todaysAnswer = await searchIn(todaysWorker, id, search);
        const newAnswer = await searchIn(catalogWorker, id, search);
        expect(
          newAnswer.entries.map((entry) => entry.path),
          `${search.query}, limit ${search.limit}, ${JSON.stringify(search.filters)}`
        ).toEqual(todaysAnswer.entries.map((entry) => entry.path));
        expect(newAnswer.widenedFilters).toEqual(todaysAnswer.widenedFilters);
      }
    }
  );
});
