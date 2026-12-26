// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

// App v3's server routes, which answered 404 on a deployment that brought app
// v2 back (NEXT_PUBLIC_FLAGSHIP_SHELL set to "false") before E3 · 2. Each
// request here is one the route answers itself without calling another
// service, except the UK chat, whose service is stubbed.

const NOT_FOUND = 404;

/** The UK chat service's answer, passed on by the route. */
const UK_CHAT_ANSWER = { reply: 'Hello' };

function post(path: string, body: unknown): Request {
  return new Request(`http://localhost${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function modelValidation(): Promise<Response> {
  const { POST } = await import('../../../../../calculator-app/src/app/api/model-validation/route');
  return POST(post('/api/model-validation', {}));
}

async function calibrationTargets(): Promise<Response> {
  const { POST } =
    await import('../../../../../calculator-app/src/app/api/calibration-targets/route');
  return POST(post('/api/calibration-targets', { country: 'ca' }));
}

async function scorecardComparisons(): Promise<Response> {
  const { POST } =
    await import('../../../../../calculator-app/src/app/api/scorecard-comparisons/route');
  return POST(post('/api/scorecard-comparisons', {}));
}

async function usAsk(): Promise<Response> {
  const { POST } =
    await import('../../../../../calculator-app/src/app/api/us-ask/chat/message/route');
  return POST(post('/api/us-ask/chat/message', { messages: [] }));
}

async function ukChat(): Promise<Response> {
  const { POST } =
    await import('../../../../../calculator-app/src/app/api/uk-chat/[...path]/route');
  return POST(post('/api/uk-chat/chat/message', { messages: [] }), {
    params: Promise.resolve({ path: ['chat', 'message'] }),
  });
}

beforeEach(() => {
  vi.resetModules();
  // The value that brought app v2 back before E3 · 2.
  vi.stubEnv('NEXT_PUBLIC_FLAGSHIP_SHELL', 'false');
  vi.stubEnv('ANTHROPIC_API_KEY', '');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(UK_CHAT_ANSWER)));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("app v3's server routes on a deployment that still sets NEXT_PUBLIC_FLAGSHIP_SHELL to false", () => {
  test.each([
    ['/api/model-validation, asked for nothing', 400, modelValidation],
    ['/api/calibration-targets, asked for an unsupported country', 400, calibrationTargets],
    ['/api/scorecard-comparisons, asked for nothing', 400, scorecardComparisons],
  ])('given %s then the route answers %i itself, not 404', async (_, expected, request) => {
    // When
    const response = await request();

    // Then
    expect(response.status).toBe(expected);
  });

  test('given the US Ask chat is on but has no model key then its route answers 503, not 404', async () => {
    // Given
    vi.stubEnv('NEXT_PUBLIC_US_ASK', 'on');

    // When
    const response = await usAsk();

    // Then
    expect(response.status).toBe(503);
  });

  test("given the UK chat is on then its route passes on the chat service's answer, not 404", async () => {
    // Given
    vi.stubEnv('NEXT_PUBLIC_UK_CHAT', 'on');

    // When
    const response = await ukChat();

    // Then
    expect([response.status, await response.json()]).toEqual([200, UK_CHAT_ANSWER]);
  });

  test.each([
    ['the US Ask chat', usAsk],
    ['the UK chat', ukChat],
  ])(
    'given %s is off, as it is while paused, then its route still answers 404',
    async (_, request) => {
      // Given
      vi.stubEnv('NEXT_PUBLIC_FLAGSHIP_SHELL', '');
      vi.stubEnv('NEXT_PUBLIC_US_ASK', '');
      vi.stubEnv('NEXT_PUBLIC_UK_CHAT', '');

      // When
      const response = await request();

      // Then
      expect(response.status).toBe(NOT_FOUND);
    }
  );
});
