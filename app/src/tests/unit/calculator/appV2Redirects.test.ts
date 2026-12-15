// @vitest-environment node
import { getRedirectStatus } from 'next/dist/lib/redirect-status';
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';
import { prepareDestination } from 'next/dist/shared/lib/router/utils/prepare-destination';
import { describe, expect, test } from 'vitest';
import calculatorConfig from '../../../../../calculator-app/next.config';

/** A redirect as next.config.ts declares it. */
interface ConfigRedirect {
  source: string;
  destination: string;
  permanent?: boolean;
  statusCode?: number;
}

/** What the app answers to one request: a redirect's status and address, or no redirect. */
interface Answer {
  status: number;
  location: string;
}

const ORIGIN = 'https://app.policyengine.org';
const PERMANENT = 308;
const TEMPORARY = 307;
const COUNTRIES = ['us', 'uk'] as const;

/** An app v2 report ID: a user-report association saved in the browser. */
const BROWSER_REPORT_ID = 'sur-mkr6zuakk0g9';
/** An app v2 link to a report sometimes held an API v1 report number. */
const API_V1_REPORT_NUMBER = '615';
/** The `?share=` value app v2 added to a report link (shortened). */
const SHARE_VALUE = 'eyJ1c2VyUmVwb3J0Ijp7InJlcG9ydElkIjoiNjE1In19';
/** A bill in the tracker. */
const TRACKED_BILL = 'ny-s9077';

async function configRedirects(): Promise<ConfigRedirect[]> {
  if (!calculatorConfig.redirects) {
    return [];
  }
  return (await calculatorConfig.redirects()) as ConfigRedirect[];
}

// Next's parsed query keeps repeated keys as arrays.
function toQuery(searchParams: URLSearchParams) {
  const query: Record<string, string | string[]> = {};
  for (const key of new Set(searchParams.keys())) {
    const values = searchParams.getAll(key);
    query[key] = values.length > 1 ? values : values[0];
  }
  return query;
}

/**
 * The answer to a request for `address`: the first of the config's redirects
 * whose source matches, with its destination and status, as Next's router
 * works them out (getPathMatch with the options of its router server, and
 * prepareDestination as it calls it for a redirect). Matching is
 * case-sensitive, as on Vercel. Null when no redirect matches.
 */
async function answer(address: string): Promise<Answer | null> {
  const url = new URL(address, ORIGIN);
  for (const redirect of await configRedirects()) {
    const params = getPathMatch(redirect.source, {
      strict: true,
      removeUnnamedParams: true,
      sensitive: true,
    })(url.pathname);
    if (!params) {
      continue;
    }
    const { parsedDestination } = prepareDestination({
      appendParamsToQuery: false,
      destination: redirect.destination,
      params,
      query: toQuery(url.searchParams),
    });
    const location = new URL(parsedDestination.pathname ?? '/', ORIGIN);
    for (const [key, value] of Object.entries(parsedDestination.query)) {
      for (const item of [value].flat()) {
        if (item !== undefined) {
          location.searchParams.append(key, String(item));
        }
      }
    }
    return {
      status: getRedirectStatus(redirect),
      location: `${location.pathname}${location.search}`,
    };
  }
  return null;
}

/**
 * Every app v2 address, and the app v3 pages that only redirected in the
 * browser, with the answer the app gives: for each country, the address,
 * its status and where it sends the browser.
 */
