import { describe, expect, test } from 'vitest';
import {
  ALLOWED_OPERATIONS,
  CACHE_CONTROL,
  catalogCacheHeaders,
  FORWARDED_METHODS,
  matchAllowedOperation,
} from '@/libs/publicApiRoute/allowList';

const SAVED_RECORD_ID = '3f2c8b62-4a43-4d4f-9a5c-0d1b8ad8b7e1';
const CATALOG_VERSION = '6.25.3';

// The six catalog reads, each naming its .py version, and the search file
// also its format.
const VERSION_NAMED_CATALOG_READS = [
  `/v2/model-catalog?country_id=us&policyengine_version=${CATALOG_VERSION}`,
  `/v2/model-catalog/parameters?country_id=us&policyengine_version=${CATALOG_VERSION}&name=gov.irs.credits.ctc.amount.base&name=gov.irs.income.bracket.rates.1`,
  `/v2/model-catalog/dynamic-parameters?country_id=us&policyengine_version=${CATALOG_VERSION}`,
  `/v2/model-catalog/variables?country_id=uk&policyengine_version=${CATALOG_VERSION}`,
  `/v2/parameters/children?country_id=us&parent_path=gov&policyengine_version=${CATALOG_VERSION}`,
  `/v2/parameters/search-file?country_id=us&policyengine_version=${CATALOG_VERSION}&format=2`,
];

/** The cache headers the route gives a GET of this path and query. */
function cacheHeadersFor(pathAndQuery: string) {
  const requestUrl = new URL(pathAndQuery, 'https://app.policyengine.org');
  const operation = matchAllowedOperation('GET', requestUrl.pathname);
  expect(operation).not.toBeNull();
  return catalogCacheHeaders(operation!, requestUrl.searchParams);
}

