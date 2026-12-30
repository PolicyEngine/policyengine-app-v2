import { vi } from 'vitest';
import { modelCatalogEnvelope } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';

export type RouteHandler = (url: URL, request: Request) => Response | Promise<Response>;

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Stubs the global fetch the Public API client uses, answering each v2
 * route from `handlers` by path; `/v2/model-catalog` answers with the US
 * fixture unless a handler replaces it. Returns the stub, so tests can
 * count the requests each path received.
 */
export function stubPublicApiFetch(handlers: Record<string, RouteHandler> = {}) {
  const routes: Record<string, RouteHandler> = {
    '/v2/model-catalog': () => jsonResponse(modelCatalogEnvelope()),
    ...handlers,
  };
  const fetchStub = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    // Without its signal: API v1's clients pass jsdom's, which Node's Request refuses.
    const request =
      input instanceof Request
        ? input
        : new Request(absoluteUrl(String(input)), { ...init, signal: undefined });
    const url = new URL(request.url);
    const publicApiPath = publicApiPathOf(url);
    const handler = routes[publicApiPath];
    if (!handler) {
      return jsonResponse({ status: 'error', message: `No stub for ${publicApiPath}` }, 404);
    }
    return handler(url, request);
  });
  vi.stubGlobal('fetch', fetchStub);
  return fetchStub;
}

/**
 * Lets a page of a test send a request with a signal to stop it, as a read
 * repeated until it is finished does: jsdom's signals aren't Node's, and
 * Node's Request refuses them. `vi.unstubAllGlobals` ends it.
 */
export function stubRequestSignals() {
  const NodeRequest = globalThis.Request;
  vi.stubGlobal(
    'Request',
    class extends NodeRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(input, { ...init, signal: undefined });
      }
    }
  );
}

/**
 * A route handler whose first request gets its answer (`first`) only once
 * the test calls `release`, so a test can act while that request is still
 * out; every later request is answered at once by `later`.
 */
export function holdFirstRequest({ first, later }: { first: RouteHandler; later: RouteHandler }): {
  handler: RouteHandler;
  release: () => void;
} {
  let release!: () => void;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requestCount = 0;
  return {
    handler: async (url, request) => {
      requestCount += 1;
      if (requestCount > 1) {
        return later(url, request);
      }
      await released;
      return first(url, request);
    },
    release,
  };
}

/** A same-origin path (`/api/…`), as the app's other clients send, made absolute. */
function absoluteUrl(input: string): string {
  return new URL(input, 'http://localhost').toString();
}

/**
 * Every request the stub received, in order, as its method and the path it
 * names (the calculator's route prefix removed): "POST /v2/policies".
 */
export function requestsSent(fetchStub: ReturnType<typeof stubPublicApiFetch>): string[] {
  return fetchStub.mock.calls.map(([input, init]) => {
    const method = input instanceof Request ? input.method : (init?.method ?? 'GET');
    return `${method} ${publicApiPathOf(input)}`;
  });
}

/** The requests the stub received for one path. */
export function requestsTo(fetchStub: ReturnType<typeof stubPublicApiFetch>, path: string): URL[] {
  return fetchStub.mock.calls
    .map(([input]) => new URL(input instanceof Request ? input.url : absoluteUrl(String(input))))
    .filter((url) => publicApiPathOf(url) === path);
}
