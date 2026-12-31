// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { TEST_POLICYENGINE_VERSION } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';

const STAGING_PUBLIC_API_URL = 'https://public-api-staging.example.test';
const FIRST_READ_TIME = new Date('2026-12-31T12:00:00Z');
const SECONDS = 1_000;

const TOKEN_ENDPOINT_HOST = 'auth.example.test';

const fetchMock = vi.fn<typeof fetch>();

/** Reads that fail, each with the answer API v2 gives. */
const FAILED_READS: [string, () => Promise<Response>][] = [
  ['an error answer', async () => Response.json({ status: 'error' }, { status: 503 })],
  [
    'an unreachable API v2',
    async () => {
      throw new TypeError('fetch failed');
    },
  ],
  ['an answer that is not JSON', async () => new Response('<html></html>', { status: 200 })],
];

/** API v2's answer to `GET /v2/model-catalog`, trimmed to what the read uses. */
function modelCatalogAnswer(policyengineVersion: unknown): Response {
  return Response.json({
    status: 'ok',
    message: null,
    result: { policyengine_version: policyengineVersion },
  });
}

async function runningVersionModule() {
  // A fresh module each time: it keeps the version it read.
  vi.resetModules();
  return import('../../../../../calculator-app/src/app/api/runningPolicyengineVersion');
}

/** The address of every request the read sent, in order. */
function requestedAddresses(): URL[] {
  return fetchMock.mock.calls.map(([input]) => new URL(String(input)));
}

/** The server credential the website sends, as production and previews configure it. */
function stubServerCredential() {
  vi.stubEnv('POLICYENGINE_API_AUTH0_DOMAIN', TOKEN_ENDPOINT_HOST);
  vi.stubEnv('POLICYENGINE_API_AUTH0_AUDIENCE', 'https://staging-api.example.test/');
  vi.stubEnv('POLICYENGINE_API_AUTH0_CLIENT_ID', 'calculator-client-id');
  vi.stubEnv('POLICYENGINE_API_AUTH0_CLIENT_SECRET', 'calculator-client-secret');
}