// Every operation the calculator sends to the Public API, by the module
// that sends it (app/src/api/), with the allow-list entry that covers it.
const CALCULATOR_OPERATIONS: ReadonlyArray<[string, string, string]> = [
  ['GET', '/us/metadata', 'metadata'],
  ['GET', '/uk/metadata', 'metadata'],
  ['POST', '/us/household', 'household creation'],
  ['GET', '/us/household/12345', 'household'],
  ['GET', '/uk/household/12345/policy/2', 'household under a policy'],
  ['POST', '/us/calculate-full', 'household calculation with variations'],
  ['POST', '/us/policy', 'policy creation'],
  ['GET', '/us/policy/98765', 'policy'],
  ['POST', '/us/simulation', 'simulation creation and update'],
  ['PATCH', '/us/simulation', 'simulation creation and update'],
  ['GET', '/us/simulation/4321', 'simulation'],
  ['POST', '/uk/report', 'report creation and update'],
  ['PATCH', '/uk/report', 'report creation and update'],
  ['GET', '/uk/report/777', 'report'],
  ['GET', '/us/economy/98765/over/2', 'economy comparison'],
  ['DELETE', '/us/economy/98765/over/2', 'economy comparison'],
  ['GET', '/us/economy/98765/over/2/budget-window', 'budget-window economy comparison'],
  ['GET', '/v2/model-catalog', 'model catalog'],
  ['GET', '/v2/model-catalog/parameters', 'catalog parameters'],
  ['GET', '/v2/model-catalog/dynamic-parameters', 'catalog dynamic parameters'],
  ['GET', '/v2/model-catalog/variables', 'catalog variables'],
  ['GET', '/v2/parameters/children', 'parameter children'],
  ['GET', '/v2/parameters/search-file', 'parameter search file'],
  ['POST', '/v2/policies', 'v2 policy creation'],
  ['GET', `/v2/policies/${SAVED_RECORD_ID}`, 'v2 policy'],
  ['POST', '/v2/dynamics', 'dynamic creation'],
  ['GET', `/v2/dynamics/${SAVED_RECORD_ID}`, 'dynamic'],
  ['GET', '/v2/reports', 'v2 reports'],
  ['POST', '/v2/reports', 'v2 reports'],
  ['GET', `/v2/reports/${SAVED_RECORD_ID}`, 'v2 report'],
  ['GET', `/v2/reports/${SAVED_RECORD_ID}/runs`, 'v2 report runs'],
  ['POST', `/v2/reports/${SAVED_RECORD_ID}/runs`, 'v2 report runs'],
  ['GET', `/v2/reports/${SAVED_RECORD_ID}/survey-households`, 'v2 report survey households'],
  ['GET', '/v2/me', 'account'],
  ['DELETE', '/v2/me', 'account'],
  ['GET', '/v2/me/export', 'account export'],
  ['POST', '/v2/me/upgrade', 'account upgrade'],
  ['GET', `/v2/shared-reports/${SAVED_RECORD_ID}`, 'shared report'],
  ['GET', '/v2/user-policies', 'saved policies'],
  ['POST', '/v2/user-policies', 'saved policies'],
  ['GET', `/v2/user-policies/${SAVED_RECORD_ID}`, 'saved policy'],
  ['PATCH', `/v2/user-policies/${SAVED_RECORD_ID}`, 'saved policy'],
  ['GET', '/v2/user-reports', 'saved reports'],
  ['POST', '/v2/user-reports', 'saved reports'],
  ['GET', `/v2/user-reports/${SAVED_RECORD_ID}`, 'saved report'],
  ['PATCH', `/v2/user-reports/${SAVED_RECORD_ID}`, 'saved report'],
  ['GET', `/v2/user-reports/${SAVED_RECORD_ID}/households`, 'saved report households'],
  ['POST', `/v2/user-reports/${SAVED_RECORD_ID}/households`, 'saved report households'],
  [
    'PATCH',
    `/v2/user-reports/${SAVED_RECORD_ID}/households/${SAVED_RECORD_ID}`,
    'saved report household',
  ],
  [
    'DELETE',
    `/v2/user-reports/${SAVED_RECORD_ID}/households/${SAVED_RECORD_ID}`,
    'saved report household',
  ],
  ['GET', `/v2/user-reports/${SAVED_RECORD_ID}/publication`, 'publication'],
  ['POST', `/v2/user-reports/${SAVED_RECORD_ID}/publication`, 'publication'],
  ['PATCH', `/v2/user-reports/${SAVED_RECORD_ID}/publication`, 'publication'],
  ['DELETE', `/v2/user-reports/${SAVED_RECORD_ID}/publication`, 'publication'],
  ['POST', `/v2/user-reports/${SAVED_RECORD_ID}/publication/versions`, 'publication versions'],
  ['PUT', `/v2/user-reports/${SAVED_RECORD_ID}/publication/image`, 'publication image'],
  ['DELETE', `/v2/user-reports/${SAVED_RECORD_ID}/publication/image`, 'publication image'],
  // The picture on a published report's card and page, which anyone reads.
  ['GET', `/v2/published-reports/${SAVED_RECORD_ID}/image`, 'published report image'],
  ['GET', '/v2/user-households', 'saved households'],
  ['POST', '/v2/user-households', 'saved households'],
  ['GET', `/v2/user-households/${SAVED_RECORD_ID}`, 'saved household'],
  ['PATCH', `/v2/user-households/${SAVED_RECORD_ID}`, 'saved household'],
  ['DELETE', `/v2/user-households/${SAVED_RECORD_ID}`, 'saved household'],
  ['GET', '/v2/user-dynamics', 'saved dynamics'],
  ['POST', '/v2/user-dynamics', 'saved dynamics'],
  ['GET', `/v2/user-dynamics/${SAVED_RECORD_ID}`, 'saved dynamic'],
  ['PATCH', `/v2/user-dynamics/${SAVED_RECORD_ID}`, 'saved dynamic'],
  ['POST', '/v2/households', 'stored household creation'],
  ['GET', `/v2/households/${SAVED_RECORD_ID}`, 'stored household'],
  ['POST', '/v2/household-calculations', 'household calculation submission'],
  ['GET', `/v2/household-calculations/${SAVED_RECORD_ID}`, 'household calculation'],
  [
    'POST',
    `/v2/reports/${SAVED_RECORD_ID}/runs/${SAVED_RECORD_ID}/household-calculations`,
    'household report run calculations',
  ],
  ['GET', `/v2/household-run-calculations/${SAVED_RECORD_ID}`, 'household report run calculation'],
  ['GET', '/v2/admin/users', 'admin users'],
  ['GET', `/v2/admin/users/${SAVED_RECORD_ID}`, 'admin user'],
  ['PATCH', `/v2/admin/users/${SAVED_RECORD_ID}`, 'admin user'],
  ['DELETE', `/v2/admin/users/${SAVED_RECORD_ID}`, 'admin user'],
  ['GET', `/v2/admin/users/${SAVED_RECORD_ID}/user-type-changes`, 'admin user type changes'],
  ['GET', `/v2/admin/users/${SAVED_RECORD_ID}/saved-items`, 'admin user saved items'],
  ['GET', '/v2/admin/invitations', 'admin invitations'],
  ['POST', '/v2/admin/invitations', 'admin invitations'],
  ['DELETE', `/v2/admin/invitations/${SAVED_RECORD_ID}`, 'admin invitation'],
  ['POST', `/v2/admin/invitations/${SAVED_RECORD_ID}/resend`, 'admin invitation resend'],
  ['POST', '/v2/me/invitations/accept', 'invitation acceptance'],
  ['POST', `/v2/me/type-changes/${SAVED_RECORD_ID}/dismiss`, 'type change dismissal'],
];

