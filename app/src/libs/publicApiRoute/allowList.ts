/**
 * The Public API operations that app.policyengine.org's own route,
 * `/api/policyengine/{Public API path}`, forwards. The route keeps the
 * Public API's paths, since the calculator generates its types from the
 * Public API's schema; it forwards only the operations below, the ones the
 * calculator calls, and answers 404 for anything else.
 *
 * Each operation is a set of methods and a pattern over the whole path.
 * Path segments are letters, digits, "-" and "_" only, so an encoded slash,
 * a dot segment or a query can never widen a match.
 *
 * Imports only the route's prefix, and the forwarding package's types, so
 * both the route (in calculator-app) and its tests (in app) can load it.
 */

import type { ForwardOptions } from '@policyengine/public-api-forwarding';

export { GZIP_FILE_QUERY, PUBLIC_API_ROUTE_PREFIX } from './sameOriginRoute';

export type ForwardedMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** How long browsers and Vercel's CDN may keep an answer. */
export type CachePolicy = 'never' | 'catalog' | 'metadata' | 'image';

/**
 * What an operation's request body holds, when its method sends one: JSON,
 * or a picture's bytes (PNG, JPEG or WebP, at most
 * MAXIMUM_PUBLICATION_IMAGE_BYTES).
 */
export type RequestBody = 'json' | 'image';

export interface AllowedOperation {
  /** A short name, for logs and tests. */
  readonly name: string;
  readonly methods: readonly ForwardedMethod[];
  readonly pathPattern: RegExp;
  readonly cache: CachePolicy;
  readonly body: RequestBody;
  /**
   * The query parameter that names the file format of a catalog answer
   * whose format can change for a .py version API v2 already holds (only
   * the search file's). Such an answer gets the day-long browser cache only
   * when the query names its format too (catalogCacheHeaders).
   */
  readonly formatParameter?: string;
  /**
   * The route answers the operation only as API v2's gzip bytes sent as a
   * file (the forwarding package's `gzipBodyAsFile`), and only to a query
   * holding `GZIP_FILE_QUERY` (`encoding=gzip`); any other query gets 400.
   * Vercel's CDN keeps no answer over 10 MB, and the search file is 23.6 MB
   * decoded for .py 6.25.3 and about 1 MB as gzip.
   */
  readonly sendsGzipFile?: boolean;
}

/**
 * The Cache-Control of each policy's successful answers. A catalog read that
 * names its .py version gets VERSION_NAMED_CATALOG_CACHE instead
 * (catalogCacheHeaders).
 */
export const CACHE_CONTROL: Readonly<Record<CachePolicy, string | undefined>> = {
  // Undefined: the forwarding package answers "no-store".
  never: undefined,
  // Catalog reads that don't name their .py version (or, for the search
  // file, its format) are the same for everyone, so Vercel's CDN may keep
  // them (it keeps nothing over 10 MB, so the search file is sent as its
  // gzip file, about 1 MB: `sendsGzipFile`). Without a version they answer
  // the running one, which changes when API v1 deploys a new .py version,
  // so browsers don't keep them.
  catalog: 's-maxage=3600, stale-while-revalidate=86400',
  // Country metadata is too large for the CDN; browsers keep it an hour.
  metadata: 'max-age=3600',
  // A published report's picture is the same for everyone. API v2 lets it be
  // kept 5 minutes (its own Cache-Control), so a new picture shows within 5
  // minutes.
  image: 'public, max-age=300',
};

/**
 * The cache rules of a catalog read whose query names its .py version
 * (policyengine_version), and, for an operation with a formatParameter, its
 * file format: the browser keeps it a day, and Vercel's CDN an hour, through
 * Vercel-CDN-Cache-Control, which Vercel reads and doesn't pass on.
 *
 * API v2 lets a client keep an answer that names its version for a day
 * (EXPLICIT_VERSION_MAX_AGE_SECONDS in policyengine-api), and none of the
 * six catalog operations reads by UTC day: only /v2/parameter-values and
 * /v2/dynamic-parameter-values with current=true do, and this route
 * doesn't forward them. A new .py version, or a new search file format,
 * gets a new address.
 *
 * API v2 can still change what a version-named answer holds at the same
 * address (a new field, or a correction to a published version). Vercel's
 * CDN keeps its copy fresh for an hour, then may serve it once more, up to
 * a day later, while it reads a new one (stale-while-revalidate). A
 * browser counts its day from when the CDN stored the copy, since the CDN
 * sends its Age header, so no browser keeps an old copy more than 25 hours
 * after the change. So app v3 code that reads a field an API v2 change
 * adds to such an answer either handles the field being absent or merges
 * at least 25 hours after that API v2 change deploys.
 */