function setClock(millisecondsAfterFirstRead: number) {
  vi.setSystemTime(FIRST_READ_TIME.getTime() + millisecondsAfterFirstRead);
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => modelCatalogAnswer(TEST_POLICYENGINE_VERSION));
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('VERCEL_ENV', 'preview');
  vi.stubEnv('POLICYENGINE_API_URL', STAGING_PUBLIC_API_URL);
  vi.useFakeTimers({ toFake: ['Date'] });
  setClock(0);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('readRunningPolicyengineVersion', () => {
  test("given API v2's model catalog names a version then it returns that version", async () => {
    // Given
    const { readRunningPolicyengineVersion } = await runningVersionModule();

    // When
    const version = await readRunningPolicyengineVersion('us');

    // Then
    expect(version).toBe(TEST_POLICYENGINE_VERSION);
    const reads = requestedAddresses();
    expect(reads).toHaveLength(1);
    expect(`${reads[0].origin}${reads[0].pathname}`).toBe(
      `${STAGING_PUBLIC_API_URL}/v2/model-catalog`
    );
    expect(reads[0].searchParams.get('country_id')).toBe('us');
    expect(reads[0].searchParams.has('policyengine_version')).toBe(false);
  });

  test('given two reads within 300 seconds then API v2 is asked once', async () => {
    // Given
    const { readRunningPolicyengineVersion } = await runningVersionModule();

    // When: two requests at the same time, then one 299.999 seconds after the first
    const sameTimeVersions = await Promise.all([
      readRunningPolicyengineVersion('us'),
      readRunningPolicyengineVersion('us'),
    ]);
    setClock(300 * SECONDS - 1);
    const laterVersion = await readRunningPolicyengineVersion('us');

    // Then
    expect(sameTimeVersions).toEqual([TEST_POLICYENGINE_VERSION, TEST_POLICYENGINE_VERSION]);
    expect(laterVersion).toBe(TEST_POLICYENGINE_VERSION);
    expect(requestedAddresses()).toHaveLength(1);
  });

  test('given a read 301 seconds later then API v2 is asked again', async () => {
    // Given
    const { readRunningPolicyengineVersion } = await runningVersionModule();
    await readRunningPolicyengineVersion('us');
    const newerVersion = '6.26.0';
    fetchMock.mockImplementation(async () => modelCatalogAnswer(newerVersion));

    // When
    setClock(301 * SECONDS);
    const version = await readRunningPolicyengineVersion('us');

    // Then
    expect(version).toBe(newerVersion);
    expect(requestedAddresses()).toHaveLength(2);
  });

  test('given each country then API v2 is asked for each, once', async () => {
    // Given
    const { readRunningPolicyengineVersion } = await runningVersionModule();

    // When
    await readRunningPolicyengineVersion('us');
    await readRunningPolicyengineVersion('uk');
    await readRunningPolicyengineVersion('us');

    // Then
    expect(requestedAddresses().map((read) => read.searchParams.get('country_id'))).toEqual([
      'us',
      'uk',
    ]);
  });

  test.each(FAILED_READS)(
    'given a failed read (%s) then it returns no version and the next read asks again',
    async (_failure, failedAnswer) => {
      // Given
      const { readRunningPolicyengineVersion } = await runningVersionModule();
      fetchMock.mockImplementationOnce(failedAnswer);

      // When
      const failedVersion = await readRunningPolicyengineVersion('us');
      const nextVersion = await readRunningPolicyengineVersion('us');

      // Then
      expect(failedVersion).toBeNull();
      expect(nextVersion).toBe(TEST_POLICYENGINE_VERSION);
      expect(requestedAddresses()).toHaveLength(2);
    }
  );

  test.each(FAILED_READS)(
    'given a failed read (%s) then the failure is logged once',
    async (_failure, failedAnswer) => {
      // Given
      const { readRunningPolicyengineVersion } = await runningVersionModule();
      fetchMock.mockImplementationOnce(failedAnswer);

      // When
      await readRunningPolicyengineVersion('us');

      // Then
      expect(console.error).toHaveBeenCalledTimes(1);
    }
  );

  test('given a read that fails after a newer read started then the newer read is still reused', async () => {
    // Given: a read that hangs past the 300 seconds, then a newer read
    const { readRunningPolicyengineVersion } = await runningVersionModule();
    let failOlderRead: (error: Error) => void = () => undefined;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((_resolve, reject) => {
          failOlderRead = reject;
        })
    );
    const olderRead = readRunningPolicyengineVersion('us');
    setClock(301 * SECONDS);
    const newerVersion = await readRunningPolicyengineVersion('us');

    // When: the older read fails
    failOlderRead(new TypeError('fetch failed'));
    const olderVersion = await olderRead;
    setClock(302 * SECONDS);
    const laterVersion = await readRunningPolicyengineVersion('us');

    // Then
    expect(olderVersion).toBeNull();
    expect(newerVersion).toBe(TEST_POLICYENGINE_VERSION);
    expect(laterVersion).toBe(TEST_POLICYENGINE_VERSION);
    expect(requestedAddresses()).toHaveLength(2);
  });

  test.each<[string, unknown]>([
    ['no version', undefined],
    ['a null version', null],
    ['an empty version', ''],
    ['a name instead of a version', 'latest'],
    ['a number', 6.25],
  ])(
    'given an answer without a version string (%s) then it returns no version',
    async (_answer, policyengineVersion) => {
      // Given
      const { readRunningPolicyengineVersion } = await runningVersionModule();
      fetchMock.mockImplementationOnce(async () => modelCatalogAnswer(policyengineVersion));

      // When
      const version = await readRunningPolicyengineVersion('us');

      // Then
      expect(version).toBeNull();
      expect(await readRunningPolicyengineVersion('us')).toBe(TEST_POLICYENGINE_VERSION);
      expect(requestedAddresses()).toHaveLength(2);
    }
  );

  test('given API v2 does not answer within 3 seconds then it returns no version', async () => {
    // Given: an answer that never comes, until the request is stopped
    const { readRunningPolicyengineVersion } = await runningVersionModule();
    fetchMock.mockImplementationOnce(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        })
    );
    const startedAt = performance.now();

    // When
    const version = await readRunningPolicyengineVersion('us');

    // Then
    expect(version).toBeNull();
    const waitedMilliseconds = performance.now() - startedAt;
    expect(waitedMilliseconds).toBeGreaterThanOrEqual(2_900);
    expect(waitedMilliseconds).toBeLessThan(4_500);
  }, 10_000);

  test("given the server credential's token does not come within 3 seconds then it returns no version", async () => {
    // Given: a token request that doesn't answer in time
    stubServerCredential();
    const { readRunningPolicyengineVersion } = await runningVersionModule();
    let answerTokenRequest: (response: Response) => void = () => undefined;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          answerTokenRequest = resolve;
        })
    );
    const startedAt = performance.now();

    // When
    const version = await readRunningPolicyengineVersion('us');

    // Then
    expect(version).toBeNull();
    const waitedMilliseconds = performance.now() - startedAt;
    expect(waitedMilliseconds).toBeGreaterThanOrEqual(2_900);
    expect(waitedMilliseconds).toBeLessThan(4_500);
    expect(requestedAddresses().map((request) => request.host)).toEqual([TOKEN_ENDPOINT_HOST]);
    answerTokenRequest(Response.json({ error: 'access_denied' }, { status: 403 }));
  }, 10_000);
});