// Requests the calculator never sends, many of them neighbours of ones it
// does: each must find no operation.
const REFUSED_REQUESTS: ReadonlyArray<[string, string]> = [
  ['POST', '/us/calculate'],
  ['GET', '/deployment'],
  ['GET', '/simulation-gateway-check'],
  ['GET', '/health'],
  ['GET', '/'],
  ['GET', '/fr/metadata'],
  ['GET', '/US/metadata'],
  ['POST', '/us/metadata'],
  ['GET', '/us/household'],
  ['GET', '/us/household/not-a-number'],
  ['GET', '/us/policy'],
  ['DELETE', '/us/policy/98765'],
  ['PUT', '/us/report'],
  ['DELETE', '/us/report/777'],
  ['GET', '/us/economy/98765/over/2/extra'],
  ['DELETE', '/us/economy/98765/over/2/budget-window'],
  ['GET', '/v2/economy-options'],
  ['GET', '/v2/variables'],
  ['GET', '/v2/parameters'],
  ['GET', '/v2/policies'],
  ['PATCH', '/v2/reports'],
  ['DELETE', `/v2/reports/${SAVED_RECORD_ID}`],
  ['GET', '/v2/reports/not-a-uuid'],
  ['GET', '/v2/reports/by-legacy-number/9001'],
  ['DELETE', `/v2/reports/${SAVED_RECORD_ID}/runs`],
  ['GET', '/v2/reports/not-a-uuid/runs'],
  ['POST', `/v2/reports/${SAVED_RECORD_ID}/runs/extra`],
  ['GET', '/v2/user-simulations'],
  ['PATCH', '/v2/me'],
  ['DELETE', `/v2/user-reports/${SAVED_RECORD_ID}`],
  // App v3 archives saved reforms and dynamics; it deletes neither.
  ['DELETE', `/v2/user-policies/${SAVED_RECORD_ID}`],
  ['DELETE', `/v2/user-dynamics/${SAVED_RECORD_ID}`],
  ['GET', '/v2/user-households/not-a-uuid'],
  ['GET', '/v2/dynamics'],
  ['GET', '/v2/dynamics/not-a-uuid'],
  ['PATCH', `/v2/dynamics/${SAVED_RECORD_ID}`],
  ['DELETE', `/v2/dynamics/${SAVED_RECORD_ID}`],
  ['GET', '/v2/user-dynamics/not-a-uuid'],
  ['PUT', `/v2/user-dynamics/${SAVED_RECORD_ID}`],
  ['GET', '/v2/households'],
  ['GET', '/v2/households/not-a-uuid'],
  ['PUT', `/v2/user-reports/${SAVED_RECORD_ID}/publication`],
  ['GET', '/v2/user-reports/not-a-uuid/publication'],
  ['GET', `/v2/user-reports/${SAVED_RECORD_ID}/publication/versions`],
  ['DELETE', `/v2/user-reports/${SAVED_RECORD_ID}/publication/versions`],
  ['POST', `/v2/user-reports/${SAVED_RECORD_ID}/publication/image`],
  ['GET', `/v2/user-reports/${SAVED_RECORD_ID}/publication/image`],
  ['PATCH', `/v2/user-reports/${SAVED_RECORD_ID}/publication/image`],
  ['PUT', `/v2/user-reports/not-a-uuid/publication/image`],
  ['PUT', `/v2/published-reports/${SAVED_RECORD_ID}/image`],
  ['DELETE', `/v2/published-reports/${SAVED_RECORD_ID}/image`],
  ['GET', '/v2/published-reports/not-a-uuid/image'],
  // The website reads the list on its own server, never through this route.
  ['GET', '/v2/published-reports'],
  ['PATCH', `/v2/households/${SAVED_RECORD_ID}`],
  ['DELETE', `/v2/households/${SAVED_RECORD_ID}`],
  ['GET', '/v2/household-calculations'],
  ['GET', '/v2/household-calculations/not-a-uuid'],
  ['DELETE', `/v2/household-calculations/${SAVED_RECORD_ID}`],
  ['GET', '/v2/shared-reports/not-a-uuid'],
  ['GET', '/v2/user-policies/'],
  ['GET', '/us/metadata/'],
  ['GET', '/us%2Fmetadata'],
  ['GET', '/v2/model-catalog?country_id=us'],
  ['POST', '/v2/admin/users'],
  ['DELETE', '/v2/admin/users'],
  ['DELETE', '/v2/admin/users/not-a-uuid'],
  ['DELETE', `/v2/admin/users/${SAVED_RECORD_ID}/user-type-changes`],
  ['GET', '/v2/admin/users/not-a-uuid'],
  ['PATCH', `/v2/admin/users/${SAVED_RECORD_ID}/user-type-changes`],
  ['POST', `/v2/admin/users/${SAVED_RECORD_ID}/saved-items`],
  ['PATCH', `/v2/admin/users/${SAVED_RECORD_ID}/saved-items`],
  ['DELETE', `/v2/admin/users/${SAVED_RECORD_ID}/saved-items`],
  ['GET', '/v2/admin/users/not-a-uuid/saved-items'],
  ['DELETE', '/v2/admin/invitations'],
  ['GET', `/v2/admin/invitations/${SAVED_RECORD_ID}`],
  ['PATCH', `/v2/admin/invitations/${SAVED_RECORD_ID}`],
  ['POST', '/v2/admin/invitations/not-a-uuid/resend'],
  ['GET', `/v2/admin/invitations/${SAVED_RECORD_ID}/resend`],
  ['GET', '/v2/me/invitations/accept'],
  ['POST', '/v2/me/invitations'],
  ['POST', `/v2/me/invitations/${SAVED_RECORD_ID}/accept`],
  ['GET', `/v2/me/type-changes/${SAVED_RECORD_ID}/dismiss`],
  ['POST', '/v2/me/type-changes/not-a-uuid/dismiss'],
  ['DELETE', `/v2/me/type-changes/${SAVED_RECORD_ID}`],
];