function redirectTable(country: string): [string, number, string][] {
  const yourLibrary = `/${country}/reforms?filter=yours`;
  const build = `/${country}/build`;
  const oldReportLink = `/${country}/report/${BROWSER_REPORT_ID}`;
  return [
    [`/${country}/reports`, PERMANENT, yourLibrary],
    [`/${country}/policies`, PERMANENT, yourLibrary],
    [`/${country}/simulations`, PERMANENT, yourLibrary],
    [`/${country}/library`, PERMANENT, yourLibrary],
    [`/${country}/reports/create`, PERMANENT, build],
    [`/${country}/policies/create`, PERMANENT, build],
    [`/${country}/simulations/create`, PERMANENT, build],
    [`/${country}/households/create`, PERMANENT, build],
    [`/${country}/home`, PERMANENT, build],
    [`/${country}/households`, TEMPORARY, build],
    [`/${country}/tracker`, PERMANENT, `/${country}/reforms`],
    [
      `/${country}/tracker?bill=${TRACKED_BILL}`,
      PERMANENT,
      `/${country}/reforms?bill=${TRACKED_BILL}`,
    ],
    [`/${country}/report-output/${BROWSER_REPORT_ID}`, PERMANENT, oldReportLink],
    [`/${country}/report-output/${BROWSER_REPORT_ID}/overview`, PERMANENT, oldReportLink],
    [`/${country}/report-output/${BROWSER_REPORT_ID}/budgetary-impact`, PERMANENT, oldReportLink],
    [`/${country}/report-output/${BROWSER_REPORT_ID}/reproduce`, PERMANENT, oldReportLink],
    [`/${country}/report-output/${BROWSER_REPORT_ID}/config`, PERMANENT, oldReportLink],
    [
      `/${country}/report-output/${BROWSER_REPORT_ID}?share=${SHARE_VALUE}`,
      PERMANENT,
      `${oldReportLink}?share=${SHARE_VALUE}`,
    ],
    [`/${country}/reports/create/${BROWSER_REPORT_ID}`, PERMANENT, oldReportLink],
    [`/${country}/report-output/${API_V1_REPORT_NUMBER}`, PERMANENT, build],
    [`/${country}/report-output/${API_V1_REPORT_NUMBER}/overview`, PERMANENT, build],
    [`/${country}/report-output/${API_V1_REPORT_NUMBER}/config`, PERMANENT, build],
    [
      `/${country}/report-output/${API_V1_REPORT_NUMBER}?share=${SHARE_VALUE}`,
      PERMANENT,
      `${build}?share=${SHARE_VALUE}`,
    ],
    [`/${country}/report-output/sur-`, PERMANENT, build],
    [`/${country}/reports/create/${API_V1_REPORT_NUMBER}`, PERMANENT, build],
    [`/${country}/ask`, TEMPORARY, build],
    [`/${country}`, TEMPORARY, build],
  ];
}

/** Addresses of app v3's own pages, and others the app serves, that no redirect may take. */
const NOT_REDIRECTED = [
  '/',
  '/us/build',
  '/uk/build',
  '/us/reforms',
  '/us/reforms?filter=yours',
  `/us/report/${BROWSER_REPORT_ID}`,
  '/uk/report/0b9f6f0e-7c1f-4a43-9bd6-0d4d8c6f1e2a',
  '/us/report/bill/hr-1',
  '/us/account',
  '/us/account/data',
  '/us/admin/users',
  '/us/callback',
  '/us/invitations/accept',
  '/invitations/accept',
  `/api/policyengine/us/report/${API_V1_REPORT_NUMBER}`,
  '/api/model-validation',
  // Countries the app doesn't serve keep their "not found" page.
  '/ca/reports',
  '/ca',
  // Other addresses that only start like an app v2 one.
  '/us/reports-archive',
  '/us/report-outputs/sur-abc',
  // Vercel matches addresses case by case.
  '/US/reports',
];

describe('calculator-app redirects of app v2 addresses', () => {
  describe.each(COUNTRIES)('in %s', (country) => {
    test.each(redirectTable(country))(
      'given a request for %s then it answers %i to %s',
      async (address, status, location) => {
        // When
        const result = await answer(address);

        // Then
        expect(result).toEqual({ status, location });
      }
    );
  });

  test.each(NOT_REDIRECTED)(
    'given a request for %s then no redirect answers it',
    async (address) => {
      // When
      const result = await answer(address);

      // Then
      expect(result).toBeNull();
    }
  );

  test.each(COUNTRIES.flatMap((country) => redirectTable(country)))(
    'given the address %s redirects then the address it sends the browser to is not redirected again',
    async (address) => {
      // Given
      const first = await answer(address);

      // When
      const second = await answer(first?.location ?? '/');

      // Then
      expect(first).not.toBeNull();
      expect(second).toBeNull();
    }
  );
});
