import {
  createSearchWorkerHandler,
  type SearchWorkerRequest,
} from './parameterSearchWorkerHandler';

/**
 * The search worker: builds Build's catalog and its index from the search
 * file's bytes (`'build-catalog'`), or copies an index the page built
 * (`'init'`), and answers each `'search'` from it. The handler and its
 * message types are in `parameterSearchWorkerHandler.ts`.
 */
const handle = createSearchWorkerHandler((message) => self.postMessage(message));
self.onmessage = ({ data }: MessageEvent<SearchWorkerRequest>) => handle(data);