describe('matchAllowedOperation', () => {
  test.each(CALCULATOR_OPERATIONS)(
    'given %s %s, which the calculator sends, then it matches the %s operation',
    (method, path, operationName) => {
      // When
      const operation = matchAllowedOperation(method, path);

      // Then
      expect(operation?.name).toBe(operationName);
    }
  );

  test.each(REFUSED_REQUESTS)(
    'given %s %s, which the calculator never sends, then it matches nothing',
    (method, path) => {
      // When
      const operation = matchAllowedOperation(method, path);

      // Then
      expect(operation).toBeNull();
    }
  );

  test('given every method of every operation then the calculator sends it', () => {
    // Then
    const allowedPairs = ALLOWED_OPERATIONS.flatMap((operation) =>
      operation.methods.map((method) => `${method} ${operation.name}`)
    );
    const sentPairs = new Set(
      CALCULATOR_OPERATIONS.map(([method, , operationName]) => `${method} ${operationName}`)
    );
    expect(allowedPairs.sort()).toEqual([...sentPairs].sort());
  });

  test('given every operation then it is one the calculator sends', () => {
    // Then
    const usedNames = new Set(CALCULATOR_OPERATIONS.map(([, , operationName]) => operationName));
    expect(ALLOWED_OPERATIONS.map((operation) => operation.name).sort()).toEqual(
      [...usedNames].sort()
    );
  });
});

// The paths that policyengine.org passes to the app for a published report's
// page: the sources of `appZoneApiRewrites` in website/src/data/appZoneRoutes.ts.
const PATHS_READ_BY_PUBLISHED_REPORTS = [
  ...['policies', 'dynamics', 'households', 'reports'].map(
    (resource) => `/v2/${resource}/${SAVED_RECORD_ID}`
  ),
  '/v2/model-catalog',
  ...['parameters', 'variables', 'dynamic-parameters'].map((part) => `/v2/model-catalog/${part}`),
  // The picture on a published report's card, on the research page, and on its page.
  `/v2/published-reports/${SAVED_RECORD_ID}/image`,
];