export const VERSION_NAMED_CATALOG_CACHE = {
  browser: 'public, max-age=86400',
  vercelCdn: 'max-age=3600, stale-while-revalidate=86400',
} as const;

/**
 * The cache headers the route gives an operation's successful answers, as
 * the forwarding package's options name them: cacheControl (undefined means
 * "no-store") and, only for a version-named catalog read,
 * vercelCdnCacheControl.
 */
export type CacheHeaders = Pick<ForwardOptions, 'cacheControl' | 'vercelCdnCacheControl'>;

/**
 * The cache headers for a request to an operation: VERSION_NAMED_CATALOG_CACHE
 * for a catalog read whose query names its .py version and, if the operation
 * has a formatParameter, its format; otherwise the operation's own
 * CACHE_CONTROL rule.
 */
export function catalogCacheHeaders(
  operation: AllowedOperation,
  query: URLSearchParams
): CacheHeaders {
  const namesVersion = Boolean(query.get('policyengine_version'));
  const namesFormat =
    operation.formatParameter === undefined || Boolean(query.get(operation.formatParameter));
  if (operation.cache === 'catalog' && namesVersion && namesFormat) {
    return {
      cacheControl: VERSION_NAMED_CATALOG_CACHE.browser,
      vercelCdnCacheControl: VERSION_NAMED_CATALOG_CACHE.vercelCdn,
    };
  }
  return { cacheControl: CACHE_CONTROL[operation.cache] };
}

const COUNTRY = '(?:us|uk)';
/** The v1 routes' integer IDs. */
const NUMERIC_ID = '[0-9]{1,10}';
/** Saved-record and shared-report IDs. */
const UUID = '[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}';
/** v2 policy IDs, which the schema types only as strings. */
const OPAQUE_ID = '[A-Za-z0-9_-]{1,64}';

/**
 * How long the route waits for the Public API's response headers, for every
 * operation: as long as the route's function may run (`maxDuration`, 800 s,
 * Vercel Pro's standard limit on Fluid compute), less 50 s for a token
 * request and the body. The Public API has no shorter limit to match: its
 * Cloud Run services end a request 300 s after an instance takes it (read
 * 2026-11-10), but a request can first wait for an instance to start. Its
 * load balancer recorded answers after up to 396 s, and slow answers are
 * not only calculations: country metadata took up to 246 s and a v1 policy
 * read 242 s (2026-11-03 to 2026-11-10). Browsers calling it directly
 * waited as long as their own timers allowed (none for most calls, 240 s
 * for a household under a policy, 10 minutes for calculate-full), so a
 * shorter wait here would turn answers into errors.
 */
export const PUBLIC_API_WAIT_MILLISECONDS = 750_000;

function exactPath(pattern: string): RegExp {
  return new RegExp(`^${pattern}$`);
}

function operation(
  name: string,
  methods: readonly ForwardedMethod[],
  pathPattern: string,
  cache: CachePolicy = 'never',
  body: RequestBody = 'json',
  formatParameter?: string
): AllowedOperation {
  return { name, methods, pathPattern: exactPath(pathPattern), cache, body, formatParameter };
}

/**
 * Every API v1 and API v2 operation the calculator sends (app/src/api/),
 * checked against the code on 2026-11-09, and for the v2 report operations
 * and the saved-household store on 2026-11-28. Add an operation here when
 * the calculator starts calling a new one.
 */
