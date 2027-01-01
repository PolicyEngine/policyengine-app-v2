import { vi } from 'vitest';
import {
  createSearchWorkerHandler,
  type SearchWorkerMessage,
  type SearchWorkerRequest,
} from '@/libs/parameterSearchWorkerHandler';

/**
 * A stand-in for the browser's `Worker`, which jsdom lacks. By default it
 * records what the page posts and answers only when a test calls `reply`.
 * With `MockSearchWorker.runsRealHandler` set before it is created, it runs
 * the real search worker's handler in the test's thread instead: each
 * message is copied with `structuredClone`, as `postMessage` copies it
 * (moving the buffers in its transfer list, which empties them on the
 * sending side), and arrives after the current task, as a worker's does.
 */
export class MockSearchWorker {
  static instances: MockSearchWorker[] = [];
  /** Set before a worker is created to run the real handler in it. */
  static runsRealHandler = false;
  /** True while a mock worker's real handler runs, so a test can tell its work from the page's. */
  static handlerRunning = false;

  onmessage: ((event: MessageEvent<SearchWorkerMessage>) => void) | null = null;
  onerror: (() => void) | null = null;
  terminated = false;
  /** Typed loosely, so a test can read any request's fields from `mock.calls`. */
  postMessage = vi.fn((message: any, transfer?: Transferable[]) => {
    if (!this.handle || this.terminated) {
      return;
    }
    const handle = this.handle;
    const received: SearchWorkerRequest = structuredClone(message, { transfer: transfer ?? [] });
    void Promise.resolve().then(() => {
      if (this.terminated) {
        return;
      }
      MockSearchWorker.handlerRunning = true;
      try {
        handle(received);
      } catch {
        this.onerror?.();
      } finally {
        MockSearchWorker.handlerRunning = false;
      }
    });
  });
  terminate = vi.fn(() => {
    this.terminated = true;
  });
  private readonly handle: ((request: SearchWorkerRequest) => void) | null;

  constructor() {
    MockSearchWorker.instances.push(this);
    this.handle = MockSearchWorker.runsRealHandler
      ? createSearchWorkerHandler((message) => {
          const sent = structuredClone(message);
          void Promise.resolve().then(() => {
            if (!this.terminated) {
              this.onmessage?.({ data: sent } as MessageEvent<SearchWorkerMessage>);
            }
          });
        })
      : null;
  }

  reply(data: SearchWorkerMessage) {
    this.onmessage?.({ data } as MessageEvent<SearchWorkerMessage>);
  }

  /** Forgets every worker and goes back to recording only. */
  static reset() {
    MockSearchWorker.instances = [];
    MockSearchWorker.runsRealHandler = false;
    MockSearchWorker.handlerRunning = false;
  }
}