describe("a published report's reads", () => {
  test.each(PATHS_READ_BY_PUBLISHED_REPORTS)(
    'given %s then the app answers GET and no other method',
    (path) => {
      const methods = new Set(
        ALLOWED_OPERATIONS.filter((operation) => operation.pathPattern.test(path)).flatMap(
          (operation) => operation.methods
        )
      );

      expect([...methods]).toEqual(['GET']);
    }
  );
});

describe('CACHE_CONTROL', () => {
  test('given a saved record, a calculation or an economy comparison then no cache may keep it', () => {
    // When
    const cachedNames = ALLOWED_OPERATIONS.filter(
      (operation) => CACHE_CONTROL[operation.cache] !== undefined
    ).map((operation) => operation.name);

    // Then
    expect(cachedNames.sort()).toEqual(
      [
        'catalog dynamic parameters',
        'catalog parameters',
        'catalog variables',
        'metadata',
        'model catalog',
        'parameter children',
        'parameter search file',
        'published report image',
      ].sort()
    );
  });

  test("given a published report's picture then any cache may keep it for 5 minutes, as API v2 allows", () => {
    // When
    const operation = matchAllowedOperation(
      'GET',
      `/v2/published-reports/${SAVED_RECORD_ID}/image`
    );

    // Then
    expect(CACHE_CONTROL[operation!.cache]).toBe('public, max-age=300');
  });

  test("given a catalog read that names its version then the browser keeps it a day and Vercel's CDN an hour", () => {
    // When
    const headersByRead = Object.fromEntries(
      VERSION_NAMED_CATALOG_READS.map((read) => [read, cacheHeadersFor(read)])
    );

    // Then
    expect(headersByRead).toEqual(
      Object.fromEntries(
        VERSION_NAMED_CATALOG_READS.map((read) => [
          read,
          {
            cacheControl: 'public, max-age=86400',
            vercelCdnCacheControl: 'max-age=3600, stale-while-revalidate=86400',
          },
        ])
      )
    );
  });

  test("given a search file read that names its version but not its format then today's rule applies", () => {
    // When
    const headers = cacheHeadersFor(
      `/v2/parameters/search-file?country_id=us&policyengine_version=${CATALOG_VERSION}`
    );

    // Then
    expect(headers).toEqual({ cacheControl: 's-maxage=3600, stale-while-revalidate=86400' });
  });

  test("given a catalog read of the running version then today's rule applies", () => {
    // Given
    const runningVersionReads = [
      '/v2/model-catalog?country_id=us',
      '/v2/model-catalog/parameters?country_id=us&name=gov.irs.credits.ctc.amount.base',
      '/v2/model-catalog/dynamic-parameters?country_id=us',
      '/v2/model-catalog/variables?country_id=uk',
      '/v2/parameters/children?country_id=us&parent_path=gov',
      '/v2/parameters/search-file?country_id=us&format=2',
      '/v2/model-catalog?country_id=us&policyengine_version=',
    ];

    // When
    const headersByRead = Object.fromEntries(
      runningVersionReads.map((read) => [read, cacheHeadersFor(read)])
    );

    // Then
    expect(headersByRead).toEqual(
      Object.fromEntries(
        runningVersionReads.map((read) => [
          read,
          { cacheControl: 's-maxage=3600, stale-while-revalidate=86400' },
        ])
      )
    );
  });

  test('given a read that is not a catalog read then naming a version leaves its own rule', () => {
    // When
    const metadataHeaders = cacheHeadersFor(`/us/metadata?policyengine_version=${CATALOG_VERSION}`);
    const savedReportHeaders = cacheHeadersFor(
      `/v2/user-reports?policyengine_version=${CATALOG_VERSION}`
    );

    // Then
    expect(metadataHeaders).toEqual({ cacheControl: 'max-age=3600' });
    expect(savedReportHeaders).toEqual({ cacheControl: undefined });
  });
});

describe('request bodies', () => {
  test('given the operations then only the upload of a picture takes a picture, and every other takes JSON', () => {
    // When
    const bodies = Object.fromEntries(
      ALLOWED_OPERATIONS.map((operation) => [operation.name, operation.body])
    );

    // Then
    expect(Object.entries(bodies).filter(([, body]) => body !== 'json')).toEqual([
      ['publication image', 'image'],
    ]);
  });

  test('given the methods some operation allows then PUT is among them', () => {
    // Then
    expect(FORWARDED_METHODS).toContain('PUT');
  });
});