export const ALLOWED_OPERATIONS: readonly AllowedOperation[] = [
  // Country metadata (api/metadata.ts).
  operation('metadata', ['GET'], `/${COUNTRY}/metadata`, 'metadata'),

  // Households and their calculations (api/household.ts,
  // householdCalculation.ts, householdVariation.ts).
  operation('household creation', ['POST'], `/${COUNTRY}/household`),
  operation('household', ['GET'], `/${COUNTRY}/household/${NUMERIC_ID}`),
  operation(
    'household under a policy',
    ['GET'],
    `/${COUNTRY}/household/${NUMERIC_ID}/policy/${NUMERIC_ID}`
  ),
  operation('household calculation with variations', ['POST'], `/${COUNTRY}/calculate-full`),

  // v1 policies, simulations and reports (api/policy.ts, simulation.ts,
  // report.ts). Updates send the ID in the body.
  operation('policy creation', ['POST'], `/${COUNTRY}/policy`),
  operation('policy', ['GET'], `/${COUNTRY}/policy/${NUMERIC_ID}`),
  operation('simulation creation and update', ['POST', 'PATCH'], `/${COUNTRY}/simulation`),
  operation('simulation', ['GET'], `/${COUNTRY}/simulation/${NUMERIC_ID}`),
  operation('report creation and update', ['POST', 'PATCH'], `/${COUNTRY}/report`),
  operation('report', ['GET'], `/${COUNTRY}/report/${NUMERIC_ID}`),

  // Economy comparisons, polled; DELETE clears a stored failure before a
  // retry (api/societyWideCalculation.ts, budgetWindow.ts).
  operation(
    'economy comparison',
    ['GET', 'DELETE'],
    `/${COUNTRY}/economy/${NUMERIC_ID}/over/${NUMERIC_ID}`
  ),
  operation(
    'budget-window economy comparison',
    ['GET'],
    `/${COUNTRY}/economy/${NUMERIC_ID}/over/${NUMERIC_ID}/budget-window`
  ),

  // The v2 model catalog (api/publicApi/).
  operation('model catalog', ['GET'], '/v2/model-catalog', 'catalog'),
  operation('catalog parameters', ['GET'], '/v2/model-catalog/parameters', 'catalog'),
  operation(
    'catalog dynamic parameters',
    ['GET'],
    '/v2/model-catalog/dynamic-parameters',
    'catalog'
  ),
  operation('catalog variables', ['GET'], '/v2/model-catalog/variables', 'catalog'),
  operation('parameter children', ['GET'], '/v2/parameters/children', 'catalog'),
  // API v2 can write a version's search file again in a new format, so its
  // address names the format too (api/publicApi/searchFile.ts).
  {
    ...operation(
      'parameter search file',
      ['GET'],
      '/v2/parameters/search-file',
      'catalog',
      'json',
      'format'
    ),
    sendsGzipFile: true,
  },

  // v2 policies (api/reformStore.ts).
  operation('v2 policy creation', ['POST'], '/v2/policies'),
  operation('v2 policy', ['GET'], `/v2/policies/${OPAQUE_ID}`),
  // API v2 dynamics (api/v2Dynamics.ts): dynamic-parameter values a report
  // runs with. A dynamic never changes, so it is only created and read.
  operation('dynamic creation', ['POST'], '/v2/dynamics'),
  operation('dynamic', ['GET'], `/v2/dynamics/${UUID}`),

  // Calculations of stored v2 households, polled (api/v2HouseholdCalculations.ts).
  operation('household calculation submission', ['POST'], '/v2/household-calculations'),
  operation('household calculation', ['GET'], `/v2/household-calculations/${UUID}`),
  // Stored extra calculations of a household report's run (api/v2HouseholdRunCalculations.ts):
  // each side's found or started, then each read until it finishes.
  operation(
    'household report run calculations',
    ['POST'],
    `/v2/reports/${UUID}/runs/${UUID}/household-calculations`
  ),
  operation('household report run calculation', ['GET'], `/v2/household-run-calculations/${UUID}`),

  // v2 economy reports and budget windows (api/v2Reports.ts): list chosen
  // reports, create one, read one at a run. Never cached: a report's run
  // and result change while it calculates.
  operation('v2 reports', ['GET', 'POST'], '/v2/reports'),
  operation('v2 report', ['GET'], `/v2/reports/${UUID}`),
  // A report's runs, newest first: its run history, and the run a report
  // saved only in this browser shows when its link names none
  // (api/v2Reports.ts). POST is a re-run, which carries the reader's
  // credential so API v2 records it for them (api/v2ReportRuns.ts).
  operation('v2 report runs', ['GET', 'POST'], `/v2/reports/${UUID}/runs`),
  // The survey households a US nationwide or state report's run calculated,
  // for its Breakdowns tab (api/v2SurveyHouseholds.ts).
  operation('v2 report survey households', ['GET'], `/v2/reports/${UUID}/survey-households`),

  // The signed-in account (api/v2Me.ts).
  operation('account', ['GET', 'DELETE'], '/v2/me'),
  operation('account export', ['GET'], '/v2/me/export'),
  operation('account upgrade', ['POST'], '/v2/me/upgrade'),
  operation('type change dismissal', ['POST'], `/v2/me/type-changes/${UUID}/dismiss`),

  // Invitations to become an author or admin (api/v2Invitations.ts): admins
  // send, resend and revoke them with their own token, and the Public API
  // refuses callers below admin; the invitee, signed in, accepts one.
  operation('admin invitations', ['GET', 'POST'], '/v2/admin/invitations'),
  operation('admin invitation', ['DELETE'], `/v2/admin/invitations/${UUID}`),
  operation('admin invitation resend', ['POST'], `/v2/admin/invitations/${UUID}/resend`),
  operation('invitation acceptance', ['POST'], '/v2/me/invitations/accept'),

  // Admins' reads, type changes and account deletions of signed-in users
  // (api/v2AdminUsers.ts). Each carries the signed-in admin's own token,
  // which the route forwards; the Public API refuses callers below admin.
  operation('admin users', ['GET'], '/v2/admin/users'),
  operation('admin user', ['GET', 'PATCH', 'DELETE'], `/v2/admin/users/${UUID}`),
  operation('admin user type changes', ['GET'], `/v2/admin/users/${UUID}/user-type-changes`),

  // Admins' read-only view of a signed-in user's saved items, in every
  // country (api/v2AdminUserSavedItems.ts). Only GET: nothing an admin
  // sends here can change them.
  operation('admin user saved items', ['GET'], `/v2/admin/users/${UUID}/saved-items`),

  // Shared reports, read by anyone with the link (api/sharedReport.ts).
  operation('shared report', ['GET'], `/v2/shared-reports/${UUID}`),

  // Saved records (api/v2Associations.ts). A saved policy is archived with
  // PATCH; app v3 deletes none.
  operation('saved policies', ['GET', 'POST'], '/v2/user-policies'),
  operation('saved policy', ['GET', 'PATCH'], `/v2/user-policies/${UUID}`),
  operation('saved reports', ['GET', 'POST'], '/v2/user-reports'),
  operation('saved report', ['GET', 'PATCH'], `/v2/user-reports/${UUID}`),
  // The saved households on a saved report's Household tab
  // (api/reportHouseholdStore.ts): listed, added (API v2 creates or joins
  // each one's household report), shown at a new run of that report after
  // a failed one, and removed from the report; the saved household itself
  // stays.
  operation('saved report households', ['GET', 'POST'], `/v2/user-reports/${UUID}/households`),
  operation(
    'saved report household',
    ['PATCH', 'DELETE'],
    `/v2/user-reports/${UUID}/households/${UUID}`
  ),
  // A saved report's public page, as its author reads, publishes, edits and
  // takes it down, and moves it to another of the report's runs
  // (api/v2Publications.ts).
  operation(
    'publication',
    ['GET', 'POST', 'PATCH', 'DELETE'],
    `/v2/user-reports/${UUID}/publication`
  ),
  operation('publication versions', ['POST'], `/v2/user-reports/${UUID}/publication/versions`),
  // The public page's picture, as its author adds, replaces and removes it
  // (api/v2PublicationImages.ts). The body is the picture's bytes.
  operation(
    'publication image',
    ['PUT', 'DELETE'],
    `/v2/user-reports/${UUID}/publication/image`,
    'never',
    'image'
  ),
  // A published report's picture, which anyone reads: on its card on
  // policyengine.org's research page, on its public page, as the og:image of
  // link previews, and on its author's page.
  operation('published report image', ['GET'], `/v2/published-reports/${UUID}/image`, 'image'),
  operation('saved households', ['GET', 'POST'], '/v2/user-households'),
  // A saved household's read, its changes (a new name, or the stored
  // household it names) and its deletion, and the stored households
  // themselves (api/savedHouseholdStore.ts, through api/v2Households.ts,
  // which the household calculations also store with). A stored household never
  // changes, so it is only created and read.
  operation('saved household', ['GET', 'PATCH', 'DELETE'], `/v2/user-households/${UUID}`),
  operation('stored household creation', ['POST'], '/v2/households'),
  operation('stored household', ['GET'], `/v2/households/${UUID}`),
  // Saved dynamics (api/savedDynamicStore.ts): a name for a dynamic, and
  // its changes (a new name, the dynamic it names, or whether it is
  // archived). App v3 deletes none.
  operation('saved dynamics', ['GET', 'POST'], '/v2/user-dynamics'),
  operation('saved dynamic', ['GET', 'PATCH'], `/v2/user-dynamics/${UUID}`),
];

/** The operation a request names, or null when the route forwards no such request. */
export function matchAllowedOperation(
  method: string,
  publicApiPath: string
): AllowedOperation | null {
  return (
    ALLOWED_OPERATIONS.find(
      (operation) =>
        (operation.methods as readonly string[]).includes(method) &&
        operation.pathPattern.test(publicApiPath)
    ) ?? null
  );
}

/** Every method some operation allows, for CORS preflights. */
export const FORWARDED_METHODS: readonly ForwardedMethod[] = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
];
